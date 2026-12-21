import { copiarAlPortapapeles } from "@/lib/copiar-al-portapapeles";
import { useImagenesDelPedido } from "./imagenes-del-pedido";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { usePedido } from "@/lib/pedido-erp";
import {
  altasDeLasPartidas,
  logosNuevosDelPedido,
  planDelEnvio,
  textoJsonDelPlan,
} from "@/lib/erp/plan-json";
import { DatosDelAltaEnElCierre, faltasDelAlta } from "./DatosDelAltaEnElCierre";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";
import type { ExtrasPedidoPv } from "@/lib/erp/pedido-pv/armar";
import type { TipoDePendiente } from "@/lib/erp/pedido-pv/tipos";
import { existenciasAlmPt } from "@/server/pedidos/existencia-almpt";
import { useEntregaEnVivo } from "@/lib/entrega/useEntregaEnVivo";
import { usePreciosVivosDelPedido } from "@/lib/erp/bridge-cliente";
import { paresDePrecio, tablaDeLasPartidas } from "@/server/pedidos/precio-vivo";
import { sucursalDeConsulta } from "@/lib/erp/identidad";
import { useSesion } from "@/lib/sesion";

/* LO QUE SE ENVIARÍA AL PUNTO DE VENTA · SIMULACIÓN, NO ENVÍA NADA.
 *
 * Pinta `planDelEnvio` (`plan-json.ts`): el JSON armado con los MISMOS
 * armadores del envío real (alta + pedido), los SP del NT en orden con todas
 * sus variables. Los montos son los de la cuenta pura del servidor
 * (`calcularPedido`); al levantar, el servidor los vuelve a calcular. */

/** BOTÓN «SIMULAR ENVÍO AL PUNTO DE VENTA» (Diego, 2026-10-05: «me ayuda mucho
 *  esa función»). Vive en el panel de costos del cierre —visible en Pedido y
 *  en Cobro y levantar— y abre el plan en una hoja con su propio scroll. */
/** Los pendientes, agrupados por de quién dependen (Diego, 2026-10-08).
 *  Sólo «Falta capturar» y «Por corregir en la plataforma» impiden enviarlo;
 *  Sistemas y la conexión al ERP son avisos. */
const BLOQUES_DE_PENDIENTES: readonly { tipo: TipoDePendiente; titulo: string; nota: string }[] = [
  {
    tipo: "captura",
    titulo: "Falta capturar",
    nota: "Lo llena quien atiende antes de enviarlo.",
  },
  {
    tipo: "plataforma",
    titulo: "Por corregir en la plataforma",
    nota: "Un dato que no cuadra: no es de la colaboradora, lo corrige Sistemas de la plataforma.",
  },
  {
    tipo: "sistemas",
    titulo: "Depende de Sistemas",
    nota: "Aviso: del procedimiento Usp_InsPedidoPv del ERP; no impide armar el pedido.",
  },
  {
    tipo: "erp",
    titulo: "Sin conexión al ERP",
    nota: "Aviso: el ERP no respondió; se completa al enviarlo con conexión.",
  },
];

export function PlanAlPuntoDeVenta() {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (ev: KeyboardEvent) => ev.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto]);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        data-testid="simular-punto-de-venta"
        className="touch mt-3 w-full rounded-xl border border-border bg-card px-3 text-sm font-bold text-primary"
      >
        Simular envío al punto de venta
      </button>
      {/* EN EL BODY (portal): dentro de la columna del total (sticky, z-index 7)
       * el modal quedaba atrapado en su contexto de apilado y el encabezado de
       * la app le tapaba «Cerrar» (iPad y 1920). */}
      {abierto &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Lo que se enviará al punto de venta (simulado)"
            className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4"
            onClick={() => setAbierto(false)}
          >
            <div
              className="flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-2xl bg-card shadow-xl"
              onClick={(ev) => ev.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                <h2 className="font-display text-base font-semibold text-foreground">
                  Lo que se enviará al punto de venta (simulado)
                </h2>
                <button
                  type="button"
                  onClick={() => setAbierto(false)}
                  className="touch rounded-lg px-3 text-sm font-bold text-primary"
                >
                  Cerrar
                </button>
              </div>
              <div className="overflow-y-auto overscroll-contain px-4 py-3">
                <PlanDelPedido />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** El plan del envío con la existencia de tienda y ALM PT que lee el servidor.
 *  Lo comparten la simulación y el envío real (`EnvioAlPuntoDeVenta`): el
 *  MISMO JSON en los dos. */
export function usePlanDelEnvio(cveEntrega?: string | null) {
  return usePlanYExistencias(cveEntrega).plan;
}

const CONSULTANDO_EXISTENCIAS = "consultando la existencia de tienda y ALM PT en el ERP…";

/** El plan y si la existencia sigue en camino: el envío automático la espera
 *  unos segundos antes de salir (`EnvioAlPuntoDeVenta`). */
export function usePlanYExistencias(cveEntrega?: string | null) {
  const {
    encabezado,
    partidas,
    opciones,
    entrega,
    observaciones,
    pagos,
    digitalizaciones,
    combinaciones,
  } = usePedido();
  /* cant_tienda / cant_almpt: la existencia de tienda y ALM PT la lee el SERVIDOR
   * del ERP; mientras no llega (o si el ERP no responde) queda pendiente, nunca
   * un 0 supuesto. */
  const modelos = useMemo(
    () => [...new Set(partidas.map((p) => p.modelo).filter((m) => m.length === 13))].sort(),
    [partidas],
  );
  const llaveModelos = modelos.join(",");
  /* La existencia de tienda es la de la sucursal de QUIEN INICIÓ SESIÓN
   * (2026-12-09): se vuelve a pedir al cambiar de cuenta o de sucursal. */
  useSesion();
  const sucursalConsulta = sucursalDeConsulta();
  const [existencias, setExistencias] = useState<ExtrasPedidoPv>({
    motivoSinExistencias: CONSULTANDO_EXISTENCIAS,
  });
  useEffect(() => {
    if (modelos.length === 0) return;
    let vivo = true;
    existenciasAlmPt({ data: { modelos, sucursal: sucursalConsulta } })
      .then((r) => {
        if (!vivo) return;
        setExistencias(
          r.porSku
            ? { existencias: r.porSku, sucursalDeLasExistencias: r.sucursal }
            : { motivoSinExistencias: r.motivo },
        );
      })
      .catch(() => {
        if (vivo)
          setExistencias({
            motivoSinExistencias:
              "el ERP no respondió la existencia de tienda y ALM PT: cant_tienda / cant_almpt quedan sin dato",
          });
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llaveModelos, sucursalConsulta]);
  /* EL PRECIO DEL JSON ES EL QUE COBRÓ EL SERVIDOR: el vivo de IV00108 (el
   * mismo contra el que compara el bridge). Mientras no llega, el de los
   * renglones firmados, que el servidor ya aceptó; nunca la copia vieja. */
  const pares = useMemo(() => paresDePrecio(partidas), [partidas]);
  const vivos = usePreciosVivosDelPedido(pares);
  const precios = useMemo(
    () => vivos ?? tablaDeLasPartidas(partidas, new Date().toISOString()),
    [vivos, partidas],
  );
  /* LA FECHA DEL SERVICIO DE ENTREGA (v44 · P8B): con respuesta del ERP,
   * `fechaent` y el comprobante usan la misma que el panel «Revisar entrega»;
   * sin ella, la del plazo + temporada (8A). */
  const {
    respuesta: entregaEnVivo,
    error: errorEntrega,
    hayPrendas,
  } = useEntregaEnVivo(partidas, cveEntrega, { auto: true });
  const plan = useMemo(
    () =>
      planDelEnvio({
        /* Las digitalizaciones del catálogo viajan también (PB 10644, 2026-11-05: sin
         * ellas el plan daba total 0 y el bridge rechazaba el apartado). */
        estado: {
          encabezado,
          partidas,
          opciones,
          entrega,
          observaciones,
          pagos,
          digitalizaciones,
          totalMostrado: 0,
        },
        altas: altasDeLasPartidas(
          encabezado,
          partidas,
          tecnicaDelCompilador,
          digitalizaciones,
          combinaciones,
        ),
        existencias,
        precios,
        ...(cveEntrega !== undefined ? { cveEntrega } : {}),
        entregaEnVivo,
      }),
    [
      encabezado,
      partidas,
      opciones,
      entrega,
      observaciones,
      pagos,
      digitalizaciones,
      existencias,
      cveEntrega,
      precios,
      entregaEnVivo,
    ],
  );
  /* El envío automático espera también la fecha del servicio (con el mismo
   * tope de espera): así `fechaent` sale de la revisión en vivo y no de 8A. */
  const consultandoExistencias =
    (modelos.length > 0 && existencias.motivoSinExistencias === CONSULTANDO_EXISTENCIAS) ||
    (hayPrendas && entregaEnVivo === null && errorEntrega === null);
  return { plan, consultandoExistencias };
}

/** El plan en sí (también lo usa `/datos`): SIEMPRE en JSON, que es lo que
 *  pide el NT (Diego, 2026-10-06 — bloqueado en DEFINIDO-POR-DIEGO). Todas las
 *  variables de cada SP, con sus valores; los PENDIENTE van como texto. */
export function PlanDelPedido() {
  const plan0 = usePlanDelEnvio();
  /* LA IMAGEN VIAJA EN EL JSON COPIADO (2026-10-13): sin ella, quien manda el
   * JSON desde otra computadora no tiene con qué subir el JPG al NT. Cada
   * `envio.imagenes[]` lleva su `jpg` (base64, 350 px) y el logotipo
   * `tieneImagen: 1`. El bridge lo sube con la clave que devuelve el SP. */
  const jpgs = useImagenesDelPedido();
  const plan = useMemo(() => {
    const porRef = new Map(jpgs.map((x) => [x.ref_logo, x.jpg]));
    return {
      ...plan0,
      envio: {
        ...plan0.envio,
        imagenes: plan0.envio.imagenes.map((im) =>
          porRef.has(im.ref_logo) ? { ...im, jpg: porRef.get(im.ref_logo)! } : im,
        ),
        json: {
          ...plan0.envio.json,
          logotipos: plan0.envio.json.logotipos.map((l) => ({
            ...l,
            tieneImagen: porRef.has(l.ref_logo) ? (1 as const) : (0 as const),
          })),
        },
      },
    };
  }, [plan0, jpgs]);
  const conJpg = plan.envio.imagenes.filter((im) => "jpg" in im).length;
  const json = useMemo(() => textoJsonDelPlan(plan), [plan]);
  const [copiado, setCopiado] = useState<"si" | "no" | null>(null);

  async function copiar() {
    setCopiado((await copiarAlPortapapeles(json)) ? "si" : "no");
  }

  return (
    <div className="text-xs" data-testid="plan-punto-de-venta">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground">
          Simulación: no se envía nada al NT. Envío oficial: <b>Usp_InsPedidoPv</b>
          {plan.envio.imagenes.length > 0 && (
            <span data-testid="imagenes-en-el-json">
              {" "}
              · imágenes de logotipo en el JSON: {conJpg} de {plan.envio.imagenes.length}
              {conJpg < plan.envio.imagenes.length ? " (preparándose…)" : ""}
            </span>
          )}
          {plan.envio.listoParaEnviar
            ? " · listo para enviar."
            : ` · ${plan.envio.porTipo.captura.length + plan.envio.porTipo.plataforma.length} pendiente(s) antes de poder enviarlo.`}
        </p>
        <button
          type="button"
          onClick={copiar}
          data-testid="copiar-json-del-plan"
          className="touch rounded-lg border border-border bg-card px-3 text-xs font-bold text-primary"
        >
          {copiado === "si" ? "JSON copiado" : "Copiar JSON"}
        </button>
      </div>
      {copiado === "no" && (
        <p role="status" className="mt-1 text-warning-foreground">
          Este navegador no dejó copiar: selecciona el texto y cópialo a mano.
        </p>
      )}
      {plan.envio.pendientes.length > 0 && (
        <div data-testid="pendientes-pedido-pv" className="mt-2 space-y-2">
          {BLOQUES_DE_PENDIENTES.map(({ tipo, titulo, nota }) =>
            plan.envio.porTipo[tipo].length > 0 ? (
              <div
                key={tipo}
                data-testid={`pendientes-${tipo}`}
                className="rounded-lg border border-border bg-secondary p-3"
              >
                <p className="font-bold text-foreground">{titulo}</p>
                <p className="text-muted-foreground">{nota}</p>
                {tipo === "captura" ? (
                  <FaltaCapturar captura={plan.envio.porTipo.captura} />
                ) : (
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground">
                    {plan.envio.porTipo[tipo].map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null,
          )}
        </div>
      )}
      {plan.envio.imagenes.length > 0 && (
        <div
          data-testid="paso-imagen-logotipo"
          className="mt-2 rounded-lg border border-border bg-secondary p-3"
        >
          <p className="font-bold text-foreground">Después: la imagen de cada logotipo nuevo</p>
          <p className="text-muted-foreground">
            Cuando el punto de venta conteste con la clave del logotipo, la imagen se manda al
            servicio de imágenes del ERP con ese nombre.
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground">
            {plan.envio.imagenes.map((im) => (
              <li key={im.ref_logo}>
                <b>{im.logotipo}</b>: «{im.imagen}» → archivo <b>{im.archivo}</b>, a {im.servicio},
                con NombreLogo = {im.campos.NombreLogo} y Sucursal = {im.campos.Sucursal}.
              </li>
            ))}
          </ul>
        </div>
      )}
      <pre
        data-testid="plan-json"
        className="mt-2 overflow-x-auto rounded-lg border border-border bg-secondary p-3 font-mono text-[11px] leading-relaxed whitespace-pre text-foreground select-all"
      >
        {json}
      </pre>
    </div>
  );
}

/** «FALTA CAPTURAR» EN PALABRAS DE MOSTRADOR (Diego, 2026-10-08): por cada
 *  logo nuevo, lo que le falta y sus campos para capturarlo AQUÍ; el plan se
 *  recalcula al guardar y el pendiente se va. El texto técnico
 *  (`logotipos[i].campo — motivo`) queda plegado para Sistemas. */
function FaltaCapturar({ captura }: { captura: readonly string[] }) {
  const { partidasDelArte: partidas } = usePedido();
  const logos = useMemo(() => logosNuevosDelPedido(partidas), [partidas]);
  const { porLogo, resto } = faltasDelAlta(captura);
  return (
    <>
      {porLogo.size > 0 && (
        <ul className="mt-2 space-y-2" data-testid="altas-por-capturar">
          {[...porLogo].map(([i, faltas]) =>
            logos[i] ? (
              <DatosDelAltaEnElCierre
                key={logos[i].llave}
                numero={i + 1}
                logo={logos[i]}
                faltas={faltas}
              />
            ) : null,
          )}
        </ul>
      )}
      {resto.length > 0 && (
        <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground">
          {resto.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <details className="mt-2" data-testid="detalle-para-sistemas">
        <summary className="cursor-pointer text-muted-foreground">Detalle para Sistemas</summary>
        <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground">
          {captura.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </details>
    </>
  );
}
