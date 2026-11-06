// STUB pieza 1/2 — se reemplaza al integrar
import { PUNTADA, type MapasDelBordado } from "./tipos";

export function mapasDelBordado(
  img: { ancho: number; alto: number; rgba: Uint8ClampedArray },
  medida: { anchoCm: number; altoCm: number },
  _opciones?: { ladoMaxPx?: number; hilos?: { hex: string; nombre?: string; clave?: string }[] },
): MapasDelBordado {
  const n = img.ancho * img.alto;
  const color = new Uint8ClampedArray(img.rgba);
  const tipo = new Uint8Array(n);
  const region = new Uint16Array(n);
  for (let i = 0; i < n; i++)
    if ((img.rgba[i * 4 + 3] ?? 0) > 127) {
      tipo[i] = PUNTADA.relleno;
      region[i] = 1;
    }
  return {
    ancho: img.ancho,
    alto: img.alto,
    cmPorPx: medida.anchoCm / img.ancho,
    color,
    altura: new Float32Array(n),
    angulo: new Float32Array(n),
    tipo,
    region,
    hilos: [],
  };
}
