/* EL FONDO LISO DEL ARTE PLANO, antes del motor HD (vista-bordada.worker.ts).
 *
 * Funciones puras (sin `self` ni OffscreenCanvas) para poder probarlas fuera
 * del worker: evals/datos/reglas-vista-bordada-fondo-liso.ts. */

type Pixeles = { data: Uint8ClampedArray; width: number; height: number };

/** ¿Trae alfa de verdad? (más del 2 % de píxeles transparentes). */
export function traeAlfa(d: Uint8ClampedArray): boolean {
  let t = 0;
  for (let i = 3; i < d.length; i += 16) if (d[i]! < 250) t++;
  return t / (d.length / 16) > 0.02;
}

/** Claro como el papel: el mismo criterio que `quitarFondoConectado` del
 *  motor (nucleo.ts): ningún canal bajo 206 y casi sin tinte. */
function esClaro(r: number, g: number, b: number): boolean {
  const mn = Math.min(r, g, b),
    mx = Math.max(r, g, b);
  return mn > 205 && mx - mn < 40;
}

/** Fondo liso CLARO → alfa: color mediano de las esquinas, borde suave entre
 *  24 y 64 de distancia. Sólo para arte plano sin alfa (el motor necesita la
 *  figura).
 *
 *  Si las esquinas NO son claras no se quita nada (2026-11-16, v77 «la marca
 *  del estudio nunca tiene tinta»): un logotipo de PLACA (rectángulo de color
 *  con letras caladas) recortado al ras llega opaco y sus esquinas son la
 *  placa misma; quitar «el color de las esquinas» borraba la placa y sólo
 *  quedaban las letras blancas, un contorno tenue sin tinta. Es el contrato del
 *  motor: un arte opaco sólo pierde el claro (papel) que toca el marco.
 *  Devuelve si quitó algo. */
export function quitarFondoLiso(img: Pixeles): boolean {
  const { data: d, width: w, height: h } = img;
  const k = Math.max(2, Math.round(Math.min(w, h) * 0.04));
  const R: number[] = [],
    G: number[] = [],
    B: number[] = [];
  for (const [x0, y0] of [
    [0, 0],
    [w - k, 0],
    [0, h - k],
    [w - k, h - k],
  ] as const)
    for (let y = y0; y < y0 + k; y++)
      for (let x = x0; x < x0 + k; x++) {
        const i = (y * w + x) * 4;
        R.push(d[i]!);
        G.push(d[i + 1]!);
        B.push(d[i + 2]!);
      }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1] ?? 255;
  const r0 = med(R),
    g0 = med(G),
    b0 = med(B);
  if (!esClaro(r0, g0, b0)) return false;
  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.hypot(d[i]! - r0, d[i + 1]! - g0, d[i + 2]! - b0);
    const a = Math.max(0, Math.min(1, (dist - 24) / 40));
    d[i + 3] = Math.round(d[i + 3]! * a);
  }
  return true;
}
