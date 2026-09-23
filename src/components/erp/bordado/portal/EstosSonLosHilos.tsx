/* PARADA 4 · «ESTOS SON LOS HILOS»
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * SOBRE EL VECTOR, ESTO ES TRIVIAL, y ahí está la gracia. Con píxeles había que
 * adivinar qué región era de qué color; con vector cada `<g>` ES la región, así
 * que tocar una capa y verla resaltada en el arte no requiere ningún cálculo:
 * se apagan las demás.
 *
 * ── EL HUECO QUE ESTA PANTALLA NO TAPA ─────────────────────────────────────
 *
 * Los 301 hilos del catálogo real (IRIS) traen `valorColor` vacío: no hay un
 * solo RGB con el que emparejar. Por eso `CapaDeColor.hiloClave` viene en
 * `null` y su confianza también. La pantalla lo DICE —«este catálogo no trae
 * color, el hilo lo elige Diseño»— en vez de enseñar una sugerencia que no
 * existe o de rellenar con el catálogo de prueba, que sería inventar el hilo
 * con el que se va a bordar.
 *
 * El orden es el orden de bordado: los fondos grandes primero, tal como los
 * ordenó `post-proceso.ts`. No se reordena aquí.
 */

import { Layers } from "lucide-react";
import type { CapaDeColor } from "@/lib/arte-vectorial";
import { Rotulo, Titulo } from "./piezas";
import { BLANCO_DE_TOQUE } from "./estilos";

export function EstosSonLosHilos({
  capas,
  resaltada,
  alResaltar,
}: {
  capas: readonly CapaDeColor[];
  resaltada: string | null;
  alResaltar: (id: string | null) => void;
}) {
  const sinHilo = capas.filter((c) => c.hiloClave === null).length;

  return (
    <section data-testid="parada-hilos" className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Titulo>Estos son los hilos</Titulo>
        <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-bold tabular-nums text-muted-foreground">
          <Layers className="size-3.5" aria-hidden />
          {capas.length} capas
        </span>
      </header>

      <p className="text-[13px] leading-snug text-muted-foreground">
        Un color es una capa y una capa es un hilo. Toque una para verla sola en el arte de arriba.
      </p>

      <ul className="space-y-2" data-testid="mapa-de-capas">
        {capas.map((capa, i) => {
          const activa = resaltada === capa.id;
          return (
            <li key={capa.id}>
              <button
                type="button"
                onClick={() => alResaltar(activa ? null : capa.id)}
                data-testid={`capa-${capa.id}`}
                data-activa={activa ? "si" : "no"}
                className={`press flex w-full ${BLANCO_DE_TOQUE} items-center gap-3 rounded-2xl border-2 p-2.5 text-left transition-colors duration-200 ${
                  activa ? "border-azure bg-azure-soft" : "border-border bg-card"
                }`}
              >
                {/* EL COLOR SE PINTA TAL CUAL: es dato del arte del cliente, no
                 * del sistema de diseño. El marco que lo rodea sí obedece a los
                 * tokens. */}
                <span
                  className="size-10 shrink-0 rounded-xl border border-border"
                  style={{ backgroundColor: capa.hex }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="text-[14px] font-bold text-foreground">
                      {i + 1}.{" "}
                      {capa.hiloNombre ?? (
                        <span className="text-muted-foreground">Hilo por elegir</span>
                      )}
                    </span>
                    <span className="font-mono text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                      {capa.hex}
                    </span>
                  </span>
                  <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-muted-foreground">
                    {capa.areaMm2.toFixed(1)} mm² · se borda en{" "}
                    {i === 0 ? "primer" : i === 1 ? "segundo" : `${i + 1}º`} lugar
                  </span>
                </span>
                {capa.confianza === null && (
                  <span
                    data-testid={`sin-hilo-${capa.id}`}
                    className="shrink-0 rounded-full border border-warning/60 px-2 py-1 text-[10px] font-bold text-warning-foreground"
                  >
                    Sin sugerencia
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {sinHilo > 0 && (
        <div
          data-testid="aviso-catalogo-sin-color"
          className="rounded-2xl border-2 border-warning/60 bg-card p-3"
        >
          <Rotulo>Por qué no hay hilo sugerido</Rotulo>
          <p className="mt-1 text-[12px] leading-snug text-foreground">
            El catálogo de hilos de la casa no trae el color de cada hilo, así que no hay con qué
            compararlos: {sinHilo} de {capas.length} capas salen sin sugerencia y el hilo lo elige
            Diseño a mano. No es una falla del arte.
          </p>
        </div>
      )}
    </section>
  );
}
