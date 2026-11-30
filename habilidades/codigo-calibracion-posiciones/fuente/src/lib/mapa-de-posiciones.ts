import regionesPorPrenda from "@/../datos-reales/derivados/regiones-por-prenda.json";
import { POSICIONES_PREVIA, type PosicionPrevia } from "@/lib/bordado";
import { POSICIONES_BORDADO } from "@/lib/datos-reales";
import { POSICIONES, clavePosicion, type PosicionDelCatalogo } from "@/lib/ajuste-logo";
import { posicionesDeLaPrenda, SUBLINEAS_QUE_NO_SE_BORDAN } from "@/lib/posiciones-de-la-prenda";
import { clasificar } from "@/lib/regiones-de-bordado";
import { esPosicionDeTexto } from "@/lib/erp/textos-bordados";

/* EL MAPA DE POSICIONES · una sola fuente de verdad para «dónde va».
 *
 * ── DOS NIVELES, LOS MISMOS DEL ERP ────────────────────────────────────────
 *
 * El ERP dibuja la prenda con REGIONES —los puntos tocables del dibujo,
 * `pvuRegionPrenda`; la polo tiene 12 al frente y 3 atrás— y dentro de cada
 * región guarda varias POSICIONES exactas, `pvuPosicionPrenda`, que apuntan a
 * su región por `Id_Region`. «Cuello izquierdo» es una región; dentro están
 * «BORDAR LOGO LADO IZQ EN EL PICO DEL CUELLO» (03-2U), «LOGOTIPO EN CUELLO
 * LADO IZQUIERO» (03-B3) y «BORDAR TEXTO EN EL CUELLO LADO IZQUIERDO» (07-MY).
 * Volcado real del 2026-10-02: `datos-reales/derivados/regiones-por-prenda.json`
 * y `matriz-posiciones.json` (`idRegion` de cada posición).
 *
 * Aquí cada FILA de la lista es una región (o varias del mismo lugar con otro
 * nombre según la prenda: «Arriba de la Bolsa Izquierdo», «Lado Izquierdo» y
 * «Pecho Lado Izquierdo» son el mismo pecho izquierdo en prendas distintas), y
 * `especificas` son sus posiciones exactas, de la más usada a la menos.
 *
 * ── CUÁNTO SE USA CADA UNA ─────────────────────────────────────────────────
 *
 * `usos` de `POSICIONES_BORDADO` (`catalogo-bordado/catalogo_posiciones.csv`,
 * columna `num_usos`, derivado por Diego del histórico de pedidos). Cubre 131
 * de las 142 posiciones de la polo; las que no tienen conteo van detrás,
 * ordenadas por cuántas tallas tienen tabuladas, y la pantalla no les inventa
 * un número.
 *
 * ── EL DEFECTO QUE ESTO CERRÓ (v39, H5/H6) ────────────────────────────────
 *
 * Las partes del catálogo se guardaban en el pedido pero ninguna pieza que
 * dibuja las sabía resolver —todas buscaban solo en `POSICIONES_PREVIA`—, así
 * que la prenda caía al pecho y el cuello «no se aplicaba». Toda clave que
 * pueda vivir en `renglon.elecciones` se resuelve AQUÍ.
 *
 * ── LAS COORDENADAS SON DE ENCUADRE, NO DE MEDIDA ──────────────────────────
 *
 * Los % dicen dónde se pinta el marcador sobre la foto 3:4 de catálogo
 * (medidos sobre la polo, `public/prendas/PLCSTPCJ6316C-*.webp`); los cm y el
 * precio salen de la medida real de la posición. No vienen del ERP: el dibujo
 * del ERP tiene sus propias coordenadas (`poscTop`/`poscLeft`) sobre otra
 * imagen, que no es la foto.
 */

export type VistaDeLaPrenda = "Frente" | "Espalda" | "Lateral derecho" | "Lateral izquierdo";

export type PosicionEspecifica = {
  /** Clave completa del ERP: línea + sublínea + clave (`08032U`). */
  clave: string;
  descripcion: string;
  /** `num_usos` del catálogo; `null` si esa posición no lo trae. */
  usos: number | null;
};

export type GrupoDePosiciones = {
  /** El nombre de la región como lo da el ERP («Arriba de la bolsa izquierdo»). */
  nombre: string;
  especificas: readonly PosicionEspecifica[];
};

export type PosicionDelMapa = PosicionPrevia & {
  vista: VistaDeLaPrenda;
  /** «pin»: una zona tan chica en la foto completa que se señala con una
   *  flecha flotante y se acerca la cámara. «punto»: el marcador normal. */
  marcador: "punto" | "pin";
  /** Al activarla, la prenda se acerca a esa zona (cuello). */
  acercar: boolean;
  /** Lo que se lee debajo del nombre en la lista: medida o cuántas hay. */
  nota: string;
  /** Sublínea que se prensa, no se borda (puño). */
  soloImpreso: boolean;
  /** Todas las claves que cuentan como esta fila encendida. */
  claves: readonly string[];
  /** Las posiciones exactas de la región, de la más usada a la menos. */
  especificas: readonly PosicionEspecifica[];
  /** «+posiciones» por sub-región (Diego, 2026-10-13): las regiones del ERP que
   *  viven en esta fila —la suya y las de su familia (`FAMILIA_DE`)—, cada una
   *  con sus posiciones. Sólo si hay más de una; si no, basta `especificas`. */
  grupos?: readonly GrupoDePosiciones[];
  /** De dónde sale el punto cuando se eligió una posición exacta distinta de
   *  la de la fila (`conLaEspecifica`). Sin él, el punto es el de la fila. */
  origenDelPunto?: "fila" | "region-del-erp" | "texto-del-erp";
};

type Fila = {
  nombre: string;
  vista: VistaDeLaPrenda;
  x: number;
  y: number;
  ancho: number;
  /** Dónde cae en la foto LATERAL, si se ve de lado. */
  lado?: { x: number; y: number; ancho: number };
  marcador?: "punto" | "pin";
  acercar?: boolean;
  /** Si está, el encuadre se mide de la medida máxima real de la posición
   *  (`maxCm × anchoPorCm`) y `ancho` queda solo para cuando no hay medida. */
  anchoPorCm?: number;
  /** Inclinación del bordado sobre la foto (grados, CSS `rotate`). */
  giro?: number;
};

/** % del ancho de la foto de frente por cada cm: el pecho mide 13 cm en 15 %. */
export const PCT_POR_CM_FRENTE = 15 / 13;
/** % del ALTO de la foto de frente por cada cm (la foto es 3:4). */
export const PCT_ALTO_POR_CM_FRENTE = PCT_POR_CM_FRENTE * (3 / 4);

/* EL CUELLO SUBE 1.5 CM (Diego, 2026-10-06: «le faltaría uno o dos cm a lo
 * mucho hacia arriba»; bloqueado en DEFINIDO-POR-DIEGO). Se aplica AQUÍ, a la
 * coordenada, y no en la pantalla: la evidencia del PDF (evidencia-preview.ts)
 * lee las mismas coordenadas y así no se separan. 1.5 cm = 1.3 % del alto. */
export const SUBIDA_DEL_CUELLO_CM = 1.5;
const subirCuello = (y: number) =>
  Math.round((y - SUBIDA_DEL_CUELLO_CM * PCT_ALTO_POR_CM_FRENTE) * 10) / 10;

/* LAS FILAS. El lado izquierdo DEL CLIENTE cae a la DERECHA de la foto de
 * frente (la misma convención de `encuadreDe` en `bordado.ts`).
 *
 * MANGA Y CUELLO SE MIDIERON SOBRE LA FOTO (reportado: la manga caía debajo
 * de la manga, en el costado; el cuello, en la parte interna y trasera junto a
 * la etiqueta). La manga de frente ocupa x 3–18 % / 82–97 % y de lado y 8–30 %.
 *
 * CALIBRACIÓN DEL CUELLO (2026-10-05; reportado otra vez: «no se borda
 * correctamente en la posición del cuello»). El x ≈ 37/63 %, y ≈ 11 % de antes
 * caía FUERA de la camisa: en el fondo blanco, sobre el hombro. Se volvió a
 * medir con rejilla al 1 % sobre la foto ya recortada a 3:4 (`object-cover`,
 * igual que la pantalla) en CAEJSMLB5502C, CACSMC0A2203C y CAEJSMCO0101C:
 *   · la HOJA EXTERIOR de cada lado del cuello baja del pie del cuello
 *     (x ≈ 39/61 %, y ≈ 11 %) a su PICO (x ≈ 43.5/56.5 %, y ≈ 23 %);
 *   · el logotipo va sobre la hoja, cerca del pico: centro en x 43.3/56.7 %,
 *     y 18.5 % (verificado componiendo un rectángulo del tamaño real sobre las fotos);
 *   · el eje de la hoja se inclina ≈ 16° respecto a la vertical (dx 95–100,
 *     dy 335–340 sobre la rejilla), hacia el centro del pecho. El logotipo
 *     sigue ese eje: −16° en la hoja de la izquierda de la foto (cuello
 *     DERECHO del cliente), +16° en la otra;
 *   · ESCALA REAL: el pico admite 3.5–4 cm (máximo de la posición en el ERP).
 *     En estas fotos el pecho mide 13 cm en 15 % del ancho → 1.15 % por cm, así
 *     que el encuadre del cuello es `maxCm × 1.15` (≈ 4–4.6 %), no un 7 % fijo
 *     que dibujaba el logo al doble de su tamaño real.
 * La prueba que lo fija: `evals/datos/reglas-cuello-en-la-foto.ts`. */
/* EL CUELLO POR CLASE DE PRENDA (2026-10-05; reportado: en el «POLO UNITAM»
 * la marca caía sobre la tapeta, entre los botones). Cada clase se fotografió
 * con su propio encuadre y su propio cuello: el pico de la camisa baja largo
 * hacia el centro, la hoja del polo es corta y abre hacia afuera. Un solo
 * porcentaje no sirve para las dos. Medido con rejilla al 1 % sobre la foto
 * recortada a 3:4 (`object-cover`, centrada, como la pantalla):
 *   · PL (polo) · PLCSTPCJ6316C: la hoja de la izquierda de la foto es un
 *     triángulo con pie del cuello en (35, 6.5 %) y (47.5, 11 %) y PICO en
 *     (38.5, 14 %); la tapeta empieza en x 43.5–56 %, y 12 %, con el primer
 *     botón en (50, 13 %). El logotipo va en la hoja, cerca del pico: centro
 *     (40.5, 11.5 %); su borde inferior sube del pico al pie (dx 72, dy −32 px
 *     sobre 800 × 1067) → −24° en la hoja de la izquierda de la foto (cuello
 *     DERECHO del cliente), +24° en la otra (espejo en 59.5 %).
 *   · CA (camisa) y BL (blusa, mismo cuello de pico largo): la fila de abajo
 *     (CALIBRACIÓN DEL CUELLO), x 43.3/56.7 %, y 18.5 %, ∓16°.
 *   · Lo demás (bata y chaqueta de cuello mao, filipina, jacket en V, sudadera,
 *     chamarra y overol) cae a la fila de la camisa: SIN calibrar todavía. La
 *     chamarra (CHISCAZI6510U) y el overol (OVMLRCA2711C) tienen hoja, pero la
 *     foto oscura no deja medir el pico al 1 %; queda declarado aquí.
 * `x` e `y` son los del cuello DERECHO del cliente (izquierda de la foto); el
 * izquierdo es el espejo (100 − x, mismo y, giro opuesto). */
const CUELLO_POR_CLASE: Record<string, { x: number; y: number; giro: number }> = {
  PL: { x: 40.5, y: subirCuello(11.5), giro: -24 },
};

/** El encuadre del pico del cuello para la clase del SKU (sus dos primeras
 *  letras), o `null` si la clase usa el de la camisa. */
export function cuelloDeLaClase(
  sku: string | undefined,
  nombre: string,
): { x: number; y: number; giro: number } | null {
  const c = sku ? CUELLO_POR_CLASE[sku.slice(0, 2).toUpperCase()] : undefined;
  if (!c) return null;
  if (nombre === "Cuello derecho") return c;
  if (nombre === "Cuello izquierdo")
    return { x: Math.round((100 - c.x) * 10) / 10, y: c.y, giro: -c.giro };
  return null;
}

/* «ESPALDA» ES UNA SOLA FILA (Diego, 2026-10-07): no hay fila «Cuello
 * espalda» ni «Espalda baja». Toda región de atrás (cuello, alta, baja,
 * inferior…) cae en «Espalda» y se elige desde su «+posiciones»
 * (`erp/posiciones-por-prenda.ts`); su clave guardada se sigue resolviendo a
 * la fila «Espalda» con la descripción exacta del ERP (`conLaEspecifica`). */
const FILAS: Record<string, Fila> = {
  "Pecho izquierdo": { nombre: "Pecho izquierdo", vista: "Frente", x: 67, y: 31, ancho: 15 },
  "Pecho derecho": { nombre: "Pecho derecho", vista: "Frente", x: 33, y: 31, ancho: 15 },
  "Frente centrado": { nombre: "Frente centrado", vista: "Frente", x: 50, y: 34, ancho: 22 },
  Espalda: { nombre: "Espalda", vista: "Espalda", x: 50, y: 24, ancho: 26 },
  "Manga derecha": {
    nombre: "Manga derecha",
    vista: "Lateral derecho",
    x: 10,
    y: 26,
    ancho: 9,
    lado: { x: 52, y: 18, ancho: 14 },
  },
  "Manga izquierda": {
    nombre: "Manga izquierda",
    vista: "Lateral izquierdo",
    x: 90,
    y: 26,
    ancho: 9,
    lado: { x: 52, y: 18, ancho: 14 },
  },
  "Cuello izquierdo": {
    nombre: "Cuello izquierdo",
    vista: "Frente",
    x: 56.7,
    y: subirCuello(18.5),
    ancho: 4.6,
    anchoPorCm: PCT_POR_CM_FRENTE,
    giro: 16,
    marcador: "pin",
    acercar: true,
  },
  "Cuello derecho": {
    nombre: "Cuello derecho",
    vista: "Frente",
    x: 43.3,
    y: subirCuello(18.5),
    ancho: 4.6,
    anchoPorCm: PCT_POR_CM_FRENTE,
    giro: -16,
    marcador: "pin",
    acercar: true,
  },
  "Bolsa izquierda": { nombre: "Bolsa izquierda", vista: "Frente", x: 63, y: 38, ancho: 12 },
  "Bolsa derecha": { nombre: "Bolsa derecha", vista: "Frente", x: 37, y: 38, ancho: 12 },
  "Bajo la bolsa izquierda": {
    nombre: "Bajo la bolsa izquierda",
    vista: "Frente",
    x: 63,
    y: 48,
    ancho: 12,
  },
  "Parte baja izquierda": {
    nombre: "Parte baja izquierda",
    vista: "Frente",
    x: 66,
    y: 84,
    ancho: 14,
  },
  "Parte baja derecha": { nombre: "Parte baja derecha", vista: "Frente", x: 34, y: 84, ancho: 14 },
  "Costado izquierdo": {
    nombre: "Costado izquierdo",
    vista: "Lateral izquierdo",
    x: 80,
    y: 40,
    ancho: 6,
    lado: { x: 50, y: 45, ancho: 10 },
  },
  "Costado derecho": {
    nombre: "Costado derecho",
    vista: "Lateral derecho",
    x: 20,
    y: 40,
    ancho: 6,
    lado: { x: 50, y: 45, ancho: 10 },
  },
  "Puño izquierdo": {
    nombre: "Puño izquierdo",
    vista: "Lateral izquierdo",
    x: 92,
    y: 40,
    ancho: 8,
    lado: { x: 52, y: 28, ancho: 12 },
  },
  "Puño derecho": {
    nombre: "Puño derecho",
    vista: "Lateral derecho",
    x: 8,
    y: 40,
    ancho: 8,
    lado: { x: 52, y: 28, ancho: 12 },
  },
};

/** El orden de la lista: las de todos los días primero. */
const ORDEN = Object.keys(FILAS);

/** LAS FAMILIAS DE «+POSICIONES» (Diego, 2026-10-13): «si selecciono manga, que
 *  salgan las de puño; si selecciono pecho derecho, todas sus sub-posiciones».
 *  Igual que «Espalda» (2026-10-07), cada región del ERP de un mismo lado del
 *  frente o de la misma manga vive en el «+posiciones» de su fila, agrupada
 *  por región; ya no es una fila aparte. Miembro → fila. */
export const FAMILIA_DE: Readonly<Record<string, string>> = {
  "Bolsa izquierda": "Pecho izquierdo",
  "Bajo la bolsa izquierda": "Pecho izquierdo",
  "Parte baja izquierda": "Pecho izquierdo",
  "Bolsa derecha": "Pecho derecho",
  "Parte baja derecha": "Pecho derecho",
  "Puño izquierdo": "Manga izquierda",
  "Puño derecho": "Manga derecha",
};
/** La fila donde vive una región ya clasificada (`filaDeRegion`). */
export const filaDeLaFamilia = (nombre: string): string => FAMILIA_DE[nombre] ?? nombre;
/** Orden de los grupos dentro de la fila: la región propia, luego su familia. */
export const ordenEnLaFamilia = (fila: string, miembro: string): number => {
  if (miembro === fila) return 0;
  const i = Object.keys(FAMILIA_DE).indexOf(miembro);
  return i < 0 ? 99 : i + 1;
};

/** Las que se piden todos los días: siempre a la vista. Las demás, detrás de
 *  «Más partes de esta prenda». EN ESTE ORDEN DE IMPORTANCIA (Diego,
 *  2026-10-21: «espalda, pecho derecho, mangas, cuellos, puños, etc.»); los
 *  puños viven dentro de su manga (`FAMILIA_DE`). El pecho izquierdo, que
 *  Diego no nombró, va junto a su par. */
export const FILAS_PRINCIPALES: readonly string[] = [
  "Espalda",
  "Pecho derecho",
  "Pecho izquierdo",
  "Manga derecha",
  "Manga izquierda",
  "Cuello derecho",
  "Cuello izquierdo",
  "Frente centrado",
];
/** Lugar de la fila en la lista: las principales en su orden, luego las demás. */
export const lugarDeLaFila = (nombre: string): number => {
  const i = FILAS_PRINCIPALES.indexOf(nombre);
  return i < 0 ? FILAS_PRINCIPALES.length : i;
};

/** Cuántas sub-posiciones enseña el «Más posiciones» DE CADA FILA antes de
 *  «Más subposiciones». Diego, 2026-10-26 (reemplaza las 2 del 23-oct): «solo
 *  quiero ver la subposición más popular o más usada… para esa prenda, en esa
 *  talla, de ese modelo y ese tipo de tela» → UNA; «Más subposiciones» sigue
 *  plegado con todas, en orden de popularidad.
 *  Para cambiar un número, se cambia aquí. */
export const TOPE_MAS_POSICIONES_DE: Readonly<Record<string, number>> = {};
/** El de cualquier fila. */
export const TOPE_MAS_POSICIONES = 1;
export const topeDeLaFila = (fila: string): number =>
  TOPE_MAS_POSICIONES_DE[fila] ?? TOPE_MAS_POSICIONES;

/** «MÁS POSICIONES» DENTRO DE CADA PRINCIPAL (Diego, 2026-10-21, corrige el
 *  botón único con el top-3 de toda la prenda; como el clic derecho del punto
 *  de venta): de las sub-posiciones de UNA fila, las `tope` más usadas y,
 *  aparte, todas las demás de esa misma fila. El ranking es el uso de los
 *  últimos 6 meses (`recientes`); si ninguna de la fila lo tiene cae a
 *  `num_usos` del catálogo y `fuente` lo dice. Nunca se inventa un orden: sin
 *  ninguno de los dos, se queda el del catálogo tal cual (orden estable). */
export function masPosicionesDeLaFila<T extends { clave: string; usos?: number | null }>(
  subs: readonly T[],
  recientes: (clave: string) => number | null,
  tope: number,
): { top: T[]; resto: T[]; todas: T[]; fuente: "seis-meses" | "catalogo" } {
  const vistas = new Set<string>();
  const todas = subs.filter((x) => !vistas.has(x.clave) && vistas.add(x.clave));
  const conReciente = todas.map((x) => recientes(x.clave));
  const fuente = conReciente.some((u) => u != null) ? "seis-meses" : "catalogo";
  const puntos = (i: number) =>
    fuente === "seis-meses" ? (conReciente[i] ?? 0) : (todas[i]?.usos ?? -1);
  const orden = todas
    .map((x, i) => ({ x, i }))
    .sort((a, b) => puntos(b.i) - puntos(a.i) || (b.x.usos ?? -1) - (a.x.usos ?? -1) || a.i - b.i);
  const top = orden.slice(0, tope).map(({ x }) => x);
  const enElTop = new Set(top.map((x) => x.clave));
  return {
    top,
    resto: todas.filter((x) => !enElTop.has(x.clave)),
    /* Todas, en orden de popularidad (el «Más subposiciones» del 23-oct). */
    todas: orden.map(({ x }) => x),
    fuente,
  };
}

/** Las cinco de siempre (`POSICIONES_PREVIA`) y la fila a la que pertenecen. */
const FILA_CLASICA: Record<string, string> = {
  "Pecho izquierdo": "Pecho izquierdo",
  "Pecho derecho": "Pecho derecho",
  "Frente centrado": "Frente centrado",
  Espalda: "Espalda",
  Manga: "Manga derecha",
};

/* ── LAS REGIONES DEL ERP, POR SU ID ─────────────────────────────────────── */

type RegionJson = { idRegion: number; nombreRegion: string };
const NOMBRE_DE_REGION = new Map<number, { nombre: string; atras: boolean }>();
for (const p of (regionesPorPrenda as { prendas: Record<string, RegionJson[] | unknown>[] })
  .prendas) {
  for (const lado of ["frente", "espalda", "lateral"] as const) {
    for (const r of (p[lado] as RegionJson[] | undefined) ?? []) {
      NOMBRE_DE_REGION.set(r.idRegion, { nombre: r.nombreRegion, atras: lado === "espalda" });
    }
  }
}

/* El volcado trae los nombres como los escribió quien los capturó: «Izquiero»,
 * «Puño» con el acento roto. Se comparan sin acentos y por raíz. */
const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
const esIzq = (t: string) => /IZQ/.test(t);
const esDer = (t: string) => /DER/.test(t);

/** A qué fila pertenece una región del ERP. `null` si no se sabe dibujar. */
function filaDeRegion(nombre: string, atras: boolean): string | null {
  const t = normal(nombre);
  /* El puño de la camisa se llama «Puño Izquierdo», sin «Manga» (región 80/81):
   * antes no caía en ninguna fila y sus posiciones no se ofrecían (2026-10-13). */
  if (/PU.?O/.test(t)) return esIzq(t) ? "Puño izquierdo" : "Puño derecho";
  if (/MANGA/.test(t)) return esIzq(t) ? "Manga izquierda" : "Manga derecha";
  if (/CUELLO/.test(t)) {
    if (atras || /ESPALDA|ATR/.test(t)) return "Espalda";
    return esIzq(t) ? "Cuello izquierdo" : esDer(t) ? "Cuello derecho" : "Espalda";
  }
  /* «Bajo de la Bata» sin «espalda» y fuera de la vista de atrás es del
   * frente: no se manda a la espalda (2026-10-07). Lo de atrás —alta, baja,
   * inferior— es todo «Espalda» (una sola fila, 2026-10-07). */
  if (atras || /ESPALDA/.test(t) || t.trim() === "BATA") return "Espalda";
  if (/INFERIOR|BATA LADO/.test(t)) return esIzq(t) ? "Parte baja izquierda" : "Parte baja derecha";
  if (/BAJO (DE )?LA BOLSA/.test(t)) return esIzq(t) ? "Bajo la bolsa izquierda" : null;
  if (/ARRIBA DE LA BOLSA|^LADO |PECHO LADO/.test(t))
    return esIzq(t) ? "Pecho izquierdo" : esDer(t) ? "Pecho derecho" : null;
  if (/BOLSA/.test(t)) return esIzq(t) ? "Bolsa izquierda" : esDer(t) ? "Bolsa derecha" : null;
  if (/PECHO/.test(t)) return "Frente centrado";
  return null;
}

/** Sin región en el ERP (o una que no se sabe dibujar): se deduce del texto,
 *  con la misma lectura de `regiones-de-bordado.ts`. */
function filaDelTexto(p: PosicionDelCatalogo): string | null {
  const { region } = clasificar(p.descripcion, p.especificacion ?? "");
  const t = normal(p.descripcion);
  const i = t.search(/\bIZQ/);
  const d = t.search(/\bDER/);
  const izq = i >= 0 && (d < 0 || i < d);
  switch (region) {
    case "pecho":
      return /CENTR/.test(t) ? "Frente centrado" : izq ? "Pecho izquierdo" : "Pecho derecho";
    case "espalda":
      return "Espalda";
    case "manga":
      return izq ? "Manga izquierda" : "Manga derecha";
    case "cuello":
      return izq ? "Cuello izquierdo" : d >= 0 ? "Cuello derecho" : "Espalda";
    case "bajo-frente":
      return izq ? "Parte baja izquierda" : "Parte baja derecha";
    case "costado":
      return izq ? "Costado izquierdo" : "Costado derecho";
    case "puno":
      return izq ? "Puño izquierdo" : "Puño derecho";
    default:
      return null;
  }
}

function filaDe(p: PosicionDelCatalogo): string | null {
  const r = p.idRegion != null ? NOMBRE_DE_REGION.get(p.idRegion) : undefined;
  return (r ? filaDeRegion(r.nombre, r.atras) : null) ?? filaDelTexto(p);
}

/* ── CUÁNTO SE USA ───────────────────────────────────────────────────────── */

const USOS = new Map<string, number>(
  POSICIONES_BORDADO.filter((p) => typeof p.usos === "number").map((p) => [
    `${p.sublinea}${p.clave}`,
    p.usos as number,
  ]),
);
const usosDe = (p: PosicionDelCatalogo): number | null =>
  USOS.get(`${p.sublinea}${p.clave}`) ?? null;
const masUsadaPrimero = (a: PosicionDelCatalogo, b: PosicionDelCatalogo) =>
  (usosDe(b) ?? -1) - (usosDe(a) ?? -1) ||
  Object.keys(b.medidas).length - Object.keys(a.medidas).length;

const medidaMaxima = (p: PosicionDelCatalogo): number | null => {
  const primera = Object.values(p.medidas)[0];
  return primera ? (primera.diametro ?? primera.ancho ?? null) : null;
};
const seBorda = (p: PosicionDelCatalogo) =>
  !(SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(p.sublinea);
/* ── «TEXTO» SEPARA LOS PUNTOS DEL LOGOTIPO DE LOS DEL TEXTO (Diego, 2026-10-08) ──
 *
 * REGLA DEL ERP, `Unitam.UI/SolicitudLogotipos/UscImagenPrendaPosicion.cs:297-310`
 * (`ConfigurarImagenPrendaPedido`, el clic derecho del pedido):
 *   if (logo.id_personalizado > 0)
 *       listItems = r.Items.FindAll(x => x.Descripcion.ToUpper().Contains("TEXTO"));
 *   else  … if (!p.Descripcion.ToUpper().Contains("TEXTO")) listItems.Add(p);
 * Para un LOGOTIPO se quitan las posiciones cuya DESCRIPCIÓN (pvcatloxlin.descr,
 * no la especificación `obs`) dice «TEXTO»; para el bordado PERSONALIZADO
 * (nombres/textos) es al revés: sólo ésas. Y si a una región no le queda
 * ninguna, el punto no se dibuja (`:355`). El «logotipo personalizado» del ERP
 * (`id_personalizado > 0`) ES nuestro modo «texto» (textos/nombres bordados):
 * CONFIRMADO por Diego el 2026-10-08. La sublínea no basta: 03-A5 «BORDAR
 * TEXTO 1 LADO IZQUIERDO» es sublínea de logotipo y el ERP la quita igual.
 * El filtro de medida de `:312-321` (`ValidaMedidaPosicionTalla`) vive en
 * `src/lib/erp/medida-de-la-posicion.ts` (Diego, 2026-10-08).
 * DEPURAR: `evals/datos/reglas-posiciones-del-erp.ts` (casos «TEXTO»). */

/** ¿La descripción del ERP es de una posición de TEXTO? (`:299`, `:305`)
 *  Una sola regla en todo el repo: vive en `erp/textos-bordados.ts`. */
export { esPosicionDeTexto };

/** FILTRO DEL NT (plan de calibración v2 §3.3): una posición con `filtroNt`
 *  (Estatus vivo ≠ 1, sin pvcatloxlin, «NO USAR», «.») no se dibuja ni se
 *  ofrece; el motivo viaja en la matriz (`scripts/compactar-matriz.mjs`). */
export const pasaFiltroDelNt = (p: { filtroNt?: string | null }): boolean => !p.filtroNt;

/** PRENDA SIN BOLSA: el ERP no tiene atributo «tiene bolsa»; la única señal es
 *  ITEMDESC con «S/BOL» o «SIN BOLSA» (plan v2 §3.3). Entonces se ocultan SÓLO
 *  las claves que van SOBRE la bolsa; las que la usan de referencia de altura
 *  («arriba de la bolsa», «a 2 cm de la bolsa») se conservan. */
export const esPrendaSinBolsa = (itemDesc: string | null | undefined): boolean =>
  /S\/ ?BOL|SIN BOLSA/.test(normal(itemDesc ?? ""));
export const vaSobreLaBolsa = (descripcion: string): boolean =>
  /EN LA BOLSA|SELLAND|BASTILLA (DE LA )?BOLSA/.test(normal(descripcion).replace(/\s+/g, " "));

/** Las posiciones exactas que el ERP ofrece para ESTE tipo de bordado: el
 *  logotipo, sin las de «TEXTO»; el texto, sólo ésas. Puro. */
export function delTipoDeBordado<T extends { descripcion: string }>(
  lista: readonly T[],
  modo?: "imagen" | "texto" | null,
): T[] {
  return modo === "texto"
    ? lista.filter((x) => esPosicionDeTexto(x.descripcion))
    : lista.filter((x) => !esPosicionDeTexto(x.descripcion));
}

/** Sublíneas de logotipo bordado (01, 03); 06 y 07 son de texto. */
const DE_LOGOTIPO = ["01", "03"];
/** Con qué posición se enciende una fila sin clave de siempre: una de
 *  LOGOTIPO bordado si la hay —la más usada de la manga izquierda es «texto 1
 *  y texto 2», y encenderla para un logotipo sería falso—; si no, cualquiera
 *  que se borde; si no, la que haya. */
function preferidas(lista: readonly PosicionDelCatalogo[]): readonly PosicionDelCatalogo[] {
  /* Un logotipo nunca se enciende en una posición de «TEXTO» (`:305`): sólo
   * si la región no tiene otra (entonces la fila es de texto). */
  const sinTexto = lista.filter((p) => !esPosicionDeTexto(p.descripcion));
  const base = sinTexto.length ? sinTexto : lista;
  const logo = base.filter((p) => DE_LOGOTIPO.includes(p.sublinea));
  if (logo.length) return logo;
  const bordables = base.filter(seBorda);
  return bordables.length ? bordables : base;
}

/** Una descripción del ERP en palabras de mostrador: sin el doble espacio
 *  del volcado y en minúsculas con mayúscula inicial. */
function legible(d: string): string {
  const t = d.replace(/\s+/g, " ").trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* ── ARMAR LA FILA ───────────────────────────────────────────────────────── */

function armar(
  nombre: string,
  base: { clave: string; descripcion: string; maxCm: number | null },
  lista: readonly PosicionDelCatalogo[],
  clasica?: PosicionPrevia,
  sku?: string,
): PosicionDelMapa {
  const cuello = cuelloDeLaClase(sku, nombre);
  const f = cuello ? { ...FILAS[nombre]!, ...cuello } : FILAS[nombre]!;
  const bordables = lista.filter(seBorda);
  const especificas = [...bordables].sort(masUsadaPrimero).map((p) => ({
    clave: clavePosicion(p),
    descripcion: legible(p.descripcion),
    usos: usosDe(p),
  }));
  const maxCm = base.maxCm;
  return {
    clave: base.clave,
    nombre: f.nombre,
    descripcion: base.descripcion,
    /* Las cinco de siempre conservan su encuadre de `bordado.ts`, salvo la
     * manga, que se medía mal (caía en el costado). */
    xPct: clasica && nombre !== "Manga derecha" ? clasica.xPct : f.x,
    yPct: clasica && nombre !== "Manga derecha" ? clasica.yPct : f.y,
    anchoMaxPct:
      clasica && nombre !== "Manga derecha"
        ? clasica.anchoMaxPct
        : f.anchoPorCm && maxCm != null && maxCm > 0
          ? Math.round(maxCm * f.anchoPorCm * 100) / 100
          : f.ancho,
    maxCm,
    ...(f.giro ? { giroGrados: f.giro } : {}),
    ...(f.lado ? { enLateral: { xPct: f.lado.x, yPct: f.lado.y, anchoMaxPct: f.lado.ancho } } : {}),
    vista: f.vista,
    marcador: f.marcador ?? "punto",
    acercar: f.acercar ?? false,
    /* Cuántas posiciones exactas hay lo dice «+posiciones»; aquí, la medida. */
    nota: maxCm != null ? `hasta ${maxCm} cm` : "",
    soloImpreso: lista.length > 0 && bordables.length === 0,
    claves: [base.clave, ...lista.map(clavePosicion)],
    especificas,
  };
}

/* ── PARA ARMAR LAS FILAS DESDE EL BRIDGE DEL ERP (v42) ────────────────────
 * `src/lib/erp/posiciones-del-erp.ts` arma las mismas filas con las regiones y
 * posiciones que contesta el ERP en vivo. Reusa de aquí la lectura del nombre
 * de región, el orden, los usos y el ENCUADRE (las coordenadas calibradas de
 * la foto): el top/left del ERP es de otra imagen y nunca pinta la foto. */

/** El orden de la lista (y de dibujo) de las filas. */
export const ORDEN_DE_FILAS: readonly string[] = ORDEN;

/** A qué fila del mapa pertenece una región del ERP por su NOMBRE. */
export const filaDeRegionDelErp = (nombre: string, atras: boolean): string | null =>
  filaDeRegion(nombre, atras);

/** `num_usos` por sublínea + clave corta (`03P5`); `null` si no lo trae. */
export const usosDeClave = (sublineaYClave: string): number | null =>
  USOS.get(sublineaYClave) ?? null;

/** ¿La fila es de las cinco de siempre (`POSICIONES_PREVIA`)? Van siempre. */
export const esFilaClasica = (nombre: string): boolean =>
  Object.values(FILA_CLASICA).includes(nombre);

/** Una fila del mapa con sus posiciones exactas ya resueltas por fuera. Las
 *  cinco de siempre conservan su clave y su medida de siempre. `null` si el
 *  nombre no es una fila que se sepa dibujar. */
export function armarFilaConEspecificas(
  nombre: string,
  base: { clave: string; descripcion: string; maxCm: number | null },
  especificas: readonly PosicionEspecifica[],
  claves: readonly string[],
  soloImpreso: boolean,
  sku?: string,
  grupos?: readonly GrupoDePosiciones[],
): PosicionDelMapa | null {
  if (!FILAS[nombre]) return null;
  /* Sólo posiciones del ERP (Diego, 2026-10-08): la clave de la fila es la
   * posición real que trajo el ERP (`base`); de la clásica sólo se toma el
   * encuadre sobre la foto. Sin posición real no hay fila. */
  if (!base.clave) return null;
  const clasica = POSICIONES_PREVIA.find((c) => FILA_CLASICA[c.nombre] === nombre);
  const f = armar(nombre, base, [], clasica, sku);
  return {
    ...f,
    especificas,
    claves: [f.clave, ...claves.filter((k) => k !== f.clave)],
    soloImpreso,
    ...(grupos && grupos.length > 1 ? { grupos } : {}),
  };
}

const cache = new Map<string, PosicionDelMapa[]>();

/** Las sublíneas de la técnica: Impreso DTF = 05, Vinil = 09, bordado =
 *  todas las demás (`UscPosicionesEdit.cs:583-591`). `null` = sin filtro. */
export function sublineasDeLaTecnica(
  tecnica: string | null | undefined,
): ((sublinea: string) => boolean) | null {
  if (!tecnica) return null;
  const t = tecnica.toLowerCase();
  if (/impres|dtf/.test(t)) return (s) => s === "05";
  if (/vinil/.test(t)) return (s) => s === "09";
  return (s) => !(SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(s);
}

/** Las filas que se ofrecen para ESTA prenda (y, si se da, ESTA técnica), en
 *  el orden de la lista.
 *
 *  SÓLO POSICIONES DEL ERP (Diego, 2026-10-08: «que el estudio sólo ofrezca
 *  las posiciones del ERP»). Hasta hoy las cinco de siempre iban aunque la
 *  prenda no las tuviera, con la clave corta de `POSICIONES_PREVIA` («98»,
 *  «NX», «EX», «U4»…), que no siempre existe en el ERP para esa prenda y
 *  técnica, y el armado al NT la sustituía por otra. Ahora cada fila —también
 *  las cinco de siempre— sale sólo si la prenda tiene posiciones reales en esa
 *  región, y se enciende con la posición REAL más usada: lo que se ve es lo
 *  que viaja al NT. De la clásica sólo queda el encuadre sobre la foto. Sin
 *  catálogo, la lista viene vacía y la pantalla lo dice
 *  (`posicionesDeLaPrenda(...).aviso`). */
export function posicionesDelMapa(sku: string, tecnica?: string | null): PosicionDelMapa[] {
  const llave = `${sku}|${tecnica ?? ""}`;
  const ya = cache.get(llave);
  if (ya) return ya;
  const deLaTecnica = sublineasDeLaTecnica(tecnica);
  const porFila = new Map<string, PosicionDelCatalogo[]>();
  /** Fila → miembro de la familia → sus posiciones (para los grupos). */
  const porMiembro = new Map<string, Map<string, PosicionDelCatalogo[]>>();
  const prenda = posicionesDeLaPrenda(sku);
  const sinBolsa = esPrendaSinBolsa(prenda.descripcion);
  for (const p of prenda.posiciones) {
    if (deLaTecnica && !deLaTecnica(p.sublinea)) continue;
    if (!pasaFiltroDelNt(p)) continue;
    if (sinBolsa && vaSobreLaBolsa(p.descripcion)) continue;
    const miembro = filaDe(p);
    if (!miembro) continue;
    const f = filaDeLaFamilia(miembro);
    porFila.set(f, [...(porFila.get(f) ?? []), p]);
    const m = porMiembro.get(f) ?? new Map<string, PosicionDelCatalogo[]>();
    m.set(miembro, [...(m.get(miembro) ?? []), p]);
    porMiembro.set(f, m);
  }
  const filas: PosicionDelMapa[] = [];
  for (const nombre of ORDEN) {
    const lista = porFila.get(nombre) ?? [];
    if (lista.length === 0) continue;
    const clasica = POSICIONES_PREVIA.find((c) => FILA_CLASICA[c.nombre] === nombre);
    /* La fila se enciende con la más usada (de logotipo bordado, si hay) de
     * SU región; la familia sólo si la fila no trae región propia. */
    const miembros = porMiembro.get(nombre) ?? new Map<string, PosicionDelCatalogo[]>();
    const propia = miembros.get(nombre) ?? [];
    const rep = [...preferidas(propia.length ? propia : lista)].sort(masUsadaPrimero)[0]!;
    const fila = armar(
      nombre,
      { clave: clavePosicion(rep), descripcion: rep.descripcion, maxCm: medidaMaxima(rep) },
      lista,
      clasica,
      sku,
    );
    const grupos = [...miembros.entries()]
      .sort(([a], [b]) => ordenEnLaFamilia(nombre, a) - ordenEnLaFamilia(nombre, b))
      .map(([miembro, ps]) => ({
        nombre: miembro,
        especificas: [...ps.filter(seBorda)].sort(masUsadaPrimero).map((x) => ({
          clave: clavePosicion(x),
          descripcion: legible(x.descripcion),
          usos: usosDe(x),
        })),
      }))
      .filter((g) => g.especificas.length > 0);
    filas.push(grupos.length > 1 ? { ...fila, grupos } : fila);
  }
  cache.set(llave, filas);
  return filas;
}

/** HUECO DECLARADO · por qué una prenda llega al mapa SIN posiciones.
 *
 *  La única liga SKU → tipo de prenda del ERP es `pvuTiposPrendaDetalle`
 *  (`Spu_Tipos_Productos_Pedidos_Grd`); sin fila ahí el NT contesta «No se
 *  encuentra el tipo de producto.» (`UscImagenPrendaPosicion.cs:518`, `:633-637`)
 *  y no lista ninguna posición. Leído en el ERP vivo el 2026-11-18: los 17
 *  modelos del catálogo sin posiciones (BLCSMMCA2284D, 3 gorras GOCS…,
 *  6 hospitalarias JQCS…, 7 de calzado ZA…) no tienen esa fila; los demás
 *  tipos tienen todos posiciones (`conteo.tiposConPosiciones` =
 *  `conteo.tiposPrenda` en `erp-posiciones-por-prenda.json`). La matriz indexa
 *  por esos mismos SKU padre (`genericos`), así que «ningún genérico» ⇔ «sin
 *  tipo en el ERP». La app NO le asigna tipo por su cuenta (plan v2, decisión
 *  de los 10 modelos sin tipo): lo da de alta Bordados en el ERP. */
export const MOTIVO_SIN_TIPO_EN_EL_ERP =
  "El ERP no liga este modelo a ningún tipo de prenda (sin fila en pvuTiposPrendaDetalle): " +
  "en el NT sale «No se encuentra el tipo de producto.» y no hay posiciones que ofrecer. " +
  "Pendiente: que Bordados dé de alta el tipo de prenda en el ERP.";
export const MOTIVO_TODAS_FUERA_DEL_NT =
  "El tipo de prenda tiene posiciones en el ERP, pero ninguna pasa el filtro del NT " +
  "(dadas de baja, sin pvcatloxlin, «NO USAR» o «.»).";
export const MOTIVO_REGION_SIN_FILA =
  "El ERP sí tiene posiciones para esta prenda, pero en regiones que el mapa no dibuja " +
  "(p. ej. la servilleta, región 822): se piden por clave, no sobre la foto.";
let genericosConTipo: Set<string> | null = null;
/** `null` si el mapa ofrece posiciones; si no, el motivo (placeholder honesto). */
export function motivoSinPosiciones(sku: string): string | null {
  if (posicionesDelMapa(sku).length > 0) return null;
  const prenda = posicionesDeLaPrenda(sku);
  if (prenda.posiciones.some(pasaFiltroDelNt)) return MOTIVO_REGION_SIN_FILA;
  genericosConTipo ??= new Set(POSICIONES.flatMap((p) => p.genericos));
  return genericosConTipo.has(prenda.generico)
    ? MOTIVO_TODAS_FUERA_DEL_NT
    : MOTIVO_SIN_TIPO_EN_EL_ERP;
}

/** ¿La clave es una de las cortas de `POSICIONES_PREVIA` («98», «NX»…)? Sólo
 *  la traen pedidos guardados antes del 2026-10-08: hay que confirmarla. */
export const esClaveCortaDeAntes = (clave: string): boolean =>
  POSICIONES_PREVIA.some((p) => p.clave === clave.trim().toUpperCase());

let porClaveCompleta: Map<string, PosicionDelCatalogo> | null = null;
function delCatalogo(clave: string): PosicionDelCatalogo | undefined {
  if (!porClaveCompleta) {
    porClaveCompleta = new Map();
    for (const p of POSICIONES) {
      const k = clavePosicion(p);
      if (!porClaveCompleta.has(k)) porClaveCompleta.set(k, p);
    }
  }
  return porClaveCompleta.get(clave);
}

/* ── EL PUNTO VERDE SIGUE A LA POSICIÓN EXACTA (Diego, 2026-10-08) ─────────
 *
 * REPORTADO: «aunque escoja una posición en +posiciones, el punto verde sigue
 * en el mismo lugar». `conLaEspecifica` cambiaba clave, descripción y medida,
 * pero dejaba el encuadre de la FILA: «Logotipo parte atrás del cuello» y
 * «Logotipo espalda a 3 cm de la bastilla» caían en el mismo punto.
 *
 * QUÉ DICE EL ERP. El clic derecho sobre un punto del dibujo abre un menú con
 * las posiciones de ESA región (`UscImagenPrendaPosicion.cs:281-371`: un Tile
 * por `RegionPrenda`, un `TileMenuItem` por cada `RegionPrendaItem` de su
 * `Id_Region`); al escoger una, `TileMenuItemClick` pone la posición
 * (`UscLogotipoEdit.cs:680-690`). El punto es de la REGIÓN
 * (`pvuRegionPrenda.PoscTop/PoscLeft`): el ERP NO guarda coordenadas por
 * posición. Por eso aquí el punto se mueve en dos niveles, y cada uno lo dice
 * en `origenDelPunto`:
 *   · «region-del-erp»: la fila «Espalda» junta varias regiones del ERP, cada
 *     una con su punto propio. Su orden vertical es el del ERP (SQL vivo
 *     2026-10-08, PoscTop: Cuello Espalda 0 < Bata Espalda 40 < Bajo de la
 *     Bata Espalda 90 en la polo; Cuello Atrás 13 < Bata 40 < Debajo de la
 *     Bata 100 en la blusa). La distancia sobre la foto es de ENCUADRE (el
 *     PoscTop es de otra imagen, 568×388), no medida.
 *   · «texto-del-erp»: dentro de una región, la ubicación se DEDUCE de la
 *     descripción del ERP («ARRIBA», «BASTILLA», «LADO IZQUIERDO» en la
 *     espalda…). Es lectura del texto, declarada, no un dato del ERP.
 *   · «fila»: sin pista, el punto calibrado de la fila, como antes.
 * DEPURAR: `evals/datos/reglas-punto-de-la-posicion.ts`. */

/** De dónde sale el punto de una posición exacta (ver arriba). */
export type OrigenDelPunto = "fila" | "region-del-erp" | "texto-del-erp";

const redondo = (n: number) => Math.round(n * 10) / 10;
const acotar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** CUÁNTO BAJA CADA SUB-POSICIÓN DEL PECHO desde «Arriba de la bolsa», en %
 *  de la caja 3:4 (2026-10-15, reemplaza los +6/+12/+26 a ojo de 090125d).
 *
 *  Medido sobre las fotos con bolsa de `calibracion-de-dibujo.ts` (silueta y
 *  costuras de CACSML0B5501C, CAISML0A3810C, BLCSML0B5501D, BLCSML0A2245D):
 *  - bolsa: camisa pecho 28 → bolsa 42 = +14 (la blusa no tiene bolsa).
 *  - bajo la bolsa: camisa 28 → 57 = +29, blusa 30 → 57 = +27 → +28.
 *  - inferior (parte baja): camisa 28 → 80 = +52, blusa 30 → 78 = +48 → +50.
 *  La polo no tiene bolsa: se le aplica la misma bajada (el pecho de la polo,
 *  y 31, coincide con el de camisa/blusa ±3). `reglas-punto-de-la-posicion.ts`
 *  exige que sigan a ±2 de la calibración. Procedencia:
 *  `procedencia.ts` → `subposiciones-del-pecho`. */
export const BAJADA_DEL_PECHO = { bolsa: 14, bajoLaBolsa: 28, inferior: 50 } as const;

/** Cuánto se desplaza (en % de la foto) el punto de la posición `p` respecto
 *  al de su fila. Puro; exportado para la eval. */
export function desplazamientoDeLaPosicion(
  fila: Pick<PosicionDelMapa, "nombre">,
  p: Pick<PosicionDelCatalogo, "descripcion" | "idRegion">,
): { dx: number; dy: number; origen: OrigenDelPunto } {
  const t = normal(p.descripcion).replace(/\s+/g, " ");
  const region = p.idRegion != null ? NOMBRE_DE_REGION.get(p.idRegion) : undefined;
  const r = region ? normal(region.nombre) : "";
  let dx = 0;
  let dy = 0;
  let origen: OrigenDelPunto = "fila";
  if (fila.nombre === "Espalda") {
    /* Región del ERP (o, sin ella, su nombre en el texto). La fila «Espalda»
     * está calibrada sobre la espalda alta (la «Bata»). */
    if (/CUELLO/.test(r) || /(ATRAS|ATRÁS) DEL CUELLO/.test(t)) {
      dy = -12;
      origen = region ? "region-del-erp" : "texto-del-erp";
    } else if (/BAJO|DEBAJO|INFERIOR/.test(r)) {
      dy = 14;
      origen = "region-del-erp";
    }
    if (/BASTILLA|PARTE BAJA|ESPALDA BAJA/.test(t)) {
      dy = 30;
      origen = "texto-del-erp";
    } else if (/MEDIA ESPALDA/.test(t)) {
      dy = 12;
      origen = "texto-del-erp";
    }
    /* Desde atrás, el lado izquierdo del cliente cae a la IZQUIERDA de la foto. */
    if (/(LADO|COSTADO) IZQ/.test(t)) {
      dx = -12;
      origen = "texto-del-erp";
    } else if (/(LADO|COSTADO) DER/.test(t)) {
      dx = 12;
      origen = "texto-del-erp";
    }
    return { dx, dy, origen };
  }
  /* Frente, manga, cuello: sólo la altura que dice el texto. */
  /* FAMILIA DEL PECHO (Diego, 2026-10-13 / 2026-10-15): la fila «Pecho …»
   * junta las regiones del ERP de su lado. Su punto calibrado es el de
   * «Arriba de la Bolsa»; bolsa, bajo la bolsa e inferior bajan en ese orden
   * (orden del PoscTop del ERP). Las distancias son MEDIDAS, no de encuadre:
   * ver `BAJADA_DEL_PECHO`. En camisa y blusa ni siquiera se usan —su región
   * tiene punto propio en `calibracion-de-dibujo.ts` y `dibujarEnSuFamilia`
   * lo pone encima—; valen para la polo y toda familia sin calibrar. */
  if (/^Pecho/.test(fila.nombre) && r) {
    if (/BAJO DE LA BOLSA|DEBAJO DE LA BOLSA/.test(r)) {
      dy = BAJADA_DEL_PECHO.bajoLaBolsa;
      origen = "region-del-erp";
    } else if (/^BOLSA/.test(r)) {
      dy = BAJADA_DEL_PECHO.bolsa;
      origen = "region-del-erp";
    } else if (/^INFERIOR/.test(r)) {
      dy = BAJADA_DEL_PECHO.inferior;
      origen = "region-del-erp";
    }
  }
  /* Frente, manga, cuello: la altura que dice el texto, sobre la de su región. */
  if (/\bARRIBA\b/.test(t) && !/HACIA ARRIBA|P\/ARRIBA|PARA ARRIBA/.test(t)) {
    dy += -4;
    origen = "texto-del-erp";
  } else if (/\bINFERIOR|PARTE BAJA|\bABAJO DEL (1ER |PRIMER )?LOGO/.test(t)) {
    dy += 5;
    origen = "texto-del-erp";
  }
  /* «… AL COSTADO IZQUIERDO / DERECHO» en el frente: de frente, el lado
   * izquierdo del cliente cae a la DERECHA de la foto. La manga no: su vista
   * es la lateral y el costado no se distingue ahí. */
  if (!/^(Manga|Puño)/.test(fila.nombre)) {
    if (/AL COSTADO IZQ/.test(t)) {
      dx = 4;
      origen = "texto-del-erp";
    } else if (/AL COSTADO DER/.test(t)) {
      dx = -4;
      origen = "texto-del-erp";
    }
  }
  return { dx, dy, origen };
}

/** La fila con la posición exacta `clave` puesta: su descripción, su medida y
 *  SU PUNTO sobre la foto (`desplazamientoDeLaPosicion`). */
function conLaEspecifica(fila: PosicionDelMapa, clave: string, sku?: string): PosicionDelMapa {
  /* La de la fila conserva su punto calibrado, salvo en la «Espalda»: ahí la
   * fila junta varias regiones del ERP y su posición de siempre también cae
   * en la suya (la más usada de la polo es de «Bajo de la Bata Espalda»). */
  if (clave === fila.clave && fila.nombre !== "Espalda") return fila;
  const p =
    (sku ? posicionesDeLaPrenda(sku).posiciones.find((x) => clavePosicion(x) === clave) : null) ??
    delCatalogo(clave);
  if (!p) return fila;
  const { dx, dy, origen } = desplazamientoDeLaPosicion(fila, p);
  /* EL PUÑO SE LLAMA PUÑO (Diego, 2026-10-23: «las MANGAS son a la altura de
   * los HOMBROS y los PUÑOS son literal en la MUÑECA»). El puño vive en el
   * «+posiciones» de su manga (`FAMILIA_DE`), pero su posición exacta es de la
   * región «Puño …» del ERP: etiqueta, chip, renglón y PDF dicen «Puño
   * derecho», no «Manga derecha», y su zona en la foto es la muñeca. */
  const miembro = filaDe(p);
  const nombre =
    miembro && /^Puño/.test(miembro) && FAMILIA_DE[miembro] === fila.nombre ? miembro : fila.nombre;
  return {
    ...fila,
    nombre,
    clave,
    descripcion: p.descripcion,
    maxCm: medidaMaxima(p),
    xPct: redondo(acotar(fila.xPct + dx, 3, 97)),
    yPct: redondo(acotar(fila.yPct + dy, 3, 95)),
    ...(fila.enLateral
      ? {
          enLateral: {
            ...fila.enLateral,
            yPct: redondo(acotar(fila.enLateral.yPct + dy, 3, 95)),
          },
        }
      : {}),
    origenDelPunto: origen,
  };
}

/** Cualquier clave que pueda estar en `renglon.elecciones`, resuelta. Con el
 *  SKU se busca primero en las filas de esa prenda; sin él, en el catálogo
 *  entero (una clave de 6 identifica la posición sola). `null` si no existe. */
export function posicionDeClave(clave: string, sku?: string): PosicionDelMapa | null {
  if (sku) {
    const fila = posicionesDelMapa(sku).find((f) => f.claves.includes(clave));
    if (fila) return conLaEspecifica(fila, clave, sku);
  }
  const clasica = POSICIONES_PREVIA.find((p) => p.clave === clave);
  if (clasica) return armar(FILA_CLASICA[clasica.nombre]!, clasica, [], clasica);
  const p = delCatalogo(clave);
  const f = p ? filaDe(p) : null;
  return p && f
    ? armar(f, { clave, descripcion: p.descripcion, maxCm: medidaMaxima(p) }, [p], undefined, sku)
    : null;
}

/** La clave con la que una fila está encendida en estas elecciones. */
export function claveEncendida(
  fila: PosicionDelMapa,
  elecciones: Readonly<Record<string, unknown>>,
): string | undefined {
  return fila.claves.find((k) => elecciones[k]);
}

/** Las posiciones con elección de un renglón, en el orden del mapa, cada una
 *  con su posición exacta. */
export function posicionesMarcadas(
  elecciones: Readonly<Record<string, unknown>>,
  sku?: string,
): PosicionDelMapa[] {
  const puestas = Object.keys(elecciones).filter((k) => elecciones[k]);
  const resueltas = puestas
    .map((k) => posicionDeClave(k, sku))
    .filter((p): p is PosicionDelMapa => p != null);
  const lugar = (p: PosicionDelMapa) => {
    const i = ORDEN.indexOf(p.nombre);
    return i < 0 ? ORDEN.length : i;
  };
  return resueltas.sort((a, b) => lugar(a) - lugar(b));
}

/** El nombre de mostrador de una clave; la clave misma si no se conoce. */
export const nombreDePosicion = (clave: string, sku?: string): string =>
  posicionDeClave(clave, sku)?.nombre ?? clave;

/** Desde qué vista se ve una posición. */
export function vistaDeLaPosicion(p: PosicionPrevia): VistaDeLaPrenda {
  const propia = (p as Partial<PosicionDelMapa>).vista;
  if (propia) return propia;
  if (p.nombre === "Espalda") return "Espalda";
  if (p.nombre === "Manga") return "Lateral derecho";
  return "Frente";
}
