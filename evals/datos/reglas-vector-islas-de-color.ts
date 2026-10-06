/* v18 · LAS ISLAS DE OTRO COLOR — eval sintética.
 *
 * `sinIslasDeFondo` (contraformas.ts, la llama `sinHalo`) quita la isla chica
 * cuyo color medio queda más cerca del fondo local que de la tinta principal.
 * Un renglón FINO de otro color (un lema amarillo de trazo de 2–3 px junto a
 * una placa blanca, sobre empaque oscuro) tiene más antialias que centro: su
 * MEDIA cae hacia el fondo y la regla lo borra letra por letra, aunque su
 * color no se parezca al fondo en nada (en la foto 02, de validación, se va el
 * lema «Lo Bueno De Lo Dulce»: 3 347 → 246 px amarillos).
 *
 * Hipótesis v18: un pliegue, una sombra o un brillo son EL FONDO CON OTRA LUZ
 * —mismo croma, otra luminancia—; una letra de otro color no. La isla sale
 * sólo si su CENTRO (los píxeles más lejos del fondo) además tiene el croma
 * del fondo (`CROMA_DE_OTRA_TINTA`).
 *
 * Escenas de calibración (renglón fino de color sobre empaque, JPEG): el
 * renglón tiene que sobrevivir (≥ 80 % de sus píxeles verdaderos).
 * Controles (pliegues y sombras del mismo croma que el fondo, brillo claro
 * del mismo verde): la máscara NO cambia (0 px) contra la regla anterior.
 *
 * Ruta real: `separarDelFondoRobusto` → `sinHalo`.
 * `ISLAS_BARRIDO=1` barre `CROMA_DE_OTRA_TINTA`; `ISLAS_PNG=<carpeta>` vuelca
 * foto | tinta. */
import sharp from "sharp";
import { separarDelFondoRobusto, CROMA_DE_OTRA_TINTA } from "@/lib/vector/contraformas";
import { sinHalo } from "@/lib/vector/compilar";

type Rgb = [number, number, number];
type Capa = { svg: string; color: Rgb; renglon?: boolean };
type Escena = { nombre: string; control: boolean; fondo: Rgb; ruido: number; jpeg: number; capas: Capa[] };
const W = 480;
const H = 400;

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

async function alfa(svg: string): Promise<Uint8Array> {
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${svg}</svg>`;
  const { data } = await sharp(Buffer.from(doc)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const a = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p += 1) a[p] = data[p * 4 + 3]!;
  return a;
}

const disco = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff"/>`;
const texto = (x: number, y: number, t: string, tam: number, extra = "") =>
  `<text x="${x}" y="${y}" font-family="Arial" font-size="${tam}" ${extra} fill="#fff">${t}</text>`;
const mancha = (cx: number, cy: number, rx: number, ry: number, giro: number) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${giro} ${cx} ${cy})" fill="#fff"/>`;

/* Logotipo principal común: placa blanca con palabra de color. */
const placa = (color: Rgb): Capa[] => [
  { svg: disco(240, 160, 120), color: [245, 245, 240] },
  { svg: texto(150, 180, "Marca", 64, 'font-weight="bold"'), color },
];

const ESCENAS: Escena[] = [
  {
    nombre: "C1 lema amarillo fino sobre verde oscuro",
    control: false, fondo: [62, 98, 42], ruido: 10, jpeg: 60,
    capas: [...placa([60, 150, 50]), { svg: texto(110, 330, "Lo Mejor De Todo", 30), color: [236, 200, 40], renglon: true }],
  },
  {
    nombre: "C2 lema amarillo inclinado, q45",
    control: false, fondo: [55, 90, 38], ruido: 12, jpeg: 45,
    capas: [...placa([50, 140, 45]), { svg: texto(90, 310, "Hecho Con Gusto", 28, 'transform="rotate(8 240 330)"'), color: [240, 205, 55], renglon: true }],
  },
  {
    nombre: "C3 lema naranja sobre azul",
    control: false, fondo: [30, 60, 120], ruido: 10, jpeg: 55,
    capas: [...placa([30, 60, 160]), { svg: texto(120, 335, "Desde Siempre", 30), color: [240, 140, 40], renglon: true }],
  },
  {
    nombre: "C4 lema cian sobre rojo oscuro",
    control: false, fondo: [120, 30, 35], ruido: 10, jpeg: 55,
    capas: [...placa([170, 30, 40]), { svg: texto(130, 335, "Calidad Total", 28), color: [90, 200, 220], renglon: true }],
  },
  {
    nombre: "K1 pliegues grises en camisa blanca",
    control: true, fondo: [228, 228, 225], ruido: 6, jpeg: 60,
    capas: [
      { svg: texto(110, 190, "OBRA", 90, 'font-weight="bold"'), color: [25, 25, 25] },
      { svg: mancha(90, 300, 40, 6, 20) + mancha(380, 320, 35, 5, -15) + mancha(300, 80, 30, 4, 10), color: [165, 165, 160] },
    ],
  },
  {
    nombre: "K2 pliegues azul oscuro en tela azul",
    control: true, fondo: [40, 70, 150], ruido: 8, jpeg: 55,
    capas: [
      { svg: texto(110, 190, "OBRA", 90, 'font-weight="bold"'), color: [240, 240, 240] },
      { svg: mancha(90, 300, 40, 6, 20) + mancha(380, 320, 35, 5, -15) + mancha(300, 80, 30, 4, 10), color: [20, 38, 85] },
    ],
  },
  {
    nombre: "K3 sombra café en tela beige",
    control: true, fondo: [214, 196, 160], ruido: 6, jpeg: 60,
    capas: [
      { svg: texto(110, 190, "OBRA", 90, 'font-weight="bold"'), color: [40, 30, 25] },
      { svg: mancha(100, 300, 45, 8, 25) + mancha(370, 310, 40, 7, -20), color: [140, 125, 98] },
    ],
  },
  {
    nombre: "K4 brillo verde claro en bolsa verde",
    control: true, fondo: [62, 98, 42], ruido: 10, jpeg: 60,
    capas: [...placa([60, 150, 50]), { svg: mancha(110, 330, 40, 5, 15) + mancha(380, 335, 35, 4, -10), color: [120, 175, 85] }],
  },
  {
    nombre: "K5 brillo blanco en bolsa roja",
    control: true, fondo: [150, 30, 35], ruido: 10, jpeg: 55,
    capas: [...placa([170, 30, 40]), { svg: mancha(110, 330, 40, 4, 15) + mancha(380, 335, 35, 3, -10), color: [225, 200, 200] }],
  },
];

async function construir(e: Escena, semilla: number) {
  const r = azar(semilla);
  const f = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const arr = 8 * Math.sin((x + 0.6 * y) / 41);
      const n = (r() - 0.5) * 2 * e.ruido;
      for (let k = 0; k < 3; k += 1) f[(y * W + x) * 3 + k] = e.fondo[k]! + arr + n;
    }
  const renglon = new Uint8Array(W * H);
  for (const c of e.capas) {
    const a = await alfa(c.svg);
    for (let p = 0; p < W * H; p += 1) {
      const t = a[p]! / 255;
      if (!t) continue;
      for (let k = 0; k < 3; k += 1) f[p * 3 + k] = f[p * 3 + k]! * (1 - t) + c.color[k]! * t;
      if (c.renglon && t > 0.5) renglon[p] = 1;
    }
  }
  const crudo = Buffer.alloc(W * H * 3);
  for (let i = 0; i < f.length; i += 1) crudo[i] = Math.max(0, Math.min(255, Math.round(f[i]!)));
  const jpg = await sharp(crudo, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: e.jpeg }).toBuffer();
  const { data } = await sharp(jpg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { img: { data: new Uint8ClampedArray(data), width: W, height: H }, renglon };
}

const escenas = await Promise.all(ESCENAS.map(async (e, i) => ({ e, ...(await construir(e, 1800 + i)) })));

function juzgar(croma: number | null, verbose: boolean) {
  let fallas = 0;
  for (const { e, img, renglon } of escenas) {
    const sep = separarDelFondoRobusto(img).mascara;
    const antes = sinHalo(img, sep, { croma: null });
    const despues = sinHalo(img, sep, { croma });
    let cambiados = 0;
    let rv = 0;
    let ra = 0;
    let rd = 0;
    for (let p = 0; p < W * H; p += 1) {
      if (antes[p] !== despues[p]) cambiados += 1;
      if (renglon[p]) {
        rv += 1;
        if (antes[p]) ra += 1;
        if (despues[p]) rd += 1;
      }
    }
    const ok = e.control ? cambiados === 0 : rd / rv >= 0.8;
    if (!ok) fallas += 1;
    if (verbose)
      console.log(
        `${ok ? "ok  " : "MAL "} ${e.nombre}: ` +
          (e.control
            ? `${cambiados} px cambiados`
            : `renglón ${((100 * ra) / rv).toFixed(1)} % → ${((100 * rd) / rv).toFixed(1)} % (${rv} px)`),
      );
  }
  return fallas;
}

if (process.env.ISLAS_BARRIDO) {
  for (const c of [0, 2, 5, 8, 12, 16, 20, 25, 30, 40, 50, 60, 80])
    console.log(`croma ${c}: ${juzgar(c, false)} fallas`);
}
const fallas = juzgar(CROMA_DE_OTRA_TINTA, true);
console.log(fallas ? `ROJO: ${fallas} fallas` : "VERDE: 0 fallas");
process.exit(fallas ? 1 : 0);
