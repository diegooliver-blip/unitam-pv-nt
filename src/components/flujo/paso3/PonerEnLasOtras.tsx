import { useEffect, useState } from "react";
import { Copy, Undo2 } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { fotoDe } from "@/lib/fotos";
import type { Partida } from "@/lib/calculo";
import { loQueFaltaPonerAMano, ponerEnLasOtras, prendasParaPoner } from "@/lib/poner-en-las-otras";

/* «PONER EN LAS OTRAS N PRENDAS» (v46, 2026-12-01). En el estudio, en cuanto
 * la prenda que se edita tiene un logotipo puesto y el pedido tiene otras
 * prendas sin él, un toque lo pone en la posición equivalente de cada una.
 * Es la MISMA escritura que el interruptor de la revisión
 * (`aplicarBordadoATodas` con `todasLasPrendas` + `respetarPropias`;
 * `lib/poner-en-las-otras.ts`). Deja respaldo para «Deshacer» unos segundos y
 * dice en una línea lo que no tuvo posición equivalente, sin bloquear. */

const QUE = "Poner en las otras prendas";

export function PonerEnLasOtras({ origen }: { origen: Partida }) {
  const { partidas, folio, aplicarBordadoATodas, respaldar, deshacer, respaldo } = usePedido();
  const [hecho, setHecho] = useState<{ n: number; lineas: string[] } | null>(null);
  useEffect(() => {
    if (!hecho) return;
    const id = window.setTimeout(() => setHecho(null), 8000);
    return () => window.clearTimeout(id);
  }, [hecho]);

  const destinos = prendasParaPoner(partidas, origen.id);

  if (hecho) {
    const puedeDeshacer = respaldo?.que === QUE;
    return (
      <div
        role="status"
        data-testid="poner-en-las-otras-hecho"
        className="mb-3 flex flex-col gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
      >
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1 font-bold">
            Listo: el logotipo quedó en {hecho.n === 1 ? "la otra prenda" : `las otras ${hecho.n}`}.
          </span>
          {puedeDeshacer && (
            <button
              type="button"
              data-testid="poner-en-las-otras-deshacer"
              onClick={() => {
                deshacer();
                setHecho(null);
              }}
              className="touch press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 font-bold text-primary"
            >
              <Undo2 className="size-4" aria-hidden />
              Deshacer
            </button>
          )}
        </div>
        {hecho.lineas.map((l) => (
          <p key={l} className="text-[11px] text-muted-foreground" data-testid="poner-a-mano">
            {l}
          </p>
        ))}
      </div>
    );
  }

  if (folio || destinos.length === 0) return null;

  const poner = () => {
    const ids = destinos.map((p) => p.id);
    respaldar(QUE);
    aplicarBordadoATodas(origen.id, { todasLasPrendas: true, respetarPropias: true });
    /* Lo que no tuvo equivalente, con la misma función pura que escribió. */
    const { partidas: despues } = ponerEnLasOtras(partidas, origen.id);
    setHecho({ n: ids.length, lineas: loQueFaltaPonerAMano(despues, ids).map((x) => x.linea) });
  };

  const n = destinos.length;
  return (
    <div
      data-testid="poner-en-las-otras"
      className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-primary/40 bg-card px-3 py-2"
    >
      <div className="flex shrink-0 -space-x-2" aria-hidden>
        {destinos.slice(0, 4).map((p) => {
          const mini = fotoDe(p.modelo)?.mini;
          return mini ? (
            <img
              key={p.id}
              src={mini}
              alt=""
              className="h-10 w-8 rounded-md border border-border bg-muted object-contain"
            />
          ) : (
            <span key={p.id} className="h-10 w-8 rounded-md border border-border bg-muted" />
          );
        })}
      </div>
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">
        ¿El mismo logotipo va en {n === 1 ? "la otra prenda" : `las otras ${n}`}? Se pone en la
        posición equivalente de cada una.
      </p>
      <button
        type="button"
        data-testid="poner-en-las-otras-boton"
        onClick={poner}
        className="touch press inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
      >
        <Copy className="size-4" aria-hidden />
        Poner en {n === 1 ? "la otra prenda" : `las otras ${n} prendas`}
      </button>
    </div>
  );
}
