/* EL CONTORNO EN VIVO · los puntos que la estación marca al escanear.
 *
 * NO ES DECORADO. Sale del PNG que `quitar-fondo` ya avisó: su alfa ES la
 * máscara que calculó el pipeline. Aquí sólo se lee a ≤ `LADO` px:
 *   · `puntos`: píxeles del borde de esa máscara (tinta con un vecino vacío),
 *     en orden de lectura, para que aparezcan conforme baja la línea;
 *   · `trazo`: el polígono de `contornoDe` sobre esa misma máscara, la misma
 *     función (y la misma lectura, `mascaraDeImagen`) que arma el contorno del
 *     XML del NT en `ProcesoDelLogotipo`.
 * Coordenadas en píxeles de la imagen avisada, para un `viewBox` con su
 * tamaño: así se encima exacto con `object-fit: contain`.
 *
 * El pipeline no cambia ni se vuelve a correr: es una lectura de su salida. */

import { mascaraDeImagen } from "@/lib/logo-imagen";
import { envolverEnOcho } from "@/lib/erp/contorno-nt";

/** Lado mayor de la lectura: sobra para pintar y cuesta ~ms en un iPad. */
const LADO = 180;
/** Tope de puntos en pantalla: más ya no se distingue y pesa al animar. */
const MAX_PUNTOS = 160;

export type ContornoEnVivo = {
  ancho: number;
  alto: number;
  /** [x, y] en píxeles de la imagen, ordenados de arriba abajo. */
  puntos: [number, number][];
  /** El polígono de `contornoDe`, mismas coordenadas. */
  trazo: [number, number][];
  /** Dónde va el PNG sin fondo dentro de la caja; sin él, la llena. */
  pieza?: { x: number; y: number; ancho: number; alto: number };
};

/** Cuando el pipeline limpió sólo la zona de la tinta (`desde` del aviso de
 *  `quitar-fondo`), el contorno se traslada a coordenadas del recorte con
 *  fondo (`ancho` × `alto`) para encimarse sobre él. Traslado simple: la
 *  zona y el PNG sin fondo miden lo mismo. */
export function contornoEnElRecorte(
  c: ContornoEnVivo,
  desde: { x: number; y: number; ancho: number; alto: number },
  ancho: number,
  alto: number,
): ContornoEnVivo {
  const mover = ([x, y]: [number, number]): [number, number] => [x + desde.x, y + desde.y];
  return {
    ancho,
    alto,
    puntos: c.puntos.map(mover),
    trazo: c.trazo.map(mover),
    pieza: { x: desde.x, y: desde.y, ancho: c.ancho, alto: c.alto },
  };
}

export async function contornoEnVivo(src: string): Promise<ContornoEnVivo | null> {
  if (typeof document === "undefined") return null;
  const img = new Image();
  img.src = src;
  await img.decode();
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  if (!W || !H) return null;
  const k = Math.min(1, LADO / Math.max(W, H));
  const w = Math.max(1, Math.round(W * k));
  const h = Math.max(1, Math.round(H * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const cx = c.getContext("2d", { willReadFrequently: true });
  if (!cx) return null;
  cx.drawImage(img, 0, 0, w, h);
  const { mascara } = mascaraDeImagen(cx.getImageData(0, 0, w, h));
  const en = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && mascara.tinta(y * w + x);

  const borde: [number, number][] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (en(x, y) && !(en(x - 1, y) && en(x + 1, y) && en(x, y - 1) && en(x, y + 1)))
        borde.push([x, y]);
  if (borde.length < 3) return null;

  const paso = Math.max(1, Math.ceil(borde.length / MAX_PUNTOS));
  const sx = W / w;
  const sy = H / h;
  const puntos = borde
    .filter((_, i) => i % paso === 0)
    .map(([x, y]) => [(x + 0.5) * sx, (y + 0.5) * sy] as [number, number]);
  const trazo = envolverEnOcho(mascara).map((p) => [p.x * sx, p.y * sy] as [number, number]);
  return { ancho: W, alto: H, puntos, trazo };
}
