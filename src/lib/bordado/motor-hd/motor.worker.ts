/* Worker del motor de bordado HD: decodifica con OffscreenCanvas, corre el
 * núcleo y devuelve un PNG con alfa. Nunca bloquea la UI. */
import { renderBordadoHDNucleo, type OpcionesBordadoHD } from "./nucleo";

type Pedido = { id: number; arte: Blob; opciones: OpcionesBordadoHD };

self.onmessage = async (ev: MessageEvent<Pedido>) => {
  const { id, arte, opciones } = ev.data;
  try {
    const bmp = await createImageBitmap(arte);
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const g = c.getContext("2d");
    if (!g) throw new Error("sin contexto 2d en el worker");
    g.drawImage(bmp, 0, 0);
    const src = g.getImageData(0, 0, bmp.width, bmp.height);
    const { imagen } = renderBordadoHDNucleo(
      { width: src.width, height: src.height, data: src.data },
      opciones,
    );
    const o = new OffscreenCanvas(imagen.width, imagen.height);
    const go = o.getContext("2d");
    if (!go) throw new Error("sin contexto 2d en el worker");
    go.putImageData(new ImageData(imagen.data, imagen.width, imagen.height), 0, 0);
    const png = await o.convertToBlob({ type: "image/png" });
    (self as unknown as Worker).postMessage({ id, png });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id, error: String((e as Error)?.message ?? e) });
  }
};
