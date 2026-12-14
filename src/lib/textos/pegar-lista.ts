/* PEGAR UNA LISTA DE TEXTOS (orden de Diego, 2026-12-14: «mi clienta me mandó la
 * lista por WhatsApp y yo le quiero dar copiar y pegar… que sea fácil que se
 * pegue toda una lista completa sin tener que estar escribiendo nombre por
 * nombre»).
 *
 * Lógica pura, sin React: `leerLista` convierte lo pegado en nombres (uno por
 * renglón, tolerando lo que trae un chat) y `planDePegado` dice a qué pieza va
 * cada uno ANTES de tocar nada, para que la pantalla lo enseñe y la
 * colaboradora confirme. Nada de lo ya capturado se pierde sin decirlo.
 *
 * Topes: no se inventa ninguno. El largo es `LARGO_MAX_TEXTO` del ERP
 * (textos-bordados.ts); el nombre que lo pasa NO se recorta a escondidas, se
 * marca. El ancho contra la posición lo sigue midiendo la lista («Cabe ✓»).
 * DEPURAR: evals/datos/reglas-pegar-lista.ts. */
import { LARGO_MAX_TEXTO } from "@/lib/erp/textos-bordados";

export type NombreLeido = {
  nombre: string;
  /** La talla que decía el renglón («Ana - CH», «38 Luis», bajo «Talla M:»),
   *  escrita como la del pedido; `null` = el renglón no dice talla. */
  talla: string | null;
  /** Renglón de lo pegado (1 = el primero), para poder señalarlo. */
  renglon: number;
  /** Pasa del largo que guarda el ERP: se marca, no se recorta. */
  largo: boolean;
  /** El renglón trae pegada una talla que NO está en el pedido («Ana - XXXL»,
   *  «Luis (44)»): no se borra nada, se marca para que la revisen; si no, se
   *  bordaría literal. `null` = no trae ninguna. */
  tallaAjena: string | null;
};

export type ListaLeida = {
  nombres: NombreLeido[];
  /** Lo pegado pasaba de los topes (`TOPE_DE_CARACTERES`, `TOPE_DE_RENGLONES`)
   *  y sólo se leyó hasta ahí. Se dice en pantalla; nunca se calla. */
  recortada: boolean;
};

/* TOPES DE LECTURA (2026-12-14 · seguridad). Lo pegado es texto libre de un
 * chat: sin tope, un renglón de 128 000 guiones dejaba la tablet 50 s sin
 * responder. Ninguno recorta un pedido real: el más grande del mostrador no
 * llega a mil piezas ni un nombre a 300 letras. */
export const TOPE_DE_CARACTERES = 200_000;
export const TOPE_DE_RENGLONES = 2_000;
export const TOPE_POR_RENGLON = 300;

/* Marcas invisibles que WhatsApp mete al copiar (dirección del texto, ancho
 * cero) y espacios raros. */
const INVISIBLES =
  /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\uFFF9-\uFFFB]/g;
/* Caracteres de control (NUL, BEL, ESC, DEL, C1…): no son letras, no se
 * bordan y no deben viajar al ERP. El tabulador se vuelve espacio (ESPACIOS)
 * y los saltos de renglón parten la lista (SALTO), así que aquí no entran. */
// eslint-disable-next-line no-control-regex
const DE_CONTROL = /[\u0000-\u0008\u000E-\u001F\u007F-\u009F]/g;
/* Saltos de renglón: los de siempre, más salto vertical, de página, NEL y los
 * separadores de línea y de párrafo de Unicode (los mete Word y algún chat). */
// eslint-disable-next-line no-control-regex
const SALTO = /\r\n|[\r\n\u000B\u000C\u0085\u2028\u2029]/;
const ESPACIOS = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\t]/g;

/* «[12/12/26 10:31] Ana:», «[12/12/26, 10:31:05 a. m.] Ana López:» y la
 * exportación «12/12/26, 10:31 - Ana:». */
const SELLO =
  /^\[?\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?\s*\]?\s*(?:[-–—]\s*)?[^:]{1,40}:\s*/i;

/* Viñetas y numeración CON signo: «1.», «1)», «1.-», «(1)», «1°», «-», «•»… */
const VINETA = /^(?:[-–—•·*▪◦●○‣►▶➤→>✓✔☑✅]+|\(\d{1,3}\)|\d{1,3}\s*(?:[.)\]]+-?|[°º]\.?))\s*/u;
/* Número suelto al inicio («1 Ana»): numeración sólo si la lista va 1, 2, 3… */
const NUMERO_SUELTO = /^(\d{1,3})\s+(?=\S)/;
/* «7 - Ana», «7: Ana»: con guion o dos puntos puede ser «talla - nombre», así
 * que sólo se quita cuando el número NO resultó ser una talla del pedido. */
const NUMERO_CON_SIGNO = /^\d{1,3}\s*[-–—:]\s*(?=\S)/;

const SEPARADOR = "[-–—:,;|/]";

const limpio = (s: string) =>
  s
    .replace(INVISIBLES, "")
    .replace(DE_CONTROL, "")
    .replace(ESPACIOS, " ")
    .replace(/\s+/g, " ")
    .trim();

/* Recorte de extremos SIN expresiones regulares: un «uno o más… hasta el final» vuelve a empezar en
 * cada posición y sobre «a-----…-----b» es cuadrático (50 s con 128 000
 * guiones). Dos índices que caminan hacia adentro son lineales siempre. */
const ENVOLTURA = new Set([..."*_~`\"'“”«»"]);
const COLGANTE = new Set([...",;:|/–—-"]);
const esEspacio = (c: string) => c === " " || c.trim() === "";
function recortar(s: string, fuera: (c: string) => boolean): string {
  let a = 0;
  let b = s.length;
  while (a < b && fuera(s[a]!)) a++;
  while (b > a && fuera(s[b - 1]!)) b--;
  return a === 0 && b === s.length ? s : s.slice(a, b);
}

/** Quita el formato de chat que envuelve el nombre: *negritas*, _cursivas_,
 *  ~tachado~, comillas y la puntuación que queda colgando. */
function sinAdornos(s: string): string {
  const t = recortar(s, (c) => ENVOLTURA.has(c) || esEspacio(c));
  return recortar(t, (c) => COLGANTE.has(c) || esEspacio(c));
}

/* TALLA AJENA. Sólo las tallas del pedido se leen como talla (no se adivina
 * ninguna). Pero si el renglón termina o empieza con algo que TIENE forma de
 * talla y va con signo («- XXXL», «(44)», «talla 3XL»), el nombre se quedaría
 * con eso pegado y se bordaría literal: se marca. Con signo siempre: «Juan M»
 * o «Ana G» pueden ser una inicial y no se marcan. */
const FORMA_DE_TALLA =
  "(?:\\d{0,1}X{0,4}(?:CH|S|M|G|L|EG)|X{1,4}|EEG|UNI(?:TALLA)?|\\d{1,2}(?:\\.5)?(?:\\s?[A-Z]{1,2})?)";
const AJENA_AL_FINAL = new RegExp(
  `(?:[-–—:,;|/]\\s?(?:talla\\s?|t\\.\\s?)?(${FORMA_DE_TALLA})|\\(\\s?(?:talla\\s?|t\\.\\s?)?(${FORMA_DE_TALLA})\\s?\\)|\\stalla\\s(${FORMA_DE_TALLA}))$`,
  "i",
);
const AJENA_AL_INICIO = new RegExp(
  `^(?:talla\\s?|t\\.\\s?)?(${FORMA_DE_TALLA})\\s?[-–—:|/]\\s?(?=\\S)`,
  "i",
);
const SOLO_TALLA = new RegExp(`^(?:talla\\s?|t\\.\\s?)?(${FORMA_DE_TALLA})$`, "i");
/** La talla ajena que trae pegada un nombre YA leído (sin talla del pedido). */
function tallaAjenaDe(nombre: string): string | null {
  /* Sólo la cola y la cabeza: nada que recorrer en un nombre largo. */
  const cola = nombre.slice(-24);
  const fin = AJENA_AL_FINAL.exec(cola);
  if (fin) return (fin[1] ?? fin[2] ?? fin[3] ?? "").toUpperCase() || null;
  const ini = AJENA_AL_INICIO.exec(nombre.slice(0, 24));
  if (ini) return (ini[1] ?? "").toUpperCase() || null;
  return null;
}

const paraComparar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, "");
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Lee lo pegado. `tallas`: las del pedido, tal como se escriben; sólo esas se
 *  reconocen como talla (no se adivina ninguna otra). */
export function leerLista(pegado: string, tallas: readonly string[] = []): ListaLeida {
  const deTalla = new Map(tallas.map((t) => [paraComparar(t), t]));
  /* Las tallas largas primero: «XXL» antes que «XL» y que «L». */
  const alt = [...tallas]
    .map((t) => t.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((t) => escapar(t).replace(/\s+/g, "\\s*"))
    .join("|");
  const T = alt ? `(?:talla|t\\.)?\\s*(${alt})` : null;
  const re = T
    ? {
        /* «Talla M:», «CH», «M (3)»: encabezado de un bloque de nombres. */
        encabezado: new RegExp(
          `^${T}\\s*(?:\\(\\s*\\d+\\s*\\)|\\d+\\s*(?:pzas?|piezas?))?\\s*:?$`,
          "i",
        ),
        /* «Ana - CH», «Ana, talla M», «Ana (38)». */
        alFinal: new RegExp(
          `^(.+?)\\s*(?:${SEPARADOR}\\s*${T}|\\(\\s*${T}\\s*\\)|\\s+talla\\s*(${alt}))$`,
          "i",
        ),
        /* «Ana CH» sin signo: sólo tallas que no son una letra suelta («Juan M»
         * puede ser una inicial). */
        alFinalSinSigno: new RegExp(`^(.+?)\\s+(${alt})$`, "i"),
        /* «CH Ana», «38 - Luis», «Talla M: Pedro». */
        alInicio: new RegExp(`^${T}(?:\\s*${SEPARADOR}\\s*|\\s+)(.+)$`, "i"),
      }
    : null;
  const tallaDe = (s: string | undefined) => (s ? (deTalla.get(paraComparar(s)) ?? null) : null);

  let recortada = pegado.length > TOPE_DE_CARACTERES;
  const dentro = recortada ? pegado.slice(0, TOPE_DE_CARACTERES) : pegado;
  let renglones = dentro.split(SALTO).map((crudo, i) => ({
    texto: limpio(crudo).replace(SELLO, ""),
    renglon: i + 1,
  }));
  renglones = renglones.filter((r) => r.texto !== "");
  /* Todo en un solo renglón separado por comas o punto y coma: es una lista. */
  if (renglones.length === 1 && /[,;]/.test(renglones[0]!.texto)) {
    const partes = renglones[0]!.texto.split(/[,;]/).map(limpio).filter(Boolean);
    const esNombreYTalla = partes.length === 2 && partes.some((p) => tallaDe(p) != null);
    if (partes.length > 1 && !esNombreYTalla)
      renglones = partes.map((texto) => ({ texto, renglon: 1 }));
  }
  if (renglones.length > TOPE_DE_RENGLONES) {
    renglones = renglones.slice(0, TOPE_DE_RENGLONES);
    recortada = true;
  }
  /* Un renglón más largo que cualquier nombre: se lee su principio y, como
   * pasa del largo del ERP, sale marcado «recórtalo» (no se esconde). */
  const cortados = new Set<number>();
  renglones = renglones.map((r, i) => {
    if (r.texto.length <= TOPE_POR_RENGLON) return r;
    cortados.add(i);
    return { ...r, texto: r.texto.slice(0, TOPE_POR_RENGLON) };
  });
  const sinVineta = renglones.map((r, i) => ({
    ...r,
    texto: r.texto.replace(VINETA, "").trim(),
    cortado: cortados.has(i),
  }));
  /* «1 Ana / 2 Luis / 3 Eva»: el número suelto es numeración si va de corrido;
   * si no, puede ser una talla («38 Ana») y se deja para la lectura de talla. */
  const sueltos = sinVineta.map((r) => NUMERO_SUELTO.exec(r.texto)?.[1]);
  const deCorrido =
    sinVineta.length > 1 && sueltos.every((n, i) => n != null && Number(n) === i + 1);

  const nombres: NombreLeido[] = [];
  let tallaDelBloque: string | null = null;
  for (const r of sinVineta) {
    let texto = deCorrido ? r.texto.replace(NUMERO_SUELTO, "") : r.texto;
    texto = sinAdornos(texto);
    if (texto === "") continue;
    let talla: string | null = null;
    if (re) {
      const enc = re.encabezado.exec(texto);
      if (enc) {
        tallaDelBloque = tallaDe(enc[1]);
        continue;
      }
      const fin = re.alFinal.exec(texto);
      const ini = re.alInicio.exec(texto);
      const finSuelto = re.alFinalSinSigno.exec(texto);
      if (fin) {
        talla = tallaDe(fin[2] ?? fin[3] ?? fin[4]);
        texto = fin[1]!;
      } else if (ini) {
        talla = tallaDe(ini[1]);
        texto = ini[2]!;
      } else if (finSuelto && paraComparar(finSuelto[2]!).length > 1) {
        talla = tallaDe(finSuelto[2]);
        texto = finSuelto[1]!;
      }
    }
    /* Sin talla reconocida, un número suelto que no va de corrido se queda
     * como numeración («7 Ana» en una lista copiada a medias). */
    if (talla == null)
      texto = texto.replace(NUMERO_CON_SIGNO, "").replace(deCorrido ? /^$/ : NUMERO_SUELTO, "");
    const nombre = sinAdornos(texto);
    if (nombre === "") continue;
    const soloTalla = talla == null ? SOLO_TALLA.exec(nombre) : null;
    nombres.push({
      nombre,
      talla: talla ?? tallaDelBloque,
      renglon: r.renglon,
      /* Un renglón cortado por el tope perdió su final: nunca pasa por bueno. */
      largo: nombre.length > LARGO_MAX_TEXTO || r.cortado,
      tallaAjena:
        talla != null
          ? null
          : soloTalla && nombre.length >= 2 && !/^\d+$/.test(nombre)
            ? (soloTalla[1] ?? "").toUpperCase()
            : tallaAjenaDe(nombre),
    });
  }
  return { nombres, recortada };
}

/* ── A qué pieza va cada nombre ─────────────────────────────────────────── */

export type FilaDePieza = { talla: string; cantidad: number; textos: string[] };

/** «vacias»: sólo llena las piezas sin texto (no se pierde nada). «todas»:
 *  reparte desde la primera pieza y REEMPLAZA lo que haya; el plan lo cuenta. */
export type ModoDePegado = "vacias" | "todas";

export type AsignacionDePegado = {
  /** Índice de la fila (0 = pieza 1, como la lista en pantalla). */
  pieza: number;
  talla: string;
  nombre: string;
  /** Lo que la pieza tenía antes ("" = estaba vacía). */
  antes: string;
  /** Tenía OTRO texto y este lo sustituye. */
  reemplaza: boolean;
  /** El renglón pegado decía la talla y por eso cayó en esta pieza. */
  porTalla: boolean;
  largo: boolean;
  /** Trae pegada una talla que no está en el pedido: revisar el nombre. */
  tallaAjena: string | null;
};

export type SobranteDePegado = { nombre: string; talla: string | null; motivo: string };

export type PlanDePegado = {
  leidos: number;
  asignaciones: AsignacionDePegado[];
  sobran: SobranteDePegado[];
  /** Piezas que ya tenían texto y se sustituyen (sólo en modo «todas»). */
  reemplazados: number;
  /** Piezas que ya tenían texto y se quedan como estaban. */
  conservados: number;
  /** Piezas que quedarán sin texto después de aplicar. */
  sinTexto: number;
  /** Nombres que pasan del largo del ERP (`LARGO_MAX_TEXTO`). */
  largos: number;
  /** Nombres con una talla pegada que no está en el pedido. */
  conTallaAjena: number;
  /** Las filas como quedarían. No se aplica nada hasta que se confirme. */
  filas: FilaDePieza[];
};

const escrito = (f: FilaDePieza) => (f.textos[0] ?? "").trim();

/** Reparte los nombres leídos en las piezas. Primero los que dicen talla (a
 *  una pieza libre de ESA talla); luego los demás, en orden, a las piezas
 *  libres que queden. Lo que no cabe se devuelve en `sobran` con su motivo. */
export function planDePegado(
  filas: readonly FilaDePieza[],
  nombres: readonly NombreLeido[],
  modo: ModoDePegado = "vacias",
): PlanDePegado {
  const libre = filas.map((f) => (modo === "todas" ? true : escrito(f) === ""));
  const puesto: (NombreLeido | null)[] = filas.map(() => null);
  const sobran: SobranteDePegado[] = [];
  const hayTalla = new Set(filas.map((f) => f.talla));
  const pendientes: NombreLeido[] = [];
  for (const n of nombres) {
    if (n.talla == null || !hayTalla.has(n.talla)) {
      pendientes.push(n);
      continue;
    }
    const k = filas.findIndex((f, i) => libre[i] && puesto[i] == null && f.talla === n.talla);
    if (k < 0)
      sobran.push({
        nombre: n.nombre,
        talla: n.talla,
        motivo: `No queda pieza libre de talla ${n.talla}.`,
      });
    else puesto[k] = n;
  }
  for (const n of pendientes) {
    const k = filas.findIndex((_, i) => libre[i] && puesto[i] == null);
    if (k < 0) sobran.push({ nombre: n.nombre, talla: null, motivo: "No queda pieza libre." });
    else puesto[k] = n;
  }
  const asignaciones: AsignacionDePegado[] = [];
  const nuevas = filas.map((f, i) => {
    const n = puesto[i];
    if (!n) return { ...f, textos: [...f.textos] };
    const antes = escrito(f);
    asignaciones.push({
      pieza: i,
      talla: f.talla,
      nombre: n.nombre,
      antes,
      reemplaza: antes !== "" && antes !== n.nombre,
      porTalla: n.talla === f.talla,
      largo: n.largo,
      tallaAjena: n.tallaAjena ?? null,
    });
    return { ...f, textos: [n.nombre, ...f.textos.slice(1)] };
  });
  return {
    leidos: nombres.length,
    asignaciones,
    sobran,
    reemplazados: asignaciones.filter((a) => a.reemplaza).length,
    conservados: filas.filter((f, i) => puesto[i] == null && escrito(f) !== "").length,
    sinTexto: nuevas.filter((f) => escrito(f) === "").length,
    largos: asignaciones.filter((a) => a.largo).length,
    conTallaAjena: asignaciones.filter((a) => a.tallaAjena != null).length,
    filas: nuevas,
  };
}

const n = (k: number, uno: string, varios: string) => `${k} ${k === 1 ? uno : varios}`;

/** El resumen de una línea de la vista previa, en palabras de mostrador. */
export function resumenDelPlan(p: PlanDePegado): string {
  if (p.leidos === 0) return "Pega la lista: un texto por renglón.";
  const partes = [
    `Se ${p.leidos === 1 ? "leyó" : "leyeron"} ${n(p.leidos, "texto", "textos")}`,
    `${n(p.asignaciones.length, "va", "van")} a su pieza`,
  ];
  if (p.reemplazados > 0)
    partes.push(`${n(p.reemplazados, "reemplaza", "reemplazan")} un texto ya escrito`);
  if (p.sobran.length > 0) partes.push(`${n(p.sobran.length, "sobra", "sobran")}`);
  partes.push(
    p.sinTexto === 0
      ? "todas las piezas quedan con texto"
      : `${n(p.sinTexto, "pieza queda", "piezas quedan")} sin texto`,
  );
  return `${partes.join(" · ")}.`;
}
