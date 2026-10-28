/* Del arte a capas de hilo POR SUS BORDES (Diego, 2026-10-28).
 *
 * «Antes de convertir a puntadas, marcar exactamente los BORDES… cada región
 * cerrada por bordes = un objeto. Los bordes se bordan como contorno y lo de
 * adentro se rellena con el color de esa región del arte.» El trazo por
 * colores (`compilarVector`) aplanaba el arte a ≤ 8 colores y perdía el
 * detalle fino (los ojos del osito) y los degradados (Kingston) salían en
 * manchas. Aquí:
 *
 *  1. BORDES con la misma lógica con que la plataforma corta el logotipo
 *     (`mascara.ts`): la orilla del recorte (alfa ≥ 128, el mismo umbral que la
 *     vista actual) y, adentro, todo salto de color de más de
 *     `TOLERANCIA_POR_PASO` (12, el número que en `mascara.ts` separa «el
 *     borde suavizado de una figura» —decenas por píxel— de «un degradado» —
 *     de una a cinco—). Se mide sobre el arte suavizado 3 × 3 para que el
 *     ruido de la foto no cuente como borde.
 *  2. REGIONES: lo que queda entre bordes, por componentes conexas. Cada una
 *     toma el color MEDIO de sus píxeles del arte; si es un degradado (rango
 *     de luminosidad grande), se parte en bandas por tono, cada banda con su
 *     color medio. No se inventa ningún color.
 *  3. De cada salto sólo el lado OSCURO es borde, y toma el color de su
 *     propio píxel del arte: la línea negra del ojo sale negra, la orilla de
 *     una letra roja sale roja. Van encima del relleno, como el contorno de Wilcom;
 *     su grosor decide la puntada (corrida si es fino, satín si no) en
 *     `generadores.ts`. Nunca se juntan ni se tiran (`detalle`).
 *  4. HILOS: colores a menos de `DELTA_E_MISMO_HILO` (CIE76) son el mismo hilo;
 *     a lo más `MAXIMO_DE_HILOS` (12, el tope del ERP).
 *  5. Cada máscara (hilo × relleno/borde) se vectoriza siguiendo las orillas
 *     de los píxeles —anillos exactos, con sus huecos— y se simplifica a
 *     medio píxel.
 *
 * MÓDULO PURO. */

import { aLab, DELTA_E_MISMO_HILO } from "@/lib/hilos-mapa";
import { simplificarAnillo } from "@/lib/vector/post-proceso";
import { formasDeContornos, type CapaDeHilo, type Pt } from "@/lib/puntadas/geometria";

export type ImagenRgba = { data: Uint8ClampedArray; width: number; height: number };

/** `mascara.ts`: salto por píxel que ya es borde y no degradado. */
export const TOLERANCIA_POR_PASO = 12;
/** El mismo umbral de «dentro del logotipo» que la vista actual. */
export const ALFA_DENTRO = 128;
/** Tope de hilos del ERP (más de 12 colores bloquea el alta). */
export const MAXIMO_DE_HILOS = 12;
/** Un degradado se parte en bandas de este rango de luminosidad (L*). */
export const BANDA_L = 22;
/** Regiones de menos de esto (mm²) no son relleno: se vuelven borde. */
export const REGION_MINIMA_MM2 = 0.25;

export type CapaPorBordes = CapaDeHilo;

export type ArtePorBordes = {
  capas: CapaPorBordes[];
  /** Caja de la tinta (px de la imagen) y su ancho real en mm. */
  caja: { x0: number; y0: number; x1: number; y1: number };
  anchoTintaMm: number;
  /** Píxeles de borde del arte (para medir cuánto borde cubren las puntadas). */
  bordes: Uint8Array;
  ancho: number;
  alto: number;
  regiones: number;
};

type Rgb = { r: number; g: number; b: number };
const hex = (c: Rgb) =>
  `#${[c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const luz = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Componentes conexas de `m` (4 u 8 vecinos). Devuelve etiqueta por píxel
 *  (-1 fuera) y cuántas hay. */
function componentes(m: Uint8Array, w: number, h: number, ocho: boolean) {
  const et = new Int32Array(w * h).fill(-1);
  const pila: number[] = [];
  let n = 0;
  for (let i = 0; i < w * h; i += 1) {
    if (!m[i] || et[i] !== -1) continue;
    et[i] = n;
    pila.push(i);
    while (pila.length) {
      const p = pila.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          if ((dx === 0 && dy === 0) || (!ocho && dx !== 0 && dy !== 0)) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (m[q] && et[q] === -1) {
            et[q] = n;
            pila.push(q);
          }
        }
    }
    n += 1;
  }
  return { et, n };
}

/** Anillos de una máscara, siguiendo las orillas de los píxeles. Exteriores
 *  con área positiva (horario con Y hacia abajo), huecos con negativa. */
export function anillosDeMascara(
  m: Uint8Array,
  w: number,
  h: number,
): { puntos: Pt[]; hueco: boolean }[] {
  const W1 = w + 1;
  const de: number[] = [];
  const a: number[] = [];
  const dentro = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      if (!dentro(x, y)) continue;
      const lado = (x0: number, y0: number, x1: number, y1: number) => {
        de.push(y0 * W1 + x0);
        a.push(y1 * W1 + x1);
      };
      if (!dentro(x, y - 1)) lado(x, y, x + 1, y);
      if (!dentro(x + 1, y)) lado(x + 1, y, x + 1, y + 1);
      if (!dentro(x, y + 1)) lado(x + 1, y + 1, x, y + 1);
      if (!dentro(x - 1, y)) lado(x, y + 1, x, y);
    }
  const salen = new Map<number, number[]>();
  de.forEach((d, i) => {
    const l = salen.get(d);
    if (l) l.push(i);
    else salen.set(d, [i]);
  });
  const usado = new Uint8Array(de.length);
  const anillos: { puntos: Pt[]; hueco: boolean }[] = [];
  const pt = (c: number): Pt => ({ x: c % W1, y: Math.floor(c / W1) });
  for (let i0 = 0; i0 < de.length; i0 += 1) {
    if (usado[i0]) continue;
    const puntos: Pt[] = [];
    let i = i0;
    for (;;) {
      usado[i] = 1;
      puntos.push(pt(de[i]!));
      const opciones = (salen.get(a[i]!) ?? []).filter((j) => !usado[j]);
      if (opciones.length === 0) break;
      let j = opciones[0]!;
      if (opciones.length > 1) {
        /* Esquina en silla (dos píxeles en diagonal): se da vuelta a la
         * IZQUIERDA, hacia el otro píxel, así los píxeles que se tocan en
         * diagonal quedan en el mismo anillo (8 vecinos). Con vuelta a la
         * derecha, la orilla de un píxel de ancho de un óvalo salía en cientos
         * de pedacitos, cada uno con su corte. */
        const p0 = pt(de[i]!);
        const p1 = pt(a[i]!);
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        j =
          opciones.find((k) => {
            const q = pt(a[k]!);
            const ex = q.x - p1.x;
            const ey = q.y - p1.y;
            return dx * ey - dy * ex < 0;
          }) ?? j;
      }
      i = j;
    }
    if (puntos.length < 4) continue;
    let s = 0;
    for (let k = 0; k < puntos.length; k += 1) {
      const p = puntos[k]!;
      const q = puntos[(k + 1) % puntos.length]!;
      s += p.x * q.y - q.x * p.y;
    }
    anillos.push({ puntos, hueco: s < 0 });
  }
  return anillos;
}

export function capasPorBordes(
  img: ImagenRgba,
  o: { anchoDeLaImagenMm: number },
): ArtePorBordes | null {
  const { data, width: w, height: h } = img;
  const n = w * h;
  const dentro = new Uint8Array(n);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i += 1)
    if (data[i * 4 + 3]! >= ALFA_DENTRO) {
      dentro[i] = 1;
      const x = i % w;
      const y = (i - x) / w;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + 1);
      y1 = Math.max(y1, y + 1);
    }
  if (!Number.isFinite(x0)) return null;
  const mmPorPx = o.anchoDeLaImagenMm / w;
  const anchoTintaMm = (x1 - x0) * mmPorPx;

  /* Arte suavizado 3 × 3 (sólo con vecinos de adentro). */
  const suave = new Float32Array(n * 3);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (!dentro[i]) continue;
      let r = 0;
      let g = 0;
      let b = 0;
      let k = 0;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (!dentro[q]) continue;
          r += data[q * 4]!;
          g += data[q * 4 + 1]!;
          b += data[q * 4 + 2]!;
          k += 1;
        }
      suave[i * 3] = r / k;
      suave[i * 3 + 1] = g / k;
      suave[i * 3 + 2] = b / k;
    }

  /* 1 · Bordes. */
  const borde = new Uint8Array(n);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (!dentro[i]) continue;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        const q = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || !dentro[q]) {
          borde[i] = 1;
          break;
        }
        const d = Math.hypot(
          suave[i * 3]! - suave[q * 3]!,
          suave[i * 3 + 1]! - suave[q * 3 + 1]!,
          suave[i * 3 + 2]! - suave[q * 3 + 2]!,
        );
        /* Sólo el lado OSCURO del salto es borde: la línea queda de un
         * píxel de ancho y del color de la línea, no una franja de los dos. */
        const li = luz(suave[i * 3]!, suave[i * 3 + 1]!, suave[i * 3 + 2]!);
        const lq = luz(suave[q * 3]!, suave[q * 3 + 1]!, suave[q * 3 + 2]!);
        if (d > TOLERANCIA_POR_PASO && li <= lq) {
          borde[i] = 1;
          break;
        }
      }
    }

  /* 2 · Regiones entre bordes. Las diminutas pasan a borde. */
  const libre = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) libre[i] = dentro[i]! && !borde[i] ? 1 : 0;
  const { et, n: nRegiones } = componentes(libre, w, h, false);
  const minimoPx = REGION_MINIMA_MM2 / (mmPorPx * mmPorPx);
  const pixelesDe: number[][] = Array.from({ length: nRegiones }, () => []);
  for (let i = 0; i < n; i += 1) if (et[i]! >= 0) pixelesDe[et[i]!]!.push(i);

  /* Cada píxel acaba con un color del arte (relleno: el medio de su región o
   * banda; borde: el más oscuro de su 3 × 3) y una clase. */
  const colorDe = new Float32Array(n * 3);
  let regiones = 0;
  for (const px of pixelesDe) {
    if (px.length < minimoPx) {
      for (const i of px) borde[i] = 1;
      continue;
    }
    regiones += 1;
    const L = px.map((i) => aLab({ r: data[i * 4]!, g: data[i * 4 + 1]!, b: data[i * 4 + 2]! })[0]);
    const orden = [...L].sort((p, q) => p - q);
    const lo = orden[Math.floor(orden.length * 0.05)]!;
    const hi = orden[Math.floor(orden.length * 0.95)]!;
    const bandas = Math.max(1, Math.min(4, Math.round((hi - lo) / BANDA_L)));
    const suma = Array.from({ length: bandas }, () => [0, 0, 0, 0]);
    const banda = (l: number) =>
      bandas === 1
        ? 0
        : Math.max(0, Math.min(bandas - 1, Math.floor(((l - lo) / (hi - lo)) * bandas)));
    px.forEach((i, k) => {
      const s = suma[banda(L[k]!)]!;
      s[0] = s[0]! + data[i * 4]!;
      s[1] = s[1]! + data[i * 4 + 1]!;
      s[2] = s[2]! + data[i * 4 + 2]!;
      s[3] = s[3]! + 1;
    });
    px.forEach((i, k) => {
      const s = suma[banda(L[k]!)]!;
      colorDe[i * 3] = s[0]! / s[3]!;
      colorDe[i * 3 + 1] = s[1]! / s[3]!;
      colorDe[i * 3 + 2] = s[2]! / s[3]!;
    });
  }
  /* El borde lleva el color de su propio píxel del arte (el lado oscuro del
   * salto: la línea del ojo sale negra, la orilla de la letra roja, roja). */
  for (let i = 0; i < n; i += 1) {
    if (!borde[i]) continue;
    colorDe[i * 3] = data[i * 4]!;
    colorDe[i * 3 + 1] = data[i * 4 + 1]!;
    colorDe[i * 3 + 2] = data[i * 4 + 2]!;
  }

  /* 4 · Hilos: agrupar colores parecidos (CIE76 < DELTA_E_MISMO_HILO). Se
   * cuantiza a 5 bits por canal para no medir cada píxel contra todo. */
  const cubetas = new Map<number, { r: number; g: number; b: number; n: number }>();
  const cubetaDe = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i += 1) {
    if (!dentro[i]) continue;
    const r = colorDe[i * 3]!;
    const g = colorDe[i * 3 + 1]!;
    const b = colorDe[i * 3 + 2]!;
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    cubetaDe[i] = k;
    const c = cubetas.get(k);
    if (c) {
      c.r += r;
      c.g += g;
      c.b += b;
      c.n += 1;
    } else cubetas.set(k, { r, g, b, n: 1 });
  }
  type Hilo = { r: number; g: number; b: number; n: number; lab: readonly number[] };
  const hilos: Hilo[] = [];
  const hiloDeCubeta = new Map<number, Hilo>();
  const porPeso = [...cubetas.entries()].sort((p, q) => q[1].n - p[1].n);
  for (const [k, c] of porPeso) {
    const col = { r: c.r / c.n, g: c.g / c.n, b: c.b / c.n };
    const lab = aLab(col);
    let elegido: Hilo | null = null;
    let dMin = DELTA_E_MISMO_HILO;
    for (const hl of hilos) {
      const d = Math.hypot(lab[0] - hl.lab[0]!, lab[1] - hl.lab[1]!, lab[2] - hl.lab[2]!);
      if (d < dMin) {
        dMin = d;
        elegido = hl;
      }
    }
    if (!elegido) {
      elegido = { r: c.r, g: c.g, b: c.b, n: c.n, lab };
      hilos.push(elegido);
    } else {
      elegido.r += c.r;
      elegido.g += c.g;
      elegido.b += c.b;
      elegido.n += c.n;
    }
    hiloDeCubeta.set(k, elegido);
  }
  /* Más de 12: el de menos peso se va al más cercano, hasta 12. */
  const vivos = new Set(hilos);
  const destino = new Map<Hilo, Hilo>();
  while (vivos.size > MAXIMO_DE_HILOS) {
    const menor = [...vivos].sort((p, q) => p.n - q.n)[0]!;
    vivos.delete(menor);
    let mejor: Hilo | null = null;
    let dMin = Infinity;
    for (const v of vivos) {
      const d = Math.hypot(
        menor.lab[0]! - v.lab[0]!,
        menor.lab[1]! - v.lab[1]!,
        menor.lab[2]! - v.lab[2]!,
      );
      if (d < dMin) {
        dMin = d;
        mejor = v;
      }
    }
    mejor!.r += menor.r;
    mejor!.g += menor.g;
    mejor!.b += menor.b;
    mejor!.n += menor.n;
    destino.set(menor, mejor!);
  }
  const final = (hl: Hilo): Hilo => {
    let x = hl;
    while (destino.has(x)) x = destino.get(x)!;
    return x;
  };
  const lista = [...vivos];
  const indiceDe = new Map(lista.map((hl, i) => [hl, i]));

  /* 5 · Máscaras por hilo × clase, vectorizadas a mm. */
  const escala = mmPorPx;
  const capas: CapaPorBordes[] = [];
  for (const esBorde of [false, true]) {
    const mascaras = lista.map(() => new Uint8Array(n));
    const area = lista.map(() => 0);
    for (let i = 0; i < n; i += 1) {
      if (!dentro[i] || (borde[i] === 1) !== esBorde) continue;
      const k = indiceDe.get(final(hiloDeCubeta.get(cubetaDe[i]!)!))!;
      mascaras[k]![i] = 1;
      area[k]! += 1;
    }
    const delGrupo: (CapaPorBordes & { area: number })[] = [];
    lista.forEach((hl, k) => {
      if (area[k] === 0) return;
      const anillos = anillosDeMascara(mascaras[k]!, w, h).map((a) => ({
        hueco: a.hueco,
        puntos: simplificarAnillo(a.puntos, 0.5).map((p) => ({
          x: (p.x - x0) * escala,
          y: (p.y - y0) * escala,
        })),
      }));
      const formas = formasDeContornos(anillos);
      if (formas.length === 0) return;
      delGrupo.push({
        hex: hex({ r: hl.r / hl.n, g: hl.g / hl.n, b: hl.b / hl.n }),
        formas,
        detalle: esBorde,
        area: area[k]!,
      });
    });
    /* Relleno: el de más área primero. Bordes: después, encima. */
    delGrupo.sort((p, q) => q.area - p.area);
    capas.push(
      ...delGrupo.map(({ hex: x, formas }) => ({
        hex: x,
        formas,
        ...(esBorde ? { detalle: true } : {}),
      })),
    );
  }
  return {
    capas,
    caja: { x0, y0, x1, y1 },
    anchoTintaMm,
    bordes: borde,
    ancho: w,
    alto: h,
    regiones,
  };
}
