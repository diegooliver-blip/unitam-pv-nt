import { useRef } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { llevaBordado } from "@/lib/bordado-para-todas";
import { faltaEnCliente } from "@/lib/cierre";
import { pendientesPorPaso, type Alerta } from "@/lib/reglas/catalogo";
import { useAlertasDelPedido } from "@/components/alertas/CentroDeAlertas";
import { CifraQueCambia } from "./CifraQueCambia";

/* HiloDelPedido · el hilo navy de arriba y sus etiquetas colgantes.
 *
 * Cada respuesta ya dada cuelga como una etiqueta de papel (ojal + cordón):
 * cliente, prendas y piezas, bordado, entrega, total. La que aparece por
 * primera vez se «cose» (cae, se dibuja la puntada, se balancea); las que ya
 * estaban al montar no se re-animan. Tocar una etiqueta llama a `onIrA(paso)`.
 *
 * DOS PIEZAS, a propósito:
 *  - `HiloDelPedido` lee `usePedido()` (necesita <PedidoProvider>) y NO
 *    escribe en el store: solo deriva con `etiquetasDelPedido`.
 *  - `HiloDelPedidoVista` es puramente visual (recibe `etiquetas`), para la
 *    ruta de muestra y para pruebas.
 * El contenedor conserva data-testid="ticket-del-pedido". */

export type PasoDelHilo = "cliente" | "prendas" | "bordado" | "entrega" | "total";

export type EtiquetaHilo = {
  paso: PasoDelHilo;
  titulo: string;
  valor: string;
  /** Dato de ejemplo (ruta de muestra): se marca en pantalla, nunca en silencio. */
  ejemplo?: boolean;
  /** Lo que falta para levantar y se resuelve en esta etiqueta: punto ámbar
   *  (auditoría UX, punto 6), no una lista al final del cierre. */
  falta?: string[];
  /** Cuántas reglas frenan este paso (catálogo único, punto 4). */
  pendientes?: number;
  /** Es la etiqueta del paso donde se está: lleva su puntada y un brillo
   *  (sólo presentación, upgrade estético 2026-10-20). */
  actual?: boolean;
};

/** La etiqueta del paso en curso («4.2» → bordado). */
export function etiquetaActual(paso: PasoDelHilo, pasoActual: string | null | undefined) {
  const actual = pasoActual ? Math.floor(Number.parseFloat(pasoActual)) : Number.NaN;
  return Number.isFinite(actual) && PASO_DE_LA_ETIQUETA[paso] === actual;
}

const pesos = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);

/* Lo que dura `data-nueva`: caída (900 ms) + dos balanceos (2 × 1.4 s).
 * Después la etiqueta se queda quieta; ver .tela-etiqueta[data-nueva]. */
const COSTURA_MS = 3800;

type Pedido = ReturnType<typeof usePedido>;

export function etiquetasDelPedido(p: Pedido): EtiquetaHilo[] {
  const out: EtiquetaHilo[] = [];
  const cliente = p.encabezado.cliente.trim();
  if (cliente)
    out.push({
      paso: "cliente",
      titulo: "Cliente",
      valor: cliente,
      falta: faltaEnCliente(p.encabezado),
    });
  const prendas = p.partidas.length;
  if (prendas > 0) {
    const pzas = p.totales.prendas;
    out.push({
      paso: "prendas",
      titulo: "Prendas",
      valor: `${prendas} ${prendas === 1 ? "modelo" : "modelos"} · ${pzas} ${pzas === 1 ? "pza" : "pzas"}`,
    });
    const conBordado = p.partidas.filter(llevaBordado).length;
    const alguienDijo = p.partidas.some((x) => x.llevaBordado !== undefined);
    if (conBordado > 0 || alguienDijo) {
      out.push({
        paso: "bordado",
        titulo: "Bordado",
        valor: conBordado > 0 ? `${conBordado} de ${prendas} con logo` : "Sin bordado",
      });
    }
  }
  if (p.totales.total > 0)
    out.push({ paso: "total", titulo: "Total", valor: pesos(p.totales.total) });
  return out;
}

/** Número del paso del flujo (FLUJO-2026-10-15) que abre cada etiqueta. */
export const PASO_DE_LA_ETIQUETA: Record<PasoDelHilo, number> = {
  cliente: 1,
  prendas: 3,
  bordado: 4,
  entrega: 5,
  total: 5,
};

/** Sólo se regresa (Diego, 2026-10-15): la etiqueta lleva a un paso por el que
 * ya se pasó. Lo conserva la vista de muestra; el hilo vivo usa `faltaParaElPaso`. */
export function etiquetaYaPasada(paso: PasoDelHilo, pasoActual: string | null | undefined) {
  const actual = pasoActual ? Number.parseFloat(pasoActual) : Number.NaN;
  return Number.isFinite(actual) && PASO_DE_LA_ETIQUETA[paso] < actual;
}

/* ADELANTE Y ATRÁS POR EL HILO (Diego, 2026-10-21; sustituye el «sólo se
 * regresa» del 15-oct). Una etiqueta lleva a su paso si ya se llegó a él en
 * este pedido (`lejano`, el paso más lejano visto) o si sus requisitos ya se
 * cumplen; si no, se ve apagada con lo que falta en una línea. Adelantar no da
 * nada por hecho: el bordado y el cierre abren por sus caminos de siempre, y
 * el consentimiento, la firma y la confirmación siguen pendientes ahí. */
export function faltaParaElPaso(
  paso: PasoDelHilo,
  p: { cliente: string; partidas: number },
  bloqueos: readonly Alerta[],
  lejano: number,
): string | null {
  if (paso === "cliente") return null;
  const deCliente = bloqueos.find((a) => a.paso === "cliente");
  if (paso === "prendas") {
    if (PASO_DE_LA_ETIQUETA.prendas <= lejano) return null;
    if (!p.cliente.trim()) return "elegir el cliente";
    return deCliente ? deCliente.que : null;
  }
  /* Bordado y cierre: sin prendas no hay a dónde ir, se haya llegado o no. */
  if (p.partidas === 0) return "elegir prendas";
  if (PASO_DE_LA_ETIQUETA[paso] <= lejano) return null;
  const antes = deCliente ?? bloqueos.find((a) => a.paso === "prendas");
  return antes ? antes.que : null;
}

const PASOS_DEL_HILO: { paso: PasoDelHilo; titulo: string }[] = [
  { paso: "cliente", titulo: "Cliente" },
  { paso: "prendas", titulo: "Prendas" },
  { paso: "bordado", titulo: "Bordado" },
  { paso: "total", titulo: "Total" },
];

export function HiloDelPedido({
  onIrA,
  pasoActual,
  lejano = 0,
}: {
  onIrA?: ((paso: PasoDelHilo) => void) | undefined;
  pasoActual?: string | null | undefined;
  /** El paso más lejano al que se llegó en este pedido (1–5, con decimales). */
  lejano?: number;
}) {
  const pedido = usePedido();
  const alertas = useAlertasDelPedido();
  const cuenta = pendientesPorPaso(alertas);
  const bloqueos = alertas.filter((a) => a.nivel === "bloquea");
  const deLaEtiqueta: Partial<Record<PasoDelHilo, number>> = {
    cliente: cuenta.cliente,
    prendas: cuenta.prendas,
    bordado: cuenta.bordado,
    total: cuenta.cerrar,
  };
  const reales = etiquetasDelPedido(pedido);
  const datos = { cliente: pedido.encabezado.cliente, partidas: pedido.partidas.length };
  const falta = (paso: PasoDelHilo) => faltaParaElPaso(paso, datos, bloqueos, lejano);
  /* Las etapas aún sin respuesta también cuelgan, una vez empezado el pedido:
   * para adelantar a ellas o para decir qué les falta. */
  const etiquetas: EtiquetaHilo[] = (
    reales.length === 0
      ? []
      : PASOS_DEL_HILO.map(({ paso, titulo }) => {
          const real = reales.find((e) => e.paso === paso);
          if (real) return real;
          const motivo = falta(paso);
          return { paso, titulo, valor: motivo ? `Falta: ${motivo}` : "Sin empezar" };
        })
  ).map((e) => ({
    ...e,
    pendientes: deLaEtiqueta[e.paso] ?? 0,
    actual: etiquetaActual(e.paso, pasoActual),
  }));
  return (
    <HiloDelPedidoVista
      etiquetas={etiquetas}
      onIrA={onIrA}
      puedeIrA={(paso) => !etiquetaActual(paso, pasoActual) && falta(paso) === null}
      motivoDeApagada={(paso) => falta(paso)}
    />
  );
}

export function HiloDelPedidoVista({
  etiquetas,
  onIrA,
  puedeIrA,
  motivoDeApagada,
  vacio = "Aquí se irá cosiendo el pedido",
}: {
  etiquetas: EtiquetaHilo[];
  onIrA?: ((paso: PasoDelHilo) => void) | undefined;
  /** Sin él, toda etiqueta con `onIrA` se toca (la vista de ejemplo de /tela). */
  puedeIrA?: ((paso: PasoDelHilo) => boolean) | undefined;
  /** Lo que le falta a una etiqueta apagada; se dice en su `title` y su aria. */
  motivoDeApagada?: ((paso: PasoDelHilo) => string | null) | undefined;
  vacio?: string;
}) {
  // Cuándo apareció cada etiqueta. Las presentes al montar ya estaban
  // cosidas (tiempo 0: no se re-animan); una nueva se marca `data-nueva`
  // durante lo que dura su costura, aunque el padre re-renderice a mitad.
  const aparecio = useRef<Map<string, number> | null>(null);
  const ahora = Date.now();
  if (aparecio.current === null) aparecio.current = new Map(etiquetas.map((e) => [e.paso, 0]));
  for (const e of etiquetas) if (!aparecio.current.has(e.paso)) aparecio.current.set(e.paso, ahora);
  const esNueva = (paso: string) => ahora - (aparecio.current!.get(paso) ?? 0) < COSTURA_MS;

  return (
    <nav className="tela-hilo" aria-label="Lo que lleva el pedido" data-testid="ticket-del-pedido">
      <svg
        className="tela-hilo__cuerda"
        viewBox="0 0 1000 24"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M-10 6 Q 500 26 1010 6"
          fill="none"
          stroke="var(--tela-navy)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M-10 6 Q 500 26 1010 6"
          fill="none"
          stroke="var(--tela-azure)"
          strokeWidth="1"
          strokeDasharray="6 10"
          vectorEffect="non-scaling-stroke"
          opacity="0.55"
          transform="translate(0 3)"
        />
      </svg>
      {etiquetas.length === 0 ? (
        <p className="tela-hilo__vacio">{vacio}</p>
      ) : (
        <ul className="tela-hilo__etiquetas">
          {etiquetas.map((e, i) => {
            const tocable = Boolean(onIrA) && (puedeIrA?.(e.paso) ?? true);
            const motivo = tocable ? null : (motivoDeApagada?.(e.paso) ?? null);
            return (
              <li key={e.paso}>
                <button
                  type="button"
                  className="tela-etiqueta"
                  disabled={!tocable}
                  data-adelante={tocable ? undefined : ""}
                  data-paso={e.paso}
                  data-motivo={motivo ?? undefined}
                  title={motivo ? `Falta: ${motivo}` : undefined}
                  data-nueva={esNueva(e.paso) ? "" : undefined}
                  data-actual={e.actual ? "" : undefined}
                  style={{ ["--i" as string]: i }}
                  onClick={tocable ? () => onIrA?.(e.paso) : undefined}
                  data-falta={e.falta?.length ? "" : undefined}
                  aria-label={`${e.titulo}: ${e.valor}${e.ejemplo ? " (ejemplo)" : ""}${
                    e.falta?.length ? `. Falta: ${e.falta.join(" ")}` : ""
                  }${tocable ? ". Ir a este paso" : ""}${
                    motivo && !e.valor.startsWith("Falta:") ? `. Falta: ${motivo}` : ""
                  }`}
                >
                  <span className="tela-etiqueta__cordon" aria-hidden="true" />
                  <span className="tela-etiqueta__papel">
                    <span className="tela-etiqueta__ojal" aria-hidden="true" />
                    <span className="tela-etiqueta__titulo">
                      {e.titulo}
                      {e.falta?.length ? (
                        <span className="punto-que-falta" title={e.falta.join(" ")} aria-hidden />
                      ) : null}
                    </span>
                    <span className="tela-etiqueta__valor">
                      {e.paso === "total" ? (
                        <CifraQueCambia valor={e.valor}>{e.valor}</CifraQueCambia>
                      ) : (
                        e.valor
                      )}
                    </span>
                    {e.pendientes ? (
                      <span
                        className="tela-etiqueta__pendientes"
                        data-testid={`pendientes-${e.paso}`}
                      >
                        {e.pendientes} {e.pendientes === 1 ? "pendiente" : "pendientes"}
                      </span>
                    ) : null}
                    {e.ejemplo && <span className="tela-etiqueta__ejemplo">ejemplo</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}
