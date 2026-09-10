import { TALLAS } from "@/lib/datos-reales";
import {
  NOMBRE_CLASE, PRENDAS, precioPrenda, rangoPrenda, TIPOS_LOGO,
  type Lista, type Prenda,
} from "@/lib/catalogo-oficial";
import { POSICION_DEFAULT, POSICIONES_PREVIA } from "@/lib/bordado";
import { formatoMXN } from "@/lib/precios";

/* RENO · asistente de mostrador.
 *
 * Qué es, dicho sin adorno: un motor de intención sobre el catálogo real.
 * Lee lo que se le escribe o se le dicta, saca de ahí prenda, color, talla,
 * cantidad, posiciones de bordado y logotipos, y responde con opciones que se
 * pueden tocar. Corre en el propio navegador, sin llamar a ningún servicio,
 * así que contesta al instante y funciona aunque la sucursal se quede sin red.
 *
 * Lo que NO es: un modelo generativo. No inventa prendas que no estén en la
 * lista de precios ni logotipos que no estén en el índice. Cuando no entiende,
 * lo dice y ofrece caminos, en vez de improvisar una respuesta.
 */

/* ── Vocabulario del mostrador ─────────────────────────────────────────────
 * Cada entrada mapea lo que dice la gente a lo que dice el ERP.
 */

const SINONIMOS_CLASE: Array<[RegExp, string]> = [
  [/\bpolos?\b|\bplayeras?\b|\btipo polo\b|\bdry\b|\bpiqu[eé]\b/, "PT_PLAYERA"],
  [/\bcamisas?\b/, "PT_CAMISA"],
  [/\bblusas?\b/, "PT_BLUSA"],
  [/\bpantal[oó]n(es)?\b|\bpants\b/, "PT_PANTALN"],
  [/\bbermudas?\b|\bshorts?\b/, "PT_BERMUDA"],
  [/\bchamarras?\b|\bchalecos?\b|\bcazadoras?\b/, "PT_CHAMARR"],
  [/\bbatas?\b(?!.*cl[ií]nic)/, "PT_BATA"],
  [/\bfilipinas?\b|\bcamarista\b|\bcocinero\b|\bmandil(es)?\b|\brestaurante\b|\bhotel/, "PT_RESTAUR"],
  [/\bhospital(es)?\b|\bqui?r[uú]rgic|\benfermer|\bcl[ií]nic|\bantifluid/, "PT_HOSPITA"],
  [/\boverol(es)?\b|\bignifug/, "PT_OVEROL"],
  [/\bgorras?\b|\bcachuchas?\b/, "PT_GORRA"],
  [/\bzapatos?\b|\bcalzado\b|\bbotas?\b|\btenis\b/, "PT_CALZADO"],
];

const COLORES: Array<[RegExp, string]> = [
  [/\bblanc[oa]s?\b/, "BLANCO"],
  [/\bnegr[oa]s?\b/, "NEGRO"],
  [/\bazul(es)? marin[oa]s?\b|\bmarin[oa]s?\b/, "AZUL MARINO"],
  [/\bazul(es)? rey\b/, "AZUL REY"],
  [/\bazul(es)? celestes?\b|\bcelestes?\b/, "AZUL CELESTE"],
  [/\bazul(es)? acero\b/, "AZUL ACERO"],
  [/\bazul(es)?\b/, "AZUL"],
  [/\broj[oa]s?\b/, "ROJO"],
  [/\bvin[oa]s?\b|\bguinda\b/, "VINO"],
  [/\bverde olivo\b/, "VERDE OLIVO"],
  [/\bverde militar\b/, "VERDE MILITAR"],
  [/\bverdes?\b/, "VERDE"],
  [/\bgris(es)? oscur[oa]s?\b/, "GRIS OSCURO"],
  [/\bgris(es)? heather\b|\bjaspes?\b/, "GRIS HEATHER"],
  [/\bgris(es)?\b/, "GRIS"],
  [/\bbeige?\b|\barena\b/, "BEIGE"],
  [/\bkaki\b|\bcaqui\b/, "KAKI"],
  [/\bamarill[oa]s?\b/, "AMARILLO"],
  [/\bnaranjas?\b/, "NARANJA"],
  [/\bros[a]s?\b/, "ROSA"],
  [/\bmorad[oa]s?\b/, "MORADO"],
  [/\bcaf[eé]s?\b|\bmarr[oó]n\b/, "CAFE"],
  [/\bperlas?\b/, "PERLA"],
];

const NUMEROS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
  siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, docena: 12,
  quince: 15, veinte: 20, veinticinco: 25, treinta: 30,
};

const TALLAS_TEXTO: Array<[RegExp, string]> = [
  [/\bextra\s*chic[ao]s?\b|\bxs\b/, "XS"],
  [/\bchic[ao]s?\b|\bch\b|\bsmall\b|\bs\b/, "CH"],
  [/\bmedian[ao]s?\b|\bmediums?\b|\b0?m\b/, "0M"],
  [/\bgrandes?\b|\blarge\b|\b0?l\b/, "0L"],
  [/\bextra\s*grandes?\b|\bxl\b|\bequis ele\b/, "XL"],
  [/\bdos\s*equis\b|\b2xl?\b|\b2l\b/, "2L"],
  [/\btres\s*equis\b|\b3xl?\b|\b3l\b/, "3L"],
  [/\bcuatro\s*equis\b|\b4xl?\b|\b4l\b/, "4L"],
];

export function normalizar(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* ── Extracción ──────────────────────────────────────────────────────────── */

export type Extraido = {
  clase: string | null;
  color: string | null;
  talla: string | null;
  cantidad: number | null;
  manga: "larga" | "corta" | null;
  posiciones: string[];
  tipo: string | null;
  tamano: "chico" | "mediano" | "grande" | null;
  logoTexto: string | null;
  libre: string;
};

/* Palabras que la vendedora pega al nombre del logotipo cuando dicta y que no
 * forman parte del nombre. */
const RUIDO_LOGO = new Set([
  "grande", "mediano", "chico", "chica", "pequeno", "pequena", "bordado",
  "bordados", "impreso", "impresos", "vinil", "parche", "parches", "por",
  "favor", "porfavor", "en", "la", "el", "los", "las", "y", "de", "del",
  "espalda", "manga", "mangas", "pecho", "derecho", "derecha", "izquierdo",
  "izquierda", "frontal", "centrado", "gracias",
]);

export function extraer(texto: string): Extraido {
  const t = normalizar(texto);

  const clase = SINONIMOS_CLASE.find(([re]) => re.test(t))?.[1] ?? null;
  const color = COLORES.find(([re]) => re.test(t))?.[1] ?? null;
  const talla = TALLAS_TEXTO.find(([re]) => re.test(t))?.[1] ?? null;

  let cantidad: number | null = null;
  const digito = /(\d{1,3})\s*(pz|pzas|piezas|prendas|playeras|polos|camisas)?/.exec(t);
  if (digito) cantidad = Number(digito[1]);
  if (cantidad == null) {
    for (const [p, n] of Object.entries(NUMEROS)) {
      if (new RegExp(`\\b${p}\\b`).test(t)) {
        cantidad = n;
        break;
      }
    }
  }

  const manga = /manga\s*larga|\bml\b/.test(t)
    ? ("larga" as const)
    : /manga\s*corta|\bmc\b/.test(t)
      ? ("corta" as const)
      : null;

  // Posiciones de bordado: se aceptan varias en la misma frase.
  const posiciones: string[] = [];
  const dice = (re: RegExp, nombre: string) => {
    if (re.test(t)) {
      const p = POSICIONES_PREVIA.find((x) => x.nombre === nombre);
      if (p && !posiciones.includes(p.clave)) posiciones.push(p.clave);
    }
  };
  dice(/espalda|atras|detras|trasera/, "Espalda");
  dice(/pecho\s*(derech|der\b)|frontal\s*derech|lado\s*derech/, "Pecho derecho");
  dice(/pecho\s*(izquierd|izq\b)|frontal\s*izquierd|lado\s*izquierd/, "Pecho izquierdo");
  dice(/manga\s*(derech|izquierd)|en\s*la\s*manga|mangas/, "Manga");
  dice(/frente\s*centrad|centro\s*del\s*pecho|centrad[oa]/, "Frente centrado");

  const tipo =
    TIPOS_LOGO.find((x) => t.includes(normalizar(x))) ??
    (/bordad/.test(t) ? "Bordado" : /impres/.test(t) ? "Impreso" : /vinil/.test(t) ? "Vinil" : /parche/.test(t) ? "Parche" : null);

  const tamano = /\bgrande\b/.test(t)
    ? ("grande" as const)
    : /\bmediano\b/.test(t)
      ? ("mediano" as const)
      : /\bchico\b|\bpequen/.test(t)
        ? ("chico" as const)
        : null;

  // Logotipo: lo que viene después de "logo(s) de" o entre comillas.
  let logoTexto: string | null = null;
  const m1 = /(?:logo|logotipo|logos|logotipos)\s+(?:de\s+)?([a-z0-9ñ&.\- ]{2,40})/.exec(t);
  if (m1) logoTexto = m1[1]!.trim();
  const m2 = /["“']([^"”']{2,40})["”']/.exec(texto);
  if (m2) logoTexto = m2[1]!.trim();

  /* "logo de PEMEX grande" trae el tamano pegado al nombre. Se recorta solo
   * por la cola y nunca la ultima palabra que queda: un logotipo que se llame
   * "GRANDE" sigue siendo buscable. */
  if (logoTexto) {
    const ws = logoTexto.split(" ").filter(Boolean);
    while (ws.length > 1 && RUIDO_LOGO.has(ws[ws.length - 1]!)) ws.pop();
    logoTexto = ws.join(" ");
  }

  return { clase, color, talla, cantidad, manga, posiciones, tipo, tamano, logoTexto, libre: t };
}

/* ── Búsqueda de prendas ─────────────────────────────────────────────────── */

const ORDEN = new Map<string, number>(TALLAS.map((x) => [x.codigo as string, x.orden]));

export function buscarPrendas(e: Extraido, lista: Lista, limite = 3): Prenda[] {
  const palabras = e.libre
    .replace(
      /\b(quiero|necesito|dame|buscar|busca|una|unas|un|unos|de|del|la|el|los|las|con|para|por|favor|porfavor|me|mi|tu|su|color|talla|tallas|pieza|piezas|pzas|prenda|prendas|hay|tienes|tiene|ocupo|ando|buscando)\b/g,
      " ",
    )
    .split(" ")
    .filter((w) => w.length > 2);

  const puntos = (p: Prenda) => {
    let n = 0;
    const d = normalizar(p.descripcion);
    // Cuando la vendedora nombra la clase, manda la clase. Sin esto, una polo
    // con foto y color desglosado le gana a la camisa de manga larga que sí se
    // pidió, porque el Excel oficial no desglosa color ni foto en camisas.
    if (e.clase) n += p.clase === e.clase ? 60 : -40;
    if (e.color && p.color) {
      const pedido = normalizar(e.color);
      const suyo = `${normalizar(p.color)} ${d}`;
      if (suyo.includes(pedido)) n += 45;
      else if (pedido.split(" ").every((w) => suyo.includes(w))) n += 35;
      else if (suyo.includes(pedido.split(" ")[0] ?? "")) n += 22;
    }
    if (e.manga === "larga" && (/larga/i.test(p.manga) || /\bML\b/.test(p.descripcion))) n += 25;
    if (e.manga === "corta" && (/corta/i.test(p.manga) || /\bMC\b/.test(p.descripcion))) n += 25;
    for (const w of palabras) if (d.includes(w) || normalizar(p.material).includes(w)) n += 8;
    if (p.foto) n += 12;
    if (p.vistas >= 4) n += 8;
    if (e.talla && p.tallas.includes(e.talla)) n += 6;
    return n;
  };

  return PRENDAS.filter((p) => rangoPrenda(p.sku, lista))
    .map((p) => ({ p, n: puntos(p) }))
    .filter((x) => x.n >= 25)
    .sort((a, b) => b.n - a.n)
    .slice(0, limite)
    .map((x) => x.p);
}

/** Tallas de una prenda, en orden, con su precio en la lista del pedido. */
export function tallasConPrecio(p: Prenda, lista: Lista) {
  return p.tallas
    .map((talla) => ({ talla, precio: precioPrenda(p.sku, talla, lista) ?? 0 }))
    .filter((x) => x.precio > 0)
    .sort((a, b) => (ORDEN.get(a.talla) ?? 99) - (ORDEN.get(b.talla) ?? 99));
}

/* ── Respuesta ───────────────────────────────────────────────────────────── */

export type Accion =
  | { tipo: "opciones"; prendas: Prenda[] }
  | { tipo: "tallas"; prenda: Prenda; cantidad: number | null }
  | { tipo: "preguntaBordado" }
  | { tipo: "irBordado" }
  | { tipo: "irCerrar" }
  /* RENO no resuelve el logotipo por su cuenta: propone y la vendedora toca.
   * Con 26 859 logotipos en el índice, y varios con la misma descripción,
   * elegir "el de IMSS" por nombre sería adivinar cuál de todos. */
  | { tipo: "pedirLogo"; posiciones: string[]; consulta: string | null; tipoLogo: string | null; tamano: string | null }
  | { tipo: "subirLogo" };

export type Respuesta = { texto: string; accion?: Accion; chips?: string[] };

const CLASES_TEXTO = Object.values(NOMBRE_CLASE).slice(0, 6).join(", ");

/* «no lleva bordado», «sin logo». Se prueba sobre el texto ya normalizado,
 * donde los espacios son simples, para no depender de escapes de regex. */
const NEGATIVO_BORDADO = /(^| )(no|sin) .*(bordad|logo)|^no$|^sin bordado$/;

export function responder(texto: string, lista: Lista, ctx: { enPaso: number; conPartidas: boolean }): Respuesta {
  const t = normalizar(texto);
  const e = extraer(texto);

  if (/^(hola|buenas|hey|que tal|buenos dias|buenas tardes)/.test(t)) {
    return {
      texto:
        "¡Qué tal! Dime qué prenda buscas y de qué color, y te muestro lo que hay. Puedes escribirlo o dictarlo.",
      chips: ["Quiero una polo negra", "Camisa manga larga blanca", "Filipina de chef"],
    };
  }

  if (/(gracias|listo|ya|eso es todo|nada mas)/.test(t) && ctx.conPartidas) {
    return { texto: "Perfecto. ¿Este pedido lleva bordado?", accion: { tipo: "preguntaBordado" } };
  }

  // Bordado dictado de corrido: posiciones + logotipo en una sola frase.
  if (e.posiciones.length > 0 || e.logoTexto || (/bordad|logo|impres|vinil|parche/.test(t) && ctx.conPartidas)) {
    if (NEGATIVO_BORDADO.test(t)) {
      return {
        texto: "Entendido, sin bordado. Pasamos a revisar y cerrar el pedido.",
        accion: { tipo: "irCerrar" },
      };
    }
    // El logo va PRIMERO y sobre una prenda concreta: el tamaño y la posición
    // se eligen viéndolos puestos, no a ciegas.
    if (!ctx.conPartidas) {
      return {
        texto:
          "Para el bordado necesito primero la prenda: el tamaño y la posición se ven sobre ella. Dime qué prenda y de qué color, y en seguida le ponemos el logotipo.",
        chips: ["Quiero una polo negra", "Camisa manga larga blanca"],
      };
    }
    const nombres = e.posiciones
      .map((c) => POSICIONES_PREVIA.find((p) => p.clave === c)?.nombre)
      .filter((x): x is string => Boolean(x));
    return {
      texto:
        nombres.length > 0
          ? `Va: bordado en ${nombres.join(", ").toLowerCase()}. ¿Cuál logotipo quieres? Tócalo de la lista y lo dejo puesto en ${nombres.length === 1 ? "esa posición" : `las ${nombres.length} posiciones`} de una vez.`
          : `¿Cuál logotipo quieres? Tócalo y lo pongo en el ${POSICION_DEFAULT.nombre.toLowerCase()}; de ahí lo puedes mover o cambiarle el tamaño.`,
      accion: {
        tipo: "pedirLogo",
        posiciones: e.posiciones,
        consulta: e.logoTexto,
        tipoLogo: e.tipo,
        tamano: e.tamano,
      },
    };
  }


  if (/^(si|sí|claro|va|simon|correcto)$/.test(t) && ctx.enPaso === 1) {
    return { texto: "Va. Te llevo a personalizar el bordado.", accion: { tipo: "irBordado" } };
  }

  if (/(sube|subir|mandar|enviar).*(logo|imagen|foto)|logo.*(celular|whatsapp)/.test(t)) {
    return {
      texto: "Te abro el subidor: el cliente escanea el código con su celular y la imagen llega aquí.",
      accion: { tipo: "subirLogo" },
    };
  }

  // Búsqueda de prenda.
  const encontradas = buscarPrendas(e, lista);
  if (encontradas.length > 0) {
    const cuantas = encontradas.length;
    const desc = [
      e.clase ? (NOMBRE_CLASE[e.clase] ?? "").toLowerCase() : "prendas",
      e.color ? `en ${e.color.toLowerCase()}` : "",
      e.manga ? `de manga ${e.manga}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    return {
      texto:
        cuantas === 1
          ? `Encontré esta ${desc}. ¿Es la que buscas?`
          : `Tengo ${cuantas} opciones de ${desc}. Toca la que quieras y te pido las tallas.`,
      accion: { tipo: "opciones", prendas: encontradas },
    };
  }

  // Si la lista del pedido no cotiza NADA, el problema es la lista, no la
  // busqueda: decirlo evita que la vendedora crea que no hay existencia.
  if (PRENDAS.filter((x) => rangoPrenda(x.sku, lista)).length === 0) {
    return {
      texto: `La lista ${lista} no tiene precios cargados, así que no puedo cotizar nada con ella. Cámbiala a MENUDEO en el paso anterior y vuelvo a buscar.`,
      chips: ["Quiero una polo negra"],
    };
  }

  if (e.clase || e.color) {
    return {
      texto: `No tengo ${e.color ? e.color.toLowerCase() + " " : ""}en ${
        e.clase ? (NOMBRE_CLASE[e.clase] ?? "").toLowerCase() : "ese tipo"
      } con precio en la lista ${lista}. Dime otro color o cambio la lista de precios.`,
      chips: ["Muéstrame los colores", "Polo blanca", "Camisa manga larga"],
    };
  }

  return {
    texto: `No te entendí. Dime la prenda y el color: «polo negra», «camisa manga larga blanca», «filipina de chef». Manejo ${CLASES_TEXTO} y más.`,
    chips: ["Quiero una polo negra", "Camisa manga larga", "Bata de hospital"],
  };
}

export const SALUDO_RENO =
  "¡Holaa! Soy RENO, asistente digital de UNITAM. Dime, ¿en qué te puedo ayudar?";

export const CHIPS_INICIO = [
  "Quiero una polo negra",
  "Camisa manga larga blanca",
  "Filipina de chef",
  "12 playeras azul marino",
];

export { formatoMXN };
