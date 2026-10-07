/* Los modelos de la vía HD LOCAL (navegador de la tablet, sin costo ni llave).
 *
 * NO viven en git. Se descargan bajo demanda y se guardan en Cache Storage
 * (`CACHE_HD_LOCAL`). Origen (orden de Diego, 2026-10-07):
 *  - Con `VITE_HD_MODELOS_URL` (nuestro Vercel Blob público, `modelos-hd/v1/`,
 *    subido con `scripts/modelos-hd/subir-modelos.mjs`): IS-Net va CUANTIZADO
 *    INT8 sólo en pesos (44.2 MB en vez de 178.6), sin depender de terceros.
 *  - Sin ella: respaldo DECLARADO en Hugging Face, fijado a commit, con el
 *    IS-Net original de 178.6 MB. `ORIGEN_HD_MODELOS` dice cuál rige.
 *
 * Cuantización (`scripts/modelos-hd/cuantizar-isnet.py`, comparación en
 * `comparar-isnet.py`, 12 imágenes, máscara ≥ 0.5 vs el original fp32):
 *  - INT8 dinámico (quantize_dynamic): IoU medio 0.818, mínimo 0.403. NO PASA.
 *  - INT8 sólo pesos (DequantizeLinear por canal): 0.998 / 0.990. PASA. ← elegido
 *  - FP16: 0.9998 / 0.9988, pero 88.2 MB y WebGPU exige `shader-f16`.
 *  Un solo archivo para WebGPU y wasm: todos sus operadores (Conv, Resize,
 *  MaxPool, DequantizeLinear…) están en `onnxruntime-web/docs/webgpu-operators.md`;
 *  ConvInteger/DynamicQuantizeLinear (los del dinámico) NO lo están. Cargado y
 *  corrido en onnxruntime-web wasm 1.30 el 2026-10-07; en WebGPU real, sin probar.
 *
 * LICENCIAS (pesos y código, ambas permiten uso comercial cerrado):
 *  - IS-Net general-use (DIS, Xuebin Qin et al.): Apache-2.0,
 *    https://github.com/xuebinqin/DIS/blob/main/LICENSE. El .onnx es el que
 *    publica rembg (Daniel Gatis, MIT) en
 *    https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx
 *    (mismo tamaño al byte: 178 648 008 B). GitHub no manda CORS, por eso el
 *    navegador lo baja del espejo de HF, que declara ese upstream «sin conversión».
 *    OJO: `onnx-community/ISNet-ONNX` es AGPL (imgly) y NO se usa.
 *  - Real-ESRGAN `realesr-general-x4v3` (SRVGGNetCompact, Xintao Wang): BSD-3,
 *    https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE. Upstream
 *    `.pth` v0.2.5.0 (sha256 8dc7edb9…96292) exportado a ONNX opset 17; la
 *    ficha publica la diferencia contra PyTorch (max abs 4.4e-6 en fp32). */

export type ModeloHd = {
  id: string;
  /** Nombre del archivo (en nuestro Blob y en el banco local `HD_MODELOS`). */
  archivo: string;
  /** URL de descarga (nuestro Blob, o el respaldo de HF fijado a commit). */
  url: string;
  bytes: number;
  sha256: string;
  licencia: string;
  fuente: string;
};

export const CACHE_HD_LOCAL = "unitam-hd-local-v1";

const BASE_BLOB = (
  (import.meta as { env?: Record<string, string | undefined> }).env?.["VITE_HD_MODELOS_URL"] ??
  (typeof process !== "undefined" ? process.env["VITE_HD_MODELOS_URL"] : undefined) ??
  ""
).replace(/\/+$/, "");

export const ORIGEN_HD_MODELOS: "blob-propio" | "respaldo-huggingface" = BASE_BLOB
  ? "blob-propio"
  : "respaldo-huggingface";

const LIC_DIS = {
  licencia: "Apache-2.0 (DIS, Xuebin Qin)",
  fuente: "https://github.com/xuebinqin/DIS",
};
const LIC_ESRGAN = {
  licencia: "BSD-3-Clause (Real-ESRGAN, Xintao Wang)",
  fuente: "https://github.com/xinntao/Real-ESRGAN",
};

/* ── EN_NUESTRO_BLOB: lo que sube `subir-modelos.mjs` (archivo + sha256). ── */
const FONDO_INT8 = {
  id: "isnet-general-use",
  archivo: "isnet-general-use.int8.onnx",
  bytes: 44_240_971,
  sha256: "020a53d30e4b7ffc2cbe984a0eaab7f10708c6a2c103ae2dce9d86cc8dde364f",
  ...LIC_DIS,
};
const SUPERRES = {
  id: "realesr-general-x4v3",
  archivo: "realesr-general-x4v3.onnx",
  bytes: 4_866_428,
  sha256: "a946f7a9397021b9b6b7e71df3d2821b04cc09ff244423b7ca79cb191ce4a00e",
  ...LIC_ESRGAN,
};
const SUPERRES_ILUSTRACION = {
  id: "realesrgan-x4plus-anime-6b",
  archivo: "realesrgan-x4plus-anime-6b.onnx",
  bytes: 17_939_975,
  sha256: "9a029dae374b2cd4c3eb2dbbed857e22e6d785687c767aa12828e7356b9fb378",
  ...LIC_ESRGAN,
};
/* ── RESPALDO_HF: sólo si no hay `VITE_HD_MODELOS_URL`. ── */
const HF = "https://huggingface.co/skillsafe-ai";
const RESPALDO: Record<string, Omit<ModeloHd, "id" | "licencia" | "fuente">> = {
  "isnet-general-use": {
    archivo: "isnet-general-use.onnx",
    url: `${HF}/isnet-general-use/resolve/63a3042f10276918a44e1a3f397440a7107ee398/isnet-general-use.onnx`,
    bytes: 178_648_008,
    sha256: "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a",
  },
  "realesr-general-x4v3": {
    ...SUPERRES,
    url: `${HF}/realesr-general-x4v3/resolve/042a40bc4c918349ad3e2e607a68ae509a4c27b5/model.onnx`,
  },
  "realesrgan-x4plus-anime-6b": {
    ...SUPERRES_ILUSTRACION,
    url: `${HF}/realesrgan-x4plus-anime-6b/resolve/c001be50fae1c7a2bae8b2b4dec5e6fcbdbcca96/model.onnx`,
  },
};

const resolver = (m: Omit<ModeloHd, "url">): ModeloHd =>
  BASE_BLOB ? { ...m, url: `${BASE_BLOB}/${m.archivo}` } : { ...m, ...RESPALDO[m.id]! };

/** IS-Net: INT8 sólo pesos desde nuestro Blob (WebGPU y wasm); original en el respaldo. */
export const MODELO_FONDO: ModeloHd = resolver(FONDO_INT8);

export const MODELO_SUPERRES: ModeloHd = resolver(SUPERRES);

/** Variante para ILUSTRACIÓN PLANA (orden de Diego, 2026-10-07): un logotipo
 *  es arte plano, no foto. RRDBNet de 6 bloques: ~3.7× el tamaño de la
 *  compacta y más lenta; se usa con WebGPU. Sin WebGPU (wasm, un hilo) la
 *  tablet cae a `MODELO_SUPERRES` y el resultado lo declara.
 *  Upstream: RealESRGAN_x4plus_anime_6B.pth v0.2.2.4 (sha256 f872d837…e99da),
 *  BSD-3; ficha: max abs 3.3e-6 contra PyTorch en fp32. */
export const MODELO_SUPERRES_ILUSTRACION: ModeloHd = resolver(SUPERRES_ILUSTRACION);

/** Un .onnx de verdad empieza con el campo 1 de protobuf (`ir_version`). */
export const pareceOnnx = (b: Uint8Array) => b.length > 4096 && b[0] === 0x08;
