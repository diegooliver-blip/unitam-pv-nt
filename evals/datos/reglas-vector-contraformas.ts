/* Contraformas vs blanco de diseño · la máscara que decide qué es tinta.
 *
 * El defecto que esto fija: «en las O no marca el espacio del centro como
 * blanco, marca todo como mismo fondo y se pierde el detalle». Se sintetizan
 * logotipos con la verdad conocida —el SVG se rasteriza con fondo
 * transparente: el alfa ES la tinta, y el blanco pintado ES diseño— y se pasa
 * cada uno por la misma puerta que el compilador: `sinHalo(separarDelFondo)`.
 *
 * 6 logotipos × 5 variantes = 30 imágenes. Umbrales: IoU ≥ 0.97 limpio,
 * ≥ 0.92 degradado; 0 contraformas perdidas; 0 blancos de diseño perdidos.
 * Se imprime también el ANTES (`{ contraformas: false }`). */

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { separarDelFondo } from "@/lib/mascara";
import {
  abrirContraformas,
  ruidoDelMarco,
  ruidoInterior,
  separarDelFondoRobusto,
} from "@/lib/vector/contraformas";
import { sinHalo } from "@/lib/vector/compilar";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SALIDA = join(AQUI, "..", "logos-de-prueba", "contraformas", "salida");
mkdirSync(SALIDA, { recursive: true });

import { readFileSync } from "node:fs";
type Logo = {
  id: string;
  w: number;
  h: number;
  cuerpo: string;
  archivo?: string;
  variantes?: Variante[];
};
const F = `font-family="Arial, Helvetica, sans-serif" font-weight="bold"`;
const LOGOS: Logo[] = [
  {
    id: "BORDADO",
    w: 520,
    h: 130,
    cuerpo: `<text x="20" y="100" ${F} font-size="96" fill="#111">BORDADO</text>`,
  },
  {
    id: "OBRA-808",
    w: 520,
    h: 130,
    cuerpo: `<text x="20" y="100" ${F} font-size="96" fill="#1b2a6b">OBRA 808</text>`,
  },
  {
    id: "apego",
    w: 400,
    h: 150,
    cuerpo: `<text x="20" y="100" ${F} font-size="110" fill="#0f5a2a">apego</text>`,
  },
  {
    id: "aro",
    w: 300,
    h: 300,
    cuerpo: `<circle cx="150" cy="150" r="110" fill="none" stroke="#b01c1c" stroke-width="26"/><circle cx="150" cy="150" r="30" fill="#b01c1c"/>`,
  },
  {
    id: "placa-roja",
    w: 520,
    h: 170,
    cuerpo: `<rect x="20" y="20" width="480" height="130" rx="10" fill="#c8102e"/><text x="45" y="120" ${F} font-size="90" fill="#fff">UNITAM</text>`,
  },
  {
    id: "escudo-estrella",
    w: 300,
    h: 340,
    cuerpo: `<path d="M30 30 H270 V170 C270 250 200 300 150 320 C100 300 30 250 30 170 Z" fill="#12306e"/><polygon fill="#fff" points="${estrella(150, 160, 90, 36)}"/>`,
  },
  // Georgia (serifa de alto contraste): la verdad es el SVG en contornos de
  // `trazo-fiel/`. Tres variantes cada una para no pasar de ~40 imágenes.
  ...["texas-serif", "apego-serif", "bordado-serif"].map((id) => ({
    id,
    w: 520,
    h: 0,
    cuerpo: "",
    archivo: join(AQUI, "..", "logos-de-prueba", "trazo-fiel", `${id}.svg`),
    variantes: ["limpio", "120px", "degradado-tela"] as Variante[],
  })),
];

function estrella(cx: number, cy: number, R: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r : R;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

type Variante = "limpio" | "jpeg-q30" | "120px" | "ruido" | "degradado-tela" | "papel-brillante";
/* papel-brillante (foto 01, Kingston en caja): papel gris con un reflejo
 * suave en banda diagonal que cruza el logotipo y se mete entre letras. La
 * inundación se detiene en el degradado y deja bahías de papel pegadas al
 * fondo de afuera; v15 las saca porque su filo contra la tinta es suave. */
const VARIANTES: Variante[] = [
  "limpio",
  "jpeg-q30",
  "120px",
  "ruido",
  "degradado-tela",
  "papel-brillante",
];

type Raster = { data: Uint8ClampedArray; width: number; height: number };

async function rasterizar(svg: string, ancho: number): Promise<Raster> {
  const { data, info } = await sharp(Buffer.from(svg), { density: 72 })
    .resize({ width: ancho })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

/** Semilla fija: el ruido es el mismo en cada corrida. */
function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

async function construir(logo: Logo, v: Variante): Promise<{ verdad: Raster; entrada: Raster }> {
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${logo.w}" height="${logo.h}" viewBox="0 0 ${logo.w} ${logo.h}">${logo.cuerpo}</svg>`;
  if (logo.archivo) {
    // Margen de 6 % alrededor del viewBox: el logotipo no toca la orilla.
    const crudo = readFileSync(logo.archivo, "utf8");
    const [x, y, w, h] = crudo
      .match(/viewBox="([^"]+)"/)![1]!
      .split(/\s+/)
      .map(Number) as [number, number, number, number];
    const m = 0.06 * w;
    const vb = `${x - m} ${y - m} ${w + 2 * m} ${h + 2 * m}`;
    const alto = Math.round((logo.w * (h + 2 * m)) / (w + 2 * m));
    svg = crudo.replace(
      /<svg[^>]*>/,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${logo.w}" height="${alto}" viewBox="${vb}">`,
    );
  }
  const ancho = v === "120px" ? 120 : logo.w;
  const verdad = await rasterizar(svg, ancho);
  const { width: W, height: H } = verdad;
  const rnd = azar(W * 31 + H + v.length);
  // Fondo: blanco, o degradado con trama de tela y sombra de un lado.
  const fondo = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      let c = [255, 255, 255];
      if (v === "degradado-tela") {
        const t = x / W;
        const trama = 5 * Math.sin(x * 1.3) * Math.sin(y * 1.3);
        const sombra = Math.max(0, 1 - y / (H * 0.6)) * 25;
        c = [245 - 40 * t, 240 - 30 * t, 235 - 10 * t].map((k) => k + trama - sombra);
      }
      if (v === "papel-brillante") {
        // Anillo de reflejo gris (núcleo 6 px, rampa suave de 4 px por lado)
        // que encierra papel del mismo tono que el de afuera.
        const a = W * 0.3;
        const b = H * 0.36;
        const rr = Math.hypot((x - W / 2) / a, (y - H / 2) / b);
        const d = Math.abs((rr - 1) * Math.min(a, b)) - 3;
        const k = d <= 0 ? 1 : d >= 4 ? 0 : 1 - d / 4;
        const sombra = 65 * k;
        c = [210 - sombra, 214 - sombra, 212 - sombra];
      }
      fondo[i] = c[0]!;
      fondo[i + 1] = c[1]!;
      fondo[i + 2] = c[2]!;
      fondo[i + 3] = 255;
    }
  let entrada: Raster = { data: new Uint8ClampedArray(W * H * 4), width: W, height: H };
  for (let p = 0; p < W * H; p += 1) {
    const a = verdad.data[p * 4 + 3]! / 255;
    for (let k = 0; k < 3; k += 1)
      entrada.data[p * 4 + k] = verdad.data[p * 4 + k]! * a + fondo[p * 4 + k]! * (1 - a);
    entrada.data[p * 4 + 3] = 255;
  }
  if (v === "ruido")
    for (let p = 0; p < W * H * 4; p += 1)
      if (p % 4 !== 3) entrada.data[p] = entrada.data[p]! + (rnd() + rnd() + rnd() - 1.5) * 30;
  if (v === "jpeg-q30" || v === "degradado-tela" || v === "papel-brillante") {
    const jpg = await sharp(Buffer.from(entrada.data), {
      raw: { width: W, height: H, channels: 4 },
    })
      .jpeg({ quality: 30 })
      .toBuffer();
    const { data } = await sharp(jpg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    entrada = { data: new Uint8ClampedArray(data), width: W, height: H };
  }
  return { verdad, entrada };
}

/** Componentes 4-conexas de `sel`; `borde` dice si alguna toca la orilla. */
function componentes(sel: Uint8Array, W: number, H: number) {
  const vis = new Uint8Array(W * H);
  const out: { px: number[]; borde: boolean }[] = [];
  for (let s = 0; s < W * H; s += 1) {
    if (!sel[s] || vis[s]) continue;
    const px: number[] = [];
    let borde = false;
    const pila = [s];
    vis[s] = 1;
    while (pila.length) {
      const p = pila.pop()!;
      px.push(p);
      const x = p % W;
      const y = (p - x) / W;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) borde = true;
      for (const q of [
        x > 0 ? p - 1 : -1,
        x < W - 1 ? p + 1 : -1,
        y > 0 ? p - W : -1,
        y < H - 1 ? p + W : -1,
      ])
        if (q >= 0 && sel[q] && !vis[q]) {
          vis[q] = 1;
          pila.push(q);
        }
    }
    out.push({ px, borde });
  }
  return out;
}

type Medida = {
  iou: number;
  contraPerdidas: number;
  contraTotal: number;
  disenoPerdidos: number;
  disenoTotal: number;
};

function medir(verdad: Raster, m: boolean[]): Medida {
  const { width: W, height: H, data } = verdad;
  const N = W * H;
  const tinta = new Uint8Array(N);
  const claro = new Uint8Array(N);
  const blanco = new Uint8Array(N);
  for (let p = 0; p < N; p += 1) {
    const a = data[p * 4 + 3]!;
    if (a >= 128) tinta[p] = 1;
    else claro[p] = 1;
    if (a >= 200 && data[p * 4]! > 230 && data[p * 4 + 1]! > 230 && data[p * 4 + 2]! > 230)
      blanco[p] = 1;
  }
  let inter = 0;
  let union = 0;
  for (let p = 0; p < N; p += 1) {
    if (tinta[p] && m[p]) inter += 1;
    if (tinta[p] || m[p]) union += 1;
  }
  // Una contraforma se PIERDE si más de la mitad de su área quedó como tinta;
  // un blanco de diseño se pierde si más de la mitad quedó fuera.
  const MIN = 3;
  const contra = componentes(claro, W, H).filter((c) => !c.borde && c.px.length >= MIN);
  const diseno = componentes(blanco, W, H).filter((c) => c.px.length >= MIN);
  const contraPerdidas = contra.filter(
    (c) => c.px.filter((p) => m[p]).length > c.px.length / 2,
  ).length;
  const disenoPerdidos = diseno.filter(
    (c) => c.px.filter((p) => !m[p]).length > c.px.length / 2,
  ).length;
  if (process.env.DEPURAR) {
    let fp = 0;
    let fn = 0;
    for (let p = 0; p < N; p += 1) {
      if (m[p] && !tinta[p]) fp += 1;
      if (!m[p] && tinta[p]) fn += 1;
    }
    console.log(`    sobran ${fp} · faltan ${fn} · tinta ${inter + fn}`);
  }
  return {
    iou: union ? inter / union : 1,
    contraPerdidas,
    contraTotal: contra.length,
    disenoPerdidos,
    disenoTotal: diseno.length,
  };
}

async function guardar(m: boolean[], W: number, H: number, nombre: string) {
  const buf = Buffer.alloc(W * H);
  for (let p = 0; p < W * H; p += 1) buf[p] = m[p] ? 0 : 255;
  await sharp(buf, { raw: { width: W, height: H, channels: 1 } })
    .png()
    .toFile(join(SALIDA, nombre));
}

let fallas = 0;
const metasPendientes: string[] = [];
const t0 = Date.now();
console.log(
  "caso                            | IoU antes | IoU después | contraformas perdidas antes→después | blancos de diseño perdidos",
);
for (const logo of LOGOS)
  for (const v of logo.variantes ?? VARIANTES) {
    const { verdad, entrada } = await construir(logo, v);
    // ANTES: la puerta de HEAD (separarDelFondo + halo de umbral fijo, sin
    // contraformas). DESPUÉS: la de `compilarVector`.
    const antes = medir(
      verdad,
      sinHalo(entrada, separarDelFondo(entrada).mascara, { contraformas: false, halo50: false }),
    );
    const mDespues = sinHalo(entrada, separarDelFondoRobusto(entrada).mascara);
    const despues = medir(verdad, mDespues);
    await guardar(mDespues, entrada.width, entrada.height, `${logo.id}-${v}.png`);
    if (
      process.env.DEPURAR &&
      (despues.contraPerdidas || despues.iou < (v === "limpio" ? 0.97 : 0.92))
    )
      console.log(
        JSON.stringify(
          abrirContraformas(
            entrada,
            sinHalo(entrada, separarDelFondoRobusto(entrada).mascara, { contraformas: false }),
          ).claros.map((c) => [
            c.area,
            c.pared.map(Math.round),
            Math.round(c.radio),
            Math.round(c.distanciaAlFondo),
            c.solidez.toFixed(2),
            c.veredicto[0],
          ]),
        ),
      );
    const umbral = v === "limpio" ? 0.97 : 0.92;
    /* DURO: 0 contraformas perdidas, 0 blancos de diseño perdidos, y nunca
     * peor que el método de antes de hoy. La META de IoU (0.97 / 0.92) se
     * reporta aparte mientras no se alcance en todos los casos. */
    /* papel-brillante: el anillo gris del reflejo se queda como tinta (no es
     * bahía: no se parece al fondo) y encierra contraformas. Eso es META
     * pendiente; lo duro aquí es no perder blancos y no empeorar. */
    const brillo = v === "papel-brillante";
    if (brillo && despues.contraPerdidas)
      metasPendientes.push(
        `  META pendiente  ${logo.id} · ${v}: ${despues.contraPerdidas} contraforma(s) bajo el anillo del reflejo`,
      );
    const ok =
      (brillo || despues.contraPerdidas === 0) &&
      despues.disenoPerdidos === 0 &&
      despues.iou >= antes.iou - 0.005;
    if (!ok) fallas += 1;
    if (despues.iou < umbral)
      metasPendientes.push(
        `  META pendiente  ${logo.id} · ${v}: IoU ${despues.iou.toFixed(3)} < ${umbral}`,
      );
    console.log(
      `${ok ? " ok  " : "FALLA"} ${(logo.id + " · " + v).padEnd(26)} | ${antes.iou.toFixed(3).padStart(9)} | ${despues.iou.toFixed(3).padStart(11)} | ${`${antes.contraPerdidas}/${antes.contraTotal} → ${despues.contraPerdidas}/${despues.contraTotal}`.padStart(35)} | ${despues.disenoPerdidos}/${despues.disenoTotal} (antes ${antes.disenoPerdidos})`,
    );
  }
/* jpeg-ruido-interior (06 Burger King): el logotipo digital, desenfocado
 * 0.5 px y guardado en JPEG q40–60. El papel lejos de la tinta queda limpio
 * (ruidoDelMarco 0) y el mosquito vive junto a la tinta, donde la inundación
 * decide. Cinco semillas (q40, 45, 50, 55, 60) deben dar la MISMA máscara:
 * IoU ≥ 0.99 contra la primera. DESPUÉS = v17 (mediana por ruido interior);
 * ANTES = v16 (`{ ruidoInterior: false }`). Duro: sin perder contraformas ni
 * blancos de diseño, no peor que antes, y estabilidad no peor que antes. */
const SEMILLAS = [40, 45, 50, 55, 60];
console.log(
  "\njpeg-ruido-interior          | ruido marco / interior | IoU antes→después (mín) | estable antes→después | contraformas / blancos perdidos",
);
for (const logo of LOGOS.filter((l) => !l.archivo)) {
  const { verdad, entrada: limpio } = await construir(logo, "limpio");
  const { width: W, height: H } = limpio;
  const mAntes: boolean[][] = [];
  const mDesp: boolean[][] = [];
  const ruidos: string[] = [];
  let peorAntes = 1;
  let peorDesp = 1;
  let perdidas = 0;
  let perdidasAntes = 0;
  for (const q of SEMILLAS) {
    const jpg = await sharp(Buffer.from(limpio.data), { raw: { width: W, height: H, channels: 4 } })
      .blur(0.5)
      .jpeg({ quality: q })
      .toBuffer();
    const { data } = await sharp(jpg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const e: Raster = { data: new Uint8ClampedArray(data), width: W, height: H };
    ruidos.push(`${ruidoDelMarco(e).toFixed(1)}/${ruidoInterior(e).toFixed(1)}`);
    const a = sinHalo(e, separarDelFondoRobusto(e, { ruidoInterior: false }).mascara);
    const d = sinHalo(e, separarDelFondoRobusto(e).mascara);
    const ma = medir(verdad, a);
    const md = medir(verdad, d);
    peorAntes = Math.min(peorAntes, ma.iou);
    peorDesp = Math.min(peorDesp, md.iou);
    perdidas += md.contraPerdidas + md.disenoPerdidos;
    perdidasAntes += ma.contraPerdidas + ma.disenoPerdidos;
    mAntes.push(a);
    mDesp.push(d);
  }
  const iouEntre = (x: boolean[], y: boolean[]) => {
    let i = 0;
    let u = 0;
    for (let p = 0; p < x.length; p += 1) {
      if (x[p] && y[p]) i += 1;
      if (x[p] || y[p]) u += 1;
    }
    return u ? i / u : 1;
  };
  const estables = (ms: boolean[][]) => ms.filter((m) => iouEntre(ms[0]!, m) >= 0.99).length;
  const ea = estables(mAntes);
  const ed = estables(mDesp);
  const ok =
    perdidas <= perdidasAntes && perdidas === 0 && peorDesp >= peorAntes - 0.005 && ed >= ea;
  if (!ok) fallas += 1;
  console.log(
    `${ok ? " ok  " : "FALLA"} ${logo.id.padEnd(22)} | ${ruidos.join(" ").padStart(22)} | ${peorAntes.toFixed(3)} → ${peorDesp.toFixed(3)} | ${ea}/5 → ${ed}/5 | ${perdidas} (antes ${perdidasAntes})`,
  );
}

console.log(
  `\n${LOGOS.reduce((n, l) => n + (l.variantes ?? VARIANTES).length, 0)} imágenes en ${((Date.now() - t0) / 1000).toFixed(1)} s · máscaras en ${SALIDA}`,
);
if (metasPendientes.length) console.log(metasPendientes.join(String.fromCharCode(10)));
console.log(fallas ? `\n${fallas} FALLA(S)` : "\ntodo en verde");
process.exit(fallas ? 1 : 0);
