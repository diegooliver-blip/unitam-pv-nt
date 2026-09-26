/* El banco de fotos malas · fotos de celular sintéticas con la verdad conocida.
 *
 * Cada caso toma un logotipo de prueba del repo, lo "imprime" sobre un soporte
 * (tarjeta, hoja, pantalla o tela), lo pone frente a una cámara de verdad
 * —rotación en 3D y proyección con focal, no un sesgo 2D que imite la
 * perspectiva— y le aplica lo que le pasa a una foto de mostrador: fondo
 * revuelto, sombra, poca luz con dominante, reflejo, una mano, desenfoque,
 * grano y JPEG malo.
 *
 * Como la escena se construye, la verdad se conoce: la caja del logotipo en la
 * foto sale de proyectar su propia máscara. Contra ella se mide el IoU.
 *
 * Los logotipos son de UNITAM (`public/logo-unitam.png`) y el escudo sintético
 * de `evals/logos-de-prueba/01-recorte.png`. Ningún logotipo de cliente: eso es
 * dato de un tercero y no se guarda en el repo (ver `fotos-reales/README.md`). */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import type { ImagenRgba, Caja } from "@/lib/vector/pre-analisis";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..", "..");

export type Rgb = readonly [number, number, number];

export type LogoFuente = {
  nombre: string;
  /** RGBA recortado al contenido; el alfa marca la tinta. */
  imagen: ImagenRgba;
  /** Los colores de tinta, para el IoU por color de la compuerta. */
  paleta: Rgb[];
};

export type Caso = {
  id: string;
  logo: "unitam" | "escudo";
  /** "recupera": el pre-análisis tiene que encontrarlo y entregar recorte.
   *  "con-reservas": lo recupera, pero la foto perdió algo (foco, perspectiva
   *  sin referencia) y el veredicto TIENE que avisarlo.
   *  "rechaza": la foto no alcanza y tiene que decirlo.
   *  "intacta": arte digital; no se toca. */
  esperado: "recupera" | "con-reservas" | "rechaza" | "intacta";
  que: string;
  /** "natural": el logotipo pintado o impreso DIRECTO sobre la superficie
   *  (pared, mezclilla, lona, ladrillo), sin tarjeta ni rectángulo que lo
   *  rodee: la superficie llena la foto. Es la foto que el localizador clásico
   *  no puede enderezar por el soporte, y donde la red tiene algo que aportar. */
  soporte: "digital" | "tarjeta" | "pantalla" | "tela" | "natural";
  textura?: "estuco" | "mezclilla" | "lona" | "ladrillo";
  /** Sólo el detector de red lo puede ubicar (textura que el clásico no
   *  separa). Sin red, lo honesto es «volver a tomar», no un recorte malo. */
  requiereRed?: boolean;
  fondo?: "madera" | "pared" | "escritorio";
  tela?: Rgb;
  /** Grados: cabeceo (arriba/abajo), guiñada (izq/der), giro en el plano. */
  rot?: { pitch?: number; yaw?: number; roll?: number };
  /** Ancho del logotipo en la foto, visto de frente, en px. */
  logoPx?: number;
  desplazar?: { x: number; y: number };
  luz?: number;
  dominante?: Rgb;
  sombra?: number;
  reflejo?: { x: number; y: number; radio: number; fuerza: number };
  mano?: boolean;
  ruido?: number;
  desenfoque?: number;
  jpeg?: number;
  ancho?: number;
  alto?: number;
};

export const CASOS: Caso[] = [
  {
    id: "limpia",
    logo: "unitam",
    esperado: "intacta",
    que: "PNG de computadora sobre blanco",
    soporte: "digital",
  },
  {
    id: "tarjeta-perspectiva",
    logo: "unitam",
    esperado: "recupera",
    que: "tarjeta sobre la mesa, fotografiada de ladito",
    soporte: "tarjeta",
    fondo: "madera",
    rot: { pitch: 35, yaw: -20, roll: 4 },
    logoPx: 760,
  },
  {
    id: "hoja-girada-pared",
    logo: "escudo",
    esperado: "recupera",
    que: "hoja pegada en la pared, foto chueca",
    soporte: "tarjeta",
    fondo: "pared",
    rot: { roll: 17, pitch: 8 },
    logoPx: 440,
  },
  {
    id: "playera-gris",
    logo: "unitam",
    esperado: "con-reservas",
    que: "logotipo impreso en playera gris jaspeada",
    soporte: "tela",
    tela: [168, 168, 172],
    rot: { roll: -7, pitch: 5 },
    logoPx: 860,
  },
  {
    id: "polo-verde",
    logo: "escudo",
    esperado: "con-reservas",
    que: "bordado en polo verde oscuro",
    soporte: "tela",
    tela: [34, 84, 54],
    rot: { roll: 5 },
    logoPx: 620,
  },
  {
    id: "borrosa",
    logo: "unitam",
    esperado: "con-reservas",
    que: "foto movida (σ 3 px)",
    soporte: "tarjeta",
    fondo: "pared",
    rot: { roll: 3 },
    desenfoque: 3,
    logoPx: 760,
  },
  {
    id: "muy-borrosa",
    logo: "unitam",
    esperado: "rechaza",
    que: "foto sin enfocar (σ 16 px)",
    soporte: "tarjeta",
    fondo: "pared",
    desenfoque: 16,
    logoPx: 760,
  },
  {
    id: "poca-luz",
    logo: "escudo",
    esperado: "recupera",
    que: "de noche, foco amarillo, grano",
    soporte: "tarjeta",
    fondo: "escritorio",
    luz: 0.3,
    dominante: [1.12, 1, 0.74],
    ruido: 5,
    rot: { yaw: 12 },
    logoPx: 500,
  },
  {
    id: "sombra",
    logo: "unitam",
    esperado: "recupera",
    que: "la sombra del celular cruza la tarjeta",
    soporte: "tarjeta",
    fondo: "pared",
    sombra: 0.5,
    rot: { roll: -4 },
    logoPx: 760,
  },
  {
    id: "reflejo",
    logo: "escudo",
    esperado: "recupera",
    que: "brillo de lámpara en la orilla de la tarjeta",
    soporte: "tarjeta",
    fondo: "madera",
    reflejo: { x: 0.36, y: 0.3, radio: 0.05, fuerza: 0.45 },
    logoPx: 600,
  },
  {
    id: "logo-chico",
    logo: "unitam",
    esperado: "con-reservas",
    que: "tarjeta lejos: el logotipo mide 240 px en la foto",
    soporte: "tarjeta",
    fondo: "madera",
    rot: { roll: 6 },
    logoPx: 240,
    desplazar: { x: 140, y: -80 },
  },
  {
    id: "logo-diminuto",
    logo: "unitam",
    esperado: "rechaza",
    que: "tarjeta al fondo de la mesa: 60 px",
    soporte: "tarjeta",
    fondo: "madera",
    logoPx: 60,
  },
  {
    id: "jpeg-malo",
    logo: "escudo",
    esperado: "recupera",
    que: "reenviada tres veces por WhatsApp (JPEG calidad 12)",
    soporte: "tarjeta",
    fondo: "escritorio",
    jpeg: 12,
    logoPx: 460,
    ancho: 1000,
    alto: 750,
  },
  {
    id: "pantalla",
    logo: "unitam",
    esperado: "recupera",
    que: "foto a la pantalla de otro celular",
    soporte: "pantalla",
    fondo: "escritorio",
    rot: { yaw: 16, pitch: 10 },
    logoPx: 700,
  },
  {
    id: "mano",
    logo: "escudo",
    esperado: "recupera",
    que: "la mano sosteniendo la tarjeta",
    soporte: "tarjeta",
    fondo: "madera",
    mano: true,
    rot: { roll: -10 },
    logoPx: 440,
  },
  {
    id: "todo-junto",
    logo: "unitam",
    esperado: "con-reservas",
    que: "perspectiva + poca luz + dominante + grano + movida + JPEG",
    soporte: "tarjeta",
    fondo: "madera",
    rot: { pitch: 30, yaw: 15, roll: -8 },
    luz: 0.45,
    dominante: [1.08, 1, 0.82],
    ruido: 6,
    desenfoque: 1.5,
    jpeg: 35,
    logoPx: 760,
  },
  /* ── Fotos naturales: sin rectángulo alrededor, perspectiva suave ──── */
  {
    id: "natural-pared",
    logo: "unitam",
    esperado: "con-reservas",
    que: "logotipo pintado en la pared de estuco del local, de ladito",
    soporte: "natural",
    textura: "estuco",
    rot: { pitch: 12, yaw: -14, roll: 3 },
    logoPx: 780,
    desplazar: { x: -60, y: 40 },
  },
  {
    id: "natural-mezclilla",
    logo: "escudo",
    esperado: "con-reservas",
    que: "escudo estampado en una chamarra de mezclilla",
    soporte: "natural",
    textura: "mezclilla",
    rot: { pitch: 8, roll: -6 },
    logoPx: 520,
    desplazar: { x: 90, y: -50 },
  },
  {
    id: "natural-lona",
    logo: "unitam",
    esperado: "con-reservas",
    que: "logotipo impreso en una lona beige colgada, poca luz",
    soporte: "natural",
    textura: "lona",
    rot: { yaw: 16, pitch: -6 },
    luz: 0.7,
    dominante: [1.05, 1, 0.9],
    logoPx: 700,
  },
  {
    id: "natural-ladrillo",
    logo: "escudo",
    esperado: "con-reservas",
    que: "escudo pintado sobre un muro de ladrillo encalado",
    soporte: "natural",
    textura: "ladrillo",
    requiereRed: true,
    rot: { pitch: 10, yaw: 10, roll: -4 },
    logoPx: 560,
  },
];

/* ── Los logotipos fuente ───────────────────────────────────────────────── */

function recortarAlAlfa(img: ImagenRgba): ImagenRgba {
  const { width: W, height: H, data } = img;
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1)
      if (data[(y * W + x) * 4 + 3]! >= 128) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1)
    out.set(data.subarray(((y + y0) * W + x0) * 4, ((y + y0) * W + x0 + w) * 4), y * w * 4);
  return { data: out, width: w, height: h };
}

async function leer(ruta: string): Promise<ImagenRgba> {
  const { data, info } = await sharp(ruta)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
}

export async function cargarLogos(): Promise<Record<Caso["logo"], LogoFuente>> {
  const unitam = recortarAlAlfa(await leer(join(RAIZ, "public", "logo-unitam.png")));
  const crudo = await leer(join(RAIZ, "evals", "logos-de-prueba", "01-recorte.png"));
  /* El escudo sin la fila de motas de polvo de arriba (y < 24): esas son
   * ruido a propósito para otro eval, no logotipo. El blanco es fondo. */
  const W = crudo.width;
  const H = crudo.height - 24;
  const esc = new Uint8ClampedArray(W * H * 4);
  for (let p = 0; p < W * H; p += 1) {
    const o = (p + 24 * W) * 4;
    const blanco = crudo.data[o]! > 240 && crudo.data[o + 1]! > 240 && crudo.data[o + 2]! > 240;
    esc[p * 4] = crudo.data[o]!;
    esc[p * 4 + 1] = crudo.data[o + 1]!;
    esc[p * 4 + 2] = crudo.data[o + 2]!;
    esc[p * 4 + 3] = blanco ? 0 : 255;
  }
  return {
    unitam: { nombre: "unitam", imagen: unitam, paleta: [[24, 36, 64]] },
    escudo: {
      nombre: "escudo",
      imagen: recortarAlAlfa({ data: esc, width: W, height: H }),
      paleta: [
        [20, 60, 140],
        [235, 180, 40],
        [200, 30, 40],
      ],
    },
  };
}

/* ── La escena ──────────────────────────────────────────────────────────── */

function azar(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const semillaDe = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

type Figura =
  | { tipo: "rect"; cx: number; cy: number; w: number; h: number; ang: number; color: Rgb }
  | { tipo: "circulo"; cx: number; cy: number; r: number; color: Rgb };

function fondoDe(caso: Caso, W: number, H: number) {
  const rnd = azar(semillaDe(caso.id) ^ 0x9e37);
  const figuras: Figura[] = [];
  if (caso.fondo === "madera" || caso.fondo === "escritorio") {
    const colores: Rgb[] = [
      [30, 30, 160],
      [200, 40, 40],
      [240, 200, 30],
      [20, 20, 20],
      [120, 200, 120],
      [250, 250, 250],
    ];
    for (let k = 0; k < 7; k += 1) {
      const borde = rnd() < 0.5;
      const cx = borde ? (rnd() < 0.5 ? 0.08 : 0.92) * W : rnd() * W;
      const cy = borde ? rnd() * H : (rnd() < 0.5 ? 0.08 : 0.92) * H;
      const color = colores[k % colores.length]!;
      if (k % 3 === 2) figuras.push({ tipo: "circulo", cx, cy, r: 30 + rnd() * 50, color });
      else
        figuras.push({
          tipo: "rect",
          cx,
          cy,
          w: 200 + rnd() * 250,
          h: 18 + rnd() * 20,
          ang: rnd() * Math.PI,
          color,
        });
    }
  }
  return (x: number, y: number, ruido: number): [number, number, number] => {
    for (const f of figuras) {
      if (f.tipo === "circulo") {
        if (Math.hypot(x - f.cx, y - f.cy) < f.r) return [...f.color] as [number, number, number];
      } else {
        const dx = x - f.cx;
        const dy = y - f.cy;
        const u = dx * Math.cos(f.ang) + dy * Math.sin(f.ang);
        const v = -dx * Math.sin(f.ang) + dy * Math.cos(f.ang);
        if (Math.abs(u) < f.w / 2 && Math.abs(v) < f.h / 2)
          return [...f.color] as [number, number, number];
      }
    }
    if (caso.fondo === "madera") {
      const veta =
        Math.sin((x * 0.015 + Math.sin(y * 0.004) * 2.5) * 9) * 16 + Math.sin(x * 0.11) * 5;
      return [150 + veta + ruido * 8, 104 + veta * 0.8 + ruido * 6, 64 + veta * 0.5 + ruido * 5];
    }
    if (caso.fondo === "pared") {
      const mancha = Math.sin(x * 0.004) * Math.cos(y * 0.005) * 10 + Math.sin((x + y) * 0.01) * 4;
      return [204 + mancha + ruido * 4, 192 + mancha + ruido * 4, 170 + mancha + ruido * 4];
    }
    return [88 + ruido * 5, 93 + ruido * 5, 100 + ruido * 5];
  };
}

/** La superficie de una foto natural, en coordenadas del plano (px del
 *  logotipo). Determinista: la misma escena siempre da la misma foto. */
function texturaNatural(
  t: NonNullable<Caso["textura"]>,
  u: number,
  v: number,
): [number, number, number] {
  const h = (a: number, b: number) => {
    const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  if (t === "estuco") {
    const grumo = (h(Math.floor(u / 3), Math.floor(v / 3)) - 0.5) * 18;
    const mancha = Math.sin(u * 0.006) * Math.cos(v * 0.008) * 12;
    return [214 + grumo + mancha, 206 + grumo + mancha, 188 + grumo + mancha];
  }
  if (t === "mezclilla") {
    // Sarga: diagonal de 45° con hilo blanco en la trama.
    const diag = (Math.abs(Math.floor((u + v) / 3)) % 2 === 0 ? 14 : -10) + (h(u, v) - 0.5) * 16;
    return [52 + diag * 0.6, 78 + diag * 0.8, 122 + diag];
  }
  if (t === "lona") {
    const tejido = Math.abs(Math.floor(u / 2.5) + Math.floor(v / 2.5)) % 2 === 0 ? 6 : -6;
    const pliegue = Math.sin(u * 0.012 + v * 0.002) * 14;
    return [206 + tejido + pliegue, 190 + tejido + pliegue, 152 + tejido + pliegue];
  }
  // Ladrillo encalado: hiladas de 40 × 18 con junta gris.
  const mod = (a: number, n: number) => ((a % n) + n) % n;
  const fila = Math.floor(v / 18);
  const uu = u + mod(fila, 2) * 20;
  const junta = mod(v, 18) < 2.5 || mod(uu, 40) < 2.5;
  const tono = (h(Math.floor(uu / 40), fila) - 0.5) * 22;
  return junta ? [168, 164, 158] : [226 + tono, 214 + tono * 0.8, 200 + tono * 0.6];
}

/** La escena entera y la verdad: caja del logotipo en la foto. */
export async function sintetizar(
  caso: Caso,
  logos: Record<Caso["logo"], LogoFuente>,
): Promise<{ foto: ImagenRgba; verdad: Caja; logo: LogoFuente }> {
  const logo = logos[caso.logo];
  const L = logo.imagen;
  const W = caso.ancho ?? 1400;
  const H = caso.alto ?? 1050;
  const rnd = azar(semillaDe(caso.id));

  if (caso.soporte === "digital") {
    const lienzoW = Math.round(L.width * 1.25);
    const lienzoH = Math.round(L.height * 1.4);
    const ox = Math.round((lienzoW - L.width) / 2);
    const oy = Math.round((lienzoH - L.height) / 2);
    const data = new Uint8ClampedArray(lienzoW * lienzoH * 4).fill(255);
    for (let y = 0; y < L.height; y += 1)
      for (let x = 0; x < L.width; x += 1) {
        const s = (y * L.width + x) * 4;
        const a = L.data[s + 3]! / 255;
        const d = ((y + oy) * lienzoW + x + ox) * 4;
        for (let c = 0; c < 3; c += 1) data[d + c] = L.data[s + c]! * a + 255 * (1 - a);
      }
    return {
      foto: { data, width: lienzoW, height: lienzoH },
      verdad: { x: ox, y: oy, ancho: L.width, alto: L.height },
      logo,
    };
  }

  /* El soporte en su propio plano, en unidades de píxel del logotipo. */
  const sinBorde = caso.soporte === "tela" || caso.soporte === "natural";
  const margenX = sinBorde ? 0 : Math.round(L.width * 0.22);
  const margenY = sinBorde ? 0 : Math.round(L.height * 0.45);
  const marco = caso.soporte === "pantalla" ? Math.round(L.width * 0.07) : 0;
  const PW = L.width + 2 * margenX + 2 * marco;
  const PH = L.height + 2 * margenY + 2 * marco;
  const lx0 = margenX + marco;
  const ly0 = margenY + marco;
  const papel: Rgb = caso.soporte === "pantalla" ? [250, 250, 252] : [246, 244, 238];
  const tela = caso.tela ?? [160, 160, 160];

  const planoEn = (
    u: number,
    v: number,
  ): { color: [number, number, number]; tinta: number } | null => {
    const dentroSoporte = u >= 0 && v >= 0 && u < PW && v < PH;
    if (!sinBorde && !dentroSoporte) return null;
    let base: [number, number, number];
    if (caso.soporte === "natural") {
      base = texturaNatural(caso.textura ?? "estuco", u, v);
    } else if (caso.soporte === "tela") {
      const trama = (Math.floor(u / 2.2) + Math.floor(v / 2.2)) % 2 === 0 ? 7 : -7;
      const jaspe = Math.sin(u * 0.9 + Math.sin(v * 0.3) * 2) * 5;
      base = [tela[0] + trama + jaspe, tela[1] + trama + jaspe, tela[2] + trama + jaspe];
    } else if (
      caso.soporte === "pantalla" &&
      (u < marco || v < marco || u >= PW - marco || v >= PH - marco)
    ) {
      return { color: [24, 24, 28], tinta: 0 };
    } else {
      base = [papel[0], papel[1], papel[2]];
    }
    const lu = u - lx0;
    const lv = v - ly0;
    if (lu >= 0 && lv >= 0 && lu < L.width - 1 && lv < L.height - 1) {
      const x0 = Math.floor(lu);
      const y0 = Math.floor(lv);
      const ax = lu - x0;
      const ay = lv - y0;
      const at = (x: number, y: number, c: number) => L.data[(y * L.width + x) * 4 + c]!;
      const bil = (c: number) =>
        (at(x0, y0, c) * (1 - ax) + at(x0 + 1, y0, c) * ax) * (1 - ay) +
        (at(x0, y0 + 1, c) * (1 - ax) + at(x0 + 1, y0 + 1, c) * ax) * ay;
      const a = bil(3) / 255;
      if (a > 0) {
        base = [
          bil(0) * a + base[0] * (1 - a),
          bil(1) * a + base[1] * (1 - a),
          bil(2) * a + base[2] * (1 - a),
        ];
      }
      return { color: base, tinta: a };
    }
    return { color: base, tinta: 0 };
  };

  /* La cámara: rotación 3D del plano y proyección pinhole. */
  const f = 1.15 * Math.max(W, H);
  const escala = (caso.logoPx ?? 700) / L.width; // px de foto por unidad del plano, de frente
  const Z = f / escala;
  const rad = (g = 0) => (g * Math.PI) / 180;
  const [p, y_, r] = [rad(caso.rot?.pitch), rad(caso.rot?.yaw), rad(caso.rot?.roll)];
  const Rx = [1, 0, 0, 0, Math.cos(p), -Math.sin(p), 0, Math.sin(p), Math.cos(p)];
  const Ry = [Math.cos(y_), 0, Math.sin(y_), 0, 1, 0, -Math.sin(y_), 0, Math.cos(y_)];
  const Rz = [Math.cos(r), -Math.sin(r), 0, Math.sin(r), Math.cos(r), 0, 0, 0, 1];
  const mul = (A: number[], B: number[]) => {
    const o = new Array<number>(9).fill(0);
    for (let i = 0; i < 3; i += 1)
      for (let j = 0; j < 3; j += 1)
        for (let k = 0; k < 3; k += 1) o[i * 3 + j]! += A[i * 3 + k]! * B[k * 3 + j]!;
    return o;
  };
  const R = mul(Rz, mul(Rx, Ry));
  const dx = caso.desplazar?.x ?? 0;
  const dy = caso.desplazar?.y ?? 0;
  const t = [(dx * Z) / f, (dy * Z) / f, Z];
  const cxI = W / 2;
  const cyI = H / 2;
  // Homografía plano (u, v) → foto: K [r1 r2 t'] con el plano centrado.
  const cu = lx0 + L.width / 2;
  const cv = ly0 + L.height / 2;
  const Hm = [
    f * R[0]! + cxI * R[6]!,
    f * R[1]! + cxI * R[7]!,
    f * t[0]! + cxI * t[2]!,
    f * R[3]! + cyI * R[6]!,
    f * R[4]! + cyI * R[7]!,
    f * t[1]! + cyI * t[2]!,
    R[6]!,
    R[7]!,
    t[2]!,
  ];
  const Hc = mul(Hm, [1, 0, -cu, 0, 1, -cv, 0, 0, 1]);
  const [a, b, c, d, e, g, h, i, j] = Hc as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const det = a * (e * j - g * i) - b * (d * j - g * h) + c * (d * i - e * h);
  const inv = [
    (e * j - g * i) / det,
    -(b * j - c * i) / det,
    (b * g - c * e) / det,
    -(d * j - g * h) / det,
    (a * j - c * h) / det,
    -(a * g - c * d) / det,
    (d * i - e * h) / det,
    -(a * i - b * h) / det,
    (a * e - b * d) / det,
  ];

  const fondo = fondoDe(caso, W, H);
  const data = new Uint8ClampedArray(W * H * 4);
  let vx0 = W;
  let vy0 = H;
  let vx1 = -1;
  let vy1 = -1;
  const sub = [0.25, 0.75];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let tinta = 0;
      const ruidoFondo = rnd() * 2 - 1;
      for (const oy of sub)
        for (const ox of sub) {
          const X = x + ox;
          const Y = y + oy;
          const w = inv[6]! * X + inv[7]! * Y + inv[8]!;
          const u = (inv[0]! * X + inv[1]! * Y + inv[2]!) / w;
          const v = (inv[3]! * X + inv[4]! * Y + inv[5]!) / w;
          const pl = w > 0 ? planoEn(u, v) : null;
          const col = pl ? pl.color : fondo(X, Y, ruidoFondo);
          sr += col[0];
          sg += col[1];
          sb += col[2];
          tinta += pl ? pl.tinta : 0;
        }
      const o = (y * W + x) * 4;
      data[o] = sr / 4;
      data[o + 1] = sg / 4;
      data[o + 2] = sb / 4;
      data[o + 3] = 255;
      if (tinta / 4 >= 0.5) {
        vx0 = Math.min(vx0, x);
        vy0 = Math.min(vy0, y);
        vx1 = Math.max(vx1, x);
        vy1 = Math.max(vy1, y);
      }
    }
  }

  /* La mano: piel sobre una esquina de la tarjeta, nunca sobre el logotipo. */
  if (caso.mano) {
    const esquina = (() => {
      const u = PW;
      const v = PH;
      const w = Hc[6]! * u + Hc[7]! * v + Hc[8]!;
      return {
        x: (Hc[0]! * u + Hc[1]! * v + Hc[2]!) / w,
        y: (Hc[3]! * u + Hc[4]! * v + Hc[5]!) / w,
      };
    })();
    const rx = 0.16 * W;
    const ry = 0.1 * H;
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const q = ((x - esquina.x - rx * 0.35) / rx) ** 2 + ((y - esquina.y - ry * 0.3) / ry) ** 2;
        if (q >= 1) continue;
        const o = (y * W + x) * 4;
        const k = Math.min(1, (1 - q) * 6);
        const piel = [222, 170, 138];
        for (let cc = 0; cc < 3; cc += 1) data[o + cc] = data[o + cc]! * (1 - k) + piel[cc]! * k;
      }
  }

  /* La luz: sombra, nivel, dominante y reflejo. */
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const o = (y * W + x) * 4;
      let m = caso.luz ?? 1;
      if (caso.sombra) {
        const s = (x / W) * 0.8 + (y / H) * 0.2;
        const paso = 1 / (1 + Math.exp(-(s - 0.5) / 0.06));
        m *= 1 - caso.sombra * paso;
      }
      for (let cc = 0; cc < 3; cc += 1) {
        let val = data[o + cc]! * m * (caso.dominante?.[cc] ?? 1);
        if (caso.reflejo) {
          const rr =
            Math.hypot(x / W - caso.reflejo.x, y / H - caso.reflejo.y) / caso.reflejo.radio;
          val += 255 * caso.reflejo.fuerza * Math.exp(-(rr * rr) / 2);
        }
        data[o + cc] = val;
      }
    }

  let foto: ImagenRgba = { data, width: W, height: H };
  if (caso.desenfoque) foto = await porSharp(foto, (s) => s.blur(caso.desenfoque).png());
  /* Todo sensor de celular tiene grano, aun a pleno sol (σ≈2), y toda foto de
   * celular sale en JPEG: sin esto una escena sintética se ve más limpia que
   * cualquier foto real y el banco se volvería complaciente. */
  const sigmaRuido = Math.max(2, caso.ruido ?? 0);
  {
    const gauss = () => {
      const u = Math.max(1e-9, rnd());
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
    };
    for (let k = 0; k < foto.data.length; k += 4)
      for (let cc = 0; cc < 3; cc += 1)
        foto.data[k + cc] = foto.data[k + cc]! + gauss() * sigmaRuido;
  }
  if (caso.jpeg) foto = await porSharp(foto, (s) => s.jpeg({ quality: caso.jpeg }));
  else foto = await porSharp(foto, (s) => s.jpeg({ quality: 85 }));

  return {
    foto,
    verdad: { x: vx0, y: vy0, ancho: vx1 - vx0 + 1, alto: vy1 - vy0 + 1 },
    logo,
  };
}

async function porSharp(img: ImagenRgba, f: (s: sharp.Sharp) => sharp.Sharp): Promise<ImagenRgba> {
  const entrada = sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length), {
    raw: { width: img.width, height: img.height, channels: 4 },
  });
  const intermedio = await f(entrada).toBuffer();
  const { data, info } = await sharp(intermedio)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
}

export async function guardarPng(img: ImagenRgba, ruta: string): Promise<void> {
  await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .png()
    .toFile(ruta);
}

export { leer as leerImagen };
