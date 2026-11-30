/* EL WORKER DEL PIPELINE · `prepararLogotipoCon` fuera del hilo de la pantalla.
 *
 * Corre la MISMA orquestación que el hilo principal (`preparar-logotipo.ts`),
 * con el mismo entorno salvo dos piezas:
 *   - `ceder`: aquí no hay pantalla que pintar; basta una tarea.
 *   - `rasterizar`: Chrome no decodifica SVG en un worker (`createImageBitmap`
 *     no acepta SVG), así que el SVG se le pide al hilo principal, que lo
 *     dibuja con el `rasterizarSvg` de siempre y devuelve los píxeles
 *     transferidos. Es la única ida y vuelta; tarda decenas de milisegundos.
 * El detector ONNX y vtracer se arrancan desde aquí (el detector anida su
 * propio worker; vtracer corre en este).
 *
 * PROTOCOLO: ver `pipeline-en-worker.ts`. */

import {
  ENTORNO_DEL_NAVEGADOR,
  prepararLogotipoCon,
  precargarDetector,
  type EntornoDePreparacion,
} from "@/lib/vector/preparar-logotipo";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import {
  buffersTransferibles,
  empacarMascara,
  type MensajeAlPipeline,
  type MensajeDelPipeline,
} from "@/lib/vector/pipeline-en-worker";

const enviar = (m: MensajeDelPipeline, transferir: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(m, transferir);

let siguienteRaster = 0;
const rasterPendientes = new Map<
  number,
  { listo: (i: ImagenRgba) => void; falla: (e: Error) => void }
>();

function entornoDelWorker(id: number): EntornoDePreparacion {
  return {
    ...ENTORNO_DEL_NAVEGADOR,
    ceder: () => new Promise((listo) => setTimeout(listo, 0)),
    rasterizar: (svg, ancho, alto) =>
      new Promise<ImagenRgba>((listo, falla) => {
        siguienteRaster += 1;
        rasterPendientes.set(siguienteRaster, { listo, falla });
        enviar({ tipo: "rasterizar", id, idRaster: siguienteRaster, svg, ancho, alto });
      }),
  };
}

self.onmessage = (e: MessageEvent<MensajeAlPipeline>) => {
  const m = e.data;
  if (m.tipo === "rasterizado") {
    const p = rasterPendientes.get(m.idRaster);
    if (!p) return;
    rasterPendientes.delete(m.idRaster);
    if (m.ok) p.listo({ data: new Uint8ClampedArray(m.data), width: m.width, height: m.height });
    else p.falla(new Error(m.error));
    return;
  }
  if (m.tipo === "caja-del-logo") {
    const { id, src } = m;
    void Promise.all([
      import("@/lib/vector/pre-analisis-navegador").then((p) => p.prepararFoto(src)),
      import("@/lib/vector/caja-sugerida"),
    ]).then(
      ([f, s]) => enviar({ tipo: "caja-del-logo", id, caja: s.cajaSugeridaDe(f.preAnalisis) }),
      (e: unknown) =>
        enviar({
          tipo: "error",
          id,
          mensaje: e instanceof Error ? e.message : String(e),
          nombre: e instanceof Error ? e.name : "Error",
        }),
    );
    return;
  }
  if (m.tipo === "precalentar") {
    precargarDetector();
    void ENTORNO_DEL_NAVEGADOR.prepararTrazador().catch(() => undefined);
    return;
  }
  const { id, src, opciones, conAntesDelVector } = m;
  precargarDetector();
  void prepararLogotipoCon(
    src,
    {
      ...opciones,
      onEtapa: (aviso) => enviar({ tipo: "etapa", id, aviso }),
      /* «¿Así está bien?» no espera al vector: el logotipo centrado sale en
       * cuanto existe, en copia (los buffers del pipeline siguen en uso). */
      ...(conAntesDelVector
        ? {
            onAntesDelVector: (l) => {
              const copia = structuredClone(l);
              const mascara = empacarMascara(copia);
              enviar({ tipo: "antes-del-vector", id, resultado: copia, mascara }, [
                ...buffersTransferibles(copia),
                ...(mascara ? [mascara.buffer] : []),
              ]);
            },
          }
        : {}),
    },
    entornoDelWorker(id),
  ).then(
    (resultado) => {
      /* Se transfiere una COPIA hecha aquí (el costo cae en el worker, no en
       * la pantalla): los buffers originales siguen vivos en las cachés del
       * pipeline (`prepararFoto`, tablas del módulo) y transferirlos los
       * dejaría separados para la siguiente foto. */
      const copia = structuredClone(resultado);
      const mascara = empacarMascara(copia);
      enviar({ tipo: "listo", id, resultado: copia, mascara }, [
        ...buffersTransferibles(copia),
        ...(mascara ? [mascara.buffer] : []),
      ]);
    },
    (err: unknown) =>
      enviar({
        tipo: "error",
        id,
        mensaje: err instanceof Error ? err.message : String(err),
        nombre: err instanceof Error ? err.name : "Error",
      }),
  );
};
