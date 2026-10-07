/* VÍA HD LOCAL · reglas puras + banco con onnxruntime-node.
 *
 *   npx tsx evals/datos/reglas-hd-local.ts
 *   HD_MODELOS=<dir con los .onnx> HD_LADO=256 HD_SR=general npx tsx evals/datos/reglas-hd-local.ts
 *
 * Mismo núcleo que el worker del navegador (`hd-local/nucleo.ts`). Los ONNX no
 * viven en git (URLs y sha256 en `hd-local/modelos.ts`); sin ellos o sin
 * onnxruntime-node, las reglas puras corren y el banco se declara PENDIENTE. */

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  compararMascaras,
  escalarBilineal,
  mejorarConEjecutores,
  superResolver,
  varianzaLaplaciano,
  type EjecutorOnnx,
} from "@/lib/vector/hd-local/nucleo";
import {
  MODELO_FONDO,
  MODELO_SUPERRES,
  MODELO_SUPERRES_ILUSTRACION,
} from "@/lib/vector/hd-local/modelos";
import type { ImagenRgba } from "@/lib/vector/pre-analisis";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..");
let fallas = 0;
const ok = (c: boolean, que: string) => {
  console.log(`${c ? "OK   " : "FALLA"} ${que}`);
  if (!c) fallas += 1;
};

/* ── Reglas puras ── */
// 1. Mosaicos sin costura: un «modelo» vecino×4 debe reproducir el vecino exacto.
{
  const W = 300,
    H = 170;
  const img: ImagenRgba = { data: new Uint8ClampedArray(W * H * 4), width: W, height: H };
  for (let i = 0; i < W * H; i += 1) {
    img.data[i * 4] = (i * 7) % 256;
    img.data[i * 4 + 1] = (i * 13) % 256;
    img.data[i * 4 + 2] = (i * 3) % 256;
    img.data[i * 4 + 3] = 255;
  }
  const vecino: EjecutorOnnx = async (d, forma) => {
    const h = forma[2]!,
      w = forma[3]!;
    const out = new Float32Array(3 * h * 4 * w * 4);
    for (let c = 0; c < 3; c += 1)
      for (let y = 0; y < h * 4; y += 1)
        for (let x = 0; x < w * 4; x += 1)
          out[c * h * w * 16 + y * w * 4 + x] = d[c * h * w + ((y / 4) | 0) * w + ((x / 4) | 0)]!;
    return { data: out, dims: [1, 3, h * 4, w * 4] };
  };
  const r = await superResolver(img, vecino, 4);
  let malos = 0;
  for (let y = 0; y < H * 4; y += 1)
    for (let x = 0; x < W * 4; x += 1)
      if (
        Math.abs(r[y * W * 4 + x]! * 255 - img.data[(((y / 4) | 0) * W + ((x / 4) | 0)) * 4]!) > 0.5
      )
        malos += 1;
  ok(malos === 0, `mosaicos 128 + solape 16 sin costura (${malos} píxeles distintos)`);
}
// 2. Blanco interno: anillo negro con centro blanco. Si la IA dice «el centro es
//    fondo», se declara como blanco interno (no como orilla).
{
  const W = 60,
    H = 60;
  const img: ImagenRgba = { data: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H };
  const ia = new Float32Array(W * H);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const r = Math.hypot(x - 30, y - 30);
      if (r <= 20 && r >= 12) {
        const i = (y * W + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
        ia[y * W + x] = 1;
      }
    }
  const { diferencias } = compararMascaras(img, ia);
  ok(
    diferencias.blancoInternoQueLaIaBorraba > 300,
    `blanco interno detectado: ${diferencias.blancoInternoQueLaIaBorraba} px (${diferencias.metodoDelPipeline})`,
  );
  ok(diferencias.logoQueLaIaQuitoEnLaOrilla === 0, "nada se atribuye a la orilla");
}
// 3. Nitidez: el bilineal baja la varianza del laplaciano.
{
  const W = 64,
    H = 64;
  const img: ImagenRgba = { data: new Uint8ClampedArray(W * H * 4), width: W, height: H };
  for (let i = 0; i < W * H; i += 1) {
    const v = ((i % W) >> 3) % 2 ? 255 : 0;
    img.data.fill(v, i * 4, i * 4 + 3);
    img.data[i * 4 + 3] = 255;
  }
  ok(
    varianzaLaplaciano(escalarBilineal(img, 256, 256)) < varianzaLaplaciano(img),
    "laplaciano: el bilineal pierde nitidez",
  );
}

/* ── Banco ── */
const DIR = process.env.HD_MODELOS ?? join(homedir(), "Documents", "modelos-ia", "hd-local");
const LADO = Number(process.env.HD_LADO ?? 256);
const SR = process.env.HD_SR === "general" ? MODELO_SUPERRES : MODELO_SUPERRES_ILUSTRACION;
const archivo = (m: { id: string; archivo: string }) =>
  [join(DIR, m.archivo), join(DIR, `${m.id}.onnx`), join(DIR, m.id, "model.onnx")].find(existsSync);
type OrtNode = typeof import("onnxruntime-node");
let ortNode: OrtNode | null = null;
try {
  ortNode = (await import("onnxruntime-node")) as OrtNode;
} catch {
  try {
    /* Worktree con node_modules en junction: resolver desde ORT_NODE_DESDE. */
    const desde = process.env.ORT_NODE_DESDE;
    ortNode = desde ? (createRequire(join(desde, "x.js"))("onnxruntime-node") as OrtNode) : null;
  } catch {
    ortNode = null;
  }
}
const pFondo = archivo(MODELO_FONDO),
  pSr = archivo(SR);

if (!ortNode || !pFondo || !pSr) {
  console.log(
    `PENDIENTE banco: ${!ortNode ? "sin onnxruntime-node" : `faltan modelos en ${DIR} (${MODELO_FONDO.url} · ${SR.url})`}`,
  );
} else {
  const o = ortNode;
  const sesion = (p: string) =>
    o.InferenceSession.create(p, { executionProviders: ["cpu"], graphOptimizationLevel: "all" });
  const ej =
    (s: Awaited<ReturnType<typeof sesion>>): EjecutorOnnx =>
    async (d, f) => {
      const r = await s.run({ [s.inputNames[0]!]: new o.Tensor("float32", d, [...f]) });
      const t = r[s.outputNames[0]!]!;
      return { data: t.data as Float32Array, dims: [...t.dims] };
    };
  const [sF, sS] = await Promise.all([sesion(pFondo), sesion(pSr)]);
  const casos = [
    "evals/logos-de-prueba/01-recorte.png",
    "e2e/fixtures/formatos/logo.png",
    "e2e/fixtures/formatos/logo.jpg",
    "e2e/fixtures/formatos/logo-exif-6.jpg",
    "e2e/fixtures/formatos/logo-danado.png",
    "e2e/fixtures/reconstruccion-foto-borrosa.png",
  ];
  console.log(
    `banco: SR=${SR.id}, lado de entrada ≤ ${LADO} (×4 → ${LADO * 4}), CPU onnxruntime-node`,
  );
  for (const c of casos) {
    const ruta = join(RAIZ, c);
    if (!existsSync(ruta)) {
      console.log(`  ${c}: no existe`);
      continue;
    }
    const dec = await sharp(readFileSync(ruta))
      .rotate()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
      .catch((e: Error) => e);
    if (dec instanceof Error) {
      console.log(
        `  ${c}: rechazada en la entrada (${dec.message.trim()}) — esperado para el fixture dañado`,
      );
      continue;
    }
    const { data, info } = dec;
    const img: ImagenRgba = {
      data: new Uint8ClampedArray(data),
      width: info.width,
      height: info.height,
    };
    const t = performance.now();
    const r = await mejorarConEjecutores(
      img,
      { fondo: ej(sF), superres: ej(sS), modeloSuperres: SR.id },
      { ladoMaximoEntrada: LADO },
    );
    const ms = performance.now() - t;
    const png = await sharp(Buffer.from(r.rgba.buffer), {
      raw: { width: r.ancho, height: r.alto, channels: 4 },
    })
      .png()
      .toBuffer();
    const base = r.entrada.reducida ? escalarBilineal(img, r.entrada.ancho, r.entrada.alto) : img;
    const antes = varianzaLaplaciano(escalarBilineal(base, r.ancho, r.alto));
    const despues = varianzaLaplaciano({ data: r.rgba, width: r.ancho, height: r.alto });
    const d = r.diferencias;
    console.log(
      `  ${c}: ${info.width}×${info.height} → ${r.ancho}×${r.alto} · ${(png.length / 1024).toFixed(0)} KB · ${(ms / 1000).toFixed(1)} s [` +
        r.pasos.map((p) => `${p.paso} ${(p.ms / 1000).toFixed(1)}s`).join(", ") +
        `] · lapVar bilineal ${antes.toFixed(0)} → HD ${despues.toFixed(0)}` +
        (d
          ? ` · IoU vs pipeline ${d.iou.toFixed(3)}, blanco interno ${d.blancoInternoQueLaIaBorraba} px (${(d.fraccionBlancoInterno * 100).toFixed(1)} %) conservado`
          : " · alfa propio"),
    );
    ok(
      r.ancho === r.entrada.ancho * 4 && r.alto === r.entrada.alto * 4,
      `${c}: salida exactamente ×4`,
    );
    ok(despues > antes, `${c}: más nítido que el bilineal`);
  }
}
console.log(fallas ? `${fallas} FALLA(S)` : "todo en verde");
process.exit(fallas ? 1 : 0);
