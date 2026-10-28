/* TrueView propio: cada puntada pintada como un hilo.
 *
 * No es una textura sobre el arte (eso ya lo hace `bordado-render.ts` para la
 * vista de firma): aquí se pinta la lista de puntadas REAL del diseño, una por
 * una, en el orden en que la máquina las borda. Por eso lo que se ve es lo que
 * va a salir: la dirección del tatami, el desfase entre filas, el satín que
 * gira con la letra, la base que asoma si la cara no cubre.
 *
 * Cada puntada es una cápsula (un cilindro acostado con puntas redondas):
 *
 *   - sombreado cilíndrico: la normal sale del eje del hilo hacia afuera, así
 *     que el centro del hilo da a la luz y las orillas se oscurecen;
 *   - brillo anisotrópico (Kajiya-Kay): el hilo de bordado es de filamento
 *     brillante y brilla a lo LARGO, en una franja, no en un punto;
 *   - el hilo se hunde en las perforaciones: se oscurece hacia las puntas;
 *   - variación de tono por puntada (±4 %), determinista, para que el relleno
 *     no se vea plástico;
 *   - sombra suave desplazada sobre lo que ya estaba (tela o hilo de abajo):
 *     es la oclusión entre capas, y la que hace que una letra encima del fondo
 *     se lea en relieve.
 *
 * MÓDULO PURO: sin canvas. Pinta en un `Float32Array` propio y devuelve RGBA
 * de 8 bits con alfa (fuera del bordado es transparente, para pegarlo en la
 * prenda). Corre igual en Node y en el navegador; quien quiera PNG lo
 * codifica con lo que tenga (sharp en scripts, canvas en el navegador). */

import type { Diseno } from "@/lib/puntadas/diseno";

export type OpcionesTrueView = {
  /** Resolución de salida. 128 ppp por omisión, como el TrueView de Wilcom. */
  dpi?: number;
  /** Supermuestreo por eje: se pinta a dpi×s y se promedia. 3 por omisión: a
   *  128 ppp un hilo mide 2 px y sin supermuestreo se ve escalonado. */
  supermuestreo?: number;
  /** Ancho visible del hilo aplastado. Hilo 40 ≈ 0.25 mm de diámetro, que se
   *  aplasta al tensarse; 0.42 mm hace que filas a 0.38–0.40 mm se toquen. */
  hiloMm?: number;
  /** Margen alrededor del diseño, para que la sombra no se corte. */
  margenMm?: number;
  /** Dibujar también lo que va DEBAJO de la cara: la base y los traslados
   *  (que se rutean para quedar tapados). Apagado por omisión, como el
   *  TrueView de Wilcom: a 128 ppp el poco hilo de base que asoma entre dos
   *  filas se leía como una raya que en la tela no se ve. Prenderlo sirve
   *  para revisar la base. */
  conBase?: boolean;
};

export type ImagenTrueView = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  /** Dónde cae el (0,0) del diseño en la imagen, y la escala. */
  origenMm: { x: number; y: number };
  pxPorMm: number;
};

/* Luz: arriba a la izquierda y un poco de frente (Y hacia abajo en imagen). */
const LUZ = (() => {
  const v = [-0.45, -0.6, 0.66];
  const n = Math.hypot(v[0]!, v[1]!, v[2]!);
  return [v[0]! / n, v[1]! / n, v[2]! / n] as const;
})();
const MEDIO = (() => {
  const v = [LUZ[0], LUZ[1], LUZ[2] + 1];
  const n = Math.hypot(v[0]!, v[1]!, v[2]!);
  return [v[0]! / n, v[1]! / n, v[2]! / n] as const;
})();

/** Ruido determinista por puntada (hash entero). */
function ruido(i: number): number {
  let h = (i * 2654435761) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return (h % 10007) / 10007;
}

/** A lineal (las cuentas de luz se hacen en luz, no en sRGB). */
const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const srgb = (v: number) => {
  const c = Math.max(0, Math.min(1, v));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
};

export function pintarTrueView(diseno: Diseno, opciones: OpcionesTrueView = {}): ImagenTrueView {
  const dpi = opciones.dpi ?? 128;
  const ss = Math.max(1, Math.round(opciones.supermuestreo ?? 3));
  const hilo = opciones.hiloMm ?? 0.42;
  const margen = opciones.margenMm ?? 1;
  const conBase = opciones.conBase ?? false;
  const pxMm = (dpi / 25.4) * ss;

  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of diseno.comandos)
    if (c.tipo === "stitch") {
      x0 = Math.min(x0, c.x);
      y0 = Math.min(y0, c.y);
      x1 = Math.max(x1, c.x);
      y1 = Math.max(y1, c.y);
    }
  if (!Number.isFinite(x0)) {
    return {
      data: new Uint8ClampedArray(4),
      width: 1,
      height: 1,
      origenMm: { x: 0, y: 0 },
      pxPorMm: dpi / 25.4,
    };
  }
  const ox = x0 - margen;
  const oy = y0 - margen;
  const W = Math.ceil(((x1 - x0 + 2 * margen) * pxMm) / ss) * ss;
  const H = Math.ceil(((y1 - y0 + 2 * margen) * pxMm) / ss) * ss;
  /* Premultiplicado: r, g, b, a. */
  const buf = new Float32Array(W * H * 4);

  const radio = (hilo / 2) * pxMm;
  const sombraDx = 0.06 * pxMm;
  const sombraDy = 0.1 * pxMm;
  const sombraR = radio * 1.6;

  /* Color de cada parada, en lineal. */
  const colorDeObjeto = (objeto: number | undefined): [number, number, number] => {
    const o = objeto === undefined ? undefined : diseno.objetos[objeto];
    const parada = o ? diseno.paradas.find((p) => p.color === o.color) : undefined;
    const rgb = parada?.rgb ?? [128, 128, 128];
    return [lin(rgb[0]), lin(rgb[1]), lin(rgb[2])];
  };

  const pintarSombra = (ax: number, ay: number, bx: number, by: number) => {
    const sx = ax + sombraDx;
    const sy = ay + sombraDy;
    const tx = bx + sombraDx;
    const ty = by + sombraDy;
    const vx = tx - sx;
    const vy = ty - sy;
    const L2 = vx * vx + vy * vy || 1;
    const xa = Math.max(0, Math.floor(Math.min(sx, tx) - sombraR));
    const xb = Math.min(W - 1, Math.ceil(Math.max(sx, tx) + sombraR));
    const ya = Math.max(0, Math.floor(Math.min(sy, ty) - sombraR));
    const yb = Math.min(H - 1, Math.ceil(Math.max(sy, ty) + sombraR));
    for (let py = ya; py <= yb; py += 1)
      for (let px = xa; px <= xb; px += 1) {
        const qx = px + 0.5 - sx;
        const qy = py + 0.5 - sy;
        const t = Math.max(0, Math.min(1, (qx * vx + qy * vy) / L2));
        const d = Math.hypot(qx - t * vx, qy - t * vy);
        if (d >= sombraR) continue;
        const k = 1 - d / sombraR;
        const a = 0.28 * k * k;
        const i = (py * W + px) * 4;
        /* Sombra = negro con alfa `a`, sobre lo que haya. */
        buf[i] = buf[i]! * (1 - a);
        buf[i + 1] = buf[i + 1]! * (1 - a);
        buf[i + 2] = buf[i + 2]! * (1 - a);
        buf[i + 3] = a + buf[i + 3]! * (1 - a);
      }
  };

  /** `debajo`: base y traslados. Quedan bajo la cara, a la sombra: sin
   *  brillo y más oscuros. Sin esto, el poco hilo de base que asoma entre dos
   *  filas de cara brillaba como una raya (su dirección es la que más brilla). */
  const pintarHilo = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    base: [number, number, number],
    tono: number,
    debajo: boolean,
  ) => {
    const vx = bx - ax;
    const vy = by - ay;
    const L = Math.hypot(vx, vy) || 1e-6;
    const L2 = L * L;
    const tx = vx / L;
    const ty = vy / L;
    /* Kajiya-Kay: el brillo depende del ángulo entre el hilo y el medio
     * vector, no de la normal; da la franja de brillo a lo largo. */
    const th = tx * MEDIO[0] + ty * MEDIO[1];
    const kk = Math.sqrt(Math.max(0, 1 - th * th)) ** 60;
    const xa = Math.max(0, Math.floor(Math.min(ax, bx) - radio - 1));
    const xb = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + radio + 1));
    const ya = Math.max(0, Math.floor(Math.min(ay, by) - radio - 1));
    const yb = Math.min(H - 1, Math.ceil(Math.max(ay, by) + radio + 1));
    for (let py = ya; py <= yb; py += 1)
      for (let px = xa; px <= xb; px += 1) {
        const qx = px + 0.5 - ax;
        const qy = py + 0.5 - ay;
        const t = Math.max(0, Math.min(1, (qx * vx + qy * vy) / L2));
        const nx = (qx - t * vx) / radio;
        const ny = (qy - t * vy) / radio;
        const r2 = nx * nx + ny * ny;
        if (r2 >= 1.2) continue;
        const cobertura = Math.max(0, Math.min(1, (1 - Math.sqrt(r2)) * radio + 0.5));
        if (cobertura <= 0) continue;
        const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, r2)));
        const difusa = Math.max(0, nx * LUZ[0] + ny * LUZ[1] + nz * LUZ[2]);
        const nh = Math.max(0, nx * MEDIO[0] + ny * MEDIO[1] + nz * MEDIO[2]);
        /* El hilo se hunde en la perforación: más oscuro en las puntas. */
        const e = Math.min(t, 1 - t) * L;
        const hundido = 0.74 + 0.26 * Math.min(1, e / (radio * 2.5));
        const brillo = debajo ? 0 : 0.38 * kk * nh ** 2 + 0.1 * nh ** 24;
        const luz = (0.42 + 0.72 * difusa) * hundido * tono * (debajo ? 0.55 : 1);
        const i = (py * W + px) * 4;
        const a = cobertura;
        buf[i] = (base[0] * luz + brillo) * a + buf[i]! * (1 - a);
        buf[i + 1] = (base[1] * luz + brillo) * a + buf[i + 1]! * (1 - a);
        buf[i + 2] = (base[2] * luz + brillo) * a + buf[i + 2]! * (1 - a);
        buf[i + 3] = a + buf[i + 3]! * (1 - a);
      }
  };

  let previo: { x: number; y: number } | null = null;
  diseno.comandos.forEach((c, n) => {
    if (c.tipo !== "stitch") {
      /* Tras un salto el hilo arranca donde cayó; tras un corte, no hay hilo. */
      previo = c.tipo === "jump" ? { x: (c.x - ox) * pxMm, y: (c.y - oy) * pxMm } : null;
      return;
    }
    const p = { x: (c.x - ox) * pxMm, y: (c.y - oy) * pxMm };
    if (previo && (conBase || c.capa === "cara")) {
      const base = colorDeObjeto(c.objeto);
      const tono = 0.96 + 0.08 * ruido(n);
      pintarSombra(previo.x, previo.y, p.x, p.y);
      pintarHilo(previo.x, previo.y, p.x, p.y, base, tono, c.capa !== "cara");
    }
    previo = p;
  });

  /* Promedio ss×ss y vuelta a sRGB, des-premultiplicando. */
  const w = W / ss;
  const h = H / ss;
  const data = new Uint8ClampedArray(w * h * 4);
  const n2 = ss * ss;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let j = 0; j < ss; j += 1)
        for (let k = 0; k < ss; k += 1) {
          const i = ((y * ss + j) * W + (x * ss + k)) * 4;
          r += buf[i]!;
          g += buf[i + 1]!;
          b += buf[i + 2]!;
          a += buf[i + 3]!;
        }
      const o = (y * w + x) * 4;
      if (a <= 0) continue;
      data[o] = srgb(r / a);
      data[o + 1] = srgb(g / a);
      data[o + 2] = srgb(b / a);
      data[o + 3] = Math.round((255 * a) / n2);
    }
  return { data, width: w, height: h, origenMm: { x: ox, y: oy }, pxPorMm: pxMm / ss };
}
