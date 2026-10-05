import { createFileRoute, notFound } from "@tanstack/react-router";
import { CENSO, CONTEO, DE_LAS_COLABORADORAS, type Estado } from "@/lib/procedencia";
import { PedidoProvider, usePedido } from "@/lib/pedido-erp";
import { PlanAlPuntoDeVenta } from "@/components/flujo/cierre/PlanAlPuntoDeVenta";

/* /datos · el tablero de procedencia, en la app corriendo.
 *
 * No es una pantalla de producto y no tiene que ser bonita: tiene que ser
 * verdadera. Contesta de un vistazo la única pregunta que importa de aquí en
 * adelante —"¿qué tan demo sigue siendo esto?"— con un conteo que sale del
 * mismo censo que usa el resto del código, no de un documento aparte.
 */

/* SÓLO EN DESARROLLO (auditoría M8), igual que `/logotipo/banco`. Es un
 * tablero interno —qué es real, qué es demo, dónde vive cada dato— y no tiene
 * por qué estar abierto en la URL pública. En producción contesta «esta
 * pantalla no existe». Cuando haya login, puede volver detrás de un rol en vez
 * de desaparecer. `e2e/datos.spec.ts` se salta sola contra el build de
 * producción. */
export const Route = createFileRoute("/datos")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({ meta: [{ title: "UNITAM · Procedencia de los datos" }] }),
  component: Datos,
});

const COLOR: Record<Estado, string> = {
  REAL: "bg-success/15 text-success",
  PENDIENTE: "bg-warning/20 text-warning-foreground",
  DEMO: "bg-destructive/15 text-destructive",
};

function Datos() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="font-display text-2xl font-semibold text-foreground">
        Procedencia de los datos
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Ningún dato de negocio existe en esta plataforma sin que conste de dónde salió. Detalle
        completo en <code>datos-reales/REGISTRO-DE-DATOS.md</code>.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {(["REAL", "PENDIENTE", "DEMO"] as const).map((e) => (
          <div key={e} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              {e}
            </p>
            <p className="mt-1 font-display text-4xl font-semibold text-foreground tabular-nums">
              {CONTEO[e]}
            </p>
            <p className="mt-1 text-xs leading-snug text-muted-foreground">
              {e === "REAL"
                ? `Con fuente documentada. ${DE_LAS_COLABORADORAS} vienen de las colaboradoras.`
                : e === "PENDIENTE"
                  ? "Recipiente vacío esperando el cuestionario."
                  : "Inventados, todavía sostienen la pantalla."}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[42rem] text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px] text-muted-foreground uppercase">
              <th className="py-2 pr-3 font-semibold">Dato</th>
              <th className="py-2 pr-3 font-semibold">Dónde vive</th>
              <th className="py-2 pr-3 font-semibold">Estado</th>
              <th className="py-2 pr-3 font-semibold">Fuente</th>
              <th className="py-2 font-semibold">Bloquea</th>
            </tr>
          </thead>
          <tbody>
            {CENSO.map((d) => (
              <tr key={d.dato} className="border-b border-border/60 align-top">
                <td className="py-2 pr-3 font-semibold text-foreground">{d.dato}</td>
                <td className="py-2 pr-3 font-mono text-[11px] text-muted-foreground">{d.donde}</td>
                <td className="py-2 pr-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${COLOR[d.estado]}`}
                  >
                    {d.estado}
                  </span>
                </td>
                <td className="py-2 pr-3 text-muted-foreground">{d.fuente || "—"}</td>
                <td className="py-2 text-muted-foreground">{d.bloquea || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* LO QUE SE ENVIARÍA AL PUNTO DE VENTA · antes vivía en el resumen del
       * cierre, a la vista del cliente (auditoría UX #10). Aquí lee el
       * borrador de ESTA tablet: un PedidoProvider propio, que no restaura
       * solo; hay que tocar «Cargar el borrador». */}
      <PedidoProvider>
        <PlanDelBorrador />
      </PedidoProvider>
    </main>
  );
}

function PlanDelBorrador() {
  const { borrador, retomarBorrador, partidas } = usePedido();
  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-semibold text-foreground">
        Plan al punto de venta (simulado)
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Del pedido en borrador de esta tablet. {partidas.length} partida(s) cargada(s).
      </p>
      {borrador && (
        <button
          type="button"
          onClick={retomarBorrador}
          className="touch mt-2 rounded-lg border border-border bg-card px-3 text-xs font-bold text-primary"
        >
          Cargar el borrador
        </button>
      )}
      <PlanAlPuntoDeVenta />
    </section>
  );
}
