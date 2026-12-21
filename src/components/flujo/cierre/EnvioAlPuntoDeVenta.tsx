import { imagenesDelPedido } from "@/components/flujo/cierre/imagenes-del-pedido";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, RotateCw, Send } from "lucide-react";
import { z } from "zod";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import { esPendiente } from "@/lib/alta-nt/contrato";
import { URL_DEL_BRIDGE } from "@/lib/erp/bridge-cliente";
import { rutaAlBridge } from "@/lib/erp/ruta-al-bridge";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { refLogoDe } from "@/lib/erp/pedido-pv/logotipos";
import type { JsonPedidoPv } from "@/lib/erp/pedido-pv/tipos";
import { CVE_ENTREGA_DE_PRUEBAS, plazosDeSucursal } from "@/lib/erp/plazos-de-entrega";
import type { EntregaDelPedido } from "@/lib/erp/pedido-pv/armar";
import { plazoPorOmision } from "@/lib/erp/pedido-pv/armar";
import { nombreParaElServidor } from "@/lib/pedido-solicitud";
import type { fichasConArte } from "@/components/flujo/ficha-del-pedido";
import { usePlanYExistencias } from "@/components/flujo/cierre/PlanAlPuntoDeVenta";
import { useEnCapaQueSale } from "@/components/tela/Escena";
import { CargandoEnLinea } from "@/components/estados/Cargando";
import { encolarPedidoPv, estadoPedidoPv } from "@/server/pedidos/buzon-pv";
import { leerError } from "@/server/plataforma/errores";
import {
  avisoDeImagenesSinSubir,
  avisoDeResueltoPorLectura,
  detallesEnClaro,
  ESPERA_TABLET_MS,
  MENSAJE_SIN_CONEXION,
  queHacerConElRechazo,
  seArreglaReintentando,
  SONDEO_TABLET_MS,
  textoDelEstado,
} from "@/lib/erp/pedido-pv/buzon";
import {
  caducidadDelPendiente,
  leerPorEnviar,
  marcarEnviado,
  queHacerAlRetomar,
} from "@/lib/pedido-levantado";
import { useSesion } from "@/lib/sesion";
import { usePedido } from "@/lib/pedido-erp";
import { MOTIVO_SIN_ALTA_DEL_CLIENTE } from "@/lib/cliente-nuevo-al-final";
import { firmaDeLaSesion, sucursalDelEnvio } from "@/lib/erp/identidad";
import {
  ESPERA_LARGA_MS,
  MINIMO_VISIBLE_MS,
  navegadorAutomatizado,
  queSePinta,
} from "@/lib/pantalla-de-envio";
import { PantallaDeEnvio } from "@/components/flujo/cierre/PantallaDeEnvio";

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
 * resultado de esta llave se guarda en sessionStorage (`unitam:envio-pv:`) y
 * en el pedido levantado del disco (`pedido-levantado.ts`): tras una recarga,
 * con folio PB no se reenvía; sin él, se reenvía con la MISMA llave.
 *
 * SIN BRIDGE A LA MANO (la laptop de Diego, 2026-10-24) el MISMO cuerpo va al
 * buzón (`encolarPedidoPv`, Redis) y el bridge lo recoge por sondeo; aquí se
 * pregunta el estado (`estadoPedidoPv`) cada 2.5 s. Si en ~60 s nadie lo tomó,
 * se dice que quedó en cola y se sigue preguntando con calma.
 * docs/erp/buzon-pedido-pv.md */

const RespuestaZ = z.union([
  z.object({
    ok: z.literal(true),
    repetido: z.boolean().optional(),
    serie: z.string(),
    folio: z.union([z.string(), z.number()]),
    folioLargo: z.string().optional(),
    /** El pedido se cerró leyendo `pvpedidos` tras un corte (viene con `logos: []`). */
    resueltoPorLectura: z.literal(true).optional(),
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
  | { fase: "en-cola"; texto: string }
  | { fase: "listo"; r: Exito }
  | { fase: "fallo"; mensaje: string; tipo?: string | undefined; detalles?: string[] | undefined };

/** La fase del envío, para que el comprobante sepa si el pedido ya llegó. */
export type FaseDelEnvio = Estado["fase"];

/** El rechazo del punto de venta con su tipo y sus detalles (qué artículo,
 *  qué posición): la caja dice qué corregir, no sólo «Reintentar». */
class RechazoDelPuntoDeVenta extends Error {
  constructor(
    mensaje: string,
    readonly tipo: string | undefined,
    readonly detalles: string[],
  ) {
    super(mensaje);
  }
}

/** La red caída del navegador: «Failed to fetch» (Chrome), «Load failed»
 *  (Safari), «NetworkError…» (Firefox). Nunca se enseña tal cual. */
const esFallaDeRed = (e: unknown) =>
  e instanceof TypeError ||
  (e instanceof Error && /failed to fetch|load failed|networkerror/i.test(e.message));

/* UNA LLAVE, UN ENVÍO A LA VEZ en toda la página (auditoría, 2026-11-12): si
 * dos comprobantes quedan montados a la vez, no mandan dos veces. */
const LLAVES_EN_VUELO = new Set<string>();

/* La existencia de tienda viene en camino al llegar al comprobante: el envío
 * automático la espera, con tope, para que lo que se lleva de mostrador no
 * viaje como pedido a ALM PT. Si el ERP no contesta a tiempo, sale como antes
 * (todo a ALM PT, declarado en los pendientes «erp»). */
const ESPERA_EXISTENCIAS_MS = 6_000;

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
    if (r?.success && r.data.ok) return r.data;
  } catch {
    /* sin sessionStorage: queda el disco */
  }
  /* Tras cerrar la pestaña o una recarga sin sessionStorage: el pedido
   * levantado del disco dice si ya hubo folio PB para ESTA llave. */
  const d = leerPorEnviar();
  if (!d || d.llave !== llave || d.envio.estado !== "enviado") return null;
  const completa = RespuestaZ.safeParse(d.envio.respuesta);
  if (completa.success && completa.data.ok) return completa.data;
  return { ok: true, serie: d.envio.serie, folio: d.envio.folio, logos: [] };
}

/** Lo que contestó el ERP queda en la pestaña y en el disco: una recarga ya
 *  no lo vuelve a mandar. */
function recordar(llave: string, r: Exito): void {
  try {
    sessionStorage.setItem(PREFIJO + llave, JSON.stringify(r));
  } catch {
    /* sin sessionStorage: lo recuerda el disco y, si no, el bridge por la llave */
  }
  marcarEnviado(llave, { estado: "enviado", serie: r.serie, folio: r.folio, respuesta: r });
}

export function EnvioAlPuntoDeVenta({
  llave,
  conArte,
  altasNT,
  onFolio,
  onFase,
  onEntrega,
  onPinta,
  onSiguienteCliente,
  onCorregir,
}: {
  llave: string | null;
  conArte: ReturnType<typeof fichasConArte>;
  altasNT: (AltaDeLogotipoNT | null | "catalogo")[];
  /** El folio real del punto de venta (serie + número) cuando el ERP contesta. */
  onFolio?: ((folio: string) => void) | undefined;
  /** En qué va el envío: «Siguiente cliente» pregunta si aún no llegó. Con un
   *  fallo, el `tipo` del rechazo del punto de venta (sin él: red o tiempo). */
  onFase?: ((fase: FaseDelEnvio, tipoDeRechazo?: string | null) => void) | undefined;
  /** La fecha para el cliente con su desglose (v44 · 8A): la MISMA que viaja
   *  como `fechaent`. El comprobante la enseña aunque esta caja vaya en silencio. */
  onEntrega?: ((entrega: EntregaDelPedido | null) => void) | undefined;
  /** Lo que esta pieza pinta (`queSePinta`): con la pantalla de envío abierta
   *  el comprobante no repite sus botones, y el aviso del folio de prueba se
   *  calla mientras el pedido viaja. */
  onPinta?: ((pinta: { pantallaAbierta: boolean; avisoDeAlmacen: boolean }) => void) | undefined;
  /** Los botones de la pantalla de envío: los mismos del comprobante. */
  onSiguienteCliente?: (() => void) | undefined;
  onCorregir?: (() => void) | undefined;
}) {
  const plazos = useMemo(() => plazosDeSucursal(sucursalDelEnvio()), []);
  const [cveEntrega, setCveEntrega] = useState<string>(
    () => plazoPorOmision(sucursalDelEnvio()) ?? CVE_ENTREGA_DE_PRUEBAS,
  );
  const { plan, consultandoExistencias } = usePlanYExistencias(cveEntrega);
  const saliendo = useEnCapaQueSale();
  const [esperaVencida, setEsperaVencida] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setEsperaVencida(true), ESPERA_EXISTENCIAS_MS);
    return () => window.clearTimeout(t);
  }, []);
  const { recuperadoTrasRecarga, sinCopiaEnTablet } = usePedido();
  /* EL PENDIENTE ES DE QUIEN LO LEVANTÓ (2026-12-09): el JSON se arma con la
   * sesión abierta (sucursal, vendedor, quien captura). Si el pedido guardado
   * en la tablet lo levantó otra cuenta —u otra sucursal—, NO se manda: se
   * dice de quién es. Se vuelve a revisar cuando cambia la sesión. */
  const sesion = useSesion();
  const [deOtraCuenta, setDeOtraCuenta] = useState<string | null>(null);
  /* El pendiente está por caducar en esta tablet (`pedido-levantado.ts`). */
  const [porCaducar, setPorCaducar] = useState<string | null>(null);
  useEffect(() => {
    const d = llave ? leerPorEnviar() : null;
    const q = d && d.llave === llave ? queHacerAlRetomar(d) : null;
    setDeOtraCuenta(q?.accion === "esperar-a-su-cuenta" ? q.aviso : null);
    setPorCaducar(d ? caducidadDelPendiente(d).aviso : null);
  }, [llave, sesion]);
  const [estado, setEstado] = useState<Estado>(() => {
    const g = leerGuardado(llave);
    return g ? { fase: "listo", r: g } : { fase: "esperando" };
  });
  const enVuelo = useRef(false);
  const autoIntentado = useRef(false);
  /* LA PANTALLA DE ENVÍO (21-dic-2026): desde cuándo está abierta (mínimo
   * visible y espera larga) y si la colaboradora la cerró para ver el pedido.
   * Qué se pinta lo decide `queSePinta`; aquí sólo se lleva el reloj. */
  const [autoGastado, setAutoGastado] = useState(false);
  const [abiertaDesde, setAbiertaDesde] = useState<number | null>(null);
  const [cerradaAMano, setCerradaAMano] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (abiertaDesde === null) return;
    const relojes = [MINIMO_VISIBLE_MS, ESPERA_LARGA_MS].map((ms) =>
      window.setTimeout(
        () => setAhora(Date.now()),
        Math.max(0, abiertaDesde + ms - Date.now()) + 20,
      ),
    );
    return () => relojes.forEach((r) => window.clearTimeout(r));
  }, [abiertaDesde]);
  /* LA IMAGEN DE UN LOGOTIPO QUE NO SUBIÓ SE DICE (2026-12-09): el pedido
   * quedó, pero Diseño recibiría el logotipo sin imagen. La caja deja el
   * silencio y ofrece reenviar con la misma llave (el bridge reintenta sólo
   * las imágenes; no levanta otro pedido). */
  const avisoDeImagen = estado.fase === "listo" ? avisoDeImagenesSinSubir(estado.r.logos) : null;
  const [reintentoDeImagen, setReintentoDeImagen] = useState<"mandando" | "fallo" | null>(null);
  /* CERRADO POR LECTURA (2026-12-09): el folio vale; las imágenes de los
   * logotipos nuevos no subieron y eso no se arregla desde la tablet. */
  const avisoDeLectura =
    estado.fase === "listo"
      ? avisoDeResueltoPorLectura(estado.r, plan.envio.json.logotipos.length)
      : null;
  /* EL FOLIO QUE VALE ES EL DEL SISTEMA (Diego, 2026-10-28): en cuanto el ERP
   * contesta, el comprobante enseña «PB 10630», no el provisional EV…. */
  const folioPv = estado.fase === "listo" ? `${estado.r.serie} ${Number(estado.r.folio)}` : null;
  useEffect(() => {
    if (folioPv) onFolio?.(folioPv);
  }, [folioPv, onFolio]);
  const entregaDelPlan = plan.envio.entrega;
  const llaveEntrega = entregaDelPlan
    ? `${entregaDelPlan.fechaFinal}|${entregaDelPlan.fechaBase}|${entregaDelPlan.ajustes.length}`
    : "";
  useEffect(() => {
    onEntrega?.(entregaDelPlan);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cambia sólo cuando cambia la fecha
  }, [llaveEntrega, onEntrega]);
  const tipoDeRechazo = estado.fase === "fallo" ? (estado.tipo ?? null) : null;
  useEffect(() => {
    if (!saliendo) onFase?.(estado.fase, tipoDeRechazo);
  }, [estado.fase, tipoDeRechazo, onFase, saliendo]);
  /* «REINTENTAR» SÓLO SI SIRVE (bitácora 4-dic-2026, CIE-02): con un rechazo
   * de datos el mismo JSON choca igual; el botón contradecía al mensaje. Para
   * la red, el SQL o el tiempo, se queda. */
  const reintentarSirve = estado.fase !== "fallo" || seArreglaReintentando(estado.tipo);
  /* El sondeo del buzón se corta si la pantalla se va («Siguiente cliente»). */
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  /* Los JPG de los logotipos nuevos, por ref_logo: la MISMA llave que usa
   * `logotipos.ts` (arte como viaja al servidor + tamaño + técnica). */
  const imagenes = useMemo(() => imagenesDelPedido(altasNT, conArte), [altasNT, conArte]);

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

  /* Cliente nuevo: el bridge lo da de alta en el NT (spu_GuardaCliente) antes
   * del pedido, con la misma llave de idempotencia (`bridge/alta-cliente.ts`). */
  const clienteNuevo = useMemo(
    () => (plan.envio.clienteNuevo ? { clienteNuevo: plan.envio.clienteNuevo } : {}),
    [plan],
  );

  const faltan = [...plan.envio.porTipo.captura, ...plan.envio.porTipo.plataforma];
  const preparandoJpg = altasNT.some((a) => a === null);
  /* SIN CANDADO POR PENDIENTES (Diego, 2026-10-26: «quita todo bloqueo del
   * levantamiento del pedido y mándalo igual que ayer, directo el JSON»). Los
   * pendientes se siguen listando, pero ya no detienen el envío. */
  /* SALVO ÉSTE (comentario 14, 2026-12-21): un cliente NO registrado sin su
   * alta nunca se manda; el SP no valida al cliente y el pedido quedaría
   * colgado de una clave inexistente o ajena. */
  const sinAlta = plan.envio.clienteSinAlta;
  const bloqueo: string | null = !llave
    ? "El pedido no tiene llave del servidor."
    : sinAlta
      ? MOTIVO_SIN_ALTA_DEL_CLIENTE
      : deOtraCuenta
        ? deOtraCuenta
        : preparandoJpg
          ? "Preparando la imagen de los logotipos…"
          : null;

  /* POR EL BUZÓN: encolar y preguntar hasta que el bridge conteste. */
  const porElBuzon = useCallback(
    async (id: string, cuerpo: unknown, callado = false): Promise<Exito> => {
      await encolarPedidoPv({ data: { cuerpo: cuerpo as never } });
      const inicio = Date.now();
      if (!callado) setEstado({ fase: "en-cola", texto: textoDelEstado(null, 0) });
      for (;;) {
        const esperado = Date.now() - inicio;
        await new Promise((ok) =>
          setTimeout(ok, esperado > ESPERA_TABLET_MS ? SONDEO_TABLET_MS * 4 : SONDEO_TABLET_MS),
        );
        if (!montado.current) {
          LLAVES_EN_VUELO.delete(id);
          return new Promise<Exito>(() => {});
        }
        let r;
        try {
          r = await estadoPedidoPv({ data: { id } });
        } catch (e) {
          /* Un sondeo perdido no es una falla del pedido; el motivo, al log. */
          console.warn(`[buzon] estado de ${id}: ${e instanceof Error ? e.message : String(e)}`);
          continue;
        }
        const res = r.resultado;
        if ((r.estado === "enviado" || r.estado === "ensayo") && res?.ok) {
          return {
            ok: true,
            serie: res.serie,
            folio: res.folio,
            ...(res.folioLargo ? { folioLargo: res.folioLargo } : {}),
            ...(res.repetido ? { repetido: true } : {}),
            ...(res.resueltoPorLectura ? { resueltoPorLectura: true as const } : {}),
            logos: res.logos.map((l) => ({
              ref_logo: l.ref_logo,
              cve_logo: l.cve_logo,
              imagen: (["subida", "simulada", "sin-imagen", "error"] as const).includes(
                l.imagen as never,
              )
                ? (l.imagen as Exito["logos"][number]["imagen"])
                : "sin-imagen",
              ...(l.detalle ? { detalle: l.detalle } : {}),
            })),
          };
        }
        if (r.estado === "error")
          throw new RechazoDelPuntoDeVenta(
            textoDelEstado({ estado: "error", resultado: res }, 0),
            res && !res.ok ? res.tipo : undefined,
            res && !res.ok ? detallesEnClaro(res.detalles) : [],
          );
        if (!callado)
          setEstado({
            fase: "en-cola",
            texto: textoDelEstado(
              r.estado === "desconocido" ? null : { estado: r.estado, resultado: res },
              Date.now() - inicio,
            ),
          });
      }
    },
    [],
  );

  /* `previo` = el pedido YA quedó (hay folio) y sólo se reenvía para que el
   * bridge vuelva a subir las imágenes en error: el folio no se suelta ni la
   * caja pasa por «mandando»; si el reintento falla, queda como estaba. */
  const mandar = useCallback(
    async (previo?: Exito) => {
      if (!llave || enVuelo.current || LLAVES_EN_VUELO.has(llave)) return;
      /* De otra cuenta: ni solo ni con el botón (se revisa al momento de mandar). */
      const guardado = leerPorEnviar();
      if (
        !previo &&
        guardado?.llave === llave &&
        queHacerAlRetomar(guardado).accion === "esperar-a-su-cuenta"
      )
        return;
      enVuelo.current = true;
      LLAVES_EN_VUELO.add(llave);
      const callado = previo !== undefined;
      if (callado) setReintentoDeImagen("mandando");
      else {
        /* Otro envío: la pantalla de envío vuelve aunque se hubiera cerrado. */
        setCerradaAMano(false);
        setEstado({ fase: "mandando" });
      }
      const ctl = new AbortController();
      const reloj = setTimeout(() => ctl.abort(), TIEMPO_LIMITE_MS);
      try {
        /* Otra laptop (la ruta ya eligió el puente remoto): directo al buzón, que
         * es el camino durable de la escritura; el puente sólo lleva lecturas. */
        if (!URL_DEL_BRIDGE || rutaAlBridge.vigente() === "puente") {
          clearTimeout(reloj);
          const r = await porElBuzon(
            llave,
            { idempotencia: llave, json, imagenes, ...clienteNuevo, sesion: firmaDeLaSesion() },
            callado,
          );
          recordar(llave, r);
          setEstado({ fase: "listo", r });
          if (callado) setReintentoDeImagen(null);
          return;
        }
        /* SIN BRIDGE A LA MANO, POR EL BUZÓN (2026-10-24): producción trae
         * `VITE_ERP_BRIDGE_URL=127.0.0.1:8787`, que sólo existe en la PC de
         * Sistemas. En otra máquina (la laptop de Diego) el fetch falla por red:
         * entonces el pedido se va por el buzón. La MISMA llave de idempotencia
         * evita que se duplique si el directo sí hubiera llegado. */
        let res: Response;
        try {
          res = await fetch(`${URL_DEL_BRIDGE}/erp/pedido-pv`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              idempotencia: llave,
              json,
              imagenes,
              ...clienteNuevo,
              sesion: firmaDeLaSesion(),
            }),
            signal: ctl.signal,
          });
        } catch (e) {
          if (!(e instanceof TypeError)) throw e;
          clearTimeout(reloj);
          const r = await porElBuzon(
            llave,
            { idempotencia: llave, json, imagenes, ...clienteNuevo, sesion: firmaDeLaSesion() },
            callado,
          );
          recordar(llave, r);
          setEstado({ fase: "listo", r });
          if (callado) setReintentoDeImagen(null);
          return;
        }
        const cuerpo: unknown = await res.json().catch(() => null);
        const r = RespuestaZ.safeParse(cuerpo);
        if (!r.success)
          throw new Error(`El ERP contestó algo que no se entiende (HTTP ${res.status}).`);
        if (!r.data.ok)
          throw new RechazoDelPuntoDeVenta(
            r.data.error.mensaje,
            r.data.error.tipo,
            detallesEnClaro(r.data.error.detalles),
          );
        recordar(llave, r.data);
        setEstado({ fase: "listo", r: r.data });
        if (callado) setReintentoDeImagen(null);
      } catch (e) {
        /* La causa técnica va a la consola; la pantalla de envío sólo dice qué
         * hacer en el mostrador. */
        console.warn(
          `[envio-pv] ${e instanceof RechazoDelPuntoDeVenta ? `rechazo ${e.tipo ?? "sin tipo"}: ` : ""}${
            e instanceof Error ? e.message : String(e)
          }`,
        );
        /* El pedido ya tenía folio: un reintento de imagen fallido no lo borra. */
        if (callado) {
          setReintentoDeImagen("fallo");
          return;
        }
        setEstado({
          fase: "fallo",
          mensaje:
            e instanceof DOMException && e.name === "AbortError"
              ? "El ERP tardó demasiado en contestar. Reintenta: no se duplica el pedido."
              : e instanceof RechazoDelPuntoDeVenta
                ? e.message
                : leerError(e)
                  ? `${leerError(e)!.mensaje.trim()} El pedido sigue en esta tablet: reintenta, no se duplica.`
                  : esFallaDeRed(e)
                    ? MENSAJE_SIN_CONEXION
                    : e instanceof Error
                      ? e.message
                      : "No se pudo hablar con el ERP.",
          ...(e instanceof RechazoDelPuntoDeVenta ? { tipo: e.tipo, detalles: e.detalles } : {}),
        });
      } finally {
        clearTimeout(reloj);
        enVuelo.current = false;
        LLAVES_EN_VUELO.delete(llave);
      }
    },
    [llave, json, imagenes, clienteNuevo, porElBuzon],
  );

  /* Listo al llegar: sale solo, una vez. En un navegador automatizado (las
   * pruebas e2e corren en esta misma PC, con el bridge vivo) NUNCA sale solo:
   * cada corrida levantaría pedidos reales en PRUEBAS. Ahí queda el botón. */
  useEffect(() => {
    if (estado.fase !== "esperando" || bloqueo || autoIntentado.current) return;
    /* La capa que sale de la Escena no manda: el comprobante vivo ya lo hace. */
    if (saliendo) return;
    if (consultandoExistencias && !esperaVencida) return;
    if (typeof navigator !== "undefined" && navigator.webdriver) return;
    /* De otra cuenta no sale solo, y no gasta el intento automático: cuando
     * entre quien lo levantó, sale. Se pregunta aquí (y no sólo en `bloqueo`)
     * porque la sesión puede fijarse después del primer render. */
    if (sesion === undefined) return;
    const guardado = leerPorEnviar();
    if (guardado?.llave === llave && queHacerAlRetomar(guardado).accion === "esperar-a-su-cuenta")
      return;
    autoIntentado.current = true;
    setAutoGastado(true);
    void mandar();
  }, [
    estado.fase,
    bloqueo,
    mandar,
    saliendo,
    consultandoExistencias,
    esperaVencida,
    sesion,
    llave,
  ]);

  /* EN SILENCIO CUANDO TODO SALE BIEN (Diego, 2026-10-26: «en la pantalla del
   * pedido levantado no muestres […] Punto de venta (PRUEBAS) Pedido PB…
   * Logotipo … imagen subida»). Mandando, en cola o listo, la caja no se ve
   * (el texto sigue para lectores de pantalla y pruebas). Se ve sólo lo que
   * pide una mano: un error con «Reintentar», un bloqueo o el botón manual. */
  /* Retomado tras una recarga, la caja SÍ se ve: la colaboradora tiene que
   * saber si el pedido ya estaba en el punto de venta o si se volvió a mandar. */
  /* Si el pedido no quedó copiado en la tablet, la caja se ve hasta el folio:
   * una recarga antes lo perdería. */
  const sinCopiaPendiente = sinCopiaEnTablet && estado.fase !== "listo";
  /* SIN «PANTALLA DE ERROR UN INSTANTE» (sucursal, 21-dic-2026): mientras el
   * envío automático espera las existencias la caja también va en silencio
   * —antes se veía con sus pendientes y «Mandar al punto de venta» hasta que
   * salía—, y lo que se ve es la pantalla de envío. `lib/pantalla-de-envio.ts`. */
  const pinta = queSePinta({
    fase: estado.fase,
    pideUnaMano:
      recuperadoTrasRecarga ||
      sinCopiaPendiente ||
      !!avisoDeImagen ||
      !!avisoDeLectura ||
      !!deOtraCuenta,
    autoSaldra: !!llave && !autoGastado,
    automatizado: navegadorAutomatizado(),
    saliendo,
    veniaAbierta: abiertaDesde !== null,
    cerradaAMano,
    msVisible: abiertaDesde === null ? 0 : Math.max(0, ahora - abiertaDesde),
    folio: folioPv,
    tipoDeRechazo,
    reintentarSirve,
  });
  /* La imagen sin subir y el cierre por lectura nunca van en silencio: ya lo
   * dice `pideUnaMano`, y aquí queda escrito otra vez a propósito. */
  const enSilencio = pinta.caja === "silencio" && !avisoDeImagen && !avisoDeLectura;
  const pantallaAbierta = pinta.pantalla !== null;
  useEffect(() => {
    if (!pantallaAbierta || abiertaDesde !== null) return;
    const t = Date.now();
    setAbiertaDesde(t);
    setAhora(t);
  }, [pantallaAbierta, abiertaDesde]);
  const avisoDeAlmacen = pinta.avisoDeAlmacen;
  useEffect(() => {
    if (!saliendo) onPinta?.({ pantallaAbierta, avisoDeAlmacen });
  }, [pantallaAbierta, avisoDeAlmacen, onPinta, saliendo]);
  const verElPedido = () => {
    setCerradaAMano(true);
    setAbiertaDesde(null);
  };
  const reintentarDesdeLaPantalla = () => {
    const t = Date.now();
    setAbiertaDesde(t);
    setAhora(t);
    void mandar();
  };
  return (
    <>
      {pinta.pantalla && (
        <PantallaDeEnvio
          pantalla={pinta.pantalla}
          onReintentar={reintentarDesdeLaPantalla}
          onCorregir={onCorregir}
          onSiguienteCliente={onSiguienteCliente}
          onVerElPedido={verElPedido}
        />
      )}
      <section
        data-testid="envio-al-punto-de-venta"
        data-en-silencio={enSilencio ? "si" : undefined}
        className={
          enSilencio ? "sr-only" : "mt-4 rounded-xl border border-border bg-card p-4 text-sm"
        }
        aria-live="polite"
      >
        <h3 className="font-bold text-foreground">Punto de venta ({sucursalDelEnvio()})</h3>
        {sinCopiaPendiente && (
          <p
            data-testid="envio-pv-sin-copia"
            className="mt-1 text-xs font-semibold text-destructive"
          >
            Este pedido no quedó guardado en la tablet: no recargues la página hasta que tenga folio
            del punto de venta.
          </p>
        )}
        {recuperadoTrasRecarga && (
          <p data-testid="envio-pv-recuperado" className="mt-1 text-xs text-muted-foreground">
            {estado.fase === "listo"
              ? "Pedido recuperado tras recargar la página: ya estaba en el punto de venta, no se volvió a mandar."
              : deOtraCuenta
                ? "Pedido recuperado tras recargar la página: faltaba mandarlo al punto de venta."
                : "Pedido recuperado tras recargar la página: faltaba mandarlo al punto de venta. Se manda con la misma llave, no se duplica."}
          </p>
        )}

        {estado.fase === "listo" ? (
          <div data-testid="envio-pv-listo" className="mt-2 space-y-1">
            <p className="flex items-center gap-2 font-semibold text-success">
              <Check className="size-4" aria-hidden="true" />
              Pedido {estado.r.serie} {Number(estado.r.folio)} en el punto de venta (
              {sucursalDelEnvio()})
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
            {avisoDeLectura && (
              <p
                data-testid="envio-pv-resuelto-por-lectura"
                role="alert"
                className="mt-2 flex items-start gap-2 font-semibold text-foreground"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {avisoDeLectura}
              </p>
            )}
            {avisoDeImagen && (
              <div data-testid="envio-pv-imagen-sin-subir" className="mt-2">
                <p role="alert" className="flex items-start gap-2 font-semibold text-destructive">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {avisoDeImagen}
                </p>
                {reintentoDeImagen === "fallo" && (
                  <p className="mt-1 text-xs text-foreground">
                    No se pudo reintentar ahora. El pedido sigue en el punto de venta; vuelve a
                    intentarlo o avisa a Sistemas para que suban la imagen.
                  </p>
                )}
                <button
                  type="button"
                  data-testid="reintentar-imagen-del-logotipo"
                  onClick={() => void mandar(estado.r)}
                  disabled={reintentoDeImagen === "mandando"}
                  className="touch mt-2 inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-primary disabled:opacity-50"
                >
                  <RotateCw className="size-4" aria-hidden="true" />
                  {reintentoDeImagen === "mandando"
                    ? "Reintentando…"
                    : "Reintentar el envío de la imagen"}
                </button>
              </div>
            )}
          </div>
        ) : estado.fase === "en-cola" ? (
          <div data-testid="envio-pv-en-cola" className="mt-2">
            <CargandoEnLinea texto={estado.texto} />
          </div>
        ) : estado.fase === "mandando" || enSilencio ? (
          <CargandoEnLinea className="mt-2" texto="Mandando el pedido al punto de venta…" />
        ) : (
          <>
            {estado.fase === "fallo" && (
              <p role="alert" className="mt-2 flex items-start gap-2 text-destructive">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {estado.mensaje}
              </p>
            )}
            {estado.fase === "fallo" && estado.detalles && estado.detalles.length > 0 && (
              <ul
                data-testid="envio-pv-detalles"
                className="mt-1 list-disc space-y-1 pl-4 text-xs text-foreground"
              >
                {estado.detalles.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
            {estado.fase === "fallo" && queHacerConElRechazo(estado.tipo) && (
              <p data-testid="envio-pv-que-hacer" className="mt-2 font-semibold text-foreground">
                {queHacerConElRechazo(estado.tipo)}
              </p>
            )}
            {porCaducar && (
              <p
                data-testid="envio-pv-por-caducar"
                role="alert"
                className="mt-2 font-semibold text-destructive"
              >
                {porCaducar}
              </p>
            )}
            {bloqueo && (
              <p
                data-testid={deOtraCuenta ? "envio-pv-de-otra-cuenta" : undefined}
                role={deOtraCuenta ? "alert" : undefined}
                className={
                  deOtraCuenta ? "mt-2 font-semibold text-foreground" : "mt-2 text-muted-foreground"
                }
              >
                {bloqueo}
              </p>
            )}
            {faltan.length > 0 && (
              <ul data-testid="envio-pv-faltan" className="mt-1 list-disc space-y-1 pl-4 text-xs">
                {faltan.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
            {plazos.length > 1 && reintentarSirve && (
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
            {reintentarSirve && !deOtraCuenta && (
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
            )}
          </>
        )}
      </section>
    </>
  );
}
