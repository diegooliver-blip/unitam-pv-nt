/* EL COMPARADOR · siempre a la mano, en las cinco paradas.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * POR QUÉ NO ES UNA PARADA MÁS. Porque la pregunta «¿se le movió algo al
 * logotipo del cliente?» no se hace una vez al final: se hace en cada paso, y
 * la única respuesta que sirve es ver las dos imágenes en el MISMO sitio,
 * al MISMO tamaño. Dos imágenes lado a lado esconden los desplazamientos; una
 * encima de la otra, con un tirador, no esconde nada.
 *
 * ES TAMBIÉN LO QUE SE IMPRIME. La hoja que recibe Diseño lleva este mismo par
 * de imágenes, así que lo que se ve aquí es exactamente lo que se firma.
 */

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Rotulo } from "./piezas";
import { DAMERO } from "./estilos";

export function AntesYDespues({
  antes,
  despues,
  rotuloDespues,
  nota,
}: {
  antes: string;
  despues: string | null;
  rotuloDespues: string;
  /** Para decir en voz alta cuando el «antes» se reencuadró. Sin esto, el
   *  comparador parecería estar enseñando dos artes distintos. */
  nota?: string;
}) {
  const [corte, setCorte] = useState(50);

  return (
    <section data-testid="portal-antes-y-despues" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Rotulo>Antes y después</Rotulo>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground">
          <ArrowLeftRight className="size-3.5" aria-hidden />
          Original a la izquierda
        </span>
      </div>

      {/* EL DAMERO SÓLO DEL LADO DEL DESPUÉS, y no es un detalle estético. En
       * todo el sistema el damero dice «aquí no hay nada, es transparente»; el
       * original casi siempre llega opaco, así que ponérselo detrás lo haría
       * parecer recortado antes de que nadie lo recortara. El antes va sobre
       * fondo liso; el después, sobre cuadros, que es lo que de verdad tiene. */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-secondary">
        <img
          src={antes}
          alt="Como llegó"
          data-testid="comparador-antes"
          className="absolute inset-0 size-full object-contain p-3"
        />
        {despues && (
          <div
            className="absolute inset-0 overflow-hidden border-l border-azure"
            style={{ clipPath: `inset(0 0 0 ${corte}%)`, ...DAMERO }}
          >
            <img
              src={despues}
              alt={rotuloDespues}
              data-testid="comparador-despues"
              className="absolute inset-0 size-full object-contain p-3"
            />
          </div>
        )}
        <span className="absolute top-2 left-2 rounded-full bg-card/90 px-2 py-1 text-[10px] font-bold text-muted-foreground">
          Como llegó
        </span>
        <span className="absolute top-2 right-2 rounded-full bg-card/90 px-2 py-1 text-[10px] font-bold text-azure">
          {despues ? rotuloDespues : "Todavía no hay resultado"}
        </span>
      </div>

      {/* EL TIRADOR ES UN `range` DE VERDAD, de 44 px de alto. Un divisor
       * arrastrable hecho a mano se siente mejor en el vídeo de demostración y
       * peor en el mostrador: el `range` nativo responde al dedo, al teclado y
       * al lector de pantalla sin que haya que reescribir nada. */}
      <label className="flex items-center gap-3">
        <span className="sr-only">Mover la línea entre el antes y el después</span>
        <input
          type="range"
          min={0}
          max={100}
          value={corte}
          onChange={(e) => setCorte(Number(e.target.value))}
          data-testid="tirador-comparador"
          disabled={!despues}
          className="h-11 w-full accent-[var(--azure)] disabled:opacity-40"
        />
        <span className="w-12 shrink-0 text-right font-mono text-[12px] font-bold tabular-nums text-muted-foreground">
          {corte} %
        </span>
      </label>

      {nota && (
        <p
          data-testid="nota-del-comparador"
          className="text-[11px] leading-snug text-muted-foreground"
        >
          {nota}
        </p>
      )}
    </section>
  );
}
