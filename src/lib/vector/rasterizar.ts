/* Rasterizar el SVG para poder juzgarlo · lo único de todo el compilador que
 * necesita navegador.
 *
 * POR QUÉ VIVE APARTE. La compuerta de fidelidad es política y se prueba en
 * Node; convertir un SVG en píxeles necesita `Image` y `canvas`. Mezclarlos
 * habría dejado la política sin pruebas, que es la manera de que una política
 * deje de cumplirse sin que nadie se entere.
 *
 * EL ENCUADRE SE RESPETA. La salida se dibuja en el MISMO tamaño en píxeles que
 * el recorte contra el que se va a comparar, y el SVG se estira a ese lienzo
 * completo: ese es el "alineado" que pide la compuerta. Como el SVG ya viene
 * ceñido a la caja del arte y el recorte también, los dos encuadres coinciden
 * sin tener que buscar centroides.
 *
 * Todo sobre fondo TRANSPARENTE: la silueta se decide por alfa, así que pintar
 * un fondo blanco convertiría el fondo en logotipo. */

export type ImagenRasterizada = { data: Uint8ClampedArray; width: number; height: number };

export const RASTERIZAR_SIN_NAVEGADOR =
  "No hay navegador: rasterizar el SVG necesita canvas. La fidelidad queda sin medir y el vector no se puede declarar fiel.";

/** Convierte un SVG en píxeles RGBA. Lanza con un mensaje claro cuando no hay
 *  DOM: fallar raro aquí sería peor que no correr. */
export async function rasterizarSvg(
  svg: string,
  ancho: number,
  alto: number,
): Promise<ImagenRasterizada> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    throw new Error(RASTERIZAR_SIN_NAVEGADOR);
  }

  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(ancho));
  lienzo.height = Math.max(1, Math.round(alto));
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error(RASTERIZAR_SIN_NAVEGADOR);

  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = await new Promise<HTMLImageElement>((resolver, rechazar) => {
      const el = new Image();
      el.onload = () => resolver(el);
      el.onerror = () => rechazar(new Error("El SVG generado no se pudo dibujar."));
      el.src = url;
    });
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  } finally {
    URL.revokeObjectURL(url);
  }

  const datos = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
  return { data: datos.data, width: datos.width, height: datos.height };
}
