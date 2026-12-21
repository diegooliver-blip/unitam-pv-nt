import { FirmaCliente } from "@/components/FirmaCliente";
import { Check, PenLine } from "lucide-react";
import { AvisoDelTrazo, Consentimiento } from "@/components/flujo/Consentimiento";
import { formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import type { useEvidenciaFirma } from "./useEvidenciaFirma";

export function SeccionFirma({
  evidenciaFirma,
}: {
  evidenciaFirma: ReturnType<typeof useEvidenciaFirma>;
}) {
  const {
    totales: t,
    firma,
    consentimiento,
    setConsentimiento,
    capturaFirmada,
    evidencia,
  } = usePedido();
  const {
    firmando,
    cajaFirma,
    llaveFirma,
    bordadosParaFirmar,
    medidaQueSeFirma,
    hilosQueSeFirman,
    avisoDeFirma,
    capturando,
    confirmarFirma,
    invalidarFirma,
    errorFirma,
    firmarElPedido,
    evidenciasArmadas,
  } = evidenciaFirma;
  /* 5.2 EN UNA SOLA COLUMNA (Diego, 21-oct): la casilla, debajo la firma y al final «Continuar» (el pie del cierre).
   * Sin tarjetas anidadas. NADA SE MUEVE AL FIRMAR: el recuadro de la firma
   * ocupa siempre el alto del lienzo (h-56) más la fila de «Borrar firma», y
   * la línea de estado tiene su alto reservado. Los taps siguen separados:
   * casilla → «Firmar el pedido» (prepara la evidencia) → trazo.
   * LA FIRMA ES DE VARIOS TRAZOS (sucursal, 2026-12-21): el tap «firmar»
   * termina con «Listo», no al levantar el dedo. No fusiona ningún tap.
   * El botón «Descargar PDF del pedido» de arriba SALIÓ (Diego, 2026-10-23):
   * `DescargaHojaResumida.tsx` se conserva en el código, sin montar. */
  return (
    <div
      className="cierre-tela__firma mx-auto flex w-full max-w-5xl flex-col gap-3"
      data-testid="firma-columna"
      data-firmando={firmando || firma ? "" : undefined}
      data-evidencias-armadas={evidenciasArmadas}
    >
      {/* ── EL TAP QUE FALTABA ────────────────────────────────────────
       * El consentimiento es un acto propio: se acepta ANTES de firmar,
       * no se fusiona con el trazo ni viene marcado. */}
      <div data-orden="consentimiento">
        <Consentimiento
          sinCaja
          aceptado={consentimiento !== null}
          onAceptar={setConsentimiento}
          resumen={{
            posiciones: bordadosParaFirmar.length,
            medida: medidaQueSeFirma,
            hilos: hilosQueSeFirman,
            piezas: t.prendas,
            total: formatoMXN(t.total),
          }}
          huellaPreview={capturaFirmada?.hashCorto ?? null}
        />
      </div>

      <section ref={cajaFirma} data-orden="firma" className="border-t border-border pt-2">
        {avisoDeFirma && (
          <p
            data-testid="aviso-firma-invalidada"
            className="mb-3 rounded-xl border-2 border-warning/60 bg-warning/10 px-3 py-2 text-xs leading-snug font-bold text-warning-foreground"
          >
            {avisoDeFirma}
          </p>
        )}
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h3 className="font-display text-base font-semibold text-foreground">
            Firma de conformidad
          </h3>
          <p className="text-xs text-muted-foreground">
            Al firmar, el cliente aprueba este bordado y este desglose. Si algo cambia después, hay
            que volver a firmar.
          </p>
        </div>
        <div className="mt-2">
          {!firmando && !firma ? (
            <div className="space-y-3">
              <div className="grid h-56 place-items-center rounded-2xl border border-dashed border-border bg-brand-50">
                <div className="flex flex-col items-center gap-2 px-4 text-center">
                  <button
                    type="button"
                    data-testid="firmar-el-pedido"
                    disabled={consentimiento === null || capturando}
                    onClick={() => {
                      void firmarElPedido();
                    }}
                    className="touch press inline-flex items-center justify-center gap-2 rounded-xl bg-navy px-8 text-base font-bold text-white disabled:opacity-40"
                  >
                    <PenLine className="size-5" />
                    {capturando ? "Preparando la evidencia…" : "Firmar el pedido"}
                  </button>
                  {consentimiento === null && (
                    <p className="text-xs text-muted-foreground">
                      Primero el cliente marca la casilla de arriba.
                    </p>
                  )}
                </div>
              </div>
              {/* El hueco de «Borrar firma»: así el lienzo llega sin empujar nada. */}
              <div aria-hidden className="h-11" />
            </div>
          ) : (
            /* `FirmaCliente` entrega el PNG de la firma UNA vez, al tocar
             * «Listo», y sólo si hubo firma de verdad (`esTrazoDeFirma` sobre
             * todos los trazos). `confirmarFirma` la mete al pedido junto con
             * su evidencia y anota CON QUÉ parámetros se firmó; borrar una
             * firma dada por buena la invalida y se puede volver a firmar. */
            <FirmaCliente
              firma={firma}
              onFirma={async (png) => {
                if (png === null) {
                  invalidarFirma();
                  return;
                }
                const quedo = await confirmarFirma(png);
                /* Firmado: «Levantar el pedido» a la vista (v44 · R1). */
                if (quedo)
                  requestAnimationFrame(() =>
                    document
                      .querySelector("[data-levantar]")
                      ?.scrollIntoView({ block: "nearest", behavior: "auto" }),
                  );
                return quedo;
              }}
            />
          )}
        </div>
        {errorFirma && (
          <p
            role="alert"
            data-testid="error-al-firmar"
            className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
          >
            {errorFirma}
          </p>
        )}
        {/* EL PIE DE LA FIRMA (compacta, 21-oct): «Sobre tu firma» a la izquierda,
         * la nota de texto provisional a la derecha y, al centro, la línea de
         * estado. El renglón tiene su alto fijo (el del botón), así que al
         * firmar nada se mueve. */}
        <div className="relative mt-1">
          <AvisoDelTrazo enRenglon />
          <div className="pointer-events-none absolute inset-x-0 top-0 flex h-11 flex-col items-center justify-center text-center">
            {firma && (
              <>
                <p
                  key={llaveFirma}
                  className="pop-in flex items-center justify-center gap-1.5 text-xs font-bold text-success"
                >
                  <Check className="size-3.5" strokeWidth={3} />
                  Bordado firmado por el cliente
                </p>
                {evidencia && (
                  <p
                    data-testid="huellas-de-la-firma"
                    className="font-mono text-[10px] tabular-nums text-muted-foreground"
                  >
                    imagen {evidencia.hashCortoPosicion} · pedido {evidencia.hashCortoParams}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
