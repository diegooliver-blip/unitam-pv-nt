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
};

export type ListaLeida = { nombres: NombreLeido[] };

/* Marcas invisibles que WhatsApp mete al copiar (dirección del texto, ancho
 * cero) y espacios raros. */
const INVISIBLES = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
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
  s.replace(INVISIBLES, "").replace(ESPACIOS, " ").replace(/\s+/g, " ").trim();

/** Quita el formato de chat que envuelve el nombre: *negritas*, _cursivas_,
 *  ~tachado~, comillas y la puntuación que queda colgando. */
function sinAdornos(s: string): string {
  let t = s;
  for (let i = 0; i < 3; i++)
    t = t
      .replace(/^[*_~`"'“”«»]+/, "")
      .replace(/[*_~`"'“”«»]+$/, "")
      .trim();
  return t
    .replace(/[\s,;:|/–—-]+$/, "")
    .replace(/^[\s,;:|/–—-]+/, "")
    .trim();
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

  let renglones = pegado.split(/\r\n|\r|\n/).map((crudo, i) => ({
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
  const sinVineta = renglones.map((r) => ({ ...r, texto: r.texto.replace(VINETA, "").trim() }));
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
    nombres.push({
      nombre,
      talla: talla ?? tallaDelBloque,
      renglon: r.renglon,
      largo: nombre.length > LARGO_MAX_TEXTO,
    });
  }
  return { nombres };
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
