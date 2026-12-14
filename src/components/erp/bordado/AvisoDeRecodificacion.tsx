import { ContornoDelOriginalNt } from "@/components/erp/bordado/ContornoDelNt";
import { useEffect, useMemo, useState } from "react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { useFichaDeRecodificacion } from "@/lib/erp/bridge-cliente";
import {
  eleccionDelOriginal,
  evaluarRecodificacion,
  observacionDeRecodificacion,
  type EleccionDelOriginal,
  SUCURSAL_DEL_INDICE,
  type Evaluacion,
  type FichaDelLogotipo,
  type Recodificar,
} from "@/lib/erp/recodificacion";
import { cargoDigitalizacion, formatoMXN, listaValida } from "@/lib/precios";
import { SOLO_COLOR_NO_MEDIDAS } from "@/lib/erp/logotipos-por-sucursal";

/* AVISO DE RECODIFICACIÓN (Diego, 2026-10-16): «si agarran un logotipo
 * registrado de otra sucursal, avisar que se tomará como una recodificación y
 * que se hará el cobro correspondiente». Decisión del cobro: digitalización
 * LG012A (bordado) / LG013A (impreso) a precio de lista, una vez por logotipo.
 *
 * La dueña sale de la ficha del bridge (`/api/v1/logotipos/:clave/recodificacion`,
 * sólo SELECT). Sin ERP, el único dato es el origen del índice (el índice es
 * la exportación de Sucursal Norte, `server/logotipos/catalogo.ts`): se usa y se
 * dice en pantalla que no se confirmó en el ERP. Reglas en `recodificacion.ts`. */

/* LA DUEÑA QUE YA SE SABE MANDA SOBRE LA SUPUESTA (Diego, 2026-12-14): el
 * renglón del buscador en vivo trae `cve_sucursal` del ERP. Si la ficha no
 * llega, se usa ésa; sólo sin ninguna de las dos se supone la del índice.
 * Antes se suponía NORTE siempre, y un logotipo de la propia sucursal salía
 * con aviso de otra sucursal y «Usar y recodificar». */
const fichaDelIndice = (clave: string, dueñaConocida?: string | null): FichaDelLogotipo => ({
  cveLogo: clave,
  cveSucursal: dueñaConocida?.trim().toUpperCase() || SUCURSAL_DEL_INDICE,
  estatus: "Autorizado",
  impreso: false,
  fechaOriginal: null,
  tieneImagen: true,
  enListaNegra: false,
  recodificadoAqui: null,
});

const esFicha = (x: unknown): x is FichaDelLogotipo =>
  !!x && typeof x === "object" && typeof (x as FichaDelLogotipo).cveSucursal === "string";

/** Evalúa el logotipo; `confirmado` = la ficha vino del ERP. */
export function useEvaluacionDeRecodificacion(
  clave: string | null,
  sucursalQuePide: string,
  lista: string,
  /** `pvcatlogotipos.cve_sucursal` del renglón elegido, si se conoce. */
  dueñaConocida?: string | null,
): {
  evaluacion: Evaluacion | null;
  confirmado: boolean;
  cargando: boolean;
  /** La ficha del ERP (sólo si `confirmado`): medida y escalón del original. */
  ficha: FichaDelLogotipo | null;
} {
  const { r, cargando } = useFichaDeRecodificacion(clave, sucursalQuePide);
  const datos = r?.datos;
  return useMemo(() => {
    if (!clave) return { evaluacion: null, confirmado: false, cargando: false, ficha: null };
    const confirmado = esFicha(datos);
    const ficha = confirmado ? datos : fichaDelIndice(clave, dueñaConocida);
    const l = listaValida(lista);
    return {
      evaluacion: evaluarRecodificacion(ficha, sucursalQuePide, (imp) =>
        cargoDigitalizacion(l, imp),
      ),
      confirmado,
      cargando: !!cargando && !confirmado,
      ficha: confirmado ? ficha : null,
    };
  }, [clave, datos, cargando, sucursalQuePide, lista, dueñaConocida]);
}

/** Lo que se marca en la elección al aceptar. */
export function recodificarDe(
  e: Evaluacion,
  clave: string,
  deSucursal: string,
  obs: string,
  /** La sucursal que pide: ahí es donde existe la copia (`claveExistenteEn`). */
  sucursalQuePide: string,
): Recodificar {
  return {
    cveLogo: clave,
    deSucursal,
    impreso: e.cargo?.articulo === "LG013A",
    autorizaAlInstante: e.autorizaAlInstante,
    claveExistente: e.tipo === "ya-recodificado-aqui" ? e.claveAUsar : null,
    claveExistenteEn:
      e.tipo === "ya-recodificado-aqui" ? sucursalQuePide.trim().toUpperCase() : null,
    observacion: obs,
  };
}

/** Panel de confirmación. Si es de la misma sucursal, acepta solo. */
export function AvisoDeRecodificacion({
  clave,
  sucursalQuePide,
  lista,
  dueñaConocida = null,
  onUsar,
  onCancelar,
}: {
  clave: string;
  sucursalQuePide: string;
  lista: string;
  /** La dueña que ya trae el renglón del buscador (ERP vivo), si se conoce. */
  dueñaConocida?: string | null;
  /** `original`: técnica, escalón y medida del original (PB 10609): el
   *  recodificado de otra tienda nace con ellos y no se cambian. */
  onUsar: (recodificar: Recodificar | null, original?: EleccionDelOriginal) => void;
  onCancelar: () => void;
}) {
  const {
    evaluacion: e,
    confirmado,
    cargando,
    ficha,
  } = useEvaluacionDeRecodificacion(clave, sucursalQuePide, lista, dueñaConocida);
  const dueña = e?.deSucursal || SUCURSAL_DEL_INDICE;
  const [obs, setObs] = useState(() => observacionDeRecodificacion(clave, dueña));
  /* Opción B: el contorno re-recortado del original, si el suyo es malo. */
  const [contornoNuevo, setContornoNuevo] = useState<Recodificar["contorno"]>(undefined);
  useEffect(() => setObs(observacionDeRecodificacion(clave, dueña)), [clave, dueña]);

  const misma = !cargando && e?.tipo === "misma-sucursal";
  useEffect(() => {
    /* De esta sucursal pasa solo, y entra con SU técnica (`tipo_Logo`) y SU
     * medida del ERP (bitácora REV-6 y Prueba 6, 2026-12-04): PB326 entraba a
     * 13 × 13 cm y PB544 cobraba un «cambio de técnica» que no existía. Sin
     * ficha del ERP no se supone nada (entra como antes). */
    /* Se anota de qué sucursal es (2026-12-09): si el pedido cambia de
     * sucursal, el armado sabe que hay que recodificarlo desde ésta. Si no se
     * sabe la dueña, no se anota nada. */
    if (misma)
      onUsar(
        null,
        ficha || e?.deSucursal
          ? {
              ...(ficha ? eleccionDelOriginal(ficha) : {}),
              ...(e?.deSucursal ? { deSucursal: e.deSucursal.trim().toUpperCase() } : {}),
            }
          : undefined,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [misma]);

  if (!e || misma) return null;
  if (cargando)
    return (
      <p className="mt-2 text-xs text-muted-foreground" data-testid="recod-revisando">
        Revisando en el ERP de qué sucursal es {clave}…
      </p>
    );

  if (e.tipo === "bloqueado")
    return (
      <ConfirmarAccion
        titulo={`No se puede usar ${clave}`}
        detalle={<span data-testid="recod-bloqueado">{e.motivo}</span>}
        seguro="Entendido"
        destruir="Elegir otro"
        onCancelar={onCancelar}
        onConfirmar={onCancelar}
        testId="aviso-recodificacion"
      />
    );

  const sinConfirmar = !confirmado;
  const autoriza =
    e.autorizaAlInstante === true
      ? "Saldrá autorizado al momento."
      : e.autorizaAlInstante === false
        ? "Pasará por Diseño para autorizar."
        : "El ERP decide si sale autorizado al momento o pasa por Diseño.";

  return (
    <ConfirmarAccion
      titulo={
        e.tipo === "ya-recodificado-aqui"
          ? `Ya está recodificado en esta sucursal`
          : `Este logotipo es de la sucursal ${dueña}`
      }
      detalle={
        <span className="block space-y-2" data-testid="recod-detalle">
          {e.tipo === "ya-recodificado-aqui" ? (
            <span className="block">{e.motivo}</span>
          ) : (
            <>
              {/* v44 (H02): cargo y restricción en una línea; quién autoriza
               *  va aquí sólo si se sabe. Lo técnico (contorno del NT, texto
               *  literal del ERP) queda plegado en «Detalles». */}
              <span className="block">
                Se tomará como <b>RECODIFICACIÓN</b>, <b>sin costo</b> ({e.cargo?.articulo} $0.00;
                la recodificación es gratis siempre). Sólo se le podrá cambiar el color, no las
                medidas.
                {typeof e.autorizaAlInstante === "boolean" && <b> {autoriza}</b>}
              </span>
              {/* Placeholder honesto: sin la ficha del ERP, se dice en una línea. */}
              {sinConfirmar && (
                <span className="block text-xs" data-testid="recod-sin-confirmar">
                  Sin confirmar en el ERP: la sucursal sale del índice de logotipos.
                </span>
              )}
              <label className="block text-xs">
                Observación (obligatoria)
                <input
                  value={obs}
                  onChange={(ev) => setObs(ev.target.value)}
                  data-testid="recod-observacion"
                  className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-card px-2"
                />
              </label>
              <details className="block text-xs" data-testid="recod-detalles">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
                  Detalles
                </summary>
                <span className="block space-y-2">
                  {typeof e.autorizaAlInstante !== "boolean" && (
                    <span className="block">{autoriza}</span>
                  )}
                  {/* Los puntos que el SP v4.4 le copia al recodificado. */}
                  <ContornoDelOriginalNt
                    clave={clave}
                    sucursal={dueña}
                    onContorno={(n) => setContornoNuevo(n ? n.segmentos : undefined)}
                  />
                  <span className="block" data-testid="recod-solo-color">
                    «{SOLO_COLOR_NO_MEDIDAS}» (ERP).
                  </span>
                </span>
              </details>
            </>
          )}
        </span>
      }
      seguro="Cancelar"
      destruir={e.tipo === "ya-recodificado-aqui" ? "Usar esa clave" : "Usar y recodificar"}
      onCancelar={onCancelar}
      onConfirmar={() => {
        if (e.tipo !== "ya-recodificado-aqui" && !obs.trim()) return;
        const r = recodificarDe(e, clave, dueña, obs.trim(), sucursalQuePide);
        onUsar(
          r && contornoNuevo ? { ...r, contorno: contornoNuevo } : r,
          ficha ? eleccionDelOriginal(ficha) : undefined,
        );
      }}
      testId="aviso-recodificacion"
      destruirTestId="recod-usar"
      seguroTestId="recod-cancelar"
    />
  );
}
