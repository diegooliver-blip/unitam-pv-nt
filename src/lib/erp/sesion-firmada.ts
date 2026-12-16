/* LA SESIÓN OBLIGATORIA EN EL SERVIDOR · lo puro (auditoría de seguridad, 2026-12-14).
 *
 * El bridge firma la sesión al entrar (`bridge/sesion.ts`, `firmarSesion`):
 *   base64url(JSON {u: usuario, e: vence-en-ms}) + "." + base64url(HMAC-SHA256)
 * El navegador la manda en `X-Unitam-Sesion` en CADA función de servidor
 * (`sesion-en-cabecera.ts`). El servidor de Vercel NO tiene el secreto: aquí
 * se lee la forma y la vigencia; la firma la confirma el bridge
 * (`GET /erp/sesion/vigente`, `server/plataforma/sesion-del-bridge.server.ts`).
 *
 * Sin red, sin `process` y sin `Buffer`: lo prueba `evals/datos/reglas-sesion-obligatoria.ts`. */

export const CABECERA_DE_SESION = "X-Unitam-Sesion";
/** La firma que siembran las pruebas e2e (`e2e/entrar.ts`, `sembrarSesion`).
 *  Sólo vale con `AUTH_MODO=pruebas` en el servidor. */
export const FIRMA_DE_PRUEBA = "sesion-de-prueba";
export const USUARIO_DE_PRUEBA = "JBARRIOS";
export const SUCURSAL_DE_PRUEBAS = "PRUEBAS";
const MAX_FIRMA = 600;

export type ModoDeAuth = "obligatorio" | "pruebas";

/** `AUTH_MODO`: sin definir o mal escrito = "obligatorio". "pruebas" sólo si
 *  se declara tal cual y NUNCA en el despliegue de producción de Vercel.
 *  ("registrar", el valor viejo que dejaba pasar al anónimo, ya no existe.) */
export function modoDeAuth(env: Record<string, string | undefined>): ModoDeAuth {
  const v = (env["AUTH_MODO"] ?? "").trim().toLowerCase();
  if (v === "pruebas" && (env["VERCEL_ENV"] ?? "").trim().toLowerCase() !== "production")
    return "pruebas";
  return "obligatorio";
}

/* ── LA TABLA PÚBLICO / PROTEGIDO ────────────────────────────────────────────
 * Por nombre de la función de servidor. LO QUE NO ESTÁ AQUÍ ES PROTEGIDO: una
 * función nueva nace exigiendo sesión. Cada pública dice qué la defiende. */
export const FUNCIONES_PUBLICAS: Readonly<Record<string, string>> = {
  /* El celular del cliente (sin cuenta) al leer el QR. */
  publicarLogo: "QR registrado por una tablet con sesión, vigente 10 min, tope de subidas por QR",
  estadoDelRelevo: "sólo dice si hay almacén compartido; no revela datos",
  /* Antes de iniciar sesión. */
  salud: "salud del ERP, sin datos del negocio",
  erpConfigurado: "un sí/no de configuración",
  /* Paneles internos: su propia clave (`PANEL_INTERNO_CLAVE`) en cada llamada. */
  entrarAlPanelDeCaracteristicas: "clave del panel + contador único de fallos",
  publicarCaracteristica: "clave del panel + contador único de fallos",
  importarCaracteristicas: "clave del panel + contador único de fallos",
  historialDeCaracteristicas: "clave del panel + contador único de fallos",
  listarTiemposDePedidos: "clave del panel + contador único de fallos",
};

export const esFuncionPublica = (fn: string): boolean =>
  Object.prototype.hasOwnProperty.call(FUNCIONES_PUBLICAS, fn);

/** Rutas HTTP fuera de las funciones de servidor, y con qué se defienden
 *  (documental: las atiende `src/server.ts`). */
export const RUTAS_HTTP: Readonly<Record<string, string>> = {
  "/api/buzon-pv": "llave propia del bridge (BUZON_PV_LLAVE)",
  "/api/puente/registro": "llave propia del bridge (ERP_PUENTE_LLAVE)",
  "/api/puente/erp/*": "sesión en cabecera (la exige el bridge) + lista blanca de caminos",
  "/api/relevo-logo": "sesión en cabecera (otro servidor reenvía la de su tablet) + límite por IP",
  "/api/caracteristicas-de-prenda": "pública, sólo lectura, sin datos de clientes",
  "/subir/$sesion": "pública: la página del celular",
};

/* ── Leer la firma ───────────────────────────────────────────────────────── */

export type SesionLeida = { usuario: string; vence: number };
export type MotivoSinSesion = "ausente" | "forma" | "vencida" | "revocada";

function deBase64Url(s: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return decodeURIComponent(
      Array.from(b, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""),
    );
  } catch {
    return null;
  }
}

/** Forma y vigencia LEGIBLE de la firma. No comprueba el HMAC (no hay secreto
 *  aquí): eso es del bridge. */
export function leerSesionFirmada(
  firma: string | null | undefined,
  ahora: number,
): { ok: true; sesion: SesionLeida } | { ok: false; motivo: MotivoSinSesion } {
  const f = (firma ?? "").trim();
  if (!f) return { ok: false, motivo: "ausente" };
  if (f.length > MAX_FIRMA) return { ok: false, motivo: "forma" };
  const [cuerpo, hmac, sobra] = f.split(".");
  if (!cuerpo || !hmac || sobra !== undefined) return { ok: false, motivo: "forma" };
  /* HMAC-SHA256 = 32 bytes = 43 caracteres en base64url sin relleno. */
  if (!/^[A-Za-z0-9_-]{43}$/.test(hmac)) return { ok: false, motivo: "forma" };
  const texto = deBase64Url(cuerpo);
  if (texto === null) return { ok: false, motivo: "forma" };
  let d: { u?: unknown; e?: unknown };
  try {
    d = JSON.parse(texto) as { u?: unknown; e?: unknown };
  } catch {
    return { ok: false, motivo: "forma" };
  }
  if (!d || typeof d !== "object") return { ok: false, motivo: "forma" };
  if (typeof d.u !== "string" || d.u.length < 1 || d.u.length > 15 || d.u.trim() !== d.u)
    return { ok: false, motivo: "forma" };
  if (typeof d.e !== "number" || !Number.isFinite(d.e)) return { ok: false, motivo: "forma" };
  if (d.e <= ahora) return { ok: false, motivo: "vencida" };
  return { ok: true, sesion: { usuario: d.u, vence: d.e } };
}

/* ── La decisión ─────────────────────────────────────────────────────────── */

/** Lo que contestó el bridge a `GET /erp/sesion/vigente`.
 *  `null` = no se le pudo preguntar (no lo anuncia todavía o no contestó). */
export type VeredictoDelBridge =
  { vigente: true; usuario: string; sucursales: string[] | null } | { vigente: false } | null;

export type SesionValidada = {
  usuario: string;
  vence: number;
  /** ¿La confirmó el bridge (firma real) o sólo se leyó su forma? */
  confirmada: boolean;
  /** Las sucursales de la cuenta según el bridge; `null` = no se sabe aquí
   *  (el bridge vuelve a juzgar al escribir, `bridge/pedido-pv.ts`). */
  sucursales: string[] | null;
  dePrueba: boolean;
};

export type DecisionDeAcceso =
  | { permitido: true; sesion: SesionValidada | null; publica: boolean }
  | { permitido: false; motivo: MotivoSinSesion };

const alto = (v: string) => v.trim().toUpperCase();

/** ¿Pasa esta llamada? Pura: quien llama trae ya el veredicto del bridge. */
export function decidirAcceso(d: {
  fn: string;
  firma: string | null | undefined;
  ahora: number;
  modo: ModoDeAuth;
  bridge: VeredictoDelBridge;
  /** `AUTH_SESION_ESTRICTA=1`: sin confirmación del bridge no se pasa. */
  estricta?: boolean;
}): DecisionDeAcceso {
  const publica = esFuncionPublica(d.fn);
  const sesion = validarSesion(d);
  if (sesion.ok) return { permitido: true, sesion: sesion.sesion, publica };
  if (publica) return { permitido: true, sesion: null, publica: true };
  return { permitido: false, motivo: sesion.motivo };
}

export function validarSesion(d: {
  firma: string | null | undefined;
  ahora: number;
  modo: ModoDeAuth;
  bridge: VeredictoDelBridge;
  estricta?: boolean;
}): { ok: true; sesion: SesionValidada } | { ok: false; motivo: MotivoSinSesion } {
  const f = (d.firma ?? "").trim();
  if (d.modo === "pruebas" && f === FIRMA_DE_PRUEBA) {
    return {
      ok: true,
      sesion: {
        usuario: USUARIO_DE_PRUEBA,
        vence: d.ahora + 60_000,
        confirmada: false,
        sucursales: null,
        dePrueba: true,
      },
    };
  }
  const leida = leerSesionFirmada(f, d.ahora);
  if (!leida.ok) return leida;
  if (d.bridge === null) {
    if (d.estricta) return { ok: false, motivo: "revocada" };
    return {
      ok: true,
      sesion: { ...leida.sesion, confirmada: false, sucursales: null, dePrueba: false },
    };
  }
  if (!d.bridge.vigente) return { ok: false, motivo: "revocada" };
  /* El usuario es el que dice el BRIDGE (verificó el HMAC), no el legible. */
  if (alto(d.bridge.usuario) !== alto(leida.sesion.usuario)) return { ok: false, motivo: "forma" };
  return {
    ok: true,
    sesion: {
      usuario: alto(d.bridge.usuario),
      vence: leida.sesion.vence,
      confirmada: true,
      sucursales: d.bridge.sucursales ? d.bridge.sucursales.map(alto).filter(Boolean) : null,
      dePrueba: false,
    },
  };
}

/* ── El pedido contra la sesión (hallazgos C y E) ────────────────────────── */

/** La sucursal del pedido tiene que ser de la cuenta. PRUEBAS vale siempre:
 *  es donde cae el pedido mientras el ERP no guarda en la sucursal real
 *  (`sucursalDelEnvio`, identidad.ts) y no es una sucursal de venta. Si el
 *  bridge no dijo las sucursales (`null`), aquí no se puede juzgar y decide él
 *  al escribir (`autorizar`, bridge/pedido-pv.ts). */
export function sucursalDelPedidoPermitida(
  sesion: Pick<SesionValidada, "sucursales">,
  sucursal: string,
): boolean {
  const s = alto(sucursal);
  if (!s) return false;
  if (s === SUCURSAL_DE_PRUEBAS) return true;
  if (sesion.sucursales === null) return true;
  return sesion.sucursales.includes(s);
}

export const MENSAJE_SUCURSAL_AJENA =
  "La sucursal del pedido no es de la cuenta que inició sesión. Cambia de sucursal o vuelve a entrar.";

/** Si el cuerpo dice quién captura, tiene que ser quien inició sesión. */
export function usuarioDelCuerpoCoincide(
  sesion: Pick<SesionValidada, "usuario">,
  delCuerpo: string | null | undefined,
): boolean {
  const c = alto(delCuerpo ?? "");
  return c === "" || c === alto(sesion.usuario);
}

/* ── El respaldo que cierra (hallazgo D) ─────────────────────────────────── */

/** Las listas que el ERP da a cualquier cliente (`listas-del-cliente.ts`). Con
 *  la prioridad leída de la COPIA (el ERP no contestó) sólo éstas levantan. */
export const MENSAJE_ERP_SIN_CONFIRMAR_LISTA =
  "El ERP no contesta: no se puede confirmar que el cliente tenga esa lista. Reintenta en un momento o levanta con una lista para todos.";
export const MENSAJE_ERP_SIN_CONFIRMAR_PRECIO =
  "El ERP no contesta: no se puede confirmar el precio de hoy. Reintenta en un momento.";

/* ── El relevo del QR entre servidores (2026-12-15) ──────────────────────── */

/** Con qué se presenta el servidor de IIS ante el sitio público al recoger lo
 *  que subió el celular. La sesión de su tablet la firmó SU bridge, con un
 *  secreto que el sitio público no conoce: sin esta llave contestaba 401 y el
 *  QR nunca quedaba registrado («Este código ya no está activo»). La misma en
 *  `RELEVO_LLAVE_SERVIDOR` de los dos lados; quien la trae ya validó a su
 *  tablet contra su propio bridge (`consultarLogo` es función protegida). */
export const CABECERA_LLAVE_DEL_RELEVO = "x-unitam-relevo";
const LARGO_MINIMO_DE_LA_LLAVE_DEL_RELEVO = 32;

export function llaveDelRelevo(env: Record<string, string | undefined>): string | null {
  const v = (env["RELEVO_LLAVE_SERVIDOR"] ?? "").trim();
  return v.length >= LARGO_MINIMO_DE_LA_LLAVE_DEL_RELEVO ? v : null;
}

/** ¿La llave que trae la petición es la de este servidor? Sin llave puesta
 *  (o corta) nadie pasa por aquí. Comparación en tiempo constante. */
export function llaveDelRelevoValida(
  traida: string | null | undefined,
  env: Record<string, string | undefined>,
): boolean {
  const esperada = llaveDelRelevo(env);
  const t = (traida ?? "").trim();
  if (!esperada || t.length !== esperada.length) return false;
  let distinto = 0;
  for (let i = 0; i < esperada.length; i++) distinto |= t.charCodeAt(i) ^ esperada.charCodeAt(i);
  return distinto === 0;
}

/* ── El QR registrado (hallazgo B) ───────────────────────────────────────── */

export const MAX_PUBLICACIONES_POR_QR = 24;
export const MENSAJE_QR_SIN_REGISTRO =
  "Este código ya no está activo. Pide que abran de nuevo el código en la tablet y vuelve a leerlo.";

/** ¿Este QR acepta otra subida? `registrado` = lo abrió una tablet con sesión
 *  y sigue vigente; `publicadas` = cuántas lleva. */
export function qrAceptaPublicacion(registrado: boolean, publicadas: number): boolean {
  return registrado && publicadas < MAX_PUBLICACIONES_POR_QR;
}

/* ── El contador único de fallos del panel (hallazgo F) ──────────────────── */

export const MAX_FALLOS_DEL_PANEL = 8;
export const VENTANA_FALLOS_DEL_PANEL_MS = 15 * 60_000;
export const MENSAJE_PANEL_BLOQUEADO =
  "Demasiados intentos con la clave equivocada. Espera 15 minutos.";

/** Marcas de tiempo de los fallos → ¿se puede intentar otra vez? */
export function panelAdmiteIntento(fallos: readonly number[], ahora: number): boolean {
  return (
    fallos.filter((t) => ahora - t < VENTANA_FALLOS_DEL_PANEL_MS).length < MAX_FALLOS_DEL_PANEL
  );
}

/* ── ¿Cuándo el respaldo CIERRA? (hallazgo D) ────────────────────────────────
 * Si este servidor TIENE camino al ERP (`ERP_API_URL` + `ERP_API_KEY`) y el ERP
 * no contesta, no se levanta con la copia: ni lista privilegiada ni precio
 * viejo. Si el servidor NO tiene camino al ERP (despliegue donde la tablet le
 * habla directo al bridge), cerrar dejaría el mostrador parado siempre y sin
 * ganar nada —nadie de fuera puede provocar ese estado—: ahí sigue la copia
 * DECLARADA y quien juzga lista y precio es el bridge al escribir
 * (`bridge/pedido-pv.ts`). `RESPALDO_ERP=cerrado` lo cierra también ahí. */
export function respaldoCierra(env: Record<string, string | undefined>): boolean {
  if ((env["RESPALDO_ERP"] ?? "").trim().toLowerCase() === "cerrado") return true;
  return !!(env["ERP_API_URL"] ?? "").trim() && !!(env["ERP_API_KEY"] ?? "").trim();
}

/** La prioridad con que se juzgan las listas: la viva; con la copia y el
 *  respaldo cerrado, la de un cliente sin privilegios (sólo listas para todos). */
export function prioridadQueJuzga<P extends number | null>(
  p: { prioridad: P; distribuidorAutorizado: boolean; origen: "erp" | "copia" },
  cierra: boolean,
): { prioridad: P | null; distribuidorAutorizado: boolean; degradada: boolean } {
  if (p.origen === "copia" && cierra)
    return { prioridad: null, distribuidorAutorizado: false, degradada: true };
  return {
    prioridad: p.prioridad,
    distribuidorAutorizado: p.distribuidorAutorizado,
    degradada: false,
  };
}

/** ¿Algún precio saldría de la copia? (`null` en la tabla = el ERP no contestó.) */
export function hayPrecioSinConfirmar(tabla: ReadonlyMap<string, unknown | null>): boolean {
  for (const v of tabla.values()) if (v === null) return true;
  return false;
}
