/* TEXTOS DE UNA PRENDA · clave elegida, reparto de renglones y dónde van
 * (Diego, 2026-11-23; ESPEC «Textos con clave», reglas R1-R6 y R9).
 *
 * Lógica pura: la pantalla elige la CLAVE del texto (tap 3, sin
 * preseleccionar), esta capa reparte los números del consecutivo entre las
 * posiciones de la prenda y el envío (NT y PV) arma UN pvpednombre por pieza
 * con un renglón de cobro por posición (cve_logotipo = clave, ruta = reparto).
 *
 * Procedencia:
 * - R1 · Sólo dos claves vivas: LG006A «1 BORDADO TEXTO» y LG007A «2 BORDADO
 *   TEXTO 1 Y TEXTO 2» (SQL vivo IV00101/IV00108, textos-R2-sql-vivo.md §1).
 * - R3 · Tope de 3 renglones POR PRENDA: regla de Diego; el ERP la impone por
 *   estructura (pvpednombre = nombre/depto/texto3, EditorPedido.cs:2180-2210).
 *   El ERP NO tiene tope de posiciones (restricciones-posiciones.ts:117-120).
 * - R4 · Ruta por orden, sin huecos: «12»+«3» (270 pedidos), «1»+«23» (137),
 *   «1»+«2»+«3» (86) (textos-R2 §rutas). «123» en un solo cargo: 0 filas.
 * - R5 · Texto sólo en pecho izquierdo/derecho: regla nueva de Diego; el ERP no
 *   la impone. El lado sale de la región o de la descripción.
 * DEPURAR: evals/datos/reglas-texto-reparto.ts. */
import { esPosicionDeTexto } from "@/lib/erp/textos-bordados";
import { precioTexto, type CodigoTextos } from "@/lib/texto-bordado";
import { renglonEfectivo, type RenglonDeTexto, type TextoBordado } from "@/lib/bordado";
import type { Lista } from "@/lib/precios";

/* ── R1 · Las claves ─────────────────────────────────────────────────────── */

export type ClaveDeTexto = "LG006A" | "LG007A";

export const CLAVES_DE_TEXTO: Readonly<
  Record<ClaveDeTexto, { renglones: 1 | 2; descripcionErp: string }>
> = {
  LG006A: { renglones: 1, descripcionErp: "1 BORDADO TEXTO" },
  LG007A: { renglones: 2, descripcionErp: "2 BORDADO TEXTO 1 Y TEXTO 2" },
};
/** En el orden en que se ofrecen (ninguna preseleccionada). */
export const ORDEN_CLAVES_DE_TEXTO: readonly ClaveDeTexto[] = ["LG006A", "LG007A"] as const;

/** R1 · NO hay tercera clave. «Texto 2 y 3» es LG007A con ruta «23», «texto 1 y
 *  3» es LG007A con ruta «13». SELECT vivo del 2026-11-23 (textos-R2-sql-vivo.md
 *  §1): ningún artículo «BORDADO TEXTO 2 Y 3», «TEXTO 3» ni «3 TEXTOS» en
 *  IV00101; los históricos (LG003B, LG015A, LG009B, LG008B, LG016A, LG018B) están
 *  sin uso. «123» en un solo cargo: 0 filas en pvpedkitlog → no se ofrece. */
export const NO_HAY_TERCERA_CLAVE_DE_TEXTO =
  "El ERP sólo tiene LG006A (1 renglón) y LG007A (2 renglones); «texto 2 y 3» es LG007A con ruta «23». No existe clave de tres textos.";

export const esClaveDeTexto = (x: unknown): x is ClaveDeTexto => x === "LG006A" || x === "LG007A";
export const renglonesDeClave = (c: ClaveDeTexto): 1 | 2 => CLAVES_DE_TEXTO[c].renglones;

/** Precio de la clave en la lista; `null` = esa lista no la cotiza (nunca 0). */
export const precioDeClaveDeTexto = (c: ClaveDeTexto, lista: Lista): number | null =>
  precioTexto(renglonesDeClave(c), lista);

export type OpcionDeClaveDeTexto = {
  clave: ClaveDeTexto;
  renglones: 1 | 2;
  descripcionErp: string;
  precio: number | null;
  /** «1 renglón · LG006A · $31.90»; sin precio: «… · sin precio en esta lista». */
  etiqueta: string;
};
export function opcionesDeClaveDeTexto(lista: Lista): OpcionDeClaveDeTexto[] {
  return ORDEN_CLAVES_DE_TEXTO.map((clave) => {
    const { renglones, descripcionErp } = CLAVES_DE_TEXTO[clave];
    const precio = precioDeClaveDeTexto(clave, lista);
    const etiqueta = `${renglones} ${renglones === 1 ? "renglón" : "renglones"} · ${clave} · ${
      precio == null ? "sin precio en esta lista" : `$${precio.toFixed(2)}`
    }`;
    return { clave, renglones, descripcionErp, precio, etiqueta };
  });
}

/* ── R5 / R6 · Dónde va el texto ─────────────────────────────────────────── */

const normal = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

export type LadoDelPecho = "izquierdo" | "derecho";
export type RelacionConLogo = "arriba" | "abajo" | "separacion05" | "ninguna";

/** Posición candidata: la del ERP vivo o la del catálogo local. `fila` es la
 *  fila/región del mapa («Pecho izquierdo», «Bolsa derecha»…) cuando se tiene. */
export type PosicionCandidataDeTexto = {
  clave: string;
  descripcion: string;
  fila?: string | null;
  filtroNt?: string | null;
};

export type PosicionDeTextoPermitida<T> = T & {
  lado: LadoDelPecho;
  relacionConLogo: RelacionConLogo;
  /** 0.5 cuando la descripción dice «0.5 CM»; si no, `null`. */
  separacionCm: number | null;
  /** 2 si es «TEXTO 1 Y TEXTO 2», si no 1. */
  textosDeLaPosicion: 1 | 2;
};

const NO_ES_PECHO = /MANGA|ESPALDA|CUELLO|PUNO|ATRAS|PIERNA|GORRA|CAPUCHA|PANTALON|HOMBRO|ESPALD/;
/** Familias del pecho (mapa-de-posiciones.ts FAMILIA_DE: bolsa, bajo la bolsa
 *  y parte baja viven en la fila del pecho). */
const FILA_DE_PECHO = /^(PECHO|BOLSA|BAJO LA BOLSA|PARTE BAJA|ARRIBA DE LA BOLSA)/;

/** El lado del pecho: de la fila si la hay; si no, de la descripción (el ERP
 *  no lo distingue en la región, sólo dice «LADO IZQUIERDO/DERECHO»). */
export function ladoDeLaPosicion(p: {
  descripcion: string;
  fila?: string | null;
}): LadoDelPecho | null {
  for (const t of [p.fila ?? "", p.descripcion]) {
    const n = normal(t);
    if (/IZQ/.test(n)) return "izquierdo";
    if (/DER/.test(n)) return "derecho";
  }
  return null;
}

/** ¿Es del pecho? Con fila manda la fila; sin ella, la descripción no debe
 *  nombrar otra zona y debe decir el lado. */
export function esDelPecho(p: { descripcion: string; fila?: string | null }): boolean {
  if (p.fila) return FILA_DE_PECHO.test(normal(p.fila)) && ladoDeLaPosicion(p) != null;
  const d = normal(p.descripcion);
  return !NO_ES_PECHO.test(d) && ladoDeLaPosicion(p) != null;
}

/** R6/R8 · Cómo se ancla el texto al logotipo del mismo pecho, leído de la
 *  descripción del ERP: «ARRIBA DEL LOGO» (080702, 08073U, 0806LF), «A 0.5 CM
 *  ABAJO DEL LOGOTIPO» (0803O6), «A 0.5CM DE SEPARACIÓN DEL LOGOTIPO» (080701,
 *  0807EJ). «TEXTO LADO IZQUIERDO ARRIBA» sin «LOGO» → ninguna (va en su punto). */
export function relacionConLogo(descripcion: string): {
  relacion: RelacionConLogo;
  separacionCm: number | null;
} {
  const d = normal(descripcion);
  const sep = /0[.,]5 ?CM/.test(d) ? 0.5 : null;
  if (/LOGO/.test(d)) {
    if (/ARRIBA DEL LOGO/.test(d)) return { relacion: "arriba", separacionCm: sep };
    if (/ABAJO DEL LOGO/.test(d)) return { relacion: "abajo", separacionCm: sep };
    if (sep != null && /SEPARACION/.test(d)) return { relacion: "separacion05", separacionCm: sep };
  }
  return { relacion: "ninguna", separacionCm: null };
}

const DE_DOS_TEXTOS = /TEXTO ?1 Y TEXTO ?2/;
export const textosQueDiceLaPosicion = (descripcion: string): 1 | 2 =>
  DE_DOS_TEXTOS.test(normal(descripcion)) ? 2 : 1;

/** Por qué el texto NO va en esa posición con esa clave; `null` = sí va. */
export function motivoTextoNoPermitido(
  p: PosicionCandidataDeTexto,
  clave: ClaveDeTexto | null,
): string | null {
  const d = normal(p.descripcion);
  if (p.filtroNt) return `«${p.descripcion.trim()}» no la acepta el NT (${p.filtroNt}).`;
  if (/NO USAR/.test(d)) return `«${p.descripcion.trim()}» dice NO USAR.`;
  if (!/TEXTO/.test(d)) return `«${p.descripcion.trim()}» no es posición de texto.`;
  if (!esDelPecho(p))
    return `El texto sólo va en el pecho izquierdo o el derecho; «${p.descripcion.trim()}» no es del pecho.`;
  if (clave == null) return null;
  const dos = textosQueDiceLaPosicion(p.descripcion) === 2;
  if (clave === "LG007A" && !dos)
    return `LG007A (2 renglones) va en una posición «TEXTO 1 Y TEXTO 2»; «${p.descripcion.trim()}» es de un texto.`;
  if (clave === "LG006A" && dos)
    return `«${p.descripcion.trim()}» es de dos textos: con 1 renglón elige una posición de un texto.`;
  return null;
}

/** R5 · Las posiciones donde se ofrece el texto de esa clave (sin clave: todas
 *  las de texto del pecho), cada una con su lado y su relación con el logo. */
export function posicionesDeTextoPermitidas<T extends PosicionCandidataDeTexto>(
  posiciones: readonly T[],
  clave: ClaveDeTexto | null,
): PosicionDeTextoPermitida<T>[] {
  return posiciones
    .filter((p) => motivoTextoNoPermitido(p, clave) == null)
    .map((p) => {
      const { relacion, separacionCm } = relacionConLogo(p.descripcion);
      return {
        ...p,
        lado: ladoDeLaPosicion(p)!,
        relacionConLogo: relacion,
        separacionCm,
        textosDeLaPosicion: textosQueDiceLaPosicion(p.descripcion),
      };
    });
}

/* ── R3 / R4 · El reparto de renglones en la prenda ──────────────────────── */

export const MAX_RENGLONES_POR_PRENDA = 3;

export type TextoEnLaPrenda = { posicion: string; clave: ClaveDeTexto | null };
export type AsignacionDeTexto = {
  posicion: string;
  clave: ClaveDeTexto;
  /** «1», «12», «3», «23»…: los textos del consecutivo que imprime. */
  ruta: CodigoTextos;
  /** Los números de renglón del consecutivo (1-based): [1, 2], [3]… */
  renglones: number[];
};
export type RepartoDeTextos = {
  asignaciones: AsignacionDeTexto[];
  usados: number;
  libres: number;
  errores: string[];
  avisos: string[];
};

const comoRenglones = (n: number) => `${n} ${n === 1 ? "renglón" : "renglones"}`;

/** R4: en el orden de la prenda, la 1.ª posición con texto toma «1»/«12», la
 *  siguiente continúa («2»/«3»/«23»), sin huecos ni repetidos. R3: tope de 3;
 *  la que no cabe NO se asigna y su error lo dice en español. */
export function repartoDeTextos(prenda: readonly TextoEnLaPrenda[]): RepartoDeTextos {
  const asignaciones: AsignacionDeTexto[] = [];
  const errores: string[] = [];
  const avisos: string[] = [];
  const vistas = new Set<string>();
  let usados = 0;
  for (const t of prenda) {
    if (vistas.has(t.posicion)) {
      errores.push(`La posición ${t.posicion} ya lleva texto: una posición, un texto.`);
      continue;
    }
    vistas.add(t.posicion);
    if (t.clave == null) {
      errores.push(`Elige primero la clave del texto en ${t.posicion} (1 o 2 renglones).`);
      continue;
    }
    const n = renglonesDeClave(t.clave);
    const libres = MAX_RENGLONES_POR_PRENDA - usados;
    if (n > libres) {
      errores.push(
        libres === 0
          ? `Ya van ${usados} de ${MAX_RENGLONES_POR_PRENDA} renglones: no cabe otro texto en esta prenda.`
          : `Ya van ${usados} de ${MAX_RENGLONES_POR_PRENDA} renglones: sólo cabe ${comoRenglones(libres)} más.`,
      );
      continue;
    }
    const renglones = Array.from({ length: n }, (_, i) => usados + i + 1);
    asignaciones.push({
      posicion: t.posicion,
      clave: t.clave,
      ruta: renglones.join("") as CodigoTextos,
      renglones,
    });
    usados += n;
  }
  if (usados === MAX_RENGLONES_POR_PRENDA)
    avisos.push(`La prenda ya lleva sus ${MAX_RENGLONES_POR_PRENDA} renglones de texto.`);
  else if (usados > 0)
    avisos.push(
      `Ya van ${usados} de ${MAX_RENGLONES_POR_PRENDA} renglones: cabe ${comoRenglones(MAX_RENGLONES_POR_PRENDA - usados)} más.`,
    );
  return { asignaciones, usados, libres: MAX_RENGLONES_POR_PRENDA - usados, errores, avisos };
}

/** Las claves que todavía caben en la prenda (para deshabilitar LG007A cuando
 *  sólo queda 1 renglón). `excepto`: la posición que se está editando no cuenta. */
export function clavesQueCaben(
  prenda: readonly TextoEnLaPrenda[],
  excepto?: string,
): ClaveDeTexto[] {
  const { libres } = repartoDeTextos(prenda.filter((t) => t.posicion !== excepto));
  return ORDEN_CLAVES_DE_TEXTO.filter((c) => renglonesDeClave(c) <= libres);
}

/* ── R9 · Del renglón de talla al envío ──────────────────────────────────── */

type BordadoConTexto = { posicion: string; modo: string; texto: TextoBordado };
/* Acepta también el texto de la solicitud (zod, arreglos mutables). */

/** La clave de un texto: la elegida; si es un pedido de antes (sin clave), la
 *  que dicta la posición o sus renglones (2+ → LG007A), como cobraba hoy. */
export function claveDelTexto(t: TextoBordado, posicionDeDosTextos = false): ClaveDeTexto {
  if (t.clave) return t.clave;
  const llenos = t.texto.split(/\r?\n/).filter((r) => r.trim() !== "").length;
  return llenos >= 2 || posicionDeDosTextos ? "LG007A" : "LG006A";
}

export type TextosDeLaPrenda<B extends BordadoConTexto = BordadoConTexto> =
  /** Un solo texto sin clave elegida: el pedido de siempre (misma ruta, mismo
   *  consecutivo, mismo cobro que antes del 2026-11-23). */
  | { modo: "legado"; bordado: B }
  | {
      modo: "reparto";
      reparto: RepartoDeTextos;
      /** El ÚNICO texto del consecutivo de cada pieza (renglones 1-3). */
      texto: B["texto"];
      rutaDe: (posicion: string) => AsignacionDeTexto | null;
    }
  | { modo: "ninguno" };

/** Junta los textos de un renglón de talla (una prenda) en un solo consecutivo.
 *  `dosTextos(posicion)`: si esa posición es «TEXTO 1 Y TEXTO 2» (para la
 *  clave de los pedidos sin clave). */
export function textosDeLaPrenda<B extends BordadoConTexto>(
  bordados: readonly B[],
  dosTextos: (posicion: string) => boolean = () => false,
): TextosDeLaPrenda<B> {
  const conTexto = bordados.filter((b) => b.modo === "texto" && b.texto.texto.trim() !== "");
  if (conTexto.length === 0) return { modo: "ninguno" };
  if (conTexto.length === 1 && !conTexto[0]!.texto.clave)
    return { modo: "legado", bordado: conTexto[0]! };
  const reparto = repartoDeTextos(
    conTexto.map((b) => ({
      posicion: b.posicion,
      clave: claveDelTexto(b.texto, dosTextos(b.posicion)),
    })),
  );
  const lineas = ["", "", ""];
  const estilos: (RenglonDeTexto | null)[] = [null, null, null];
  const piezas = conTexto.find((b) => (b.texto.nombresPorPieza?.length ?? 0) > 0)?.texto
    .nombresPorPieza;
  const porPieza = piezas?.map((n) => ({ ...n, textos: ["", "", ""] }));
  for (const a of reparto.asignaciones) {
    const b = conTexto.find((x) => x.posicion === a.posicion)!;
    const propias = b.texto.texto.split(/\r?\n/).map((r) => r.trim());
    const sobran = propias.slice(a.renglones.length).filter((r) => r !== "");
    if (sobran.length > 0)
      reparto.errores.push(
        `La posición ${a.posicion} trae ${comoRenglones(a.renglones.length + sobran.length)} y su clave ${a.clave} cubre ${comoRenglones(a.renglones.length)}.`,
      );
    const escritos = propias.slice(0, a.renglones.length).filter((r) => r !== "").length;
    if (escritos < a.renglones.length && !(b.texto.nombresPorPieza?.length ?? 0))
      reparto.errores.push(
        `${a.clave} cobra ${comoRenglones(a.renglones.length)} y en ${a.posicion} sólo se escribió ${comoRenglones(escritos)}: escribe el que falta o elige LG006A.`,
      );
    let k = 0;
    a.renglones.forEach((num, i) => {
      const t = propias[i] ?? "";
      lineas[num - 1] = t;
      if (t !== "") estilos[num - 1] = renglonEfectivo(b.texto, k++);
      porPieza?.forEach((p, j) => {
        const suya = b.texto.nombresPorPieza?.[j]?.textos[i];
        p.textos[num - 1] = (suya ?? "").trim() || t;
      });
    });
  }
  const base = conTexto[0]!.texto;
  const ultimo = lineas.reduce((u, l, i) => (l !== "" ? i : u), -1);
  const texto = {
    ...base,
    texto: lineas.slice(0, ultimo + 1).join("\n"),
    hiloClave: estilos.find((e) => e)?.hiloClave ?? base.hiloClave,
    tipoLetra: estilos.find((e) => e)?.tipoLetra ?? base.tipoLetra,
    /* porRenglon se indexa por renglón CON texto (renglonEfectivo). */
    porRenglon: estilos.filter((e): e is RenglonDeTexto => e != null),
    ...(porPieza ? { nombresPorPieza: porPieza } : {}),
  } as B["texto"];
  delete (texto as { clave?: unknown }).clave;
  return {
    modo: "reparto",
    reparto,
    texto,
    rutaDe: (posicion) => reparto.asignaciones.find((a) => a.posicion === posicion) ?? null,
  };
}
