/* EL WORKER DE LA VISTA BORDADA · `bordado-realista.ts` fuera del hilo de la
 * pantalla. Recibe los píxeles del arte (ya leídos por `BordadoRealista.tsx`)
 * y devuelve las dos capas, transferidas sin copia. Guarda los últimos
 * preparados para que volver a iluminar el mismo logotipo no recalcule lo
 * caro.
 *
 * PROTOCOLO: ver `MensajeAlBordado` / `MensajeDelBordado`. */

import {
  iluminarBordado,
  prepararBordado,
  type BordadoPreparado,
  type ColorRgb,
  type Tecnica,
} from "./bordado-realista";

export type MensajeAlBordado = {
  id: number;
  llave: string;
  ancho: number;
  alto: number;
  pixeles: Uint8ClampedArray;
  tecnica: Tecnica;
  paleta?: ColorRgb[] | undefined;
  mmPorPx?: number | undefined;
  luzGrados: number;
  luzPrenda?: Float32Array | undefined;
};

export type MensajeDelBordado =
  | {
      id: number;
      ok: true;
      hilo: Uint8ClampedArray;
      entorno: Uint8ClampedArray;
      anchoEntorno: number;
      altoEntorno: number;
      margen: number;
      ms: number;
    }
  | { id: number; ok: false; motivo: string };

const PREPARADOS = new Map<string, BordadoPreparado>();
/* Un preparado de 2000 px pesa ~100 MB: pocos. */
const TOPE = 3;

self.onmessage = (ev: MessageEvent<MensajeAlBordado>) => {
  const m = ev.data;
  try {
    const t0 = performance.now();
    let p = PREPARADOS.get(m.llave);
    if (!p) {
      p = prepararBordado(
        { data: m.pixeles, width: m.ancho, height: m.alto },
        { tecnica: m.tecnica, paleta: m.paleta, mmPorPx: m.mmPorPx },
      );
      PREPARADOS.set(m.llave, p);
      if (PREPARADOS.size > TOPE) PREPARADOS.delete(PREPARADOS.keys().next().value!);
    }
    const r = iluminarBordado(p, m.luzGrados, { luzPrenda: m.luzPrenda });
    const ms = Math.round(performance.now() - t0);
    (self as unknown as Worker).postMessage(
      { id: m.id, ok: true, ...r, ms } satisfies MensajeDelBordado,
      [r.hilo.buffer, r.entorno.buffer],
    );
  } catch (e) {
    (self as unknown as Worker).postMessage({
      id: m.id,
      ok: false,
      motivo: e instanceof Error ? e.message : String(e),
    } satisfies MensajeDelBordado);
  }
};
