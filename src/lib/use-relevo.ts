/* ═══════════════════════════════════════════════════════════════════════════
 * useRelevo · el sondeo del QR, una imagen a la vez y hasta el tope
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `consultarLogo` entrega UNA imagen por llamada (la más vieja de la cola) y
 * cuántas quedan (`pendientes`). Antes la tablet dejaba de preguntar al primer
 * `listo` y las otras dos se quedaban en el almacén. Ahora:
 *
 *   · sigue preguntando DE INMEDIATO mientras `pendientes > 0`;
 *   · junta las de una misma tanda y las entrega JUNTAS (un `onImagen` por
 *     imagen, en el mismo tick): si la pantalla cambia con la primera, las
 *     otras ya están dentro;
 *   · deduplica por `id` (recoger = leer y borrar, pero un reintento de red
 *     puede repetir);
 *   · respeta el tope: las de más se descartan y se avisa con `onSobran`.
 *
 * El sondeo es SECUENCIAL: la siguiente pregunta sale cuando contestó la
 * anterior (dos a la vez podían recoger la misma imagen dos veces).
 */
import { useEffect, useRef, useState } from "react";
import { consultarLogo, type EstadoDelAlmacen } from "@/lib/relay-logo";
import { esperaDelSondeo, type TratamientoDelCliente } from "@/lib/destino-de-subida";
import { MAX_IMAGENES } from "@/lib/trabajos-de-logo";

export type ImagenDelRelevo = {
  id: string;
  dataUrl: string;
  nombre: string;
  lote: string | null;
  /** Lo que pidió el cliente en el celular (Diego, 2026-11-06). */
  tratamiento: TratamientoDelCliente;
};

export type OpcionesDelRelevo = {
  onImagen: (img: ImagenDelRelevo) => void;
  /** Llegaron más de `max`: cuántas se descartaron. */
  onSobran?: (n: number) => void;
  max?: number;
  /** `false` detiene el sondeo (código vencido). */
  activo?: boolean;
  /** Cada cuánto se pregunta cuando no hay nada. */
  intervaloMs?: number;
  /** Fallos seguidos antes de decirlo en pantalla. */
  fallosParaDecirlo?: number;
  /** El texto del fallo, a partir del error. */
  mensajeDeFallo?: (fallos: number, err: unknown) => string;
};

export function useRelevo(sesion: string, opciones: OpcionesDelRelevo) {
  const { max = MAX_IMAGENES, activo = true, intervaloMs = 1500, fallosParaDecirlo = 3 } = opciones;
  const [almacen, setAlmacen] = useState<EstadoDelAlmacen | null>(null);
  const [sondeoRoto, setSondeoRoto] = useState<string | null>(null);
  const [recibidas, setRecibidas] = useState(0);
  /* Por ref: un padre que recrea las funciones no reinicia el sondeo. */
  const op = useRef(opciones);
  op.current = opciones;
  const vistos = useRef(new Set<string>());

  useEffect(() => {
    vistos.current = new Set();
    setRecibidas(0);
  }, [sesion]);

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    let t: number | undefined;
    let fallos = 0;
    let tanda: ImagenDelRelevo[] = [];
    let sobran = 0;
    /* Pestaña oculta: no se sondea; al volver se pregunta de inmediato. */
    let enPausa = false;
    const siguiente = (ms: number) => {
      if (document.hidden) {
        enPausa = true;
        return;
      }
      t = window.setTimeout(preguntar, ms);
    };
    const alVolver = () => {
      if (!vivo || !enPausa || document.hidden) return;
      enPausa = false;
      t = window.setTimeout(preguntar, 0);
    };
    const entregar = () => {
      const lista = tanda;
      const n = sobran;
      tanda = [];
      sobran = 0;
      for (const img of lista) op.current.onImagen(img);
      if (n > 0) op.current.onSobran?.(n);
    };
    const preguntar = () => {
      consultarLogo({ data: { sesion } })
        .then((r) => {
          if (!vivo) return;
          fallos = 0;
          setSondeoRoto(null);
          setAlmacen(r.almacen);
          if (r.listo && !vistos.current.has(r.id)) {
            vistos.current.add(r.id);
            if (vistos.current.size <= max) {
              tanda.push({
                id: r.id,
                dataUrl: r.dataUrl,
                nombre: r.nombre,
                lote: r.lote,
                tratamiento: r.tratamiento,
              });
              setRecibidas((x) => x + 1);
            } else sobran += 1;
          }
          if (r.pendientes > 0) {
            t = window.setTimeout(preguntar, 0);
            return;
          }
          entregar();
          siguiente(intervaloMs);
        })
        .catch((err: unknown) => {
          if (!vivo) return;
          fallos += 1;
          /* Tras avisar, se espacia (hasta 5 s) en vez de martillar. */
          siguiente(esperaDelSondeo(intervaloMs, fallos, fallosParaDecirlo));
          if (fallos < fallosParaDecirlo) return;
          setSondeoRoto(
            op.current.mensajeDeFallo?.(fallos, err) ??
              (err instanceof Error ? err.message : "El servidor no contestó."),
          );
        });
    };
    document.addEventListener("visibilitychange", alVolver);
    t = window.setTimeout(preguntar, intervaloMs);
    return () => {
      vivo = false;
      if (t !== undefined) window.clearTimeout(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [sesion, activo, max, intervaloMs, fallosParaDecirlo]);

  return { almacen, sondeoRoto, recibidas };
}
