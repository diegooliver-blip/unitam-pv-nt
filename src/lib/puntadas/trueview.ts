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
  /** PEGADO A LA TELA (2026-10-28, Diego: «que se vea PEGADO o PLASMADO»).
   *  Sombra de contacto suave bajo todo el bordado (lo que lo separa de la
   *  foto de la prenda) y un relieve de conjunto: el bordado es un cojín, más
   *  alto al centro de cada forma y hundido en la orilla, con su luz arriba a
   *  la izquierda como la del hilo. Apagado por omisión: el TrueView suelto
   *  (la hoja tipo Wilcom) no lleva tela debajo. */
  sobreTela?: boolean;
};

/** Paso de la torsión del hilo (una vuelta de los filamentos), en mm. */
export const TORSION_MM = 0.5;

/** Cuánto pesa la sombra de contacto y el relieve en `sobreTela`. */
export const CONTACTO = {
  /** Corrimiento de la sombra (la luz viene de arriba a la izquierda). */
  dxMm: 0.15,
  dyMm: 0.35,
  /** Radio del difuminado de la sombra. */
  difuminadoMm: 0.8,
  /** Opacidad máxima de la sombra bajo una forma grande. */
  opacidad: 0.5,
  /** Radio del cojín: qué tanto se redondea la orilla de cada forma. */
  cojinMm: 0.6,
  /** Cuánto sube o baja la luz el relieve (fracción). */
  relieve: 0.22,
} as const;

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
  const sobreTela = opciones.sobreTela ?? false;
  /* La sombra de contacto necesita lugar para caer: corrimiento + difuminado. */
  const margen = Math.max(
    opciones.margenMm ?? 1,
    sobreTela ? CONTACTO.dyMm + 2 * CONTACTO.difuminadoMm + 0.2 : 0,
  );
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
  const pasoTorsion = TORSION_MM * pxMm;
  /* La sombra entre filas: cada puntada oscurece lo que tapa, un poco abajo
   * a la derecha (contra la luz). Es lo que hace que una fila se lea encima
   * de la otra y el relleno tenga surcos, no una lámina. */
  const sombraDx = 0.08 * pxMm;
  const sombraDy = 0.14 * pxMm;
  const sombraR = radio * 1.7;

  /* Color de cada parada, en lineal. */
  const colorDeObjeto = (objeto: number | undefined): [number, number, number] => {
    const o = objeto === undefined ? undefined : diseno.objetos[objeto];
    const parada = o ? diseno.paradas.find((p) => p.color === o.color) : undefined;
    const rgb = parada?.rgb ?? [128, 128, 128];
    return [lin(rgb[0]), lin(rgb[1]), lin(rgb[2])];
  };

  /** `alto`: 1 para el relleno; más para lo que monta encima (los bordes),
   *  que proyecta una sombra más larga y más oscura sobre el relleno. */
  const pintarSombra = (ax: number, ay: number, bx: number, by: number, alto = 1) => {
    const sx = ax + sombraDx * alto;
    const sy = ay + sombraDy * alto;
    const tx = bx + sombraDx * alto;
    const ty = by + sombraDy * alto;
    const vx = tx - sx;
    const vy = ty - sy;
    const L2 = vx * vx + vy * vy || 1;
    const xa = Math.max(0, Math.floor(Math.min(sx, tx) - sombraR * alto));
    const xb = Math.min(W - 1, Math.ceil(Math.max(sx, tx) + sombraR * alto));
    const ya = Math.max(0, Math.floor(Math.min(sy, ty) - sombraR * alto));
    const yb = Math.min(H - 1, Math.ceil(Math.max(sy, ty) + sombraR * alto));
    for (let py = ya; py <= yb; py += 1)
      for (let px = xa; px <= xb; px += 1) {
        const qx = px + 0.5 - sx;
        const qy = py + 0.5 - sy;
        const t = Math.max(0, Math.min(1, (qx * vx + qy * vy) / L2));
        const d = Math.hypot(qx - t * vx, qy - t * vy);
        if (d >= sombraR * alto) continue;
        const k = 1 - d / (sombraR * alto);
        const a = Math.min(0.6, 0.36 * alto) * k * k;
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
        const brillo = debajo ? 0 : 0.5 * kk * nh ** 2 + 0.14 * nh ** 24;
        /* Sombreado cilíndrico marcado: además de la luz difusa, la orilla
         * del hilo (nz → 0) se va a la sombra, así cada hebra se lee redonda. */
        const cilindro = 0.58 + 0.42 * nz;
        /* Torsión del hilo: el hilo de bordado son filamentos torcidos; de
         * cerca se ven franjas en diagonal a lo largo de la hebra (paso
         * `TORSION_MM`). Sólo en la cara: la base va a la sombra. */
        const s = t * L;
        const across = (qx * -ty + qy * tx) / radio;
        const torsion = debajo
          ? 1
          : 0.9 + 0.1 * Math.cos(2 * Math.PI * (s / pasoTorsion + 0.5 * across));
        const luz =
          (0.3 + 0.85 * difusa) * cilindro * hundido * tono * torsion * (debajo ? 0.55 : 1);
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
      const encima = c.objeto !== undefined && diseno.objetos[c.objeto]?.encima;
      pintarSombra(previo.x, previo.y, p.x, p.y, encima ? 1.6 : 1);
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
  if (sobreTela) pegarALaTela(data, w, h, pxMm / ss);
  return { data, width: w, height: h, origenMm: { x: ox, y: oy }, pxPorMm: pxMm / ss };
}

/** Difuminado de caja separable, tres pasadas (≈ gaussiano). */
function difuminar(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const rad = Math.max(1, Math.round(r));
  /* Copia: las pasadas se alternan entre dos arreglos y no tocan `src`. */
  let a = Float32Array.from(src);
  let b = new Float32Array(src.length);
  const pasada = (de: Float32Array, a2: Float32Array, horizontal: boolean) => {
    const n = horizontal ? w : h;
    const m = horizontal ? h : w;
    const paso = horizontal ? 1 : w;
    const linea = horizontal ? w : 1;
    const ventana = 2 * rad + 1;
    for (let j = 0; j < m; j += 1) {
      const base = j * linea;
      let suma = 0;
      /* Fuera de la imagen cuenta como cero (transparente). */
      for (let k = 0; k <= rad && k < n; k += 1) suma += de[base + k * paso]!;
      for (let i = 0; i < n; i += 1) {
        a2[base + i * paso] = suma / ventana;
        const sale = i - rad;
        const entra = i + rad + 1;
        if (sale >= 0) suma -= de[base + sale * paso]!;
        if (entra < n) suma += de[base + entra * paso]!;
      }
    }
  };
  for (let k = 0; k < 3; k += 1) {
    pasada(a, b, true);
    [a, b] = [b, a];
    pasada(a, b, false);
    [a, b] = [b, a];
  }
  return a;
}

/** Sombra de contacto y relieve de conjunto, sobre la imagen ya en sRGB con
 *  alfa. El color sigue siendo el del hilo: el relieve sólo lo aclara u
 *  oscurece, y la sombra es negro con alfa DEBAJO del bordado. */
function pegarALaTela(data: Uint8ClampedArray, w: number, h: number, pxPorMm: number) {
  const n = w * h;
  const alfa = new Float32Array(n);
  for (let i = 0; i < n; i += 1) alfa[i] = data[i * 4 + 3]! / 255;

  /* Relieve: la altura es el alfa difuminado (cojín); su pendiente contra la
   * luz aclara la orilla de arriba a la izquierda y oscurece la de abajo. */
  const rCojin = CONTACTO.cojinMm * pxPorMm;
  const altura = difuminar(alfa, w, h, rCojin / 1.7);
  const norm = 2 * rCojin;
  const lx = -0.6;
  const ly = -0.8;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (alfa[i]! <= 0) continue;
      const gx =
        (altura[y * w + Math.min(w - 1, x + 1)]! - altura[y * w + Math.max(0, x - 1)]!) / 2;
      const gy =
        (altura[Math.min(h - 1, y + 1) * w + x]! - altura[Math.max(0, y - 1) * w + x]!) / 2;
      const pendiente = Math.max(-1, Math.min(1, -(gx * lx + gy * ly) * norm));
      const f = 1 + CONTACTO.relieve * pendiente;
      const o = i * 4;
      data[o] = data[o]! * f;
      data[o + 1] = data[o + 1]! * f;
      data[o + 2] = data[o + 2]! * f;
    }

  /* Sombra de contacto: el alfa corrido y difuminado, debajo. */
  const dx = Math.round(CONTACTO.dxMm * pxPorMm);
  const dy = Math.round(CONTACTO.dyMm * pxPorMm);
  const corrido = new Float32Array(n);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const sx = x - dx;
      const sy = y - dy;
      if (sx >= 0 && sy >= 0 && sx < w && sy < h) corrido[y * w + x] = alfa[sy * w + sx]!;
    }
  const sombra = difuminar(corrido, w, h, (CONTACTO.difuminadoMm * pxPorMm) / 1.7);
  for (let i = 0; i < n; i += 1) {
    const a = alfa[i]!;
    const s = Math.min(1, sombra[i]!) * CONTACTO.opacidad;
    const fuera = s * (1 - a);
    const total = a + fuera;
    if (total <= 0) continue;
    const o = i * 4;
    /* El hilo encima, la sombra (negro) debajo: el color se diluye con negro
     * sólo en la parte que no cubre el hilo. */
    const k = a / total;
    data[o] = data[o]! * k;
    data[o + 1] = data[o + 1]! * k;
    data[o + 2] = data[o + 2]! * k;
    data[o + 3] = Math.round(255 * total);
  }
}
