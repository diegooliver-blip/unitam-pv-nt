import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ShoppingCart } from "lucide-react";
import { URL_DEL_BRIDGE } from "@/lib/erp/bridge-cliente";
import { rutaAlBridge } from "@/lib/erp/ruta-al-bridge";
import { firmaDeLaSesion, sucursalDelEnvio } from "@/lib/erp/identidad";
import { plazoPorOmision } from "@/lib/erp/pedido-pv/armar";
import { CVE_ENTREGA_DE_PRUEBAS } from "@/lib/erp/plazos-de-entrega";
import { queHacerConElRechazo } from "@/lib/erp/pedido-pv/buzon";
import { usePlanYExistencias } from "@/components/flujo/cierre/PlanAlPuntoDeVenta";
import { leerRevisionDelErp, MOTIVO_SIN_REVISION_DEL_ERP, type RevisionDelErp } from "@/lib/cierre";

/* LA REVISIÓN DEL ERP ANTES DE COBRAR Y FIRMAR (bitácora 4-dic-2026, CIE-02).
 *
 * El MISMO JSON que mandará `EnvioAlPuntoDeVenta` (`usePlanYExistencias`) va a
 * `POST /erp/pedido-pv/revisar`: el bridge corre la revisión del envío (forma,
 * sucursal, listas, montos contra IV00108, posiciones) y NO escribe nada. Con
 * un rechazo cierto, el cierre lo dice aquí, con sus causas, y no deja cobrar
 * ni firmar. Sin bridge a la mano (sin red, bridge viejo) no se frena a
 * ciegas: se dice y el pedido sigue el camino de siempre.
 *
 * La regla (qué es rechazo y qué no) vive en `cierre.ts: leerRevisionDelErp`. */

const ESPERA_ANTES_DE_REVISAR_MS = 400;
const TOPE_DE_LA_REVISION_MS = 8_000;

export function useRevisionDelErp(activa: boolean): RevisionDelErp {
  const { plan } = usePlanYExistencias(
    plazoPorOmision(sucursalDelEnvio()) ?? CVE_ENTREGA_DE_PRUEBAS,
  );
  /* Las imágenes no se revisan: el cuerpo es sólo el JSON del pedido. */
  const cuerpo = useMemo(
    () =>
      JSON.stringify({
        json: plan.envio.json,
        sesion: firmaDeLaSesion(),
        /* Cliente nuevo: el bridge no juzga las listas con una clave que
         * todavía es sólo la base (comentario 14, 2026-12-21). */
        ...(plan.envio.clienteNuevo ? { clienteNuevo: plan.envio.clienteNuevo } : {}),
      }),
    [plan],
  );
  const [estado, setEstado] = useState<RevisionDelErp>({ estado: "revisando" });
  useEffect(() => {
    if (!activa) return;
    if (!URL_DEL_BRIDGE) {
      setEstado({ estado: "sin-respuesta", motivo: "esta tablet no tiene enlace con el ERP" });
      return;
    }
    setEstado({ estado: "revisando" });
    const ctl = new AbortController();
    let vivo = true;
    const tope = window.setTimeout(() => ctl.abort(), TOPE_DE_LA_REVISION_MS);
    const espera = window.setTimeout(() => {
      /* Por la ruta vigente, directa o por el puente (2026-12-30): antes las
       * tablets del puente se saltaban la revisión y el rechazo salía ya cobrado. */
      rutaAlBridge
        .pedir("/erp/pedido-pv/revisar", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: cuerpo,
          signal: ctl.signal,
        })
        .then(async (res) => leerRevisionDelErp(res.status, await res.json().catch(() => null)))
        .catch((): RevisionDelErp => ({
          estado: "sin-respuesta",
          motivo: "el enlace con el ERP no contestó",
        }))
        .then((r) => {
          if (vivo) setEstado(r);
        });
    }, ESPERA_ANTES_DE_REVISAR_MS);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
      window.clearTimeout(tope);
      ctl.abort();
    };
  }, [activa, cuerpo]);
  return estado;
}

/** El rechazo del ERP, dicho ANTES de cobrar: el mismo mensaje del bridge, sus
 *  causas y la salida al carrito. */
export function RechazoDelErpAntesDeCobrar({
  revision,
  onCorregir,
  testId = "revision-erp-rechazo",
}: {
  revision: Extract<RevisionDelErp, { estado: "rechazado" }>;
  onCorregir: () => void;
  testId?: string;
}) {
  return (
    <div role="alert" data-testid={testId} className="cierre-tela__aviso" data-tono="fuerte">
      <p className="flex items-start gap-2 font-bold">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        El ERP no aceptaría este pedido. {revision.mensaje}
      </p>
      {revision.detalles.length > 0 && (
        <ul data-testid={`${testId}-causas`} className="mt-1 list-disc space-y-1 pl-6 text-xs">
          {revision.detalles.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs">
        {/* «cliente»: el mensaje ya dice la salida; no hay prenda que quitar. */}
        {revision.tipo === "cliente" ? "No cobres todavía." : "Corrígelo antes de cobrar"}
        {revision.tipo === "cliente" || queHacerConElRechazo(revision.tipo) ? "" : "."}
        {revision.tipo !== "cliente" && queHacerConElRechazo(revision.tipo)
          ? ": quita o cambia en el pedido la prenda o el bordado de la lista. Si no se puede, avisa a Sistemas y enséñales esta lista."
          : ""}
      </p>
      <button
        type="button"
        data-testid={`${testId}-corregir`}
        onClick={onCorregir}
        className="tela-boton-hilo mt-2"
        data-variante="suave"
      >
        <ShoppingCart className="size-4" aria-hidden="true" />
        Volver al pedido a corregir
      </button>
    </div>
  );
}

/** Sin revisión no se frena, pero se dice (CIE-02). */
export function SinRevisionDelErp({
  revision,
}: {
  revision: Extract<RevisionDelErp, { estado: "sin-respuesta" }>;
}) {
  return (
    <p
      role="status"
      data-testid="revision-erp-sin-respuesta"
      className="text-xs text-muted-foreground"
    >
      {MOTIVO_SIN_REVISION_DEL_ERP} ({revision.motivo})
    </p>
  );
}
