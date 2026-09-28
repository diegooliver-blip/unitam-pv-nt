import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { POSICIONES_PREVIA } from "@/lib/bordado";
import { bordadosDe, bordadosDeRenglon, usePedido, type Eleccion } from "@/lib/pedido-erp";
import { VISTAS_ORDEN, vistaDePosicion } from "./vistas";
import { BordadoCompuesto } from "./BordadoCompuesto";
import { LupaDelBordado } from "./LupaDelBordado";

/* ── Modelado: la prenda ya bordada, vista por vista ──────────────────────
 *
 * El bordado se compone en el navegador sobre la foto real, en las mismas
 * coordenadas y con la misma escala que usa el editor. El acabado de hilo se
 * consigue con capas CSS (relieve, saturación y trama de puntada) en vez de
 * tocar los píxeles: el arte vive en otro dominio y leerlo desde un canvas lo
 * contaminaría. Es 2D con coordenadas fijas, la misma técnica ya aprobada.
 */

export function Modelado({
  onVolver,
  onContinuar,
}: {
  onVolver: () => void;
  onContinuar: () => void;
}) {
  const { partidas } = usePedido();
  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const [zoom, setZoom] = useState<{
    foto: ReturnType<typeof fotoDe>;
    vista: string;
    renglon: { elecciones: Record<string, Eleccion> };
  } | null>(null);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="text-center">
        <p className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
          Tu bordado, generado
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
          Así van a quedar tus prendas
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
          Cada vista muestra los bordados que le tocan. Enséñaselo al cliente antes de seguir.
        </p>
      </header>

      {conBordado.map((p) => {
        const foto = fotoDe(p.modelo);
        /* Solo las vistas que LLEVAN algo. Enseñar la espalda vacía de una
         * prenda que solo lleva logotipo al pecho no informa: obliga a mirar
         * cuatro fotos para encontrar la que importa, y en mostrador eso es
         * tiempo del cliente. */
        const vistasDelRenglon = (r: { elecciones: Record<string, Eleccion> }) => {
          const conAlgo = POSICIONES_PREVIA.filter((pos) => r.elecciones[pos.clave]).map((pos) =>
            vistaDePosicion(pos.nombre),
          );
          const hay = new Set(conAlgo);
          const posibles =
            foto && foto.vistas.length > 0
              ? VISTAS_ORDEN.filter((v) => foto.vistas.some((x) => x[0] === v))
              : (["Frente"] as const);
          const filtradas = posibles.filter((v) => hay.has(v));
          /* Si la vista que toca no existe para este modelo, el compuesto cae
           * al frente: enseñarlo es mejor que no enseñar nada. */
          return filtradas.length > 0 ? filtradas : (["Frente"] as const);
        };
        return (
          <section key={p.id} className="mt-6">
            <h3 className="text-sm font-bold text-foreground">{p.descripcion}</h3>
            <p className="text-xs text-muted-foreground">
              {p.color || "sin color capturado"} · {p.material || "sin material capturado"}
            </p>

            {p.renglones
              .filter((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0)
              .map((r) => {
                const vistas = vistasDelRenglon(r);
                return (
                  <div key={r.sku} className="mt-3">
                    <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-navy px-3 py-1 text-[11px] font-bold text-white">
                      {r.cantidad} piezas · talla {r.talla}
                      {r.recorte && " · manga recortada"}
                    </p>
                    {/* LO QUE APRUEBA EL CLIENTE, A UN TAMAÑO EN QUE SE VE. En
                     * cuatro columnas cada vista medía 236 px y el logotipo del
                     * pecho quedaba de una uña. Como sólo salen las vistas que
                     * llevan algo, casi siempre son una o dos: una va sola y
                     * grande, y más de una van de dos en dos. */}
                    <ul
                      className={`grid gap-4 ${
                        vistas.length === 1
                          ? "mx-auto max-w-xl grid-cols-1"
                          : "grid-cols-1 sm:grid-cols-2"
                      }`}
                    >
                      {vistas.map((v, iV) => (
                        <li key={v} className="stagger" style={{ ["--i" as string]: String(iV) }}>
                          <button
                            type="button"
                            onClick={() => setZoom({ foto, vista: v, renglon: r })}
                            className="press block w-full text-left"
                            aria-label={`Ver de cerca ${v}`}
                          >
                            <BordadoCompuesto foto={foto} vista={v} renglon={r} />
                            <span className="mt-1.5 block text-center text-[13px] font-semibold text-muted-foreground">
                              {v}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {foto && foto.vistas.length <= 1 && (
                      <p className="mt-1.5 text-[11px] leading-snug text-warning-foreground">
                        De este modelo solo hay una vista fotográfica. Las demás quedan pendientes
                        de recibir, así que no se simulan.
                      </p>
                    )}
                  </div>
                );
              })}
          </section>
        );
      })}

      <p className="mt-6 rounded-xl border border-warning bg-warning/12 px-4 py-3 text-[11px] leading-snug text-warning-foreground">
        Esta previsualización compone el arte real sobre la foto real, en la posición y el tamaño
        que se van a bordar. El acabado de hilo es una simulación: la puntada definitiva la produce
        el taller.
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onVolver}
          className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <ArrowLeft className="size-4" />
          Cambiar algo
        </button>
        <button
          type="button"
          onClick={onContinuar}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]"
        >
          Ver desglose y firmar
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
      </div>

      {zoom && (
        <LupaDelBordado
          foto={zoom.foto}
          vista={zoom.vista}
          renglon={zoom.renglon}
          onCerrar={() => setZoom(null)}
        />
      )}
    </div>
  );
}
