import { usePedido } from "@/lib/pedido-erp";
import { llevaBordado } from "@/lib/bordado-para-todas";
import { faltaEnCliente } from "@/lib/cierre";
import { pendientesPorPaso, type Alerta } from "@/lib/reglas/catalogo";
import { useAlertasDelPedido } from "@/components/alertas/CentroDeAlertas";
import { CifraQueCambia } from "./CifraQueCambia";
import { useEffect, useId, useRef, useState } from "react";
import "./hilo-nivel.css";

/* HiloDelPedido · el resumen de arriba que va tejiendo el pedido.
 *
 * Cliente · prendas · bordado · total, como una tabla con líneas (el formato
 * de la hoja del pedido, en todas las pantallas desde 2026-10-23; antes era una
 * cuerda con etiquetas colgantes). Tocar una celda llama a `onIrA(paso)`.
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
  /** El paso quedó cerrado (subir de nivel, 2026-11-16): lleva su sello y
   *  cuenta en el tramo de avance. Sin él (la vista de muestra) no hay sello. */
  completo?: boolean;
};

/** La etiqueta del paso en curso («4.2» → bordado). */
export function etiquetaActual(paso: PasoDelHilo, pasoActual: string | null | undefined) {
  const actual = pasoActual ? Math.floor(Number.parseFloat(pasoActual)) : Number.NaN;
  return Number.isFinite(actual) && PASO_DE_LA_ETIQUETA[paso] === actual;
}

const pesos = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);

type Pedido = ReturnType<typeof usePedido>;

export function etiquetasDelPedido(p: Pedido): EtiquetaHilo[] {
  const out: EtiquetaHilo[] = [];
  /* Lo tecleado en la búsqueda aún no es el cliente: cuelga hasta elegirlo. */
  const cliente = p.encabezado.buscandoCliente ? "" : p.encabezado.cliente.trim();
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
        titulo: "Logotipo",
        /* Forma corta (Diego, 2026-11-14): «Bordado: 1 de 1» cabe en iPad sin
         * cortarse ni repetir «bordado». */
        valor: conBordado > 0 ? `${conBordado} de ${prendas}` : "Sin logotipo",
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
  { paso: "bordado", titulo: "Logotipo" },
  { paso: "total", titulo: "Total" },
];

/** Un paso está cerrado cuando su etiqueta es real (no la que cuelga «Sin
 * empezar» / «Falta: …»), no le falta nada y ninguna regla lo frena. El
 * bordado, además, con todas las prendas decididas («N de N» o «Sin bordado»). */
function pasoCerrado(e: EtiquetaHilo, reales: readonly EtiquetaHilo[]): boolean {
  if (!reales.some((r) => r.paso === e.paso)) return false;
  if (e.falta?.length || e.pendientes) return false;
  if (e.paso === "bordado") {
    const m = /^(\d+) de (\d+)$/.exec(e.valor);
    return e.valor === "Sin logotipo" || Boolean(m && m[1] === m[2]);
  }
  return true;
}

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
          /* El paso en el que se está trabajando no está «Sin empezar»
           * (auditoría 2026-11-14: con el arte ya subido el encabezado lo decía). */
          const enCaptura = etiquetaActual(paso, pasoActual);
          return {
            paso,
            titulo,
            valor: motivo
              ? `Falta: ${motivo}`
              : paso === "prendas" && datos.partidas === 0
                ? "Sin prendas"
                : enCaptura
                  ? "En captura"
                  : "Sin empezar",
          };
        })
  )
    .map((e) => ({
      ...e,
      /* Sin prendas todavía no hay nada que corregir en Prendas (v44 H08): el
       * «1 pendiente» en rojo era ruido de error en un estado normal. El aviso
       * sigue en la campana. */
      pendientes: e.paso === "prendas" && datos.partidas === 0 ? 0 : (deLaEtiqueta[e.paso] ?? 0),
      actual: etiquetaActual(e.paso, pasoActual),
    }))
    .map((e) => ({ ...e, completo: pasoCerrado(e, reales) }));
  return (
    <HiloDelPedidoVista
      /* Sin el recuadro «Aquí se irá cosiendo el pedido» en la portada (Diego,
       * 2026-10-28): vacío no se pinta; las etiquetas salen igual al llenarse. */
      vacio=""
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
  const cosiendo = useCosido(etiquetas);
  const vivo = etiquetas.some((e) => e.completo !== undefined);
  const cerrados = etiquetas.filter((e) => e.completo).length;
  return (
    <nav className="tela-hilo" aria-label="Lo que lleva el pedido" data-testid="ticket-del-pedido">
      {etiquetas.length === 0 ? (
        vacio ? (
          <p className="tela-hilo__vacio">{vacio}</p>
        ) : null
      ) : (
        <ul
          className="tela-hilo__etiquetas"
          data-avance={vivo ? "" : undefined}
          style={vivo ? { ["--avance" as string]: cerrados / etiquetas.length } : undefined}
        >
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
                  data-actual={e.actual ? "" : undefined}
                  style={{ ["--i" as string]: i }}
                  onClick={tocable ? () => onIrA?.(e.paso) : undefined}
                  data-falta={e.falta?.length ? "" : undefined}
                  data-completo={e.completo ? "" : undefined}
                  /* El nombre accesible contiene lo que se ve, «N pendientes»
                   * incluido (WCAG 2.5.3; v44 · P3, e2e v44-p3-vocabulario). */
                  aria-label={`${e.titulo}: ${e.valor}${
                    e.pendientes
                      ? ` ${e.pendientes} ${e.pendientes === 1 ? "pendiente" : "pendientes"}`
                      : ""
                  }${e.ejemplo ? " (ejemplo)" : ""}${
                    e.falta?.length ? `. Falta: ${e.falta.join(" ")}` : ""
                  }${tocable ? ". Ir a este paso" : ""}${
                    motivo && !e.valor.startsWith("Falta:") ? `. Falta: ${motivo}` : ""
                  }`}
                >
                  <span className="tela-etiqueta__papel">
                    <span className="tela-etiqueta__titulo">
                      {e.titulo}
                      {e.falta?.length ? (
                        <span className="punto-que-falta" title={e.falta.join(" ")} aria-hidden />
                      ) : null}
                    </span>
                    <span className="tela-etiqueta__valor" title={e.valor}>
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
                  {e.completo ? (
                    <SelloCosido key={cosiendo.get(e.paso) ?? 0} cosiendo={cosiendo.has(e.paso)} />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {vivo && etiquetas.length > 0 ? (
        <span className="sr-only" role="status" aria-live="polite">
          {cerrados} de {etiquetas.length} pasos cerrados
        </span>
      ) : null}
    </nav>
  );
}

/* SUBIR DE NIVEL (alta costura, idea 3; 2026-11-16). Cuando una etiqueta pasa
 * de pendiente a cerrada, se «cose»: una puntada en anillo se dibuja y se
 * cierra, cae el sello con palomita y salen ocho hebras cortas que se apagan.
 * Todo en ≤ 700 ms, sobre una capa sin toques (pointer-events: none), y sólo
 * en la TRANSICIÓN: lo que ya estaba cerrado al montar (borrador recargado)
 * lleva su sello quieto. Con movimiento reducido el sello aparece en seco. */
const GRACIA_AL_MONTAR_MS = 600;
const COSE_MS = 720;

/** Pasos que se están cosiendo ahora, con una llave por puntada. */
function useCosido(etiquetas: readonly EtiquetaHilo[]): Map<PasoDelHilo, number> {
  const [cosiendo, setCosiendo] = useState<Map<PasoDelHilo, number>>(() => new Map());
  const antes = useRef<Map<PasoDelHilo, boolean> | null>(null);
  const montado = useRef(0);
  const ya = useRef(new Set<PasoDelHilo>());
  const relojes = useRef<number[]>([]);
  useEffect(() => {
    const r = relojes.current;
    return () => r.forEach((id) => window.clearTimeout(id));
  }, []);
  const firma = etiquetas.map((e) => `${e.paso}:${e.completo ? 1 : 0}`).join(",");
  useEffect(() => {
    const ahora = new Map(etiquetas.map((e) => [e.paso, Boolean(e.completo)] as const));
    const previo = antes.current;
    antes.current = ahora;
    if (!previo) {
      montado.current = performance.now();
      return;
    }
    /* Pedido nuevo: el hilo se vacía y cada paso puede volver a coserse. */
    if (etiquetas.length === 0) ya.current.clear();
    /* Al montar el borrador puede llegar en dos pinturas: no es un logro. */
    if (performance.now() - montado.current < GRACIA_AL_MONTAR_MS) {
      for (const [paso, c] of ahora) if (c) ya.current.add(paso);
      return;
    }
    const nuevos = [...ahora]
      .filter(([paso, c]) => c && !previo.get(paso) && !ya.current.has(paso))
      .map(([paso]) => paso);
    if (nuevos.length === 0) return;
    for (const paso of nuevos) ya.current.add(paso);
    const llave = performance.now();
    setCosiendo((m) => {
      const n = new Map(m);
      for (const paso of nuevos) n.set(paso, llave);
      return n;
    });
    /* El reloj no se cancela si el pedido vuelve a cambiar a media puntada:
     * sólo al desmontar, para que ningún sello se quede cosiéndose. */
    relojes.current.push(
      window.setTimeout(() => {
        setCosiendo((m) => {
          const n = new Map(m);
          for (const paso of nuevos) if (n.get(paso) === llave) n.delete(paso);
          return n;
        });
      }, COSE_MS),
    );
    // `firma` resume lo único que importa de `etiquetas`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma]);
  return cosiendo;
}

const HEBRAS = [0, 45, 90, 135, 180, 225, 270, 315];

/** El sello del paso cerrado: anillo de puntadas, disco y palomita. */
function SelloCosido({ cosiendo }: { cosiendo: boolean }) {
  const mascara = `hilo-nivel-${useId().replace(/:/g, "")}`;
  return (
    <span className="hilo-nivel__sello" data-cosiendo={cosiendo ? "" : undefined} aria-hidden>
      <svg viewBox="0 0 24 24" width="24" height="24" focusable="false">
        <defs>
          <mask id={mascara}>
            <circle className="hilo-nivel__trazo" cx="12" cy="12" r="10" pathLength="1" />
          </mask>
        </defs>
        <circle className="hilo-nivel__puntada" cx="12" cy="12" r="10" mask={`url(#${mascara})`} />
        <circle className="hilo-nivel__disco" cx="12" cy="12" r="6.6" />
        <path className="hilo-nivel__palomita" d="M8.9 12.2l2.1 2.1 4.2-4.4" pathLength="1" />
      </svg>
      {cosiendo ? (
        <span className="hilo-nivel__estallido">
          {HEBRAS.map((g) => (
            <i key={g} style={{ ["--g" as string]: `${g}deg` }} />
          ))}
        </span>
      ) : null}
    </span>
  );
}
