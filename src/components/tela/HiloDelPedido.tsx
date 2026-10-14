import { useRef } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { llevaBordado } from "@/lib/bordado-para-todas";
import { faltaEnCliente } from "@/lib/cierre";
import { pendientesPorPaso } from "@/lib/reglas/catalogo";
import { useAlertasDelPedido } from "@/components/alertas/CentroDeAlertas";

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
};

const pesos = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);

/* Lo que dura `data-nueva`: caída (900 ms) + dos balanceos (2 × 1.4 s).
 * Después la etiqueta se queda quieta; ver .tela-etiqueta[data-nueva]. */
const COSTURA_MS = 3800;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «2026-12-12» → «12 dic». Otro formato se muestra tal cual. Se lee a mano,
 * sin `new Date()`: una fecha ISO sin hora se correría un día por la zona. */
function fechaCorta(valor: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor.trim());
  const mes = m ? MESES[Number(m[2]) - 1] : undefined;
  return m && mes ? `${Number(m[3])} ${mes}` : valor;
}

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
  if (p.entrega.fechaEntrega) {
    out.push({
      paso: "entrega",
      titulo: p.entrega.tipo === "DOMICILIO" ? "A domicilio" : "En tienda",
      valor: fechaCorta(p.entrega.fechaEntrega),
    });
  }
  if (p.totales.total > 0)
    out.push({ paso: "total", titulo: "Total", valor: pesos(p.totales.total) });
  return out;
}

export function HiloDelPedido({ onIrA }: { onIrA?: ((paso: PasoDelHilo) => void) | undefined }) {
  const pedido = usePedido();
  const cuenta = pendientesPorPaso(useAlertasDelPedido());
  const deLaEtiqueta: Partial<Record<PasoDelHilo, number>> = {
    cliente: cuenta.cliente,
    prendas: cuenta.prendas,
    bordado: cuenta.bordado,
    total: cuenta.cerrar,
  };
  const etiquetas = etiquetasDelPedido(pedido).map((e) => ({
    ...e,
    pendientes: deLaEtiqueta[e.paso] ?? 0,
  }));
  return <HiloDelPedidoVista etiquetas={etiquetas} onIrA={onIrA} />;
}

export function HiloDelPedidoVista({
  etiquetas,
  onIrA,
  vacio = "Aquí se irá cosiendo el pedido",
}: {
  etiquetas: EtiquetaHilo[];
  onIrA?: ((paso: PasoDelHilo) => void) | undefined;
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
          {etiquetas.map((e, i) => (
            <li key={e.paso}>
              <button
                type="button"
                className="tela-etiqueta"
                data-paso={e.paso}
                data-nueva={esNueva(e.paso) ? "" : undefined}
                style={{ ["--i" as string]: i }}
                onClick={() => onIrA?.(e.paso)}
                data-falta={e.falta?.length ? "" : undefined}
                aria-label={`${e.titulo}: ${e.valor}${e.ejemplo ? " (ejemplo)" : ""}${
                  e.falta?.length ? `. Falta: ${e.falta.join(" ")}` : ""
                }. Volver a este paso`}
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
                  <span className="tela-etiqueta__valor">{e.valor}</span>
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
          ))}
        </ul>
      )}
    </nav>
  );
}
