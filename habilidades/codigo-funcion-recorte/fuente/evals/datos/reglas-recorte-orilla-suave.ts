/* ORILLAS SUAVES DEL RECORTE · caso real FIRESA del 2026-11-16 (C36): escudo
 * con flama y texto rojo/negro, JPG sobre blanco
 * (evals/logos-de-prueba/escudo-flama-rociador.jpeg). El PNG recortado que se
 * enseña y se pone sobre la prenda (`imagenes.final`, la imagen de la etapa
 * «centrar») salía con alfa BINARIA: 0 píxeles semitransparentes y orillas
 * dentadas sobre tela oscura. Regla: `ajustarAlContorno` en
 * src/lib/vector/ajuste-al-contorno.ts (`imagenConOrilla`).
 *   1. La orilla lleva antialias: hay píxeles semitransparentes en ella.
 *   2. La silueta no crece ni encoge: IoU ≥ 0.98 contra la máscara binaria
 *      (umbral 128 y también con el alfa fraccional).
 *   3. Sin halo claro: sobre azul marino, la orilla no sale más clara que la
 *      tinta vecina ni que la tela (el blanco del fondo se des-mezcla).
 *   4. El recorte que se mide y se traza (`alContorno.imagen`) sigue binario.
 *
 *   npx tsx evals/datos/reglas-recorte-orilla-suave.ts [carpeta-para-png] */
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { etapasDelPipeline } from "@/lib/vector/pipeline-logotipo";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

const RUTA = "evals/logos-de-prueba/escudo-flama-rociador.jpeg";
const { data, info } = await sharp(RUTA).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const loc = localizarYPreAnalizar(
  {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
  } as Parameters<typeof localizarYPreAnalizar>[0],
  null,
  "sin-modelo" as Parameters<typeof localizarYPreAnalizar>[2],
);
const it = etapasDelPipeline(loc, {});
let centrada: ImagenRgba | null = null;
let paso = it.next();
while (!paso.done) {
  const a = paso.value as { tipo?: string; etapa?: { id?: string }; imagen?: ImagenRgba };
  if (a.tipo !== "empieza" && a.etapa?.id === "centrar" && a.imagen) centrada = a.imagen;
  paso = it.next();
}
const binaria = paso.value.alContorno?.imagen ?? null;
if (!centrada || !binaria) {
  comprobar("el pipeline entrega el recorte centrado", false);
  process.exit(1);
}

const W = binaria.width,
  H = binaria.height,
  N = W * H;
comprobar("misma caja que el recorte binario", centrada.width === W && centrada.height === H);

const binAl = (p: number) => binaria.data[p * 4 + 3]!;
let noBinarios = 0;
for (let p = 0; p < N; p++) if (binAl(p) !== 0 && binAl(p) !== 255) noBinarios++;
comprobar(`alContorno.imagen sigue binaria (${noBinarios} px no binarios)`, noBinarios === 0);

/* La orilla: a un píxel (Chebyshev) de la frontera binaria, de cualquier lado. */
const dentro = (p: number) => binAl(p) >= 128;
const orilla = new Uint8Array(N);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const p = y * W + x;
    let frontera = false;
    for (let dy = -1; dy <= 1 && !frontera; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        if (dentro(yy * W + xx) !== dentro(p)) {
          frontera = true;
          break;
        }
      }
    if (frontera) orilla[p] = 1;
  }

function medir(img: ImagenRgba) {
  const d = img.data;
  let enOrilla = 0,
    semi = 0,
    inter = 0,
    union = 0,
    interF = 0,
    unionF = 0;
  for (let p = 0; p < N; p++) {
    const a = d[p * 4 + 3]!;
    const b = dentro(p);
    const s = a >= 128;
    if (s && b) inter++;
    if (s || b) union++;
    interF += Math.min(a / 255, b ? 1 : 0);
    unionF += Math.max(a / 255, b ? 1 : 0);
    if (orilla[p]) {
      enOrilla++;
      if (a > 0 && a < 255) semi++;
    }
  }
  return { semi: semi / enOrilla, iou: inter / union, iouF: interF / unionF };
}

/* Halo claro sobre marino: la orilla compuesta sobre la tela no puede salir
 * más clara que la tinta de junto ni que la tela misma. */
const MARINO = [27, 38, 69];
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const L_MARINO = lum(MARINO[0]!, MARINO[1]!, MARINO[2]!);
function halo(img: ImagenRgba) {
  const d = img.data;
  let n = 0,
    claros = 0,
    suma = 0;
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) {
      const p = y * W + x;
      if (!orilla[p]) continue;
      // La tinta de junto: núcleo binario (no orilla) en 5 × 5.
      let tr = 0,
        tg = 0,
        tb = 0,
        tn = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const q = p + dy * W + dx;
          if (!dentro(q) || orilla[q]) continue;
          tr += binaria.data[q * 4]!;
          tg += binaria.data[q * 4 + 1]!;
          tb += binaria.data[q * 4 + 2]!;
          tn++;
        }
      if (!tn) continue;
      const a = d[p * 4 + 3]! / 255;
      const c = [0, 1, 2].map((i) => a * d[p * 4 + i]! + (1 - a) * MARINO[i]!);
      const l = lum(c[0]!, c[1]!, c[2]!);
      const tope = Math.max(L_MARINO, lum(tr / tn, tg / tn, tb / tn));
      n++;
      suma += l;
      if (l > tope + 30) claros++;
    }
  return { claros: claros / n, media: suma / n };
}

const mB = medir(binaria);
const mS = medir(centrada);
const hB = halo(binaria);
const hS = halo(centrada);
console.log(
  `binaria: ${(mB.semi * 100).toFixed(1)} % semitransparente en la orilla · halo claro ${(hB.claros * 100).toFixed(2)} % · luminancia media ${hB.media.toFixed(1)}`,
);
console.log(
  `suave:   ${(mS.semi * 100).toFixed(1)} % semitransparente en la orilla · halo claro ${(hS.claros * 100).toFixed(2)} % · luminancia media ${hS.media.toFixed(1)} · IoU ${mS.iou.toFixed(4)} (fraccional ${mS.iouF.toFixed(4)})`,
);
comprobar(
  `la orilla lleva antialias: ${(mS.semi * 100).toFixed(1)} % semitransparente (> 20 %)`,
  mS.semi > 0.2,
);
comprobar(`la silueta no cambia: IoU ${mS.iou.toFixed(4)} ≥ 0.98`, mS.iou >= 0.98);
comprobar(`ni con el alfa fraccional: IoU ${mS.iouF.toFixed(4)} ≥ 0.98`, mS.iouF >= 0.98);
comprobar(
  `sin halo claro sobre marino: ${(hS.claros * 100).toFixed(2)} % de la orilla (≤ 1 % y no más que la binaria)`,
  hS.claros <= 0.01 && hS.claros <= hB.claros,
);
comprobar(
  `la orilla no sale más clara que la binaria: ${hS.media.toFixed(1)} ≤ ${hB.media.toFixed(1)} + 2`,
  hS.media <= hB.media + 2,
);

/* Para juzgar a ojo: las dos sobre marino, ×4 sin suavizar. */
const carpeta = process.argv[2];
if (carpeta) {
  for (const [nombre, img] of [
    ["antes", binaria],
    ["despues", centrada],
  ] as const) {
    const fondo = { r: MARINO[0]!, g: MARINO[1]!, b: MARINO[2]! };
    await sharp(Buffer.from(img.data), { raw: { width: W, height: H, channels: 4 } })
      .flatten({ background: fondo })
      .resize(W * 4, H * 4, { kernel: "nearest" })
      .png()
      .toFile(`${carpeta}/orilla-${nombre}.png`);
  }
  console.log(`PNG en ${carpeta}`);
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo pasa.");
process.exit(fallas ? 1 : 0);
