/* LA COPIA DE DECISIÓN (v19, I4 del laboratorio).
 *
 * La máscara del fondo —la inundación de `separarDelFondoRobusto`, el halo y
 * las contraformas de `sinHalo`— se DECIDE sobre una copia alisada con un
 * filtro guiado (He, Sun y Tang, 2010/2013) que conserva los filos; el PNG que
 * se entrega, el reflejo, el empaque y los colores salen de los píxeles
 * originales. Nada de lo que hace este archivo llega a la tinta: sólo cambia
 * qué píxel se decide fondo.
 *
 * Por qué guiado y no bilateral: el guiado es una recta local de la propia
 * imagen (q = a·I + b, a = σ²/(σ² + ε)); donde la ventana es plana (σ² ≪ ε:
 * trama de tela, mosquito del JPEG, grano de poca luz) promedia, y donde hay un
 * filo (σ² ≫ ε) lo deja pasar casi intacto, sin la inversión de gradiente ni
 * las mesetas del bilateral. Costo O(N): seis pasadas de caja por canal.
 *
 * Se aplica sólo si el marco trae ruido (`ruidoDelMarco` > RUIDO_PARA_FILTRAR):
 * una imagen digital o una foto limpia se decide TAL CUAL, byte por byte.
 * Umbrales calibrados SÓLO con el split `calibracion` del banco
 * (`evals/laboratorio/medir-copia-de-decision.ts`). */

import { ruidoDelMarco } from "@/lib/vector/contraformas";

type Imagen = { data: Uint8ClampedArray; width: number; height: number };

/** Conmutador. APAGADO: medido en el split de calibración (I4, 2026-10-06), en
 *  `bordado-tela-oscura` el marco del recorte trae ruido ≤ 2 (el pre-análisis
 *  ya lo alisó) y la compuerta nunca dispara (IoU 0.733 → 0.733); forzado
 *  siempre, empeora: ε 400 0.733 → 0.688 (4 mejor / 4 peor, huecos 31 → 42),
 *  ε 1600 → 0.624 (10 peor), y `sangre-tres-bloques` 1.000 → 0.000. La
 *  falla F no es ruido en la copia de decisión. */
export const FILTRO_EN_LA_COPIA_DE_DECISION = false;
/** Radio de la ventana del filtro (ventana de 2r+1). */
export const RADIO_DEL_GUIADO = 2;
/** ε del guiado en unidades de 0–255 al cuadrado: el ruido con σ ≲ √ε se
 *  alisa; un filo con σ ≫ √ε pasa. */
export const EPSILON_DEL_GUIADO = 400;
/** Ruido del marco (mismo instrumento que la mediana de `separarDelFondoRobusto`)
 *  a partir del cual se filtra la copia. */
export const RUIDO_PARA_FILTRAR = 2;

/** Suma de caja (2r+1)² con bordes recortados, normalizada por el número de
 *  píxeles que caen dentro. Separable: horizontal y luego vertical. */
function promedioDeCaja(v: Float32Array, ancho: number, alto: number, r: number): Float32Array {
  const tmp = new Float32Array(v.length);
  const out = new Float32Array(v.length);
  for (let y = 0; y < alto; y += 1) {
    const f = y * ancho;
    let s = 0;
    for (let x = 0; x <= Math.min(r, ancho - 1); x += 1) s += v[f + x]!;
    for (let x = 0; x < ancho; x += 1) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(ancho - 1, x + r);
      tmp[f + x] = s / (x1 - x0 + 1);
      if (x + r + 1 < ancho) s += v[f + x + r + 1]!;
      if (x - r >= 0) s -= v[f + x - r]!;
    }
  }
  for (let x = 0; x < ancho; x += 1) {
    let s = 0;
    for (let y = 0; y <= Math.min(r, alto - 1); y += 1) s += tmp[y * ancho + x]!;
    for (let y = 0; y < alto; y += 1) {
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(alto - 1, y + r);
      out[y * ancho + x] = s / (y1 - y0 + 1);
      if (y + r + 1 < alto) s += tmp[(y + r + 1) * ancho + x]!;
      if (y - r >= 0) s -= tmp[(y - r) * ancho + x]!;
    }
  }
  return out;
}

/** Filtro guiado con la propia imagen como guía, por canal (el alfa se copia). */
export function filtroGuiado(
  imagen: Imagen,
  radio = RADIO_DEL_GUIADO,
  epsilon = EPSILON_DEL_GUIADO,
): Imagen {
  const { data, width: ancho, height: alto } = imagen;
  const N = ancho * alto;
  const out = new Uint8ClampedArray(data.length);
  const I = new Float32Array(N);
  const II = new Float32Array(N);
  for (let k = 0; k < 3; k += 1) {
    for (let p = 0; p < N; p += 1) {
      const v = data[p * 4 + k]!;
      I[p] = v;
      II[p] = v * v;
    }
    const mI = promedioDeCaja(I, ancho, alto, radio);
    const mII = promedioDeCaja(II, ancho, alto, radio);
    const a = new Float32Array(N);
    const b = new Float32Array(N);
    for (let p = 0; p < N; p += 1) {
      const varianza = Math.max(0, mII[p]! - mI[p]! * mI[p]!);
      a[p] = varianza / (varianza + epsilon);
      b[p] = mI[p]! - a[p]! * mI[p]!;
    }
    const ma = promedioDeCaja(a, ancho, alto, radio);
    const mb = promedioDeCaja(b, ancho, alto, radio);
    for (let p = 0; p < N; p += 1) out[p * 4 + k] = Math.round(ma[p]! * I[p]! + mb[p]!);
  }
  for (let p = 0; p < N; p += 1) out[p * 4 + 3] = data[p * 4 + 3]!;
  return { data: out, width: ancho, height: alto };
}

/** Lo que usa el pipeline. Mutable SÓLO para el laboratorio (barrido de
 *  calibración y comparar encendido/apagado en el mismo proceso). */
export const AJUSTE_DE_LA_COPIA = {
  activo: FILTRO_EN_LA_COPIA_DE_DECISION,
  radio: RADIO_DEL_GUIADO,
  epsilon: EPSILON_DEL_GUIADO,
  ruidoMinimo: RUIDO_PARA_FILTRAR,
};

/** La copia sobre la que se decide la máscara del fondo. Sin ruido en el marco
 *  (o con el conmutador apagado) es la MISMA imagen, sin copiar. */
export function copiaDeDecision(
  imagen: Imagen,
  opciones: { activo?: boolean; radio?: number; epsilon?: number; ruidoMinimo?: number } = {},
): { imagen: Imagen; filtrada: boolean } {
  const o = { ...AJUSTE_DE_LA_COPIA, ...opciones };
  if (!o.activo || imagen.width < 3 || imagen.height < 3) return { imagen, filtrada: false };
  if (ruidoDelMarco(imagen) <= o.ruidoMinimo) return { imagen, filtrada: false };
  return {
    imagen: filtroGuiado(imagen, o.radio, o.epsilon),
    filtrada: true,
  };
}
