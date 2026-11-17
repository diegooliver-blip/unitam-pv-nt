/* Worker de la vista bordada HD: decide QUÉ es el arte y lo prepara.
 *
 *   · clasifica (`claseDeArte`) sobre una copia de ≤ 640 px;
 *   · render de Wilcom / escaneo sobre tela clara → `quitarTela` al lado pedido;
 *   · Wilcom sobre tela de color → nada (no hay quitarTela de color confiable:
 *     la pantalla se queda con lo de hoy, no se inventa);
 *   · foto → nada (se queda como hoy);
 *   · plano → el arte con alfa (si llegó sin alfa, se quita el fondo
 *     liso CLARO de las esquinas; `fondo-liso.ts`) para que el motor HD lo borde.
 *
 * Todo con OffscreenCanvas: la pantalla no se traba al arrastrar. */
import { claseDeArte, telaClara } from "./clase-de-arte";
import { quitarFondoLiso, traeAlfa } from "./fondo-liso";
import { quitarTela } from "./quitar-tela";

/** Quitar la tela al render de Diseño: apagado hasta que `separable` sea seguro. */
const QUITAR_TELA_ENCENDIDO = false;

export type PedidoVista = { id: number; arte: Blob; lado: number };
export type RespuestaVista =
  | {
      id: number;
      ok: true;
      clase: string;
      motivo: string;
      /** «tela»: ya es bordado, se le quitó la tela. «motor»: arte plano listo
       *  para el motor HD. «ninguno»: se deja lo de hoy. */
      camino: "tela" | "motor" | "ninguno";
      png?: Blob;
    }
  | { id: number; ok: false; motivo: string };

function pixeles(bmp: ImageBitmap, ladoMax: number) {
  const esc = Math.min(1, ladoMax / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * esc));
  const h = Math.max(1, Math.round(bmp.height * esc));
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0, w, h);
  return g.getImageData(0, 0, w, h);
}

async function aPng(data: Uint8ClampedArray, w: number, h: number): Promise<Blob> {
  const c = new OffscreenCanvas(w, h);
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  return c.convertToBlob({ type: "image/png" });
}

self.onmessage = async (ev: MessageEvent<PedidoVista>) => {
  const { id, arte, lado } = ev.data;
  const responder = (r: RespuestaVista) => (self as unknown as Worker).postMessage(r);
  try {
    const bmp = await createImageBitmap(arte);
    const chica = pixeles(bmp, 640);
    const v = claseDeArte(chica);
    /* Arte que YA trae alfa (el del cliente, recortado): no hay tela que
     * quitar ni tela de color que respetar; va al motor HD. */
    const conAlfa = traeAlfa(chica.data);
    /* VACÍA y FOTO no pasan por el motor: una foto de un bordado ya es lo
     * que es, y bordar una foto la ensucia. Se quedan como hoy. */
    if (v.clase === "vacia" || v.clase === "foto") {
      responder({ id, ok: true, clase: v.clase, motivo: v.motivo, camino: "ninguno" });
      return;
    }
    if (v.clase === "wilcom" && !conAlfa) {
      /* SÓLO si la tela se separa con confianza (`separable`, del censo de
       * Wilcom). Mientras ese campo no exista, la tela clara es la regla de
       * antes. Wilcom sobre tela de color que no se separa: como hoy. */
      const sepV = (v as { separable?: boolean }).separable;
      /* APAGADO (2026-11-13): de los `separable = true` revisados a ojo, 3 de
       * cada 10 salían con hilo perdido o rayas del escáner (EL3691, XF1695,
       * LN9962). Hasta cerrar eso, el render de Diseño se ve como hoy —ya trae
       * su efecto de bordado—, nunca un recorte dudoso. */
      if (!QUITAR_TELA_ENCENDIDO || sepV === false) {
        responder({ id, ok: true, clase: v.clase, motivo: v.motivo, camino: "ninguno" });
        return;
      }
      const grande = pixeles(bmp, lado);
      const t = quitarTela(grande);
      const sepT = (t as { separable?: boolean }).separable;
      const separa =
        sepT !== false &&
        (sepV === true ||
          sepT === true ||
          (sepV === undefined && sepT === undefined && telaClara(v.rasgos)));
      if (!separa) {
        responder({ id, ok: true, clase: v.clase, motivo: v.motivo, camino: "ninguno" });
        return;
      }
      responder({
        id,
        ok: true,
        clase: v.clase,
        motivo: v.motivo,
        camino: "tela",
        png: await aPng(t.data, t.width, t.height),
      });
      return;
    }
    /* Plano: al motor, con la figura recortada. El motor escala él
     * mismo; aquí basta el arte a ≤ 1024 px. */
    const base = pixeles(bmp, Math.min(1024, lado));
    if (!traeAlfa(base.data)) quitarFondoLiso(base);
    responder({
      id,
      ok: true,
      clase: v.clase,
      motivo: v.motivo,
      camino: "motor",
      png: await aPng(base.data, base.width, base.height),
    });
  } catch (e) {
    responder({ id, ok: false, motivo: String((e as Error)?.message ?? e) });
  }
};
