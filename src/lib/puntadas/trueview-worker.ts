/* EL WORKER DEL TRUEVIEW · compilar, digitalizar y pintar fuera de la pantalla.
 *
 * Recibe el arte ya leído (RGBA, transferido), lo digitaliza una vez por
 * llave (arte + ancho en mm + hilos) y pinta el TrueView a la resolución que
 * se pida. El diseño se guarda: pasar de la vista del estudio (480 px) al
 * visor (2048 px) sólo vuelve a pintar, no vuelve a digitalizar.
 *
 * El lado de la pantalla es `trueview-en-worker.ts`. */

import { prepararTrazador } from "@/lib/vector/compilar";
import {
  digitalizarArte,
  trueviewSobreTela,
  type ArteDigitalizado,
} from "@/lib/puntadas/desde-arte";
import type { MensajeAlTrueView, MensajeDelTrueView } from "@/lib/puntadas/trueview-en-worker";

const enviar = (m: MensajeDelTrueView, transferir: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(m, transferir);

const DISENOS = new Map<string, ArteDigitalizado | null>();
const TOPE = 16;

self.onmessage = async (e: MessageEvent<MensajeAlTrueView>) => {
  const m = e.data;
  try {
    await prepararTrazador();
    let arte = DISENOS.get(m.llave);
    let msVector = 0;
    let msPuntadas = 0;
    if (arte === undefined) {
      if (!m.imagen) {
        enviar({ tipo: "falta-imagen", id: m.id });
        return;
      }
      arte = digitalizarArte(
        {
          data: new Uint8ClampedArray(m.imagen.data),
          width: m.imagen.width,
          height: m.imagen.height,
        },
        { anchoDeLaImagenMm: m.anchoDeLaImagenMm, quitarFondo: m.quitarFondo },
      );
      DISENOS.set(m.llave, arte);
      if (DISENOS.size > TOPE) DISENOS.delete(DISENOS.keys().next().value!);
      msVector = arte?.msVector ?? 0;
      msPuntadas = arte?.msPuntadas ?? 0;
    }
    if (!arte) {
      enviar({ tipo: "error", id: m.id, mensaje: "el compilador no encontró tinta en el arte" });
      return;
    }
    const { imagen, colocacion, msTrueView } = trueviewSobreTela(arte, { dpi: m.dpi });
    const data = imagen.data.buffer as ArrayBuffer;
    const est = arte.diseno.estadisticas;
    enviar(
      {
        tipo: "listo",
        id: m.id,
        data,
        width: imagen.width,
        height: imagen.height,
        colocacion,
        resumen: {
          puntadas: est.puntadas,
          trims: est.trims,
          colores: est.colores,
          anchoMm: est.anchoMm,
          altoMm: est.altoMm,
          piezasJuntadas: est.piezasJuntadas,
        },
        ms: { vector: msVector, puntadas: msPuntadas, trueview: msTrueView },
      },
      [data],
    );
  } catch (err) {
    enviar({ tipo: "error", id: m.id, mensaje: err instanceof Error ? err.message : String(err) });
  }
};
