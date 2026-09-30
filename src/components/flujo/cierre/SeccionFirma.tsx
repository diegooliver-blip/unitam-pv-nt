import { FirmaCliente } from "@/components/FirmaCliente";
import { Check, PenLine } from "lucide-react";
import { Consentimiento } from "@/components/flujo/Consentimiento";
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
    setFirma,
    consentimiento,
    setConsentimiento,
    setParamsFirmados,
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
    paramsAhora,
    avisoDeFirma,
    setAvisoDeFirma,
    capturando,
    errorFirma,
    firmarElPedido,
  } = evidenciaFirma;
  return (
    <div className="cierre-tela__firma" data-firmando={firmando || firma ? "" : undefined}>
      {/* ── EL TAP QUE FALTABA ────────────────────────────────────────
       * El consentimiento es un acto propio: se acepta ANTES de firmar,
       * no se fusiona con el trazo ni viene marcado. Sin él, la firma
       * prueba que alguien firmó, no que se le haya dicho qué aceptaba.
       * Va fuera del recuadro de la firma para que siga a la vista
       * mientras el cliente traza —ahí es donde se lee la huella. */}
      <Consentimiento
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

      <section ref={cajaFirma} className="surface mt-5 rounded-2xl px-4 py-4">
        {avisoDeFirma && (
          <p
            data-testid="aviso-firma-invalidada"
            className="mb-3 rounded-xl border-2 border-warning/60 bg-warning/10 px-3 py-2 text-xs leading-snug font-bold text-warning-foreground"
          >
            {avisoDeFirma}
          </p>
        )}
        {!firmando && !firma ? (
          <div className="text-center">
            <h3 className="font-display text-base font-semibold text-foreground">
              ¿Todo correcto?
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Al firmar, el cliente aprueba este bordado y este desglose. Si algo cambia después,
              hay que volver a firmar.
            </p>
            <button
              type="button"
              data-testid="firmar-el-pedido"
              disabled={consentimiento === null || capturando}
              onClick={() => {
                void firmarElPedido();
              }}
              className="touch press sheen-once mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-6 text-base font-bold text-white disabled:opacity-40"
            >
              <PenLine className="size-5" />
              {capturando ? "Preparando la evidencia…" : "Firmar el pedido"}
            </button>
            {errorFirma && (
              <p
                role="alert"
                data-testid="error-al-firmar"
                className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
              >
                {errorFirma}
              </p>
            )}
            {consentimiento === null && (
              <p className="mt-2 text-xs text-muted-foreground">
                Falta que el cliente acepte lo de arriba. Es un toque propio.
              </p>
            )}
          </div>
        ) : (
          <>
            <h3 className="font-display text-base font-semibold text-foreground">
              Firma de conformidad
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Pásale la tablet al cliente para que firme.
            </p>
            {/* El recuadro y su línea guía viven en FirmaCliente: es quien
             * sabe si ya hay trazo, no hace falta adivinarlo aquí aparte. */}
            <div className="mt-3">
              {/* `FirmaCliente` NO SE TOCA: sigue entregando el PNG del
               * trazo. Lo que se agrega es anotar CON QUÉ parámetros se
               * firmó, que es lo que después permite saber si la firma
               * todavía vale. */}
              <FirmaCliente
                onFirma={(png) => {
                  setFirma(png);
                  if (png !== null) {
                    setParamsFirmados(paramsAhora);
                    setAvisoDeFirma(null);
                  }
                }}
              />
            </div>
            {firma && (
              <>
                <p
                  key={llaveFirma}
                  className="pop-in mt-2 flex items-center justify-center gap-1.5 text-xs font-bold text-success"
                >
                  <Check className="size-3.5" strokeWidth={3} />
                  Bordado firmado por el cliente
                </p>
                {evidencia && (
                  <p
                    data-testid="huellas-de-la-firma"
                    className="mt-1 text-center font-mono text-[10px] tabular-nums text-muted-foreground"
                  >
                    imagen {evidencia.hashCortoPosicion} · pedido {evidencia.hashCortoParams}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
