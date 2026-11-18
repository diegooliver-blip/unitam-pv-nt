/* El segmentador por IA · FASE 0: sólo se MIDE, no se entrega.
 *
 * POR QUÉ EXISTE. La máscara del pipeline sale de contraste y conexión
 * (`separarDelFondoRobusto`, `contraformas.ts`). Cuando la tinta y el soporte
 * se parecen (bordado tono sobre tono, tela oscura, foto chica) el contraste no
 * alcanza. Un segmentador con prompt de CAJA dice «qué píxeles son el objeto»
 * sin depender del contraste. Aquí se mide si eso ayuda ANTES de cablearlo
 * (docs/investigacion-logotipo/01-modelos-ia.md §8, fase 0).
 *
 * MODELO. EfficientSAM-Ti (yformer/EfficientSAM, Apache-2.0, código y pesos),
 * los dos ONNX oficiales del repo: encoder 24 799 761 B
 * (sha256 84ed466f…0e0951) y decoder 16 565 728 B (sha256 a62f8fa5…0c0b11).
 * El encoder recibe la imagen en [0,1] (NCHW, cualquier tamaño: normaliza y
 * lleva a 1024² por dentro); el decoder recibe la caja como dos puntos con
 * etiquetas 2 (esquina sup-izq) y 3 (inf-der) y devuelve 3 máscaras candidatas
 * en logits al tamaño `orig_im_size` con su IoU predicho. No viven en git: la
 * ruta se le pasa a quien ejecuta (bitácora del laboratorio, iteración I5).
 *
 * QUÉ HACE ESTE ARCHIVO. Sólo la parte pura, igual que `detector-logotipo.ts`:
 * imagen → tensor, caja → prompt, logits → máscara binaria al tamaño de la
 * imagen. El runtime se inyecta (`EjecutorSegmentador`): onnxruntime-node en el
 * banco; onnxruntime-web cuando se integre (todavía NO se cablea al navegador).
 *
 * LO QUE NO HACE. No decide nada del pipeline: la máscara es una GUÍA. Nunca
 * sustituye la orilla ni las contraformas del clásico (riesgo medido: SAM
 * rellena ojos de letras). */

import type { Caja, ImagenRgba } from "@/lib/vector/pre-analisis";

export const MODELO_SEGMENTADOR = "efficientsam-ti";
/** Lado mayor con que se le pasa la imagen al encoder. El encoder lleva todo a
 *  1024² por dentro; mandar más sólo cuesta memoria. */
export const LADO_MAXIMO_SEGMENTADOR = 1024;

export type TensorPlano = { data: Float32Array | BigInt64Array; dims: readonly number[] };
export type EjecutorSegmentador = {
  /** batched_images [1,3,H,W] → image_embeddings [1,256,64,64] */
  codificar: (img: Float32Array, forma: readonly number[]) => Promise<TensorPlano>;
  /** → output_masks [1,1,K,H,W] (logits) e iou_predictions [1,1,K] */
  decodificar: (
    emb: TensorPlano,
    puntos: Float32Array,
    etiquetas: Float32Array,
    tamano: readonly [number, number],
  ) => Promise<{ mascaras: TensorPlano; iou: TensorPlano }>;
};

export type MascaraGuia = {
  /** 1 = objeto, al tamaño de la imagen recibida. */
  mascara: Uint8Array;
  ancho: number;
  alto: number;
  /** IoU que el propio modelo predice para la candidata elegida. */
  score: number;
  /** Índice de la candidata elegida (0..K-1). */
  candidata: number;
  ms: { codificar: number; decodificar: number };
  modelo: string;
};

/** Escala bilineal RGBA → tensor NCHW en [0,1] con lado mayor ≤ LADO_MAXIMO. */
export function aTensorSegmentador(img: ImagenRgba, ladoMaximo = LADO_MAXIMO_SEGMENTADOR) {
  const k = Math.min(1, ladoMaximo / Math.max(img.width, img.height));
  const W = Math.max(1, Math.round(img.width * k)),
    H = Math.max(1, Math.round(img.height * k));
  const t = new Float32Array(3 * W * H);
  const sx = img.width / W,
    sy = img.height / H;
  for (let y = 0; y < H; y += 1) {
    const fy = Math.min(img.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy),
      y1 = Math.min(img.height - 1, y0 + 1),
      wy = fy - y0;
    for (let x = 0; x < W; x += 1) {
      const fx = Math.min(img.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx),
        x1 = Math.min(img.width - 1, x0 + 1),
        wx = fx - x0;
      for (let c = 0; c < 3; c += 1) {
        const a = img.data[(y0 * img.width + x0) * 4 + c]!,
          b = img.data[(y0 * img.width + x1) * 4 + c]!;
        const d = img.data[(y1 * img.width + x0) * 4 + c]!,
          e = img.data[(y1 * img.width + x1) * 4 + c]!;
        t[c * W * H + y * W + x] =
          ((a * (1 - wx) + b * wx) * (1 - wy) + (d * (1 - wx) + e * wx) * wy) / 255;
      }
    }
  }
  return { tensor: t, ancho: W, alto: H, escala: k };
}

/** La máscara guía de `img`. Con `caja` (en coordenadas de `img`) el prompt es
 *  la caja; sin ella, la imagen entera (se espera un recorte ya ajustado). */
export async function mascaraGuia(
  img: ImagenRgba,
  ejecutor: EjecutorSegmentador,
  caja?: Caja | null,
): Promise<MascaraGuia> {
  const { tensor, ancho, alto, escala } = aTensorSegmentador(img);
  const c = caja ?? { x: 0, y: 0, ancho: img.width, alto: img.height };
  const t0 = performance.now();
  const emb = await ejecutor.codificar(tensor, [1, 3, alto, ancho]);
  const t1 = performance.now();
  const puntos = new Float32Array([
    c.x * escala,
    c.y * escala,
    (c.x + c.ancho) * escala,
    (c.y + c.alto) * escala,
  ]);
  const { mascaras, iou } = await ejecutor.decodificar(emb, puntos, new Float32Array([2, 3]), [
    alto,
    ancho,
  ]);
  const t2 = performance.now();
  const K = mascaras.dims[2] ?? 1,
    MH = mascaras.dims[3] ?? alto,
    MW = mascaras.dims[4] ?? ancho;
  const ious = iou.data as Float32Array;
  let mejor = 0;
  for (let k = 1; k < K; k += 1) if (ious[k]! > ious[mejor]!) mejor = k;
  const logits = mascaras.data as Float32Array;
  const base = mejor * MH * MW;
  const m = new Uint8Array(img.width * img.height);
  for (let y = 0; y < img.height; y += 1) {
    const Y = Math.min(MH - 1, Math.floor(((y + 0.5) * MH) / img.height));
    for (let x = 0; x < img.width; x += 1) {
      const X = Math.min(MW - 1, Math.floor(((x + 0.5) * MW) / img.width));
      if (logits[base + Y * MW + X]! >= 0) m[y * img.width + x] = 1;
    }
  }
  return {
    mascara: m,
    ancho: img.width,
    alto: img.height,
    score: ious[mejor] ?? 0,
    candidata: mejor,
    ms: { codificar: t1 - t0, decodificar: t2 - t1 },
    modelo: MODELO_SEGMENTADOR,
  };
}

/** Contraformas de una máscara: componentes de fondo (4-vecindad) que no tocan
 *  el borde y miden al menos `areaMinima` px. Sirve para ver si la IA rellena
 *  los ojos de las letras. */
export function contarContraformas(m: Uint8Array, W: number, H: number, areaMinima = 4): number {
  const visto = new Uint8Array(W * H);
  const pila: number[] = [];
  let n = 0;
  for (let s = 0; s < W * H; s += 1) {
    if (m[s] || visto[s]) continue;
    visto[s] = 1;
    pila.push(s);
    let area = 0,
      borde = false;
    while (pila.length) {
      const p = pila.pop()!;
      area += 1;
      const x = p % W,
        y = (p - x) / W;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) borde = true;
      for (const q of [
        x > 0 ? p - 1 : -1,
        x < W - 1 ? p + 1 : -1,
        y > 0 ? p - W : -1,
        y < H - 1 ? p + W : -1,
      ])
        if (q >= 0 && !m[q] && !visto[q]) {
          visto[q] = 1;
          pila.push(q);
        }
    }
    if (!borde && area >= areaMinima) n += 1;
  }
  return n;
}
