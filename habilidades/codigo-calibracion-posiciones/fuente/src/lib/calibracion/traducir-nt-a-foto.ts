/* TRADUCTOR: REGIÓN DEL NT → PUNTO EN LA FOTO DEL MODELO (D5, 2026-11-18).
 *
 * Cadena, toda medida, nada a ojo:
 *   1. Región del ERP (pvuRegionPrenda.PoscLeft/PoscTop, px del control del NT) → px del
 *      DIBUJO del NT (`nt-dibujo.ts`, fórmula verificada contra el código del NT).
 *   2. Px del dibujo → coordenadas de la PRENDA, con las referencias de su silueta
 *      (`nt-dibujos/landmarks.json`, `silueta-prenda.ts`):
 *        · marco del torso: u = (X − eje) / medio ancho de hombros,
 *          v = (Y − base del cuello) / (bastilla − base del cuello)
 *          (si falta la bastilla en el dibujo o en la foto, v se mide en medios anchos de
 *          hombro: marco «isotrópico», menos fiel, y así se marca);
 *        · marco de la manga: t a lo largo del eje hombro→punta, s a lo ancho, ambos en
 *          largos de manga.
 *   3. Mismas coordenadas sobre las referencias de la FOTO del modelo
 *      (`fotos-landmarks.json`, % de la caja 3:4) → % de la caja 3:4.
 *   4. Afinado por clave (`nivel-de-la-posicion.ts`): dentro de una región el NT pone todas
 *      las claves en el MISMO punto; las que traen «a N cm de <ancla>» se mueven a
 *      ancla + N cm con la escala de su foto (`escalaDelTorso`, DEFINIDO 2026-11-16).
 *
 * Unidades: todo se calcula en px «isotrópicos» (el dibujo en sus px nativos; la caja 3:4
 * como 300×400) para que un giro o una proporción no deformen el punto.
 * Lados: dibujo y foto usan la MISMA convención (la izquierda de quien usa la prenda queda a
 * la derecha de la imagen de frente), así que aquí no se voltea nada.
 * Talla: no mueve el punto (cm fijos del ERP); sólo el tamaño máximo (pvuPosicionPrendaDetalle).
 * Código puro: sin lectura de archivos. */

import { deRegionNtAPixelDibujo, type RegionNt } from "./nt-dibujo";

export type P = { x: number; y: number };
type Conf = { p: P; conf: "alta" | "baja"; fueraDeCaja?: boolean } | null;

/** Referencias del dibujo del NT, % del dibujo (forma de `nt-dibujos/landmarks.json`). */
export type ReferenciasDibujo = {
  ancho: number;
  alto: number;
  eje: number | null;
  cuello: { arriba: P | null; abajo: P | null } | null;
  hombros: { imgIzq: P | null; imgDer: P | null };
  bastilla: { centro: P | null } | null;
  mangas: {
    imgIzq: { hombro: P; punta: P } | null;
    imgDer: { hombro: P; punta: P } | null;
  };
  forma: string;
};

/** Referencias de la foto, % de la caja 3:4 (forma de `fotos-landmarks.json`). */
export type ReferenciasFoto = {
  eje: number | null;
  cuelloArriba: Conf;
  cuelloAbajo: Conf;
  hombroImgIzq: Conf;
  hombroImgDer: Conf;
  bastillaCentro: Conf;
  puntaMangaImgIzq: Conf;
  puntaMangaImgDer: Conf;
  confiable: boolean;
};

export type MarcoUsado = "torso" | "torso-isotropico" | "manga";
export type Traduccion =
  | { ok: true; x: number; y: number; marco: MarcoUsado; ladoImg?: "imgIzq" | "imgDer" }
  | { ok: false; motivo: string };

/* ---------------- px isotrópicos ---------------- */
const CAJA = { ancho: 300, alto: 400 } as const;
const deCaja = (p: P): P => ({ x: (p.x / 100) * CAJA.ancho, y: (p.y / 100) * CAJA.alto });
const aCaja = (p: P): P => ({ x: (p.x / CAJA.ancho) * 100, y: (p.y / CAJA.alto) * 100 });
const deDibujo = (d: ReferenciasDibujo, p: P): P => ({
  x: (p.x / 100) * d.ancho,
  y: (p.y / 100) * d.alto,
});
const alta = (c: Conf): P | null => (c && c.conf === "alta" ? c.p : null);

/* ---------------- marcos ---------------- */
type MarcoTorso = { eje: number; cuello: number; medio: number; bastilla: number | null };

function marcoDelDibujo(d: ReferenciasDibujo): MarcoTorso | null {
  const hi = d.hombros.imgIzq;
  const hd = d.hombros.imgDer;
  const cuD = d.cuello?.abajo ?? d.cuello?.arriba;
  if (!cuD || !hi || !hd) return null;
  const a = deDibujo(d, hi);
  const b = deDibujo(d, hd);
  const c = deDibujo(d, cuD);
  const eje = d.eje != null ? (d.eje / 100) * d.ancho : (a.x + b.x) / 2;
  const medio = Math.abs(b.x - a.x) / 2;
  if (!(medio > 0)) return null;
  const bastilla = d.bastilla?.centro ? deDibujo(d, d.bastilla.centro).y : null;
  return { eje, cuello: c.y, medio, bastilla };
}

function marcoDeLaFoto(f: ReferenciasFoto): MarcoTorso | null {
  const hi = alta(f.hombroImgIzq);
  const hd = alta(f.hombroImgDer);
  const cu = alta(f.cuelloAbajo) ?? alta(f.cuelloArriba);
  if (!hi || !hd || !cu) return null;
  const a = deCaja(hi);
  const b = deCaja(hd);
  const c = deCaja(cu);
  const eje = f.eje != null ? (f.eje / 100) * CAJA.ancho : (a.x + b.x) / 2;
  const medio = Math.abs(b.x - a.x) / 2;
  if (!(medio > 0)) return null;
  const bc = alta(f.bastillaCentro);
  return { eje, cuello: c.y, medio, bastilla: bc ? deCaja(bc).y : null };
}

/** Marco de la manga del lado de la imagen dado: hombro y punta en px isotrópicos. */
function mangaDelDibujo(d: ReferenciasDibujo, lado: "imgIzq" | "imgDer") {
  const m = d.mangas[lado];
  return m ? { h: deDibujo(d, m.hombro), p: deDibujo(d, m.punta) } : null;
}
function mangaDeLaFoto(f: ReferenciasFoto, lado: "imgIzq" | "imgDer") {
  const h = alta(lado === "imgIzq" ? f.hombroImgIzq : f.hombroImgDer);
  const p = alta(lado === "imgIzq" ? f.puntaMangaImgIzq : f.puntaMangaImgDer);
  return h && p ? { h: deCaja(h), p: deCaja(p) } : null;
}

/** Punto → (t, s) en el marco hombro→punta (t y s en largos de manga). */
function aMarcoManga(q: P, m: { h: P; p: P }) {
  const dx = m.p.x - m.h.x;
  const dy = m.p.y - m.h.y;
  const L2 = dx * dx + dy * dy;
  const t = ((q.x - m.h.x) * dx + (q.y - m.h.y) * dy) / L2;
  const s = ((q.x - m.h.x) * -dy + (q.y - m.h.y) * dx) / L2;
  return { t, s };
}
function deMarcoManga(ts: { t: number; s: number }, m: { h: P; p: P }): P {
  const dx = m.p.x - m.h.x;
  const dy = m.p.y - m.h.y;
  return { x: m.h.x + ts.t * dx + ts.s * -dy, y: m.h.y + ts.t * dy + ts.s * dx };
}

/** El eje hombro→punta de la foto corre por la ORILLA de afuera de la manga (los dos puntos
 *  son de la silueta), así que s ≈ 0 es la orilla: 03CW de la polo PLCSTPCJ6316C quedaba en
 *  x 93 con el logo medio fuera de la tela. Se acota s para que el punto quede al menos
 *  `S_MIN_ADENTRO` largos de manga hacia el torso (≈ media manga vista de frente: en la polo la
 *  manga mide ~11 % de ancho de foto, ~33 px, para ~108 px de hombro a punta; 0.2 ya caía en el
 *  torso) y nunca del lado de afuera. */
const S_MIN_ADENTRO = 0.1;
function acotarS(ts: { t: number; s: number }, m: { h: P; p: P }, ejeX: number) {
  // Signo de s que apunta hacia el eje del torso.
  const prueba = deMarcoManga({ t: ts.t, s: 1 }, m);
  const base = deMarcoManga({ t: ts.t, s: 0 }, m);
  const haciaDentro = Math.abs(prueba.x - ejeX) < Math.abs(base.x - ejeX) ? 1 : -1;
  const sDentro = ts.s * haciaDentro;
  return sDentro >= S_MIN_ADENTRO ? ts : { t: ts.t, s: S_MIN_ADENTRO * haciaDentro };
}
const ejeDeLaFoto = (f: ReferenciasFoto) =>
  f.eje != null ? (f.eje / 100) * CAJA.ancho : CAJA.ancho / 2;

/* ---------------- traducción ---------------- */

/** Región del NT → % de la caja 3:4 de la foto del modelo (misma vista). */
export function traducirRegion(
  region: RegionNt,
  dibujo: ReferenciasDibujo,
  foto: ReferenciasFoto,
  opciones: { enManga: boolean },
): Traduccion {
  const q = deRegionNtAPixelDibujo(region, dibujo.ancho, dibujo.alto);
  const Q = { x: q.px, y: q.py };
  if (opciones.enManga) {
    const md = marcoDelDibujo(dibujo);
    const ejeD = md ? md.eje : dibujo.ancho / 2;
    const lado = Q.x < ejeD ? "imgIzq" : "imgDer";
    const mD = mangaDelDibujo(dibujo, lado);
    if (!mD) return { ok: false, motivo: `el dibujo del NT no deja leer la manga ${lado}` };
    const mF = mangaDeLaFoto(foto, lado);
    if (!mF) return { ok: false, motivo: `la foto no deja leer la manga ${lado} (hombro o punta)` };
    const r = aCaja(deMarcoManga(acotarS(aMarcoManga(Q, mD), mF, ejeDeLaFoto(foto)), mF));
    return { ok: true, ...redondear(r), marco: "manga", ladoImg: lado };
  }
  const mD = marcoDelDibujo(dibujo);
  if (!mD) return { ok: false, motivo: "el dibujo del NT no deja leer cuello y hombros" };
  const mF = marcoDeLaFoto(foto);
  if (!mF) return { ok: false, motivo: "la foto no deja leer cuello y hombros con confianza" };
  const u = (Q.x - mD.eje) / mD.medio;
  const x = mF.eje + u * mF.medio;
  let y: number;
  let marco: MarcoUsado;
  if (
    mD.bastilla != null &&
    mF.bastilla != null &&
    mD.bastilla > mD.cuello &&
    mF.bastilla > mF.cuello
  ) {
    const v = (Q.y - mD.cuello) / (mD.bastilla - mD.cuello);
    y = mF.cuello + v * (mF.bastilla - mF.cuello);
    marco = "torso";
  } else {
    y = mF.cuello + ((Q.y - mD.cuello) / mD.medio) * mF.medio;
    marco = "torso-isotropico";
  }
  const r = redondear(aCaja({ x, y }));
  /* Guarda: un marco del dibujo mal leído (p. ej. «dibujos» que son fotos de quirúrgico)
   * manda el punto fuera de la prenda. No se pinta: hueco con motivo. */
  if (r.x < -5 || r.x > 105 || r.y < -5 || r.y > 105)
    return {
      ok: false,
      motivo: "la traducción cae fuera de la foto: referencias del dibujo del NT poco fiables",
    };
  return { ok: true, ...r, marco };
}

const redondear = (p: P): P => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });

/** La bastilla del DIBUJO del NT pasada a la foto por el marco del torso (% y), para las
 *  fotos cuya bastilla no se lee con confianza. null si algún marco falla. */
export function bastillaDelDibujoEnLaFoto(
  dibujo: ReferenciasDibujo,
  foto: ReferenciasFoto,
): number | null {
  const mD = marcoDelDibujo(dibujo);
  const mF = marcoDeLaFoto(foto);
  if (!mD || !mF || mD.bastilla == null || !(mD.bastilla > mD.cuello)) return null;
  if (mF.bastilla != null) return aCaja({ x: 0, y: mF.bastilla }).y;
  const y = mF.cuello + ((mD.bastilla - mD.cuello) / mD.medio) * mF.medio;
  const r = aCaja({ x: 0, y }).y;
  return r > 0 && r <= 100 ? Math.round(r * 10) / 10 : null;
}

/** |u| de una región del NT en el marco del torso de su dibujo (en medios anchos de hombro). */
export function uDeRegion(region: RegionNt, dibujo: ReferenciasDibujo): number | null {
  const mD = marcoDelDibujo(dibujo);
  if (!mD) return null;
  const q = deRegionNtAPixelDibujo(region, dibujo.ancho, dibujo.alto);
  return Math.abs((q.px - mD.eje) / mD.medio);
}

/** x (% de la caja) a `u` medios anchos de hombro del eje de la foto, del lado de imagen dado. */
export function xDesdeU(
  u: number,
  ladoImg: "imgIzq" | "imgDer",
  foto: ReferenciasFoto,
): number | null {
  const mF = marcoDeLaFoto(foto);
  if (!mF) return null;
  const x = mF.eje + (ladoImg === "imgDer" ? 1 : -1) * u * mF.medio;
  return Math.round(aCaja({ x, y: 0 }).x * 10) / 10;
}

/* ---------------- afinado por clave (ancla + cm) ---------------- */

export type DatosDeLaClave = {
  parte: string | null;
  ancla: string;
  cm: number | null;
  direccion: "abajo" | "arriba" | "adentro" | "afuera" | null;
};

/**
 * Mueve el punto de la región a «ancla + cm» cuando la foto da esa ancla con confianza.
 * `pctAnchoPorCm`: % del ANCHO de la foto por cm (`PCT_POR_CM_FRENTE × escalaDelTorso`).
 * El punto que sale es el BORDE del logo más cercano al ancla (`CM_AL_BORDE`,
 * interpretación declarada en nivel-de-la-posicion.ts); quien dibuja le suma medio logo
 * en la dirección `haciaY`.
 * Anclas que la foto no mide (bata, bolsa, costura, pretina…) dejan el punto de la región.
 */
export function afinarConCm(
  base: { x: number; y: number; marco: MarcoUsado; ladoImg?: "imgIzq" | "imgDer" },
  clave: DatosDeLaClave,
  foto: ReferenciasFoto,
  pctAnchoPorCm: number,
  /** Líneas que la foto no mide pero el DIBUJO del NT sí, ya traducidas a la foto (% y):
   *  `bata` = la región «Bata» (costura del canesú) de la misma vista;
   *  `bastilla` = la bastilla del dibujo pasada por el marco del torso. */
  lineas: { bata?: number | null; bastilla?: number | null } = {},
): { x: number; y: number; haciaY: 1 | -1; regla: string } | null {
  if (clave.cm == null || !(pctAnchoPorCm > 0)) return null;
  const cmX = (pctAnchoPorCm / 100) * CAJA.ancho; // px isotrópicos por cm
  const cm = clave.cm;
  if (base.marco === "manga" && base.ladoImg) {
    const m = mangaDeLaFoto(foto, base.ladoImg);
    if (!m) return null;
    const L = Math.hypot(m.p.x - m.h.x, m.p.y - m.h.y);
    const actual = aMarcoManga(deCaja(base), m);
    let t: number | null = null;
    if (clave.ancla === "hombro") t = (cm * cmX) / L;
    else if (clave.ancla === "puno") t = 1 - (cm * cmX) / L;
    if (t == null || t < 0 || t > 1) return null;
    const r = redondear(aCaja(deMarcoManga(acotarS({ t, s: actual.s }, m, ejeDeLaFoto(foto)), m)));
    return {
      ...r,
      haciaY: clave.ancla === "puno" ? -1 : 1,
      regla: `manga: ${clave.ancla} + ${cm} cm`,
    };
  }
  if (base.marco === "manga") return null;
  const yBase = deCaja(base).y;
  let y: number | null = null;
  let haciaY: 1 | -1 = 1;
  if (clave.ancla === "cuello" && clave.direccion !== "arriba") {
    const c = alta(foto.cuelloAbajo) ?? alta(foto.cuelloArriba);
    if (c) y = deCaja(c).y + cm * cmX;
  } else if (clave.ancla === "bastilla") {
    const b = alta(foto.bastillaCentro);
    const yB = b
      ? deCaja(b).y
      : lineas.bastilla != null
        ? deCaja({ x: 0, y: lineas.bastilla }).y
        : null;
    if (yB != null) {
      y = yB - cm * cmX;
      haciaY = -1;
    }
  } else if (clave.ancla === "bata" && lineas.bata != null) {
    // Costura del canesú: la región «Bata» del NT traducida a la foto. «A N cm de la bata»
    // sin dirección o «hacia abajo» cuelga bajo la costura; «hacia arriba», sobre ella.
    const yC = deCaja({ x: 0, y: lineas.bata }).y;
    if (clave.direccion === "arriba") {
      y = yC - cm * cmX;
      haciaY = -1;
    } else y = yC + cm * cmX;
  } else if (clave.ancla === "hombro") {
    /* «A N cm de la COSTURA DEL HOMBRO»: se mide desde donde la costura del hombro toca el
     * cuello (MODELOS/080157.jpg y 0801ID.jpg: la línea de 23 cm baja desde el cuello, no desde
     * la orilla del hombro). Esa altura en la foto es el cuello de arriba; la orilla del hombro
     * cae 5-13 % más abajo en chamarras de hombro caído (CHISR00G4510U bajaba el pecho a y 42).
     * «HACIA ARRIBA» = el logo queda ARRIBA de la línea (la línea toca su borde de abajo:
     * mismas imágenes); «hacia abajo» o sin dirección, cuelga de ella. */
    const c = alta(foto.cuelloArriba);
    const a = alta(foto.hombroImgIzq);
    const b = alta(foto.hombroImgDer);
    const yH = c ? deCaja(c).y : a && b ? (deCaja(a).y + deCaja(b).y) / 2 : null;
    if (yH != null) {
      y = yH + cm * cmX;
      if (clave.direccion === "arriba") haciaY = -1;
    }
  }
  if (y == null || y === yBase) return null;
  const r = redondear(aCaja({ x: deCaja(base).x, y }));
  return { ...r, haciaY, regla: `torso: ${clave.ancla} + ${cm} cm` };
}

/* ---------------- elección del dibujo ---------------- */

export type VistaFoto = "frente" | "espalda" | "lado-der" | "lado-izq";

/** Vista de la foto a la que corresponde un dibujo del NT, por su nombre de archivo. */
export function vistaDelDibujo(nombre: string): VistaFoto | null {
  const n = nombre.toLowerCase();
  if (/espalda|trasera/.test(n)) return "espalda";
  if (/lado_der|derech/.test(n)) return "lado-der";
  if (/lado_izq|izquier/.test(n)) return "lado-izq";
  if (/frente/.test(n)) return "frente";
  return null;
}

/** Afinidad de un dibujo con la manga del modelo (mayor = mejor). `_mc` es manga corta. */
export function afinidadDeManga(nombre: string, manga: "corta" | "larga" | null): number {
  const mc = /_mc(_|$)/.test(nombre);
  const ml = /_ml(_|$)/.test(nombre);
  if (manga === "corta") return mc ? 2 : ml ? 0 : 1;
  if (manga === "larga") return ml ? 2 : mc ? 0 : 1;
  return mc || ml ? 0 : 1;
}
