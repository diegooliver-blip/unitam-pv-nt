/* Los dos modelos de la vía HD LOCAL (navegador de la tablet, sin costo ni llave).
 *
 * NO viven en git. Se descargan bajo demanda de Hugging Face, fijados a un
 * COMMIT (no a `main`: una URL que cambia de bytes en silencio no es estable),
 * y se guardan en Cache Storage (`CACHE_HD_LOCAL`). El sha256 es el que publica
 * la ficha del modelo y se verificó al byte el 2026-10-07 sobre la descarga.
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
  /** URL pública fijada a commit. */
  url: string;
  bytes: number;
  sha256: string;
  licencia: string;
  fuente: string;
};

export const CACHE_HD_LOCAL = "unitam-hd-local-v1";

export const MODELO_FONDO: ModeloHd = {
  id: "isnet-general-use",
  url: "https://huggingface.co/skillsafe-ai/isnet-general-use/resolve/63a3042f10276918a44e1a3f397440a7107ee398/isnet-general-use.onnx",
  bytes: 178_648_008,
  sha256: "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a",
  licencia: "Apache-2.0 (DIS, Xuebin Qin)",
  fuente: "https://github.com/xuebinqin/DIS",
};

export const MODELO_SUPERRES: ModeloHd = {
  id: "realesr-general-x4v3",
  url: "https://huggingface.co/skillsafe-ai/realesr-general-x4v3/resolve/042a40bc4c918349ad3e2e607a68ae509a4c27b5/model.onnx",
  bytes: 4_866_428,
  sha256: "a946f7a9397021b9b6b7e71df3d2821b04cc09ff244423b7ca79cb191ce4a00e",
  licencia: "BSD-3-Clause (Real-ESRGAN, Xintao Wang)",
  fuente: "https://github.com/xinntao/Real-ESRGAN",
};

/** Variante para ILUSTRACIÓN PLANA (orden de Diego, 2026-10-07): un logotipo
 *  es arte plano, no foto. RRDBNet de 6 bloques: ~3.7× el tamaño de la
 *  compacta y más lenta; se usa con WebGPU. Sin WebGPU (wasm, un hilo) la
 *  tablet cae a `MODELO_SUPERRES` y el resultado lo declara.
 *  Upstream: RealESRGAN_x4plus_anime_6B.pth v0.2.2.4 (sha256 f872d837…e99da),
 *  BSD-3; ficha: max abs 3.3e-6 contra PyTorch en fp32. */
export const MODELO_SUPERRES_ILUSTRACION: ModeloHd = {
  id: "realesrgan-x4plus-anime-6b",
  url: "https://huggingface.co/skillsafe-ai/realesrgan-x4plus-anime-6b/resolve/c001be50fae1c7a2bae8b2b4dec5e6fcbdbcca96/model.onnx",
  bytes: 17_939_975,
  sha256: "9a029dae374b2cd4c3eb2dbbed857e22e6d785687c767aa12828e7356b9fb378",
  licencia: "BSD-3-Clause (Real-ESRGAN, Xintao Wang)",
  fuente: "https://github.com/xinntao/Real-ESRGAN",
};

/** Un .onnx de verdad empieza con el campo 1 de protobuf (`ir_version`). */
export const pareceOnnx = (b: Uint8Array) => b.length > 4096 && b[0] === 0x08;
