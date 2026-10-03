/* LABORATORIO · el banco de pruebas del pipeline foto → logotipo.
 *
 *   npx tsx evals/laboratorio/generar-banco.ts [--salida <carpeta temporal>]
 *
 * Determinista: semilla fija; mismo comando = mismos bytes (cada caso guarda
 * su sha256 en `banco.json`). Las imágenes van a `banco/` (fuera de git, se
 * regeneran); `banco.json` sí entra: no lleva imágenes, sólo la referencia.
 *
 *  a) VALIDACIÓN: las 7 fotos del negocio, leídas de su carpeta (fuera del
 *     repo), jamás copiadas. split="validacion": no se calibra con ellas.
 *  b) VARIANTES de las 7 (calibración): WhatsApp, borrosa, de lejos, rotada,
 *     perspectiva, de noche, sobreexpuesta, reflejo, tela arrugada, cortada en
 *     la orilla; dos intensidades. La caja se lleva con la MISMA geometría
 *     (se deforma una máscara de la caja y se toma su envolvente).
 *  c) SINTÉTICOS: logotipos propios —los de `trazo-fiel/` y `logo.svg`, más
 *     formas y palabras inventadas aquí; ninguna marca de tercero— sobre
 *     fondos procedurales; la máscara exacta es la referencia.
 *  d) SIN LOGO: fondos solos, tela lisa, texto suelto chico → «no hay».
 *  e) VARIOS LOGOS: 2–3 sintéticos en la misma foto. */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  type CasoDelBanco,
  type Caja4,
  type Img,
  type Mask,
  type Tipo,
  TIPOS,
  aplicarH,
  azar,
  cajaDeMascara,
  deformar,
  deformarMascara,
  escribirJpeg,
  escribirMascara,
  gauss,
  homografia,
  jpegIda,
  leerImg,
  mascaraDeCaja,
  nueva,
} from "./comun";

const AQUI = dirname(fileURLToPath(import.meta.url));
const LOGOS = join(AQUI, "..", "logos-de-prueba");
const ENTRENA = join(LOGOS, "entrenamiento-herramienta-logo");
/* `--salida <dir>` escribe imágenes y banco.json en otra carpeta (para
 * comprobar la reproducibilidad sin pisar el banco que otros están corriendo).
 * Las rutas DENTRO de banco.json no cambian: siguen siendo `banco/<id>.jpg`. */
const iSalida = process.argv.indexOf("--salida");
const SALIDA = iSalida < 0 ? AQUI : process.argv[iSalida + 1]!;
const BANCO = join(SALIDA, "banco");
const SEMILLA = 0x1ab0_2026;
mkdirSync(BANCO, { recursive: true });

const casos: CasoDelBanco[] = [];
const sha = (...b: Buffer[]) => {
  const h = createHash("sha256");
  for (const x of b) h.update(x);
  return h.digest("hex");
};
async function guardar(
  base: Omit<CasoDelBanco, "foto" | "mascara" | "sha256">,
  img: Img,
  mask: Mask | null,
  q = 88,
) {
  const foto = join(BANCO, `${base.id}.jpg`);
  await escribirJpeg(img, foto, q);
  let mascara: string | null = null;
  const partes = [readFileSync(foto)];
  if (mask) {
    const r = join(BANCO, `${base.id}.mask.png`);
    await escribirMascara(mask, r);
    partes.push(readFileSync(r));
    mascara = `banco/${base.id}.mask.png`;
  }
  casos.push({ ...base, foto: `banco/${base.id}.jpg`, mascara, sha256: sha(...partes) });
}

/* ── f) ARTE DIGITAL A SANGRE ────────────────────────────────────────────
 *
 * El caso MÁS COMÚN del arte real (conocimiento/logotipo/07-formato-del-arte:
 * PNG con alfa y MARGEN 0, medido sobre 210 archivos de producción) y el único
 * que el banco no tenía: todo lo demás es un logotipo pegado en una foto con
 * fondo alrededor. Logotipos propios dibujados aquí (ninguna marca de nadie),
 * llenando el lienzo hasta la orilla, guardados en PNG SIN pérdida:
 *   · opacos: bloques/franjas que cubren el lienzo entero (2–4 colores);
 *   · con alfa: figuras que tocan los cuatro bordes, el resto transparente.
 * Referencia: la caja es el LIENZO COMPLETO, nColores exacto, hayLogo true.
 * Deterministas sin azar: mismas figuras, mismos bytes.
 *
 *   npx tsx evals/laboratorio/generar-banco.ts --solo digital-a-sangre [--salida <dir>]
 * escribe SOLO estos casos (imágenes en <dir>/banco/ y la lista en
 * <dir>/banco-digital-a-sangre.json) sin regenerar ni tocar el banco grande. */
const DIGITAL_A_SANGRE: { id: string; w: number; h: number; alfa: boolean; nColores: number; svg: string; que: string }[] = [
  { id: "tres-bloques", w: 300, h: 100, alfa: false, nColores: 3, que: "tres cuadros rojo/azul/amarillo (el de e2e/recepcion-logo)",
    svg: `<rect width="100" height="100" fill="#c41e2a"/><rect x="100" width="100" height="100" fill="#1c3a7a"/><rect x="200" width="100" height="100" fill="#f6c82a"/>` },
  { id: "dos-franjas", w: 600, h: 200, alfa: false, nColores: 2, que: "dos franjas verticales, ancho 3:1",
    svg: `<rect width="300" height="200" fill="#0b3d91"/><rect x="300" width="300" height="200" fill="#e3b21b"/>` },
  { id: "cuatro-cuadrantes", w: 400, h: 400, alfa: false, nColores: 4, que: "cuatro cuadrantes, cuadrado",
    svg: `<rect width="200" height="200" fill="#b3202a"/><rect x="200" width="200" height="200" fill="#1f7a3a"/><rect y="200" width="200" height="200" fill="#0e7c86"/><rect x="200" y="200" width="200" height="200" fill="#111111"/>` },
  { id: "placa-con-circulo", w: 400, h: 400, alfa: false, nColores: 2, que: "placa opaca con círculo al centro",
    svg: `<rect width="400" height="400" fill="#6a2c91"/><circle cx="200" cy="200" r="120" fill="#f08a1c"/>` },
  { id: "banda-con-barras", w: 800, h: 200, alfa: false, nColores: 3, que: "banda ancha 4:1 con barras de otro color (renglón de letras abstracto)",
    svg: `<rect width="800" height="200" fill="#1a1a1a"/><rect x="60" y="50" width="70" height="100" fill="#ffffff"/><rect x="170" y="50" width="70" height="100" fill="#ffffff"/><rect x="280" y="50" width="70" height="100" fill="#ffffff"/><rect x="420" y="40" width="320" height="120" rx="20" fill="#d4a017"/>` },
  { id: "rombos-tres", w: 500, h: 250, alfa: true, nColores: 3, que: "tres rombos de colores que se tocan, de orilla a orilla, alfa, 2:1",
    svg: `<polygon points="83,0 167,125 83,250 0,125" fill="#c2185b"/><polygon points="250,0 334,125 250,250 167,125" fill="#0b3d91"/><polygon points="417,0 500,125 417,250 334,125" fill="#2e7d32"/>` },
  { id: "circulo-alfa", w: 400, h: 400, alfa: true, nColores: 1, que: "círculo de un color que toca los cuatro bordes, alfa",
    svg: `<circle cx="200" cy="200" r="200" fill="#b3202a"/>` },
  { id: "escudo-alfa", w: 300, h: 360, alfa: true, nColores: 2, que: "escudo con franja, alfa, recortado al borde",
    svg: `<path d="M0 0 H300 V200 C300 280 220 330 150 360 C80 330 0 280 0 200 Z" fill="#0b3d91"/><rect x="0" y="120" width="300" height="60" fill="#e3b21b"/>` },
  { id: "estrella-alfa", w: 400, h: 380, alfa: true, nColores: 3, que: "estrella con disco y anillo, alfa",
    svg: `<polygon points="200,0 247,145 400,145 276,235 323,380 200,290 77,380 124,235 0,145 153,145" fill="#1f7a3a"/><circle cx="200" cy="200" r="70" fill="#ffffff"/><circle cx="200" cy="200" r="40" fill="#111111"/>` },
  { id: "letras-alfa", w: 900, h: 200, alfa: true, nColores: 2, que: "renglón ancho 4.5:1 de bloques-letra separados por transparencia, alfa",
    svg: `<rect x="0" y="0" width="140" height="200" fill="#c2185b"/><rect x="190" y="0" width="140" height="200" fill="#c2185b"/><rect x="380" y="40" width="140" height="160" fill="#1a1a1a"/><rect x="570" y="0" width="140" height="200" fill="#c2185b"/><rect x="760" y="0" width="140" height="200" fill="#1a1a1a"/>` },
  { id: "anillo-alfa", w: 360, h: 360, alfa: true, nColores: 4, que: "anillos concéntricos de cuatro colores transparente fuera del círculo, alfa",
    svg: `<circle cx="180" cy="180" r="180" fill="#e65100"/><circle cx="180" cy="180" r="140" fill="#0b3d91"/><circle cx="180" cy="180" r="100" fill="#2e7d32"/><circle cx="180" cy="180" r="60" fill="#d4a017"/>` },
  { id: "elipse-alfa", w: 700, h: 250, alfa: true, nColores: 2, que: "elipse ancha con barra, alfa",
    svg: `<ellipse cx="350" cy="125" rx="350" ry="125" fill="#333333"/><rect x="120" y="100" width="460" height="50" fill="#0e7c86"/>` },
];

async function generarDigitalASangre() {
  let k = 0;
  for (const f of DIGITAL_A_SANGRE) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${f.w}" height="${f.h}" viewBox="0 0 ${f.w} ${f.h}">${f.svg}</svg>`;
    let pipe = sharp(Buffer.from(svg)).ensureAlpha();
    if (!f.alfa) pipe = pipe.flatten({ background: "#ffffff" }).ensureAlpha();
    const png = await pipe.png({ compressionLevel: 9 }).toBuffer();
    const id = `sangre-${f.id}`;
    const ruta = join(BANCO, `${id}.png`);
    writeFileSync(ruta, png);
    const img = await leerImg(png);
    const mask: Mask = { w: img.w, h: img.h, m: new Uint8Array(img.w * img.h) };
    for (let p = 0; p < mask.m.length; p += 1) mask.m[p] = img.d[p * 4 + 3]! >= 128 ? 1 : 0;
    /* La caja de referencia es la envolvente de la tinta, y se EXIGE que sea
     * el lienzo (a ≤ 2 px: la punta de una estrella antialiasada queda con
     * alfa < 128 en su último píxel). */
    const lienzo: Caja4 = [0, 0, f.w, f.h];
    const caja = cajaDeMascara(mask);
    if (!caja || caja.some((v, i) => Math.abs(v - lienzo[i]!) > 2)) throw new Error(`${id}: la tinta no llega a la orilla (${caja})`);
    const rm = join(BANCO, `${id}.mask.png`);
    await escribirMascara(mask, rm);
    casos.push({
      id, split: "calibracion", categoria: "digital-a-sangre", tipo: "pantalla",
      foto: `banco/${id}.png`, mascara: `banco/${id}.mask.png`,
      ref: { hayLogo: true, nLogos: 1, caja, cajaMin: caja, cajas: [caja], nColores: f.nColores, texto: null },
      que: `arte digital a sangre, ${f.alfa ? "PNG con alfa" : "PNG opaco"} ${f.w}×${f.h}: ${f.que}`,
      sha256: sha(png, readFileSync(rm)),
    });
    k += 1;
  }
  console.log(`  digital a sangre: ${k}`);
}

const iSolo = process.argv.indexOf("--solo");
if (iSolo >= 0) {
  if (process.argv[iSolo + 1] !== "digital-a-sangre") throw new Error("--solo sólo acepta digital-a-sangre");
  await generarDigitalASangre();
  writeFileSync(
    join(SALIDA, "banco-digital-a-sangre.json"),
    `${JSON.stringify({ _que_es: "Casos digital-a-sangre de generar-banco.ts (--solo digital-a-sangre). Se integran al banco agregando `casos` a banco.json.", total: casos.length, casos }, null, 1)}\n`,
  );
  process.exit(0);
}

/* ── a) y b) Las 7 del negocio y sus variantes ─────────────────────────── */

type Verdad = { archivo: string; caja: Caja4; colores: string[] };
const verdades = (JSON.parse(readFileSync(join(ENTRENA, "verdad.json"), "utf8")) as { fotos: Verdad[] }).fotos;
/* El tipo del árbol de cada foto (lo que ES, no lo que se quisiera): 01 caja
 * de producto en la mano; 02 bolsa impresa; 03 bordado en mochila; 04–07 son
 * archivos digitales, que en mostrador llegan como captura de pantalla. */
const TIPO_DE_FOTO: Record<string, Tipo> = {
  "01.jpeg": "tarjeta",
  "02.jpeg": "papel",
  "03.jpeg": "prenda-bordada",
  "04.jpeg": "pantalla",
  "05.jpeg": "pantalla",
  "06.jpeg": "pantalla",
  "07.jpeg": "pantalla",
};

function medianaOrilla(img: Img): number[] {
  const c: number[][] = [[], [], []];
  for (let y = 0; y < img.h; y += 1)
    for (let x = 0; x < img.w; x += 1) {
      if (x > 2 && y > 2 && x < img.w - 3 && y < img.h - 3) continue;
      for (let k = 0; k < 3; k += 1) c[k]!.push(img.d[(y * img.w + x) * 4 + k]!);
    }
  return c.map((v) => v.sort((a, b) => a - b)[v.length >> 1]!);
}

type Variante = { img: Img; caja: Mask; que: string; q?: number };
type Hacer = (img: Img, caja: Mask, nivel: number, rnd: () => number) => Promise<Variante>;

const geom = (img: Img, caja: Mask, w: number, h: number, inv: (x: number, y: number) => readonly [number, number], que: string): Variante => ({
  img: deformar(img, w, h, inv, medianaOrilla(img)),
  caja: deformarMascara(caja, w, h, inv),
  que,
});
function fotometrico(img: Img, f: (v: number, c: number, x: number, y: number) => number): Img {
  const o: Img = { w: img.w, h: img.h, d: new Float32Array(img.d) };
  for (let y = 0; y < img.h; y += 1)
    for (let x = 0; x < img.w; x += 1)
      for (let c = 0; c < 3; c += 1) {
        const k = (y * img.w + x) * 4 + c;
        o.d[k] = f(img.d[k]!, c, x, y);
      }
  return o;
}
async function desenfocar(img: Img, sigma: number): Promise<Img> {
  const { aBuffer } = await import("./comun");
  const b = await sharp(aBuffer(img), { raw: { width: img.w, height: img.h, channels: 4 } }).blur(sigma).png().toBuffer();
  return leerImg(b);
}

const VARIANTES: Record<string, Hacer> = {
  whatsapp: async (img, caja, n) => {
    const esc = Math.min(1, (n ? 800 : 1280) / Math.max(img.w, img.h));
    const w = Math.round(img.w * esc), h = Math.round(img.h * esc);
    const v = geom(img, caja, w, h, (x, y) => [x / esc, y / esc], "");
    return { ...v, img: await jpegIda(v.img, n ? 25 : 45), q: n ? 30 : 50, que: `WhatsApp ${w}×${h} q${n ? 25 : 45}+recompresión` };
  },
  borrosa: async (img, caja, n) => ({ img: await desenfocar(img, n ? 4 : 2), caja, que: `desenfoque σ${n ? 4 : 2}` }),
  lejos: async (img, caja, n) => {
    const esc = n ? 0.3 : 0.5;
    const w = img.w, h = img.h;
    const ox = (w * (1 - esc)) / 2, oy = (h * (1 - esc)) / 2;
    return geom(img, caja, w, h, (x, y) => [(x - ox) / esc, (y - oy) / esc], `de lejos ×${esc}`);
  },
  rotada: async (img, caja, n, rnd) => {
    const ang = ((n ? 35 : 15) + rnd() * 10) * (rnd() < 0.5 ? -1 : 1);
    const t = (ang * Math.PI) / 180, co = Math.cos(t), si = Math.sin(t);
    const w = Math.round(Math.abs(img.w * co) + Math.abs(img.h * si));
    const h = Math.round(Math.abs(img.w * si) + Math.abs(img.h * co));
    return geom(img, caja, w, h, (x, y) => {
      const dx = x - w / 2, dy = y - h / 2;
      return [dx * co + dy * si + img.w / 2, -dx * si + dy * co + img.h / 2];
    }, `rotada ${ang.toFixed(1)}°`);
  },
  perspectiva: async (img, caja, n, rnd) => {
    const W = img.w, H = img.h, k = n ? 0.22 : 0.12;
    const j = () => (0.5 + rnd() * 0.5) * k;
    const dst = [[W * j(), H * j() * 0.5], [W * (1 - j()), 0], [W, H], [0, H * (1 - j() * 0.5)]];
    const Hinv = homografia(dst, [[0, 0], [W, 0], [W, H], [0, H]]);
    return geom(img, caja, W, H, (x, y) => aplicarH(Hinv, x, y), `perspectiva ${Math.round(k * 100)} %`);
  },
  noche: async (img, caja, n, rnd) => {
    const g = n ? 0.22 : 0.4, s = n ? 14 : 8;
    const o = fotometrico(img, (v, c) => v * g * (c === 2 ? 0.85 : 1) + gauss(rnd) * s);
    return { img: await jpegIda(o, 60), caja, que: `de noche ×${g} ruido σ${s}` };
  },
  sobreexpuesta: async (img, caja, n) => {
    const g = n ? 1.9 : 1.45, b = n ? 70 : 35;
    return { img: fotometrico(img, (v) => v * g + b), caja, que: `sobreexpuesta ×${g}+${b}` };
  },
  reflejo: async (img, caja, n, rnd) => {
    const c = cajaDeMascara(caja)!;
    const cx = c[0] + (c[2] - c[0]) * (0.25 + rnd() * 0.5), cy = c[1] + (c[3] - c[1]) * (0.25 + rnd() * 0.5);
    const r = Math.max(c[2] - c[0], c[3] - c[1]) * (n ? 0.35 : 0.2), f = n ? 0.9 : 0.55;
    return {
      img: fotometrico(img, (v, _c, x, y) => v + 255 * f * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r))),
      caja,
      que: `reflejo r${Math.round(r)} ×${f}`,
    };
  },
  arrugada: async (img, caja, n, rnd) => {
    const A = Math.max(img.w, img.h) * (n ? 0.018 : 0.009);
    const p = [rnd() * 6, rnd() * 6, 60 + rnd() * 80, 50 + rnd() * 70];
    return geom(img, caja, img.w, img.h, (x, y) => [
      x + A * Math.sin(y / p[2]! + p[0]!) + A * 0.5 * Math.sin((x + y) / 37 + p[1]!),
      y + A * Math.sin(x / p[3]! + p[1]!),
    ], `tela arrugada A${A.toFixed(1)}px`);
  },
  orilla: async (img, caja, n, rnd) => {
    const c = cajaDeMascara(caja)!;
    const lado = Math.floor(rnd() * 4), f = n ? 0.25 : 0.1;
    let [x0, y0, x1, y1] = [0, 0, img.w, img.h];
    if (lado === 0) x0 = Math.floor(c[0] + (c[2] - c[0]) * f);
    if (lado === 1) x1 = Math.ceil(c[2] - (c[2] - c[0]) * f);
    if (lado === 2) y0 = Math.floor(c[1] + (c[3] - c[1]) * f);
    if (lado === 3) y1 = Math.ceil(c[3] - (c[3] - c[1]) * f);
    return geom(img, caja, x1 - x0, y1 - y0, (x, y) => [x + x0, y + y0], `cortada en la orilla ${["izq", "der", "arr", "abj"][lado]} ${f * 100} %`);
  },
};

/** Marca en la máscara de la caja (bit 2) la ELIPSE inscrita; el interior es 1.
 *  Viaja con la misma deformación que la foto (deformarMascara copia el valor). */
function marcarElipse(m: Mask, c: Caja4) {
  const cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2, rx = (c[2] - c[0]) / 2, ry = (c[3] - c[1]) / 2;
  for (let y = Math.max(0, c[1]); y < Math.min(m.h, c[3]); y += 1)
    for (let x = Math.max(0, c[0]); x < Math.min(m.w, c[2]); x += 1)
      if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) m.m[y * m.w + x] = 3;
}
/** COTA INFERIOR de la caja del logotipo tras la deformación (`cajaMin`).
 *  Por qué: tras rotar o poner en perspectiva, la envolvente de la caja
 *  deformada (`caja`) es sólo la COTA SUPERIOR; un logotipo redondo girado 45°
 *  ocupa ~70 % de ella y el IoU tenía techo de ~0.65 aunque el pipeline
 *  acertara exacto (var-06-rotada-1). La cota estricta (un punto de cada lado)
 *  degenera a un punto con 45°, así que se usa un SUPUESTO DECLARADO: el
 *  logotipo llena al menos la elipse inscrita en su caja ajustada. La caja
 *  real queda en [cajaMin, caja]; sin deformación ambas coinciden (±1 px). */
function cotaInferior(m: Mask): Caja4 | null {
  return cajaDeMascara({ ...m, m: m.m.map((v) => (v & 2 ? 1 : 0)) });
}

const fotosPresentes = verdades.every((v) => existsSync(join(ENTRENA, "fotos", v.archivo)));
if (!fotosPresentes) console.log("  AVISO  sin las 7 fotos del negocio: se omiten validación y variantes.");
else
  for (const v of verdades) {
    const id = v.archivo.replace(/\.\w+$/, "");
    const tipo = TIPO_DE_FOTO[v.archivo]!;
    const ref = { hayLogo: true, nLogos: 1, caja: v.caja, cajaMin: v.caja, cajas: [v.caja], nColores: v.colores.length, texto: null };
    const ruta = join(ENTRENA, "fotos", v.archivo);
    casos.push({
      id: `val-${id}`, split: "validacion", categoria: "original", tipo,
      foto: `../logos-de-prueba/entrenamiento-herramienta-logo/fotos/${v.archivo}`, mascara: null, ref,
      que: "foto original del negocio (no se copia)", sha256: sha(readFileSync(ruta)),
    });
    const img = await leerImg(ruta);
    const cajaM = mascaraDeCaja(img.w, img.h, v.caja);
    marcarElipse(cajaM, v.caja);
    let k = 0;
    for (const [nombre, hacer] of Object.entries(VARIANTES))
      for (const nivel of [0, 1]) {
        const rnd = azar(SEMILLA + Number(id) * 1000 + (k += 1));
        const r = await hacer(img, cajaM, nivel, rnd);
        const c = cajaDeMascara(r.caja);
        await guardar({
          id: `var-${id}-${nombre}-${nivel}`, split: "calibracion", categoria: "variante", tipo,
          ref: { ...ref, caja: c, cajaMin: cotaInferior(r.caja), cajas: c ? [c] : [] }, que: r.que,
        }, r.img, null, r.q ?? 88);
      }
    console.log(`  ${id}: original + ${k} variantes`);
  }

/* ── c), d), e) Sintéticos ─────────────────────────────────────────────── */

type Logo = { id: string; svg: string; texto: string | null; colores: number };
const indice = JSON.parse(readFileSync(join(LOGOS, "trazo-fiel", "indice.json"), "utf8")) as {
  id: string; texto: string; familia: string; colores: string[];
}[];
const logos: Logo[] = indice.map((e) => ({
  id: e.id,
  svg: readFileSync(join(LOGOS, "trazo-fiel", `${e.id}.svg`), "utf8"),
  texto: e.familia === "forma" ? null : e.texto,
  colores: e.colores.length,
}));
logos.push({ id: "logo-prueba", svg: readFileSync(join(LOGOS, "logo.svg"), "utf8"), texto: null, colores: 3 });
/* Propios: forma + palabra inventada. Ninguna es marca de nadie. */
const PALABRAS = ["NOVARA", "TALLER 9", "RIOSUR", "KAPI", "ORBE", "MALVA", "DUNA", "TIZA"];
const PALETAS = [["#b3202a"], ["#0b3d91", "#e3b21b"], ["#1f7a3a", "#111111"], ["#6a2c91", "#f08a1c", "#1a1a1a"], ["#0e7c86"], ["#c2185b", "#1a1a1a"], ["#e65100", "#0b3d91", "#2e7d32"], ["#333333", "#d4a017"]];
const FORMAS = [
  (c: string) => `<circle cx="100" cy="80" r="62" fill="${c}"/><circle cx="100" cy="80" r="34" fill="#fff" fill-opacity="0"/>`,
  (c: string) => `<polygon points="100,14 157,47 157,113 100,146 43,113 43,47" fill="${c}"/>`,
  (c: string) => `<polygon points="100,12 118,62 172,62 128,94 145,146 100,115 55,146 72,94 28,62 82,62" fill="${c}"/>`,
  (c: string) => `<path d="M40 20 H160 V90 C160 120 130 140 100 150 C70 140 40 120 40 90 Z" fill="${c}"/>`,
];
PALABRAS.forEach((p, i) => {
  const pal = PALETAS[i]!;
  const forma = FORMAS[i % FORMAS.length]!(pal[0]!);
  const acento = pal[1] ? `<rect x="70" y="60" width="60" height="40" rx="8" fill="${pal[1]}"/>` : "";
  const letra = pal[2] ?? pal[1] ?? pal[0]!;
  logos.push({
    id: `propio-${i}`,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 170">${forma}${acento}<text x="185" y="112" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-size="${p.length > 6 ? 54 : 70}" fill="${letra}">${p}</text></svg>`,
    texto: p,
    colores: pal.length,
  });
});

async function rasterLogo(l: Logo, ancho: number): Promise<Img> {
  const b = await sharp(Buffer.from(l.svg), { density: 300 }).resize({ width: ancho }).ensureAlpha().png().toBuffer();
  const img = await leerImg(b);
  return img;
}

/** Fondos procedurales. `rnd` decide el color y la textura. */
function fondo(tipo: Tipo | "pared" | "tela-lisa", W: number, H: number, rnd: () => number): Img {
  const base = (r: number, g: number, b: number) => nueva(W, H, [r, g, b]);
  const ph = rnd() * 10;
  if (tipo === "prenda-bordada" || tipo === "prenda-estampada" || tipo === "tela-lisa") {
    const telas = [[25, 25, 30], [235, 235, 232], [20, 45, 95], [140, 20, 30], [60, 90, 60], [190, 190, 195]];
    const t = telas[Math.floor(rnd() * telas.length)]!;
    const img = base(t[0]!, t[1]!, t[2]!);
    const fuerza = tipo === "tela-lisa" ? 4 : 9;
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const tej = fuerza * (Math.sin(x * 1.7 + ph) * Math.sin(y * 1.7) + 0.6 * Math.sin((x + y) / 23 + ph));
        const plie = 18 * Math.sin(x / 140 + y / 260 + ph);
        for (let c = 0; c < 3; c += 1) img.d[(y * W + x) * 4 + c]! += tej + plie;
      }
    return img;
  }
  if (tipo === "papel") {
    const img = base(238, 234, 222);
    for (let i = 0; i < W * H; i += 1) {
      const n = gauss(rnd) * 4;
      for (let c = 0; c < 3; c += 1) img.d[i * 4 + c]! += n;
    }
    return img;
  }
  if (tipo === "pantalla") {
    const img = base(18, 18, 22);
    const m = 0.07;
    for (let y = Math.round(H * m); y < H * (1 - m); y += 1)
      for (let x = Math.round(W * m); x < W * (1 - m); x += 1) {
        const k = (y * W + x) * 4;
        const v = 245 + 6 * Math.sin(x * 0.9) * Math.sin(y * 0.9);
        img.d[k] = v; img.d[k + 1] = v; img.d[k + 2] = v + 3;
      }
    return img;
  }
  if (tipo === "tarjeta") {
    const img = base(120, 80, 50);
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const v = 20 * Math.sin(y / 9 + 3 * Math.sin(x / 70 + ph));
        for (let c = 0; c < 3; c += 1) img.d[(y * W + x) * 4 + c]! += v * (c === 0 ? 1 : 0.7);
      }
    const [x0, y0, x1, y1] = [W * 0.15, H * 0.15, W * 0.85, H * 0.85];
    for (let y = Math.round(y0); y < y1; y += 1)
      for (let x = Math.round(x0); x < x1; x += 1) {
        const k = (y * W + x) * 4;
        img.d[k] = 246; img.d[k + 1] = 244; img.d[k + 2] = 240;
      }
    return img;
  }
  if (tipo === "letrero") {
    const img = base(150, 190, 230);
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const k = (y * W + x) * 4;
        img.d[k + 2]! -= y * 0.05;
        if (y > H * 0.12 && y < H * 0.88 && x > W * 0.06 && x < W * 0.94) {
          img.d[k] = 250; img.d[k + 1] = 250; img.d[k + 2] = 245;
        }
      }
    return img;
  }
  /* pared */
  const img = base(205, 198, 185);
  for (let i = 0; i < W * H; i += 1) {
    const n = gauss(rnd) * 7;
    for (let c = 0; c < 3; c += 1) img.d[i * 4 + c]! += n;
  }
  return img;
}

/** Pega el logotipo; bordado = textura de puntada + sombra; estampado = la
 *  tela se transparenta. Devuelve la máscara exacta de tinta. */
function pegar(img: Img, logo: Img, ox: number, oy: number, estilo: "plano" | "bordado" | "estampado", mask: Mask) {
  for (let y = 0; y < logo.h; y += 1)
    for (let x = 0; x < logo.w; x += 1) {
      const X = x + ox, Y = y + oy;
      if (X < 0 || Y < 0 || X >= img.w || Y >= img.h) continue;
      const a = logo.d[(y * logo.w + x) * 4 + 3]! / 255;
      if (a <= 0) continue;
      const k = (Y * img.w + X) * 4;
      if (a > 0.5) mask.m[Y * img.w + X] = 1;
      for (let c = 0; c < 3; c += 1) {
        let v = logo.d[(y * logo.w + x) * 4 + c]!;
        if (estilo === "bordado") v *= 0.82 + 0.18 * Math.abs(Math.sin((x + y) * 0.9));
        if (estilo === "estampado") v = v * 0.85 + img.d[k + c]! * 0.15;
        img.d[k + c] = img.d[k + c]! * (1 - a) + v * a;
      }
    }
}
async function terminar(img: Img, rnd: () => number): Promise<Img> {
  const s = 2 + rnd() * 3;
  for (let i = 0; i < img.w * img.h; i += 1)
    for (let c = 0; c < 3; c += 1) img.d[i * 4 + c]! += gauss(rnd) * s;
  return img;
}

const TIPOS_CON_LOGO: Tipo[] = ["pantalla", "tarjeta", "prenda-bordada", "prenda-estampada", "letrero", "papel"];
const W = 1200, H = 900;
let n = 0;
for (const [i, l] of logos.entries())
  for (let j = 0; j < 5; j += 1) {
    const tipo = TIPOS_CON_LOGO[(i + j) % TIPOS_CON_LOGO.length]!;
    const rnd = azar(SEMILLA + 50_000 + i * 100 + j);
    const img = fondo(tipo, W, H, rnd);
    const ancho = Math.round(W * (0.22 + rnd() * 0.4));
    const lg = await rasterLogo(l, ancho);
    const ox = Math.round(W * 0.2 + rnd() * (W * 0.6 - lg.w)), oy = Math.round(H * 0.2 + rnd() * Math.max(0, H * 0.6 - lg.h));
    const mask: Mask = { w: W, h: H, m: new Uint8Array(W * H) };
    pegar(img, lg, ox, oy, tipo === "prenda-bordada" ? "bordado" : tipo === "prenda-estampada" ? "estampado" : "plano", mask);
    const c = cajaDeMascara(mask)!;
    await guardar({
      id: `sin-${l.id}-${tipo}`, split: "calibracion", categoria: "sintetico", tipo,
      ref: { hayLogo: true, nLogos: 1, caja: c, cajaMin: c, cajas: [c], nColores: l.colores, texto: l.texto },
      que: `${l.id} ${ancho}px sobre ${tipo}`,
    }, await terminar(img, rnd), mask);
    n += 1;
  }
console.log(`  sintéticos: ${n}`);

const FONDOS_SOLOS: (Tipo | "pared" | "tela-lisa")[] = ["pantalla", "tarjeta", "prenda-bordada", "letrero", "papel", "pared", "tela-lisa"];
let s = 0;
for (let i = 0; i < 28; i += 1) {
  const f = FONDOS_SOLOS[i % FONDOS_SOLOS.length]!;
  const rnd = azar(SEMILLA + 90_000 + i);
  let img = fondo(f, W, H, rnd);
  let que = `fondo solo: ${f}`;
  if (i >= 21) {
    /* texto suelto pequeño: una línea de 14–20 px, no es logotipo */
    const t = ["Hecho en México 100 % algodón", "Lavar a mano agua fría", "Talla M · ver etiqueta", "lote 2291-B", "No usar secadora", "Instrucciones de uso", "Contenido neto 500 g"][i - 21]!;
    const fs = 14 + Math.floor(rnd() * 7);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><text x="${200 + rnd() * 400}" y="${300 + rnd() * 300}" font-family="Arial" font-size="${fs}" fill="#333">${t}</text></svg>`;
    const capa = await leerImg(await sharp(Buffer.from(svg)).png().toBuffer());
    pegar(img, capa, 0, 0, "plano", { w: W, h: H, m: new Uint8Array(W * H) });
    que = `texto suelto ${fs}px sobre ${f}`;
  }
  img = await terminar(img, rnd);
  await guardar({
    id: `nada-${String(i).padStart(2, "0")}`, split: "calibracion", categoria: "sin-logo", tipo: "sin-logo",
    ref: { hayLogo: false, nLogos: 0, caja: null, cajaMin: null, cajas: [], nColores: null, texto: null }, que,
  }, img, null);
  s += 1;
}
console.log(`  sin logo: ${s}`);

let v = 0;
for (let i = 0; i < 22; i += 1) {
  const rnd = azar(SEMILLA + 120_000 + i);
  const tipo = (["pared", "papel", "tarjeta", "prenda-estampada", "letrero"] as const)[i % 5];
  const img = fondo(tipo, W, H, rnd);
  const k = 2 + (i % 2);
  const mask: Mask = { w: W, h: H, m: new Uint8Array(W * H) };
  const cajas: Caja4[] = [];
  const usados: string[] = [];
  const colores = new Set<number>();
  for (let j = 0; j < k; j += 1) {
    const l = logos[(i * 3 + j * 5) % logos.length]!;
    const lg = await rasterLogo(l, Math.round(W * (k === 2 ? 0.3 : 0.24)));
    /* cada logotipo en su franja horizontal: no se tocan */
    const franja = W / k;
    const ox = Math.round(j * franja + (franja - lg.w) * (0.2 + rnd() * 0.6));
    const oy = Math.round(H * 0.15 + rnd() * (H * 0.7 - lg.h));
    const m1: Mask = { w: W, h: H, m: new Uint8Array(W * H) };
    pegar(img, lg, ox, oy, "plano", m1);
    for (let p = 0; p < m1.m.length; p += 1) if (m1.m[p]) mask.m[p] = 1;
    cajas.push(cajaDeMascara(m1)!);
    usados.push(l.id);
    colores.add(l.colores);
  }
  const env = cajaDeMascara(mask)!;
  await guardar({
    id: `varios-${String(i).padStart(2, "0")}`, split: "calibracion", categoria: "varios", tipo: "varias-marcas",
    ref: { hayLogo: true, nLogos: k, caja: env, cajaMin: env, cajas, nColores: null, texto: null },
    que: `${k} logotipos (${usados.join(", ")}) sobre ${tipo}`,
  }, await terminar(img, rnd), mask);
  v += 1;
}
console.log(`  varios logos: ${v}`);
await generarDigitalASangre();

const conteo = {
  porSplit: Object.fromEntries(["validacion", "calibracion"].map((s2) => [s2, casos.filter((c) => c.split === s2).length])),
  porCategoria: Object.fromEntries([...new Set(casos.map((c) => c.categoria))].map((x) => [x, casos.filter((c) => c.categoria === x).length])),
  porTipo: Object.fromEntries(TIPOS.map((t) => [t, casos.filter((c) => c.tipo === t).length])),
};
writeFileSync(
  join(SALIDA, "banco.json"),
  `${JSON.stringify({ _que_es: "Banco del laboratorio foto→logotipo. Lo escribe generar-banco.ts (semilla fija). Sin imágenes: las fotos viven en banco/ (fuera de git) y las 7 del negocio en su carpeta fuera del repo.", semilla: SEMILLA, total: casos.length, conteo, casos }, null, 1)}\n`,
);
console.log(`\nBANCO: ${casos.length} casos`, JSON.stringify(conteo));
