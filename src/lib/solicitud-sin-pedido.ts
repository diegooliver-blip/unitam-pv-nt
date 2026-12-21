import type { EntradaDelAlta } from "@/lib/alta-nt/armar";
import { logotipoDeAlta, LARGOS_PV, type GeneralPv } from "@/lib/erp/pedido-pv/logotipos";
import type { Pendiente } from "@/lib/erp/pedido-pv/tipos";

/* LA SOLICITUD DE LOGOTIPO SIN PEDIDO (comentario 12 de sucursal, 2026-12-21).
 *
 * Una digitalización sola ya no es un pedido: es la solicitud de logotipo del
 * NT (nombre → imagen → recorte/hilos → cliente y contacto → enviar), y regresa
 * el CÓDIGO del logotipo. Módulo PURO: arma el JSON con el MISMO armador de
 * `logotipos[]` del pedido (`logotipoDeAlta`), dice qué falta y lleva el estado
 * del envío. Sin React y sin almacén: una ventana de varias solicitudes en lote
 * se monta encima con un renglón por logotipo y una llamada por renglón.
 *
 * COBRO: en el ERP la solicitud no lleva cobro; la digitalización se cobra como
 * partida del primer pedido que use el logotipo. Aquí NO hay importe: sólo la
 * nota `COBRO_PENDIENTE` (decisión por omisión, pendiente de confirmar). */

export const NOMBRE_MAXIMO = LARGOS_PV.descripcion;
export const COBRO_PENDIENTE = "Digitalización pendiente de cobro: se cobra en el primer pedido que use este logotipo.";
export const MOTIVO_SP_NO_INSTALADO =
  "Pendiente de enviar: falta instalar la solicitud de logotipo en el punto de venta";
export const CODIGO_SP_NO_INSTALADO = "SP_NO_INSTALADO";

/** Dónde irá el logotipo (opcional): las llaves de `Pedlogos[]` que el SP usa
 *  para las posiciones. */
export type PosicionSolicitada = {
  clave: string;
  cve_posic: string;
  cve_linea: string;
  cve_sublinea: string;
};

/** Lo que captura la pantalla. `alta` es la MISMA entrada del alta del pedido
 *  (`entradaDesdeEleccion` / `entradaDesdeResultado`). */
export type EntradaDeSolicitud = {
  /** El nombre del logotipo: obligatorio, primer campo, 60 caracteres. */
  nombre: string;
  alta: EntradaDelAlta;
  /** Sucursal, agente y usuario de la sesión; `cve_cte` del cliente elegido. */
  general: GeneralPv;
  posiciones?: readonly PosicionSolicitada[];
  /** JPG de 350 px en base64, si ya se armó. */
  jpg?: string | null;
};

export type LogotipoDeSolicitud = Omit<
  ReturnType<typeof logotipoDeAlta>["logotipo"],
  "pvlogoautorizacion" | "pvcatlogohil"
> & {
  autorizacion: { Celular: string; Correo: string };
  hilos: { cve_color: string; num: string }[];
  observacion: string;
};

/** El cuerpo de `POST /erp/solicitud-logotipo` sin llave ni sesión. `logotipos`
 *  tiene el MISMO esquema que `logotipos[]` del pedido, con un solo elemento. */
export type JsonDeSolicitud = {
  general: { cve_sucursal: string; cve_cte: string; agente: string; qgenera: string };
  logotipos: [LogotipoDeSolicitud];
  posiciones?: (PosicionSolicitada & { ref_logo: string })[];
};

export type SolicitudArmada = {
  json: JsonDeSolicitud;
  jpg: string | null;
  pendientes: Pendiente[];
  /** Nunca un importe: la nota del cobro pendiente. */
  cobro: { pendiente: true; nota: string };
};

export function armarSolicitud(e: EntradaDeSolicitud): SolicitudArmada {
  const nombre = e.nombre.trim();
  const { logotipo: l, pendientes } = logotipoDeAlta({ ...e.alta, descripcion: nombre }, 0);
  const { pvlogoautorizacion, pvcatlogohil, ...resto } = l;
  const observacion = [(e.alta as { observacion?: string }).observacion?.trim() ?? "", COBRO_PENDIENTE.toUpperCase()]
    .filter(Boolean)
    .join("\n")
    .replace(/\r?\n/g, "\r\n");
  const posiciones = (e.posiciones ?? []).map((p) => ({ ...p, ref_logo: l.ref_logo }));
  return {
    json: {
      general: {
        cve_sucursal: e.general.cve_sucursal,
        cve_cte: (e.general.cve_cte ?? "").trim(),
        agente: e.general.agente,
        qgenera: e.general.qgenera,
      },
      logotipos: [
        {
          ...resto,
          autorizacion: pvlogoautorizacion[0],
          hilos: pvcatlogohil.map((h) => ({ cve_color: h.cve_color, num: String(h.num) })),
          observacion,
        },
      ],
      ...(posiciones.length ? { posiciones } : {}),
    },
    jpg: e.jpg ?? null,
    pendientes,
    cobro: { pendiente: true, nota: COBRO_PENDIENTE },
  };
}

export type FaltaDeSolicitud = {
  /** Qué paso de la pantalla la resuelve. */
  paso: "nombre" | "imagen" | "bordado" | "cliente";
  que: string;
};

/** Lo mínimo para enviar, en palabras de mostrador. Vacío = se puede enviar. */
export function faltasDeSolicitud(e: EntradaDeSolicitud): FaltaDeSolicitud[] {
  const out: FaltaDeSolicitud[] = [];
  const nombre = e.nombre.trim();
  if (!nombre) out.push({ paso: "nombre", que: "Escribe el nombre del logotipo." });
  else if (nombre.length > NOMBRE_MAXIMO)
    out.push({ paso: "nombre", que: `El nombre pasa de ${NOMBRE_MAXIMO} caracteres.` });

  /* El ERP no admite mostrador en la solicitud (UscSolicitudLogotipo.cs:1954-1967). */
  if (e.alta.cliente.esMostrador || !(e.general.cve_cte ?? "").trim() || !e.alta.cliente.clave.trim())
    out.push({
      paso: "cliente",
      que: "La solicitud no puede ir a nombre de mostrador: captura a nombre de quién queda el logotipo.",
    });
  const cel = (e.alta.celular ?? "").replace(/\D/g, "");
  const correo = (e.alta.correo ?? "").trim();
  if (cel.length !== 10 && !correo.includes("@"))
    out.push({
      paso: "cliente",
      que: "Falta un celular de 10 dígitos o un correo para que el cliente autorice el diseño.",
    });

  const a = armarSolicitud(e);
  if (!a.jpg && a.json.logotipos[0].tieneImagen !== 1)
    out.push({ paso: "imagen", que: "Falta la imagen del logotipo." });
  const yaDicho = /descripcion|Celular|Correo|cve_cte/;
  for (const p of a.pendientes) {
    if (p.tipo !== "captura" && !/ancho|alto|tamano|num_hilos|tipo_logo/.test(p.campo)) continue;
    if (yaDicho.test(p.campo)) continue;
    out.push({ paso: "bordado", que: p.motivo });
  }
  return out;
}

/* ── El envío ───────────────────────────────────────────────────────────── */

export type EstadoDeSolicitud =
  | { estado: "borrador" }
  | { estado: "enviando" }
  /** El código del logotipo en el ERP (p. ej. PB421). Nunca simulado. */
  | { estado: "enviada"; codigo: string; imagen: string; repetida: boolean }
  /** Guardada completa en la tablet; se reintenta con la MISMA llave. */
  | { estado: "pendiente"; motivo: string; reintentable: true; codigo?: undefined }
  | { estado: "rechazada"; motivo: string; detalles: string[] };

/** El renglón de una ventana de solicitudes (una o varias en lote). */
export type RenglonDeSolicitud = {
  /** Llave de idempotencia: se genera UNA vez por renglón y no cambia al reintentar. */
  llave: string;
  entrada: EntradaDeSolicitud;
  envio: EstadoDeSolicitud;
};

export type RespuestaDelBridge = { status: number; cuerpo: unknown };
/** Cómo se habla con el bridge. Por omisión, `transporteDelBridge()`. */
export type Transporte = (
  ruta: "/erp/solicitud-logotipo",
  cuerpo: { idempotencia: string; json: JsonDeSolicitud; jpg?: string; sesion?: string },
) => Promise<RespuestaDelBridge>;

export type OpcionesDeEnvio = {
  llave: string;
  transporte?: Transporte;
  /** Lo que dijo `GET /erp/capacidades` (`solicitudDeLogotipo`). false = ni se
   *  intenta: queda pendiente. undefined = no se sabe; se intenta. */
  instalada?: boolean | undefined;
};

const pendiente = (motivo: string): EstadoDeSolicitud => ({
  estado: "pendiente",
  motivo,
  reintentable: true,
});

/** Lee la respuesta del bridge. NUNCA inventa un código y NUNCA cae a pedido. */
export function estadoDeLaRespuesta(r: RespuestaDelBridge): EstadoDeSolicitud {
  const c = (r.cuerpo ?? {}) as {
    ok?: boolean;
    repetido?: boolean;
    cve_logo?: unknown;
    logo?: { imagen?: unknown };
    error?: { codigo?: unknown; mensaje?: unknown; detalles?: unknown };
  };
  if (r.status === 200 && c.ok === true && typeof c.cve_logo === "string" && c.cve_logo.trim())
    return {
      estado: "enviada",
      codigo: c.cve_logo.trim(),
      imagen: String(c.logo?.imagen ?? "sin-imagen"),
      repetida: c.repetido === true,
    };
  if (r.status === 501 || c.error?.codigo === CODIGO_SP_NO_INSTALADO || r.status === 404)
    return pendiente(MOTIVO_SP_NO_INSTALADO);
  const mensaje = typeof c.error?.mensaje === "string" ? c.error.mensaje : "";
  if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 409 || r.status === 422)
    return {
      estado: "rechazada",
      motivo: mensaje || "El punto de venta no aceptó la solicitud.",
      detalles: Array.isArray(c.error?.detalles) ? c.error.detalles.map(String) : [],
    };
  return pendiente(mensaje || "Pendiente de enviar: no hubo respuesta del punto de venta");
}

export async function enviarSolicitud(
  sol: SolicitudArmada,
  op: OpcionesDeEnvio,
): Promise<EstadoDeSolicitud> {
  if (op.instalada === false) return pendiente(MOTIVO_SP_NO_INSTALADO);
  try {
    const transporte = op.transporte ?? (await transporteDelBridge());
    return estadoDeLaRespuesta(
      await transporte("/erp/solicitud-logotipo", {
        idempotencia: op.llave,
        json: sol.json,
        ...(sol.jpg ? { jpg: sol.jpg } : {}),
      }),
    );
  } catch {
    return pendiente("Pendiente de enviar: no hay conexión con el punto de venta");
  }
}

/** El transporte real: el bridge de la tablet, con la sesión firmada en el
 *  cuerpo. Se carga aparte para que este módulo siga siendo puro. */
export async function transporteDelBridge(): Promise<Transporte> {
  const [{ URL_DEL_BRIDGE }, { firmaDeLaSesion }] = await Promise.all([
    import("@/lib/erp/bridge-cliente"),
    import("@/lib/erp/identidad"),
  ]);
  return async (ruta, cuerpo) => {
    if (!URL_DEL_BRIDGE) throw new Error("sin bridge");
    const res = await fetch(`${URL_DEL_BRIDGE.replace(/\/+$/, "")}${ruta}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ ...cuerpo, sesion: firmaDeLaSesion() ?? undefined }),
    });
    return { status: res.status, cuerpo: await res.json().catch(() => null) };
  };
}

/* ── «Solicitudes de hoy»: bitácora local, sin datos personales ─────────── */

export type SolicitudDeHoy = { al: string; codigo: string; nombre: string; sucursal: string };
export const LLAVE_SOLICITUDES_DE_HOY = "pvnt:solicitudes-de-logotipo";

/** Sólo código, nombre del logotipo, sucursal y hora: ni cliente ni contacto.
 *  El logotipo mismo vive en pvcatlogotipos; aquí no se guarda copia. */
export function anotarSolicitudDeHoy(
  previas: readonly SolicitudDeHoy[],
  nueva: SolicitudDeHoy,
): SolicitudDeHoy[] {
  const dia = nueva.al.slice(0, 10);
  return [...previas.filter((s) => s.al.slice(0, 10) === dia && s.codigo !== nueva.codigo), nueva];
}
