import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { RefreshCw, X, Zap } from "lucide-react";
import { cargoFastDelPedido } from "@/lib/calculo";
import {
  renglonesDelCupo,
  revisarCupoParaLevantar,
  SIN_LIMITE_EN_EL_ERP,
  type RevisionDelCupo,
} from "@/lib/erp/cupo-super-fast";
import { useCupoSuperFast } from "@/lib/erp/useCupoSuperFast";
import { usePedido } from "@/lib/pedido-erp";

/** La revisión del cupo para ESTE pedido. Con Super Fast pregunta sola (si lo
 *  leído tiene más de un minuto). La usan la hoja y «Levantar el pedido». */
export function useRevisionSuperFast(): RevisionDelCupo {
  const { partidas, opciones, digitalizaciones } = usePedido();
  const fast = useMemo(
    () => cargoFastDelPedido(partidas, opciones.incluirLogo, digitalizaciones),
    [partidas, opciones.incluirLogo, digitalizaciones],
  );
  const { cupo, error, cargando } = useCupoSuperFast(fast.activo);
  return useMemo(() => {
    /* Mientras la primera consulta va en camino no se avisa ni se bloquea. */
    if (fast.activo && cargando && !cupo && !error)
      return { bloquea: false, tono: "nada", titulo: "", detalle: "" };
    return revisarCupoParaLevantar({
      llevaSuperFast: fast.activo,
      piezas: fast.logotipos,
      cupo,
      error: error && !cupo,
    });
  }, [fast.activo, fast.logotipos, cupo, error, cargando]);
}

/** Lo que dice la revisión, en una línea con su tono. Sin Super Fast, nada. */
export function AvisoDelCupoSuperFast({ revision }: { revision: RevisionDelCupo }) {
  if (revision.tono === "nada") return null;
  const color =
    revision.tono === "bloqueo"
      ? "border-destructive bg-destructive/10 text-destructive"
      : revision.tono === "aviso"
        ? "border-warning bg-warning/10 text-warning-foreground"
        : "border-border bg-card text-foreground";
  return (
    <p
      role={revision.tono === "bloqueo" ? "alert" : "status"}
      data-testid="aviso-cupo-super-fast"
      data-tono={revision.tono}
      className={`mt-2 rounded-xl border px-3 py-2 text-center text-xs font-semibold ${color}`}
    >
      <span className="block text-sm font-bold">{revision.titulo}</span>
      {revision.detalle}
    </p>
  );
}

/* «SUPER FAST DE HOY» (Diego, 2026-12-28, comentario 3). En el catálogo y en la
 * hoja final del pedido: al tocarlo pregunta al ERP cuánto cupo Super Fast
 * queda hoy en todo el país (`pvTopeSF`, en PIEZAS con bordado) y lo enseña en
 * una ventanita con lo que queda, el límite, lo usado y la hora de la consulta.
 * Sin límite de hoy en el ERP lo dice («sin dato»), nunca rellena uno. */
export function BotonSuperFastDeHoy({ donde }: { donde: "catalogo" | "hoja" }) {
  const { cupo, cargando, error, refrescar } = useCupoSuperFast();
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) =>
      e.key === "Escape" && !e.defaultPrevented && setAbierta(false);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierta]);
  const abrir = () => {
    setAbierta(true);
    void refrescar();
  };
  const agotado = cupo !== null && cupo.limiteDelDia !== null && (cupo.quedan ?? 0) <= 0;

  return (
    <>
      <button
        type="button"
        data-testid={`abrir-super-fast-de-hoy-${donde}`}
        onClick={abrir}
        className="press inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-3 text-[13px] font-semibold text-foreground"
      >
        <Zap className="size-4" aria-hidden />
        Super Fast de hoy
      </button>
      {abierta &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Super Fast de hoy"
            data-testid="ventana-super-fast-de-hoy"
            className="fixed inset-0 z-[60] grid place-items-center bg-foreground/40 p-3"
            onClick={(e) => e.target === e.currentTarget && setAbierta(false)}
          >
            <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-background shadow-xl">
              <header className="flex items-center gap-3 border-b border-border bg-card px-4 py-2.5">
                <Zap className="size-4 text-primary" aria-hidden />
                <h2 className="min-w-0 flex-1 text-[15px] font-bold text-foreground">
                  Super Fast de hoy
                </h2>
                <button
                  type="button"
                  aria-label="Cerrar Super Fast de hoy"
                  data-testid="cerrar-super-fast-de-hoy"
                  onClick={() => setAbierta(false)}
                  className="press grid size-11 place-items-center rounded-xl border border-border bg-card"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </header>
              <div className="space-y-3 p-4" aria-live="polite">
                {cargando && !cupo && (
                  <p className="text-[13px] text-muted-foreground">Preguntando al ERP…</p>
                )}
                {error && (
                  <p
                    role="alert"
                    data-testid="super-fast-de-hoy-error"
                    className="rounded-xl border border-warning/60 bg-card px-3 py-2 text-[13px] font-semibold text-foreground"
                  >
                    No se pudo consultar ahora. Vuelve a intentar en un momento.
                    {cupo && " Lo de abajo es la última consulta que sí contestó."}
                  </p>
                )}
                {cupo && (
                  <>
                    <p
                      data-testid="super-fast-de-hoy-quedan"
                      data-agotado={agotado ? "si" : "no"}
                      className={`text-center text-3xl font-bold ${agotado ? "text-destructive" : "text-foreground"}`}
                    >
                      {cupo.limiteDelDia === null
                        ? SIN_LIMITE_EN_EL_ERP
                        : agotado
                          ? "Ya no quedan hoy"
                          : `Quedan ${(cupo.quedan ?? 0).toLocaleString("es-MX")}`}
                    </p>
                    <dl className="divide-y divide-border rounded-xl border border-border bg-card text-[13px]">
                      {renglonesDelCupo(cupo).map((r) => (
                        <div key={r.etiqueta} className="flex justify-between gap-3 px-3 py-1.5">
                          <dt className="text-muted-foreground">{r.etiqueta}</dt>
                          <dd className="text-right font-semibold text-foreground">{r.valor}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="text-[12px] text-muted-foreground">
                      El cupo es para todas las sucursales del país y se cuenta en piezas con
                      bordado, como lo cuenta el ERP.
                      {cupo.pasoElCorte &&
                        ` Ya pasaron las ${cupo.horaDeCorte}:00: lo de hoy cerró y lo nuevo va para el siguiente día.`}
                    </p>
                  </>
                )}
                <button
                  type="button"
                  data-testid="refrescar-super-fast-de-hoy"
                  onClick={() => void refrescar()}
                  disabled={cargando}
                  className="press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card text-[13px] font-semibold text-foreground"
                >
                  <RefreshCw className={`size-4 ${cargando ? "animate-spin" : ""}`} aria-hidden />
                  {cargando ? "Consultando…" : "Volver a consultar"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
