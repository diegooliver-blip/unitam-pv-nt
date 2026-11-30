import { useEffect, useState } from "react";

import { buscarPrendasPorSignificado } from "@/server/catalogo/busqueda-semantica";
import type { PuntajesSemanticos } from "@/lib/busqueda-semantica";

/* EL BUSCADOR PIDE EL SIGNIFICADO, SIN ESPERARLO (v45).
 *
 * 150 ms después de la última tecla se pregunta al servidor; si la respuesta
 * tarda más de 300 ms, se ignora: la búsqueda de texto ya está en pantalla y
 * se queda. Las respuestas se guardan por consulta (borrar y volver a escribir
 * no vuelve a preguntar). Si el servidor dice que aquí no corre (Vercel), no
 * se vuelve a preguntar en toda la sesión. */

export const ESPERA_AL_TECLEAR_MS = 150;
export const PACIENCIA_MS = 300;

const memoria = new Map<string, PuntajesSemanticos>();
let apagada = false;

/** ¿Vale la pena preguntar? Ni SKU (eso es texto exacto) ni menos de 3 letras. */
export const valePreguntar = (t: string): boolean =>
  t.length >= 3 && !(/\d/.test(t) && !/\s/.test(t) && t.length >= 8);

export function usePuntajesSemanticos(consulta: string): PuntajesSemanticos | null {
  const q = consulta.trim();
  const [vivos, setVivos] = useState<{ q: string; p: PuntajesSemanticos } | null>(null);
  useEffect(() => {
    if (apagada || !valePreguntar(q) || memoria.has(q)) return;
    let vigente = true;
    const t = window.setTimeout(() => {
      const inicio = performance.now();
      const limite = new Promise<null>((ok) => window.setTimeout(() => ok(null), PACIENCIA_MS));
      void Promise.race([buscarPrendasPorSignificado({ data: { q } }), limite])
        .then((r) => {
          if (!r) return; // tardó: se queda la búsqueda de texto
          if (!r.disponible) {
            if (r.motivo === "apagada en este servidor") apagada = true;
            return;
          }
          if (performance.now() - inicio > PACIENCIA_MS) return;
          const p = new Map(r.puntajes);
          memoria.set(q, p);
          if (memoria.size > 80) memoria.delete(memoria.keys().next().value!);
          if (vigente) setVivos({ q, p });
        })
        .catch(() => {
          /* Sin red o con tope de frecuencia: la búsqueda de texto basta. */
        });
    }, ESPERA_AL_TECLEAR_MS);
    return () => {
      vigente = false;
      window.clearTimeout(t);
    };
  }, [q]);
  if (!valePreguntar(q)) return null;
  return memoria.get(q) ?? (vivos?.q === q ? vivos.p : null);
}
