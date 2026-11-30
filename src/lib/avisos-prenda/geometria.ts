/* GEOMETRÍA DE LOS AVISOS DE PRENDA (v44 P7, 2026-11-30) · pura, sin DOM.
 *
 * Trabaja en un espacio ISÓTROPO: x en anchos de la foto, y en anchos de la
 * foto también (y = v × 4/3, porque la foto de la vista es 3:4). Sólo ahí un
 * giro conserva ángulos; girar en (u, v) deformaría el rectángulo del logo.
 *
 * Dos pruebas de choque, como pidió el P7:
 *   · SAT (ejes separadores) cuando el polígono es convexo: exacta y barata.
 *   · Recorte Sutherland–Hodgman del polígono contra el rectángulo (que siempre
 *     es convexo) cuando el polígono es cóncavo: el área recortada es exacta
 *     aunque el sujeto sea cóncavo (deja aristas degeneradas de área cero).
 * TOCAR NO ES CHOCAR: compartir sólo un borde o un vértice da área 0 y
 * separación 0, y no avisa. El margen de 0.5 cm ya va dentro del rectángulo. */

export type Punto = readonly [number, number];
export type Poligono = readonly Punto[];

/** Alto/ancho de la foto de una vista: `FRANJA_ALTO_POR_ANCHO` de
 *  `escena-de-prenda.ts:74` (la eval comprueba que no se separen). Se copia
 *  para que este módulo no cargue la escena entera. */
export const ALTO_POR_ANCHO = 4 / 3;

/** Holgura numérica para «tocar no es chocar». */
const EPS = 1e-9;
/** Área común por debajo de la cual es ruido de redondeo de un toque (en
 *  anchos de foto²: 1e-12 ≈ un cuadro de 0.001 % de lado). */
const AREA_MINIMA = 1e-12;

/** (u, v) normalizado 0–1 de la foto → espacio isótropo. */
export const aIsotropo = (p: Punto): Punto => [p[0], p[1] * ALTO_POR_ANCHO];
/** Espacio isótropo → (u, v) normalizado. */
export const deIsotropo = (p: Punto): Punto => [p[0], p[1] / ALTO_POR_ANCHO];

/** Área con signo (positiva = antihoraria en ejes y-arriba). */
export function areaConSigno(pol: Poligono): number {
  let a = 0;
  for (let i = 0; i < pol.length; i++) {
    const [x1, y1] = pol[i]!;
    const [x2, y2] = pol[(i + 1) % pol.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export const area = (pol: Poligono): number => Math.abs(areaConSigno(pol));

/** `true` si todos los giros van del mismo lado (colineales se toleran). */
export function esConvexo(pol: Poligono): boolean {
  if (pol.length < 3) return false;
  let signo = 0;
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i]!;
    const b = pol[(i + 1) % pol.length]!;
    const c = pol[(i + 2) % pol.length]!;
    const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(z) < 1e-15) continue;
    const s = Math.sign(z);
    if (signo === 0) signo = s;
    else if (s !== signo) return false;
  }
  return signo !== 0;
}

/** Las cuatro esquinas de un rectángulo de centro (cx, cy) girado `giroGrados`
 *  como `rotate()` de CSS (horario en pantalla, y hacia abajo). */
export function rectanguloGirado(
  cx: number,
  cy: number,
  ancho: number,
  alto: number,
  giroGrados = 0,
): Punto[] {
  const t = (giroGrados * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const a = ancho / 2;
  const b = alto / 2;
  return (
    [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ] as const
  ).map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c] as Punto);
}

function proyectar(pol: Poligono, ex: number, ey: number): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const [x, y] of pol) {
    const d = x * ex + y * ey;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/** SAT entre dos convexos. `penetracion` = el menor traslape entre todos los
 *  ejes (≤ 0 si están separados o sólo se tocan). */
export function sat(a: Poligono, b: Poligono): { choca: boolean; penetracion: number } {
  let menor = Infinity;
  for (const pol of [a, b]) {
    for (let i = 0; i < pol.length; i++) {
      const p = pol[i]!;
      const q = pol[(i + 1) % pol.length]!;
      const nx = -(q[1] - p[1]);
      const ny = q[0] - p[0];
      const largo = Math.hypot(nx, ny);
      if (largo < 1e-15) continue;
      const [a0, a1] = proyectar(a, nx / largo, ny / largo);
      const [b0, b1] = proyectar(b, nx / largo, ny / largo);
      const traslape = Math.min(a1, b1) - Math.max(a0, b0);
      if (traslape < menor) menor = traslape;
      if (traslape <= EPS) return { choca: false, penetracion: traslape };
    }
  }
  return { choca: true, penetracion: menor };
}

/** Sutherland–Hodgman: `sujeto` (cualquiera, también cóncavo) recortado por
 *  `recorte` (convexo, en cualquier orientación). */
export function recortar(sujeto: Poligono, recorte: Poligono): Punto[] {
  const orient = Math.sign(areaConSigno(recorte)) || 1;
  const dentro = (p: Punto, a: Punto, b: Punto) =>
    orient * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
  const cruce = (p: Punto, q: Punto, a: Punto, b: Punto): Punto => {
    const a1 = b[1] - a[1];
    const b1 = a[0] - b[0];
    const c1 = a1 * a[0] + b1 * a[1];
    const a2 = q[1] - p[1];
    const b2 = p[0] - q[0];
    const c2 = a2 * p[0] + b2 * p[1];
    const det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < 1e-18) return p;
    return [(b2 * c1 - b1 * c2) / det, (a1 * c2 - a2 * c1) / det];
  };
  let salida: Punto[] = [...sujeto];
  for (let i = 0; i < recorte.length && salida.length > 0; i++) {
    const a = recorte[i]!;
    const b = recorte[(i + 1) % recorte.length]!;
    const entrada = salida;
    salida = [];
    for (let j = 0; j < entrada.length; j++) {
      const p = entrada[j]!;
      const q = entrada[(j + 1) % entrada.length]!;
      const pd = dentro(p, a, b);
      const qd = dentro(q, a, b);
      if (pd) {
        salida.push(p);
        if (!qd) salida.push(cruce(p, q, a, b));
      } else if (qd) salida.push(cruce(p, q, a, b));
    }
  }
  return salida;
}

/** Área común entre un convexo (el rectángulo del logo) y cualquier polígono. */
export const areaDeInterseccion = (convexo: Poligono, pol: Poligono): number => {
  const r = recortar(pol, convexo);
  return r.length < 3 ? 0 : area(r);
};

/** ¿El rectángulo (convexo) se encima con el polígono? SAT si el polígono es
 *  convexo; si no, área recortada > 0. Tocar el borde no cuenta. */
export function seEncima(rect: Poligono, pol: Poligono): boolean {
  if (pol.length < 3) return false;
  if (esConvexo(pol)) return sat(rect, pol).choca;
  return areaDeInterseccion(rect, pol) > AREA_MINIMA;
}
