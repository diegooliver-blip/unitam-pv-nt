import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, RotateCw, Send } from "lucide-react";
import { z } from "zod";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import { esPendiente } from "@/lib/alta-nt/contrato";
import { URL_DEL_BRIDGE } from "@/lib/erp/bridge-cliente";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { refLogoDe } from "@/lib/erp/pedido-pv/logotipos";
import type { JsonPedidoPv } from "@/lib/erp/pedido-pv/tipos";
import { CVE_ENTREGA_DE_PRUEBAS, plazosDeSucursal } from "@/lib/erp/plazos-de-entrega";
import { SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";
import { nombreParaElServidor } from "@/lib/pedido-solicitud";
import type { fichasConArte } from "@/components/flujo/ficha-del-pedido";
import { usePlanDelEnvio } from "@/components/flujo/cierre/PlanAlPuntoDeVenta";
import { CargandoEnLinea } from "@/components/estados/Cargando";

/* EL PEDIDO, AL PUNTO DE VENTA (PRUEBAS) · el envío real (Diego, 2026-10-13).
 *
 * Manda el MISMO JSON que «Simular envío» (`usePlanDelEnvio` → pedido-pv) y el
 * JPG de cada logotipo nuevo al bridge de esta red: `POST /erp/pedido-pv`. El
 * bridge revisa los montos contra el ERP, ejecuta Usp_InsPedidoPv contra
 * PRUEBAS y sube cada JPG con la clave que devolvió el SP (PB408…). Vercel no
 * alcanza el bridge (no hay túnel), por eso lo llama el navegador, como ya hace
 * con clientes y existencias (modo `directo`).
 *
 * SALE SOLO UNA VEZ: si al llegar al comprobante el JSON ya está listo, se
 * manda sin otro toque; si falta capturar algo, se dice qué y aparece «Mandar
 * al punto de venta». La llave del pedido levantado es la idempotencia: un
 * reintento no levanta otro pedido en el ERP.
 *
 * DEPURAR: el cuerpo exacto que viaja es `plan.envio.json` (el mismo que copia
 * «Simular envío»); la bitácora del bridge dice qué contestó el SP. El
 * resultado de esta llave se guarda en sessionStorage (`unitam:envio-pv:`). */

const RespuestaZ = z.union([
  z.object({
    ok: z.literal(true),
    repetido: z.boolean().optional(),
    serie: z.string(),
    folio: z.union([z.string(), z.number()]),
    folioLargo: z.string().optional(),
    logos: z
      .array(
        z.object({
          ref_logo: z.string(),
          cve_logo: z.string(),
          imagen: z.enum(["subida", "simulada", "sin-imagen", "error"]),
          detalle: z.string().optional(),
        }),
      )
      .default([]),
  }),
  z.object({
    ok: z.literal(false),
    error: z.object({
      tipo: z.string(),
      mensaje: z.string(),
      detalles: z.unknown().optional(),
    }),
  }),
]);
type Exito = Extract<z.infer<typeof RespuestaZ>, { ok: true }>;

type Estado =
  | { fase: "esperando" }
  | { fase: "mandando" }
  | { fase: "listo"; r: Exito }
  | { fase: "fallo"; mensaje: string };

const TIEMPO_LIMITE_MS = 90_000;
const PREFIJO = "unitam:envio-pv:";

const IMAGEN_EN_CLARO: Record<Exito["logos"][number]["imagen"], string> = {
  subida: "imagen subida",
  simulada: "imagen simulada (el servicio de imágenes sigue en modo de prueba)",
  "sin-imagen": "sin imagen",
  error: "la imagen no se pudo subir",
};

function leerGuardado(llave: string | null): Exito | null {
  if (!llave) return null;
  try {
    const t = sessionStorage.getItem(PREFIJO + llave);
    const r = t ? RespuestaZ.safeParse(JSON.parse(t)) : null;
    return r?.success && r.data.ok ? r.data : null;
  } catch {
    return null;
  }
}

export function EnvioAlPuntoDeVenta({
  llave,
  conArte,
  altasNT,
}: {
  llave: string | null;
  conArte: ReturnType<typeof fichasConArte>;
  altasNT: (AltaDeLogotipoNT | null | "catalogo")[];
}) {
  const plazos = useMemo(() => plazosDeSucursal(SUCURSAL_DEL_ENVIO), []);
  const [cveEntrega, setCveEntrega] = useState<string>(CVE_ENTREGA_DE_PRUEBAS);
  const plan = usePlanDelEnvio(cveEntrega);
  const [estado, setEstado] = useState<Estado>(() => {
    const g = leerGuardado(llave);
    return g ? { fase: "listo", r: g } : { fase: "esperando" };
  });
  const enVuelo = useRef(false);
  const autoIntentado = useRef(false);

  /* Los JPG de los logotipos nuevos, por ref_logo: la MISMA llave que usa
   * `logotipos.ts` (arte como viaja al servidor + tamaño + técnica). */
  const imagenes = useMemo(() => {
    const out: { ref_logo: string; jpg: string }[] = [];
    altasNT.forEach((alta, i) => {
      if (!alta || alta === "catalogo" || esPendiente(alta.imagen)) return;
      const uso = conArte[i]?.logotipo.usos[0];
      if (!uso) return;
      const ref = refLogoDe(
        llaveDeLogo({ ...uso.eleccion, logoNombre: nombreParaElServidor(uso.eleccion.logoNombre) }),
      );
      out.push({ ref_logo: ref, jpg: alta.imagen.valor.base64 });
    });
    return out;
  }, [altasNT, conArte]);

  /* tieneImagen sale de lo que de verdad viaja: el plan de la simulación no
   * arma JPG (eso pasa aquí, en el cierre). */
  const json = useMemo((): JsonPedidoPv => {
    const conImagen = new Set(imagenes.map((x) => x.ref_logo));
    return {
      ...plan.envio.json,
      logotipos: plan.envio.json.logotipos.map((l) => ({
        ...l,
        tieneImagen: conImagen.has(l.ref_logo) ? 1 : 0,
      })),
    };
  }, [plan, imagenes]);

  const faltan = [...plan.envio.porTipo.captura, ...plan.envio.porTipo.plataforma];
  const preparandoJpg = altasNT.some((a) => a === null);
  const bloqueo: string | null = !URL_DEL_BRIDGE
    ? "Esta tablet no está conectada directo al ERP: el pedido no se puede mandar desde aquí."
    : !llave
      ? "El pedido no tiene llave del servidor."
      : preparandoJpg
        ? "Preparando la imagen de los logotipos…"
        : !plan.envio.listoParaEnviar
          ? "Falta completar lo de abajo antes de mandarlo."
          : null;

  const mandar = useCallback(async () => {
    if (!llave || !URL_DEL_BRIDGE || enVuelo.current) return;
    enVuelo.current = true;
    setEstado({ fase: "mandando" });
    const ctl = new AbortController();
    const reloj = setTimeout(() => ctl.abort(), TIEMPO_LIMITE_MS);
    try {
      const res = await fetch(`${URL_DEL_BRIDGE}/erp/pedido-pv`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idempotencia: llave, json, imagenes }),
        signal: ctl.signal,
      });
      const cuerpo: unknown = await res.json().catch(() => null);
      const r = RespuestaZ.safeParse(cuerpo);
      if (!r.success)
        throw new Error(`El ERP contestó algo que no se entiende (HTTP ${res.status}).`);
      if (!r.data.ok) throw new Error(r.data.error.mensaje);
      try {
        sessionStorage.setItem(PREFIJO + llave, JSON.stringify(r.data));
      } catch {
        /* sin sessionStorage: el bridge igual recuerda la llave */
      }
      setEstado({ fase: "listo", r: r.data });
    } catch (e) {
      setEstado({
        fase: "fallo",
        mensaje:
          e instanceof DOMException && e.name === "AbortError"
            ? "El ERP tardó demasiado en contestar. Reintenta: no se duplica el pedido."
            : e instanceof Error
              ? e.message
              : "No se pudo hablar con el ERP.",
      });
    } finally {
      clearTimeout(reloj);
      enVuelo.current = false;
    }
  }, [llave, json, imagenes]);

  /* Listo al llegar: sale solo, una vez. En un navegador automatizado (las
   * pruebas e2e corren en esta misma PC, con el bridge vivo) NUNCA sale solo:
   * cada corrida levantaría pedidos reales en PRUEBAS. Ahí queda el botón. */
  useEffect(() => {
    if (estado.fase !== "esperando" || bloqueo || autoIntentado.current) return;
    if (typeof navigator !== "undefined" && navigator.webdriver) return;
    autoIntentado.current = true;
    void mandar();
  }, [estado.fase, bloqueo, mandar]);

  return (
    <section
      data-testid="envio-al-punto-de-venta"
      className="mt-4 rounded-xl border border-border bg-card p-4 text-sm"
      aria-live="polite"
    >
      <h3 className="font-bold text-foreground">Punto de venta ({SUCURSAL_DEL_ENVIO})</h3>

      {estado.fase === "listo" ? (
        <div data-testid="envio-pv-listo" className="mt-2 space-y-1">
          <p className="flex items-center gap-2 font-semibold text-success">
            <Check className="size-4" aria-hidden="true" />
            Pedido {estado.r.serie} {Number(estado.r.folio)} en el punto de venta (
            {SUCURSAL_DEL_ENVIO})
          </p>
          {estado.r.repetido && (
            <p className="text-xs text-muted-foreground">
              Ya se había mandado: es el mismo pedido, no se levantó otro.
            </p>
          )}
          {estado.r.logos.length > 0 && (
            <ul className="text-xs text-foreground">
              {estado.r.logos.map((l) => (
                <li key={l.ref_logo}>
                  Logotipo <b>{l.cve_logo}</b> · {IMAGEN_EN_CLARO[l.imagen]}
                  {l.detalle ? ` (${l.detalle})` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : estado.fase === "mandando" ? (
        <CargandoEnLinea className="mt-2" texto="Mandando el pedido al punto de venta…" />
      ) : (
        <>
          {estado.fase === "fallo" && (
            <p role="alert" className="mt-2 flex items-start gap-2 text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {estado.mensaje}
            </p>
          )}
          {bloqueo && <p className="mt-2 text-muted-foreground">{bloqueo}</p>}
          {faltan.length > 0 && (
            <ul data-testid="envio-pv-faltan" className="mt-1 list-disc space-y-1 pl-4 text-xs">
              {faltan.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
          {plazos.length > 1 && (
            <fieldset className="mt-3">
              <legend className="text-xs font-semibold text-muted-foreground">
                Plazo de entrega
              </legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {plazos.map((p) => (
                  <button
                    key={p.clave}
                    type="button"
                    aria-pressed={cveEntrega === p.clave}
                    onClick={() => setCveEntrega(p.clave)}
                    className={`touch rounded-lg border px-3 text-xs font-semibold ${
                      cveEntrega === p.clave
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground"
                    }`}
                  >
                    {p.clave} · {p.descripcion} ({p.dias} d)
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <button
            type="button"
            data-testid="mandar-al-punto-de-venta"
            onClick={() => void mandar()}
            disabled={bloqueo != null}
            className="cta-primario touch mt-3 inline-flex items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50"
          >
            {estado.fase === "fallo" ? (
              <RotateCw className="size-4" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
            {estado.fase === "fallo" ? "Reintentar" : "Mandar al punto de venta"}
          </button>
        </>
      )}
    </section>
  );
}
