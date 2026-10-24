/* EL CONTORNO DEL NT · ≤ 8 puntos que envuelven el logotipo, en el lienzo del NT.
 *
 * Orden de Diego (2026-10-23): las coordenadas que la plataforma muestra en el
 * recorte son EXACTAMENTE las que llegan al NT, con máximo 8 puntos que marcan
 * el margen del logotipo. Este módulo es la única fuente de ese polígono: lo
 * dibuja la pantalla, lo lleva el JSON del pedido (`logotipos[].contorno`) y lo
 * arma el alta aparte (`xmlContorno` de Spu_SolLogInsertaNvoLog).
 *
 * Reglas del NT (conocimiento/logotipo/12-contorno-del-nt.md):
 *  · tope de 8: `spu_LimitePuntosManualMed_Sel` = `select 8 Puntos`
 *    (`ManualMedidasRepository.cs:200`, `UscCalculaMedidas.cs:254`);
 *  · tabla `pvuPuntContornoImgLogo`: un segmento LinIni→LinFin por clic, enteros,
 *    y el último cierra sobre el primero (`UscCalculaMedidas.cs:263-266`);
 *  · lienzo de 500, centro (250, 250) (`ManualMedidasEditor.cs:616, 637, 658`),
 *    origen arriba-izquierda, Y hacia abajo;
 *  · escala = holgura(aro) px/cm (`ManualMedidasEditor.cs:1349-1366`) y la medida
 *    = (máx − mín) / holgura, truncada a un decimal (`:1800-1811`).
 *
 * Puro: sin DOM, sin red. Prueba: evals/datos/reglas-contorno-nt.ts. */

import { contornoDe, envolvente, figurasDe, type Mascara } from "@/lib/logo-trazo";
import type { Punto, Segmento } from "@/lib/logo-compilador";
import { holguraDeAro, truncarUnDecimal } from "@/lib/medidas-aro";

/** El tope de la PANTALLA DE CAPTURA del NT (`spu_LimitePuntosManualMed_Sel`,
 *  2024-04-22). Se puso para que las colaboradoras no marcaran de más ni
 *  tardaran (Diego, 2026-10-23); la tabla y sus lectores no tienen tope. */
export const TOPE_DE_CAPTURA_DEL_NT = 8;

/** OPCIÓN B (Diego, 2026-10-23, `13-estrategia-recorte-automatico.md`): la
 *  plataforma manda el contorno PRECISO, de 3 a 50 segmentos, por el mismo
 *  `spu_pvuPuntContornoImgLogo_Ins`. Apagada = el envolvente de 8 de antes. */
export const CONTORNO_PRECISO = true;
/** Lo más que se manda con el contorno preciso. */
export const TOPE_DEL_CONTORNO_PRECISO = 50;

/** Cuántos segmentos viajan al NT como máximo (esquemas del JSON y bridge). */
export const TOPE_DE_PUNTOS_DEL_NT = CONTORNO_PRECISO
  ? TOPE_DEL_CONTORNO_PRECISO
  : TOPE_DE_CAPTURA_DEL_NT;
/** Lado del lienzo del NT y su centro (`ValidaMedida`: `500 / 2`). */
export const LIENZO_DEL_NT = 500;
export const CENTRO_DEL_NT = 250;

/** Una fila de `pvuPuntContornoImgLogo` (sin clave, fecha ni usuario). */
export type SegmentoNt = {
  LinIniX: number;
  LinIniY: number;
  LinFinX: number;
  LinFinY: number;
  Aro: number;
};

const cruz = (o: Punto, a: Punto, b: Punto) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function areaFirmada(v: readonly Punto[]): number {
  let s = 0;
  for (let i = 0; i < v.length; i += 1) {
    const a = v[i]!;
    const b = v[(i + 1) % v.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

function distanciaAlSegmento(p: Punto, a: Punto, b: Punto): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** ¿El píxel queda dentro del polígono? Par-impar sobre su centro, con medio
 *  píxel de tolerancia sobre las aristas (el XML viaja en enteros). */
export function dentroDelPoligono(p: Punto, v: readonly Punto[]): boolean {
  let d = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const a = v[i]!;
    const b = v[j]!;
    if (distanciaAlSegmento(p, a, b) <= 0.5) return true;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}

/** Píxeles de tinta que el polígono deja FUERA (0 = no corta tinta). */
export function tintaFuera(m: Mascara, v: readonly Punto[]): number {
  if (v.length < 3) return Infinity;
  let fuera = 0;
  for (const f of figurasDe(m)) for (const p of f.borde) if (!dentroDelPoligono(p, v)) fuera += 1;
  return fuera;
}

/** Sin vértices repetidos (consecutivos o cerrando) ni colineales: el NT sí
 *  guarda los segmentos de largo cero (`BS3161`), y cuentan contra el tope. */
export function sinRepetidosNiColineales(v: readonly Punto[]): Punto[] {
  let out = v.filter((p, i) => {
    const q = v[(i + 1) % v.length]!;
    return v.length < 2 || p.x !== q.x || p.y !== q.y;
  });
  let cambio = true;
  while (cambio && out.length > 3) {
    cambio = false;
    for (let i = 0; i < out.length; i += 1) {
      const a = out[(i - 1 + out.length) % out.length]!;
      const b = out[i]!;
      const c = out[(i + 1) % out.length]!;
      if (cruz(a, b, c) === 0) {
        out = out.filter((_, k) => k !== i);
        cambio = true;
        break;
      }
    }
  }
  return out;
}

type Caja = { x0: number; y0: number; x1: number; y1: number };
const cajaDePuntos = (v: readonly Punto[]): Caja => ({
  x0: Math.min(...v.map((p) => p.x)),
  y0: Math.min(...v.map((p) => p.y)),
  x1: Math.max(...v.map((p) => p.x)),
  y1: Math.max(...v.map((p) => p.y)),
});

/** El casco convexo reducido a ≤ `max` vértices SIN dejar de contenerlo.
 *
 * Quitar la arista (h[i], h[i+1]) = prolongar sus dos vecinas hasta su cruce P
 * y poner P en lugar de los dos vértices. El polígono nuevo contiene al viejo
 * (lo crece con el triángulo h[i]·P·h[i+1]), luego a toda la tinta. Se quita la
 * que menos área agrega, y sólo si P cae dentro de la caja: así el ancho y el
 * alto —la MEDIDA que se declara— no cambian. Sin arista quitable: la caja. */
export function cascoEnN(casco: readonly Punto[], max: number): Punto[] {
  let h = sinRepetidosNiColineales(casco);
  if (h.length < 3) return h;
  const caja = cajaDePuntos(h);
  if (areaFirmada(h) < 0) h = [...h].reverse();
  const enCaja = (p: Punto) =>
    p.x >= caja.x0 - 1e-6 &&
    p.x <= caja.x1 + 1e-6 &&
    p.y >= caja.y0 - 1e-6 &&
    p.y <= caja.y1 + 1e-6;
  while (h.length > max) {
    const n = h.length;
    let mejor: { i: number; p: Punto; area: number } | null = null;
    for (let i = 0; i < n; i += 1) {
      const a0 = h[(i - 1 + n) % n]!;
      const a = h[i]!;
      const b = h[(i + 1) % n]!;
      const b1 = h[(i + 2) % n]!;
      const e0 = { x: a.x - a0.x, y: a.y - a0.y };
      const e1 = { x: b1.x - b.x, y: b1.y - b.y };
      const den = e0.x * e1.y - e0.y * e1.x;
      if (Math.abs(den) < 1e-9) continue;
      // a + t·e0 = b + u·e1 (t > 0 hacia adelante, u < 0 hacia atrás)
      const t = ((b.x - a.x) * e1.y - (b.y - a.y) * e1.x) / den;
      const u = ((b.x - a.x) * e0.y - (b.y - a.y) * e0.x) / den;
      if (!(t >= 0 && u <= 0)) continue;
      const p = { x: a.x + t * e0.x, y: a.y + t * e0.y };
      if (!enCaja(p)) continue;
      const area = Math.abs(cruz(a, p, b)) / 2;
      if (!mejor || area < mejor.area) mejor = { i, p, area };
    }
    if (!mejor) break;
    const i = mejor.i;
    const sig = (i + 1) % n;
    h = h.flatMap((q, k) => (k === i ? [mejor!.p] : k === sig ? [] : [q]));
  }
  if (h.length > max)
    return [
      { x: caja.x0, y: caja.y0 },
      { x: caja.x1, y: caja.y0 },
      { x: caja.x1, y: caja.y1 },
      { x: caja.x0, y: caja.y1 },
    ];
  /* Hacia afuera al redondear: cada vértice se lleva al entero que lo aleja del
   * centro, sin salir de la caja. Un cruce redondeado hacia adentro cortaría
   * hasta medio píxel. */
  const cx = (caja.x0 + caja.x1) / 2;
  const cy = (caja.y0 + caja.y1) / 2;
  const afuera = (v: number, c: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v >= c ? Math.ceil(v - 1e-9) : Math.floor(v + 1e-9)));
  return sinRepetidosNiColineales(
    h.map((p) => ({
      x: afuera(p.x, cx, caja.x0, caja.x1),
      y: afuera(p.y, cy, caja.y0, caja.y1),
    })),
  );
}

/** ≤ 8 vértices que ENVUELVEN el logotipo sin cortar tinta.
 *
 *  1. `contornoDe(m, 8)`: la silueta (cóncava si cabe en 8) con las cuerdas
 *     empujadas hacia afuera, dentro de la caja.
 *  2. Si no cabe en 8 o deja tinta fuera: el casco convexo reducido
 *     (`cascoEnN`), que contiene al casco y por tanto a la tinta.
 *  3. Último recurso: la caja (4). */
export function envolverEnOcho(m: Mascara, max = TOPE_DE_CAPTURA_DEL_NT): Punto[] {
  const figuras = figurasDe(m);
  if (figuras.length === 0) return [];
  const bordes = figuras.flatMap((f) => f.borde);
  const caja = cajaDePuntos(bordes);
  const deLaCaja: Punto[] = [
    { x: caja.x0, y: caja.y0 },
    { x: caja.x1, y: caja.y0 },
    { x: caja.x1, y: caja.y1 },
    { x: caja.x0, y: caja.y1 },
  ];
  const candidatos: Punto[][] = [];
  const silueta = sinRepetidosNiColineales(contornoDe(m, max).vertices);
  if (silueta.length >= 3 && silueta.length <= max) candidatos.push(silueta);
  const casco = cascoEnN(envolvente(bordes), max);
  if (casco.length >= 3 && casco.length <= max) candidatos.push(casco);
  const mismaCaja = (v: readonly Punto[]) => {
    const c = cajaDePuntos(v);
    return c.x0 === caja.x0 && c.y0 === caja.y0 && c.x1 === caja.x1 && c.y1 === caja.y1;
  };
  /* El primero que no corta tinta y no cambia la medida, en ese orden: la
   * silueta se parece más al logotipo; el casco, después; la caja, siempre. */
  for (const v of candidatos) if (mismaCaja(v) && tintaFuera(m, v) === 0) return v;
  return deLaCaja;
}

/** OPCIÓN B · el contorno PRECISO: hasta `max` vértices (50) que siguen la
 *  silueta sin cortar tinta y sin cambiar la caja (la medida del logotipo).
 *
 *  1. `contornoDe(m, max)`: la silueta real (una figura) o la envolvente de
 *     todas (varias piezas, como rodea una persona una palabra), con las
 *     cuerdas empujadas hacia afuera; con 50 de tope casi no se simplifica.
 *  2. Si deja tinta fuera o cambia la caja: el casco convexo reducido a `max`.
 *  3. Último recurso: el envolvente de 8 de siempre (`envolverEnOcho`). */
export function contornoPreciso(m: Mascara, max = TOPE_DEL_CONTORNO_PRECISO): Punto[] {
  const figuras = figurasDe(m);
  if (figuras.length === 0) return [];
  const bordes = figuras.flatMap((f) => f.borde);
  const caja = cajaDePuntos(bordes);
  const mismaCaja = (v: readonly Punto[]) => {
    const c = cajaDePuntos(v);
    return c.x0 === caja.x0 && c.y0 === caja.y0 && c.x1 === caja.x1 && c.y1 === caja.y1;
  };
  const sirve = (v: readonly Punto[]) =>
    v.length >= 3 && v.length <= max && mismaCaja(v) && tintaFuera(m, v) === 0;
  /* De los que no cortan tinta ni cambian la medida, el que menos fondo deja
   * (menor área): así el preciso nunca queda más holgado que el de 8. */
  const candidatos = [
    sinRepetidosNiColineales(contornoDe(m, max).vertices),
    cascoEnN(envolvente(bordes), max),
    envolverEnOcho(m),
  ].filter(sirve);
  if (candidatos.length === 0) return envolverEnOcho(m);
  return candidatos.reduce((a, b) => (Math.abs(areaFirmada(b)) < Math.abs(areaFirmada(a)) ? b : a));
}

/** ¿El contorno que la sucursal le marcó al ORIGINAL de una recodificación es
 *  malo? (Diego, 2026-10-23: «muchas veces el recorte de las chavas no es el
 *  mejor y Diseño hace doble trabajo».) Malo = sin contorno, menos de 4
 *  segmentos útiles, o su caja difiere > 0.5 cm del ancho/alto del catálogo
 *  (la tolerancia de `UscCalcMedidasLogotipo.cs:166`). */
export function contornoDelOriginalEsMalo(
  filas: readonly SegmentoNt[],
  catalogo: { anchoCm: number | null; altoCm: number | null },
): { malo: boolean; motivo: string | null } {
  const utiles = filas.filter((f) => f.LinIniX !== f.LinFinX || f.LinIniY !== f.LinFinY);
  if (utiles.length === 0) return { malo: true, motivo: "el original no tiene contorno" };
  if (utiles.length < 4)
    return { malo: true, motivo: `el original tiene sólo ${utiles.length} segmentos` };
  const m = medidaDeSegmentos(utiles);
  if (!m) return { malo: true, motivo: "el aro del contorno original no es del NT" };
  const dif = Math.max(
    catalogo.anchoCm == null ? 0 : Math.abs(m.anchoCm - catalogo.anchoCm),
    catalogo.altoCm == null ? 0 : Math.abs(m.altoCm - catalogo.altoCm),
  );
  if (dif > 0.5)
    return {
      malo: true,
      motivo: `su caja (${m.anchoCm} × ${m.altoCm} cm) difiere ${dif.toFixed(1)} cm del catálogo`,
    };
  return { malo: false, motivo: null };
}

/** Re-recorte AUTOMÁTICO de un original desde su imagen del NT
 *  (`POS/logos/<SUC>/<CLAVE>.jpg`). Regla de colocación confirmada con logos
 *  reales (12-contorno-del-nt.md §Colocación): ese JPG es la caja de los
 *  puntos reescalada de forma uniforme, así que basta medir la tinta y escalar
 *  su caja al ANCHO del catálogo (lo que el NT ya tiene por bueno). */
export function recortarDeNuevo(m: Mascara, aro: number, anchoCm: number): SegmentoNt[] {
  const v = recorteParaElNt(m);
  if (v.length < 3 || !(anchoCm > 0)) return [];
  const c = cajaDePuntos(v);
  const pxPorCm = (c.x1 - c.x0) / anchoCm;
  if (!(pxPorCm > 0)) return [];
  return segmentosDelNt(alLienzoDelNt(v, aro, pxPorCm), aro);
}

/** El recorte que viaja al NT, según la bandera `CONTORNO_PRECISO`. Es el que
 *  usan el pipeline, la pantalla en vivo y la vista «Así viaja al NT». */
export function recorteParaElNt(m: Mascara): Punto[] {
  return CONTORNO_PRECISO ? contornoPreciso(m) : envolverEnOcho(m);
}

/** Los vértices colocados en el lienzo del NT: escala del aro, centro de la caja
 *  en (250, 250), enteros y dentro de 0–499.
 *
 *  `pxPorCmOrigen` es la escala en la que vienen los vértices; si ya vienen a
 *  la holgura del aro (el lienzo de trabajo de 350 lo está) la escala es 1.
 *  La traslación es ENTERA y se aplica tras redondear: así el ancho y el alto
 *  en píxeles —y con ellos la medida en cm— son los mismos antes y después. */
export function alLienzoDelNt(
  vertices: readonly Punto[],
  aro: number,
  pxPorCmOrigen?: number,
): Punto[] {
  if (vertices.length < 3) return [];
  const holgura = holguraDeAro(aro);
  const k = holgura && pxPorCmOrigen ? holgura / pxPorCmOrigen : 1;
  const r = vertices.map((p) => ({ x: Math.round(p.x * k), y: Math.round(p.y * k) }));
  const c = cajaDePuntos(r);
  const dx = CENTRO_DEL_NT - Math.round((c.x0 + c.x1) / 2);
  const dy = CENTRO_DEL_NT - Math.round((c.y0 + c.y1) / 2);
  const lim = (v: number) => Math.min(LIENZO_DEL_NT - 1, Math.max(0, v));
  return sinRepetidosNiColineales(r.map((p) => ({ x: lim(p.x + dx), y: lim(p.y + dy) })));
}

/** Los segmentos cerrados, como filas de `pvuPuntContornoImgLogo`. */
export function segmentosDelNt(vertices: readonly Punto[], aro: number): SegmentoNt[] {
  if (vertices.length < 3) return [];
  return vertices.map((a, i) => {
    const b = vertices[(i + 1) % vertices.length]!;
    return { LinIniX: a.x, LinIniY: a.y, LinFinX: b.x, LinFinY: b.y, Aro: aro };
  });
}

/** Las filas que se MANDAN (`logotipos[].contorno`) desde los segmentos del
 *  resultado: enteros y con su aro. La tabla de pantalla usa ésta misma. */
export function aSegmentosNt(
  s: readonly (Segmento | SegmentoNt)[],
  aro: number | null,
): SegmentoNt[] {
  if (aro == null) return [];
  return s.map((x) =>
    "ini" in x
      ? {
          LinIniX: Math.round(x.ini.x),
          LinIniY: Math.round(x.ini.y),
          LinFinX: Math.round(x.fin.x),
          LinFinY: Math.round(x.fin.y),
          Aro: aro,
        }
      : { ...x },
  );
}

/** Los mismos segmentos en la forma `{ini, fin}` de `xmlDeContorno`. */
export const comoSegmentos = (s: readonly SegmentoNt[]): Segmento[] =>
  s.map((x) => ({ ini: { x: x.LinIniX, y: x.LinIniY }, fin: { x: x.LinFinX, y: x.LinFinY } }));

/** El polígono de unas filas leídas del NT. La tabla no tiene orden y el `_Sel`
 *  no ordena: se encadena LinFin → LinIni (12-contorno-del-nt.md §3). Los
 *  segmentos de largo cero (clics dobles) se saltan. */
export function poligonoDeSegmentos(filas: readonly Omit<SegmentoNt, "Aro">[]): Punto[] {
  const s = filas.filter((f) => f.LinIniX !== f.LinFinX || f.LinIniY !== f.LinFinY);
  if (s.length < 3) return [];
  const usados = new Set<number>([0]);
  const out: Punto[] = [{ x: s[0]!.LinIniX, y: s[0]!.LinIniY }];
  let actual = s[0]!;
  while (usados.size < s.length) {
    const k = s.findIndex(
      (f, i) => !usados.has(i) && f.LinIniX === actual.LinFinX && f.LinIniY === actual.LinFinY,
    );
    if (k < 0) break;
    usados.add(k);
    out.push({ x: s[k]!.LinIniX, y: s[k]!.LinIniY });
    actual = s[k]!;
  }
  // Cadena rota (datos viejos): el orden de las filas, que es lo único que hay.
  return usados.size === s.length ? out : s.map((f) => ({ x: f.LinIniX, y: f.LinIniY }));
}

/** Ancho y alto en cm que el NT calcula de estos segmentos: (máx − mín) /
 *  holgura(aro), truncado (`ManualMedidasEditor.cs:1349`, `:1800-1811`). */
export function medidaDeSegmentos(
  s: readonly SegmentoNt[],
): { anchoCm: number; altoCm: number } | null {
  if (s.length < 3) return null;
  const holgura = holguraDeAro(s[0]!.Aro);
  if (!holgura) return null;
  const v = s.flatMap((f) => [
    { x: f.LinIniX, y: f.LinIniY },
    { x: f.LinFinX, y: f.LinFinY },
  ]);
  const c = cajaDePuntos(v);
  return {
    anchoCm: truncarUnDecimal((c.x1 - c.x0) / holgura),
    altoCm: truncarUnDecimal((c.y1 - c.y0) / holgura),
  };
}

/** Para DIBUJAR estos mismos puntos sobre el recorte: el JPG que viaja es la
 *  caja de los vértices (como *Recortar* del NT, `ManualMedidasEditor.cs:2495`),
 *  así que cada vértice cae en (X − xMin) / ancho, (Y − yMin) / alto. No es otro
 *  cálculo del contorno: es el mismo arreglo, normalizado a 0..1. */
export function normalizadoAlRecorte(s: readonly (Omit<SegmentoNt, "Aro"> | Segmento)[]): Punto[] {
  const v = s.map((f) => ("ini" in f ? { ...f.ini } : { x: f.LinIniX, y: f.LinIniY }));
  if (v.length < 3) return [];
  const c = cajaDePuntos(v);
  const w = c.x1 - c.x0 || 1;
  const h = c.y1 - c.y0 || 1;
  return v.map((p) => ({ x: (p.x - c.x0) / w, y: (p.y - c.y0) / h }));
}

/** Del trazo (ya en px a la holgura del aro) a las filas del NT, en un paso. */
export function contornoParaElNt(vertices: readonly Punto[], aro: number | null): SegmentoNt[] {
  if (aro == null || !holguraDeAro(aro)) return [];
  return segmentosDelNt(alLienzoDelNt(vertices, aro), aro);
}
