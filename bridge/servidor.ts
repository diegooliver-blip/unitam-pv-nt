import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { ventasPorModelo, ventasResumen } from "./consultas-ventas";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import { crearApiV1, PREFIJO_V1, type ApiV1 } from "./api-v1";
import { extraerLlave, SCOPES, verificarLlave, type RegistroDeLlave } from "./llaves";
import {
  crearSemaforos,
  ErrorOcupado,
  FallosDeFlete,
  FallosDeSesion,
  LimiteDePeticiones,
  topeDeGetPorMinuto,
  type Semaforos,
} from "./resiliencia";
import {
  cargarEnvLocal,
  leerConfig,
  registrarSecreto,
  sanearMensaje,
  type ConfigBridge,
} from "./config";
import { dirname, join } from "node:path";
import {
  firmarSesion,
  leerSesionFirmada,
  revocarSesion,
  secretoDeSesiones,
  usarArchivoDeRevocadas,
  usuarioDeSesionFirmada,
} from "./sesion";
import { enmascararRfc } from "./consultas-clientes";
import { crearServicio, type Salida, type Servicio } from "./servicio";
import { EjecutorSimulado } from "./simulado";
import { EjecutorSql, ErrorDeRed } from "./sql";
import { salidaSaludEscritura } from "./pool-firme";
import { configImagen } from "./logotipos-imagen";
import { arrancarSondeoDelBuzon, esEnsayo } from "./buzon";
import { arrancarPuenteRemoto, diagnosticoDeRedLocal, llaveDelPuenteValida } from "./puente-remoto";
import {
  CABECERA_CLIENTE_DEL_PUENTE,
  CABECERA_LLAVE_DEL_PUENTE,
  RUTA_PING_DEL_PUENTE,
  RUTA_RED_DEL_PUENTE,
} from "@/lib/erp/puente-remoto";
import { legadoDeLogotipos } from "./consultas-logotipos";
import {
  claveDeRutaContorno,
  claveDeRutaImagen,
  contornoDelLogotipo,
  imagenDelLogotipo,
  imagenDePosicion,
  rutaImagenDePosicion,
} from "./logotipos-lectura";
import { AccesoAltaClienteSql, esAltaReal } from "./alta-cliente";
import {
  AccesoSolicitudSql,
  CODIGO_SP_NO_INSTALADO,
  crearEnvioSolicitud,
  MENSAJE_SP_NO_INSTALADO,
  type EnvioSolicitud,
} from "./solicitud-logotipo";
import {
  AccesoPedidoPvSql,
  crearEnvioPedidoPv,
  rutaRegistroPedidosPv,
  TOPE_CUERPO_PEDIDO,
  type EnvioPedidoPv,
} from "./pedido-pv";

/* EL BRIDGE DEL ERP (v41 · 7-A) · servicio HTTP de SOLO LECTURA.
 *
 *   npx tsx bridge/servidor.ts            (puerto ERP_BRIDGE_PUERTO, default 8787)
 *   ERP_BRIDGE_SIMULADO=1 npx tsx bridge/servidor.ts   (sin VPN, fixtures)
 *
 * API v1 (`/api/v1/*`, bridge/api-v1.ts): llave obligatoria (Authorization: Bearer
 * o X-Api-Key), scope por ruta, sucursal de la llave, límite por llave. Los
 * `/erp/*` viejos también exigen llave; ERP_BRIDGE_LEGADO_SIN_LLAVE=1 los
 * deja abiertos durante la migración (interruptor temporal, apagado por omisión).
 *
 * Rutas viejas (GET, salvo POST /erp/autorizar-flete y POST /erp/pedido-pv —la única que
 * ESCRIBE en el ERP: Usp_InsPedidoPv en la sucursal de quien inició sesión, bridge/pedido-pv.ts—): /erp/health, /erp/clientes?q=, /erp/cliente/:clave, /erp/sucursales,
 * /erp/productos, /erp/familias, /erp/articulo/:sku, /erp/reglas/mangas?sku=, /erp/tipos-prenda,
 * /erp/tipo-prenda/:sku, /erp/vistas?clase=&idTipoPrenda=…, /erp/posiciones?vista=…,
 * /erp/cliente/:clave/pedidos?n=5, /erp/pedido/:serie/:folio (v45, historial),
 * /erp/salud-escritura (v7: SELECT 1 + permiso de EXECUTE por el pool de ESCRITURA; 200/503).
 * CORS solo para los orígenes de ERP_BRIDGE_ORIGENES (coma separada; un `*` vale por
 * un tramo de subdominio sin puntos, para las vistas previas de Vercel, cuyo dominio
 * cambia en cada despliegue); preflight de
 * otro origen → 403. gzip si el cliente lo acepta. 429 si una IP pasa de
 * `topeDeGetPorMinuto` GET/min (3000). `?fresco=1` en articulo, productos y cliente salta la caché.
 * Ver bridge/README.md.
 */

/** La llave interna del alias `/erp/v1/*`: sólo lectura, todas las sucursales. */
export const LLAVE_DEL_ALIAS: RegistroDeLlave = {
  id: "alias-erp-v1",
  nombre: "Alias /erp/v1 sin llave (temporal, como /erp/*)",
  scopes: SCOPES.filter(
    (s) => s !== "logotipos:imagen" && s !== "flete:autorizar" && s !== "ventas:leer",
  ),
  sucursales: [],
  creada: "2026-10-27",
  expira: "2099-12-31",
  revocada: false,
  /* V8: el alias lo comparten TODAS las tablets (precios, existencias, modelos,
   * hilos…). Con 600/min para todas juntas, tres mostradores lo agotaban y los
   * precios caían a la copia. Ahora se cuenta por tablet (ver `apiLegado.manejar`)
   * con el mismo tope que `/erp/*`. */
  rpm: topeDeGetPorMinuto(),
};

/** Respuestas más chicas que esto no se comprimen (el gzip no paga). */
const GZIP_DESDE = 1024;

/** La ruta como se registra en el log: sin SKU, sin clave de cliente, sin query. */
export function rutaParaLog(ruta: string): string {
  return ruta
    .replace(/^\/erp\/articulo\/.+$/, "/erp/articulo/:sku")
    .replace(/^\/erp\/tipo-prenda\/.+$/, "/erp/tipo-prenda/:sku")
    .replace(/^\/erp\/cliente\/[^/]+\/pedidos$/, "/erp/cliente/:clave/pedidos")
    .replace(/^\/erp\/cliente\/[^/]+$/, "/erp/cliente/:clave")
    .replace(/^\/erp\/pedido\/.+$/, "/erp/pedido/:serie/:folio");
}

export interface OpcionesServidor {
  /** Router de /api/v1; por omisión uno nuevo sobre `servicio`. */
  api?: ApiV1;
  simulado?: boolean;
  verificar?: (cabecera: string | undefined) => RegistroDeLlave | null;
  /** `/erp/*` sin llave (ERP_BRIDGE_LEGADO_SIN_LLAVE=1). Temporal. */
  legadoSinLlave?: boolean;
  /** Router del alias `/erp/v1/*` (sólo con `legadoSinLlave`); por omisión uno nuevo. */
  apiLegado?: ApiV1;
  /** Archivo JSONL de la bitácora de la API v1 (null = sin bitácora). */
  bitacora?: string | null;
  /** POST /erp/pedido-pv (null/ausente = 503: sin SQL o en simulado). */
  pedidoPv?: EnvioPedidoPv | null;
  /** POST /erp/solicitud-logotipo (null/ausente = 501 SP_NO_INSTALADO: nunca un pedido). */
  solicitudLogo?: EnvioSolicitud | null;
  /** Puerto del puente remoto: TODA petición exige esta llave (x-puente-llave). */
  llaveDelPuente?: string | null;
  /** Fallos de la contraseña del flete; por omisión el del proceso (lo
   *  comparten el puerto local y el del puente). */
  fallosDeFlete?: FallosDeFlete;
  /** Fallos del inicio de sesión (por equipo, por usuario y globales). */
  fallosDeSesion?: FallosDeSesion;
  /** Topes de concurrencia por tipo de consulta; por omisión los del proceso. */
  semaforos?: Semaforos;
  /** Cómo se espera el retardo del inicio de sesión (las pruebas no esperan). */
  esperar?: (ms: number) => Promise<void>;
  /** Secreto con que se firman las sesiones (`bridge/sesion.ts`). Sin él, el
   *  inicio de sesión no entrega firma (pruebas viejas). */
  secretoDeSesion?: string | null;
  /** GET /erp/salud-escritura (bridge/pool-firme.ts); ausente = 503 sin SQL. */
  saludEscritura?: () => Promise<{ status: number; cuerpo: unknown }>;
}

const LOOPBACK: ReadonlySet<string> = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/** La IP con la que se cuenta el límite (y los fallos del flete). Detrás de
 *  IIS+ARR toda tablet llega como 127.0.0.1/::1 y compartían UN cubo de 240
 *  GET/min: con 2–3 tablets el bridge daba 429 («se desconecta»). Desde
 *  loopback, y sólo desde loopback, se cuenta por la ÚLTIMA IP de
 *  X-Forwarded-For: es la que AGREGA el proxy propio (ARR) con la dirección
 *  real de quien se le conectó. Lo de antes de ella lo escribe quien llama
 *  (auditoría 2026-12-14: con la primera, cada intento de contraseña podía
 *  decir que venía de otro equipo). De cualquier otra IP la cabecera se ignora. */
export function ipDelCliente(
  remota: string | undefined,
  xff: string | string[] | undefined,
): string {
  const r = remota ?? "?";
  if (!LOOPBACK.has(r) || !xff) return r;
  const crudo = (Array.isArray(xff) ? xff[xff.length - 1] : xff)?.split(",").pop()?.trim() ?? "";
  const ipv6 = /^\[([^\]]+)\](?::\d+)?$/.exec(crudo);
  const v4 = /^([\d.]+):\d+$/.exec(crudo);
  const ip = (ipv6?.[1] ?? v4?.[1] ?? crudo).slice(0, 64);
  return ip || r;
}

/** Compartido por los dos puertos: probar en uno no reinicia la cuenta del otro. */
const FALLOS_DE_FLETE = new FallosDeFlete();
/* El ERP no bloquea por intentos y sus contraseñas son de 1 a 8 caracteres:
 * el tope lo pone el bridge. 8 fallos por tablet o 20 por usuario en 15 min. */
const FALLOS_DE_SESION = new FallosDeSesion();
const SEMAFOROS = crearSemaforos();

/** La cabecera con la firma de sesión que manda el navegador (la misma firma
 *  que ya viajaba en el cuerpo del pedido). */
export const CABECERA_DE_SESION = "x-unitam-sesion";

/* QUÉ SE CONTESTA SIN SESIÓN (auditoría 2026-12-14). Todo lo demás entrega
 * datos del negocio y exige sesión firmada SIEMPRE por el puerto del puente, y
 * por el puerto local salvo `ERP_BRIDGE_LEGADO_SIN_LLAVE=1` (sitio V10 viejo). */
export const GET_PUBLICOS: ReadonlySet<string> = new Set([
  "/erp/health",
  "/erp/capacidades",
  "/erp/salud-escritura",
  "/erp/sesion/vigente",
]);
/** POST que no piden la cabecera: el inicio y el cierre de sesión, y los que
 *  ya validan la firma que viaja en su cuerpo. */
export const POST_SIN_CABECERA: ReadonlySet<string> = new Set([
  "/erp/iniciar-sesion",
  "/erp/cerrar-sesion",
  "/erp/pedido-pv",
  "/erp/pedido-pv/revisar",
  "/erp/solicitud-logotipo",
  "/erp/solicitud-logotipo/revisar",
  "/erp/vendedores",
]);
/** Consultas largas (historial, hoja, acumulados): semáforo aparte y más chico. */
const PESADA =
  /^\/erp\/(cliente\/[^/]+\/(pedidos|prendas|ventas-acumuladas)|pedido\/[^/]+\/[^/]+\/hoja|ventas-[a-z-]+)$/;
const FORMA_CLAVE_LOGO = /^[A-Za-z0-9-]{2,15}$/;
const FORMA_SUCURSAL = /^[A-Za-z0-9]{1,15}$/;
const FORMA_POSICION = /^[A-Za-z0-9]{1,8}$/;
/** El RFC genérico del SAT no es dato de nadie: público en general y extranjero. */
const RFC_GENERICOS: ReadonlySet<string> = new Set(["XAXX010101000", "XEXX010101000"]);

/** La LISTA de clientes nunca lleva el RFC completo: `XAX…000`. El completo
 *  sólo sale en la ficha (una persona a la vez, con sesión). */
export function listaConRfcEnmascarado(cuerpo: unknown): unknown {
  const c = cuerpo as { datos?: unknown } | null;
  if (!c || !Array.isArray(c.datos)) return cuerpo;
  return {
    ...c,
    datos: c.datos.map((x: unknown) => {
      const f = x as { rfc?: unknown } | null;
      if (!f || typeof f.rfc !== "string") return x;
      return RFC_GENERICOS.has(f.rfc.trim().toUpperCase())
        ? x
        : { ...f, rfc: enmascararRfc(f.rfc) };
    }),
  };
}

/** El informe de negocio (bridge/consultas-ventas.ts): agregados de años sobre el
 *  SQL que atiende a las sucursales. Siempre con llave `ventas:leer`, aunque
 *  `/erp/*` siga sin llave, y nunca por el puente remoto. */
export const RUTAS_DE_VENTAS: ReadonlySet<string> = new Set([
  "/erp/ventas-resumen",
  "/erp/ventas-por-modelo",
]);

/** `https://unitam-pv-*-equipo.vercel.app` acepta `https://unitam-pv-abc123-equipo.vercel.app`
 *  pero no `https://unitam-pv-x.otro.equipo.vercel.app`: el `*` no cruza puntos ni `/`. */
export function origenCoincide(permitido: string, origen: string): boolean {
  if (!permitido.includes("*")) return permitido === origen;
  const re = permitido
    .split("*")
    .map((t) => t.replace(/[.+?^${}()|[\]\\/]/g, "\\$&"))
    .join("[a-z0-9-]+");
  return new RegExp(`^${re}$`).test(origen);
}

export function crearServidor(
  servicio: Servicio,
  cfg: Pick<ConfigBridge, "origenes" | "sql">,
  limite: LimiteDePeticiones = new LimiteDePeticiones(),
  op: OpcionesServidor = {},
): Server {
  const secreto = op.secretoDeSesion ?? null;
  const verificar = op.verificar ?? verificarLlave;
  const api =
    op.api ??
    crearApiV1({ servicio, simulado: op.simulado ?? false, verificar, bitacora: op.bitacora });
  /* EL ALIAS `/erp/v1/*` DE LA API V1 (entrenamiento de pedidos, 2026-10-27).
   * En modo directo la tablet pedía `/api/v1/precios` sin llave: 401, la barra
   * decía «ERP sin conexión» y el precio caía a la copia del 10-sep. Mientras
   * `/erp/*` viva sin llave, la tablet lee la v1 por este alias con una llave
   * interna de SOLO LECTURA (sin imagen del logotipo ni flete). */
  const apiLegado =
    op.apiLegado ??
    crearApiV1({
      servicio,
      simulado: op.simulado ?? false,
      verificar: () => LLAVE_DEL_ALIAS,
      bitacora: op.bitacora,
    });
  const semaforos = op.semaforos ?? SEMAFOROS;
  const esperar = op.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const porElPuente = Boolean(op.llaveDelPuente);
  const atender = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    /* EL PUERTO DEL PUENTE REMOTO (2026-10-28, bridge/puente-remoto.ts): lo
     * que llega por el túnel exige la llave compartida en TODO, antes de
     * cualquier ruta (imagen, contorno, alias y /erp/* incluidos). */
    if (op.llaveDelPuente) {
      if (!llaveDelPuenteValida(op.llaveDelPuente, req.headers[CABECERA_LLAVE_DEL_PUENTE])) {
        res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: { codigo: "no_autorizado" } }));
        return;
      }
      if ((req.url ?? "").split("?")[0] === RUTA_PING_DEL_PUENTE) {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, al: new Date().toISOString() }));
        return;
      }
      /* ¿VPN, SQL, o la LAN de la oficina chocando con la VPN? (28-oct) */
      if ((req.url ?? "").split("?")[0] === RUTA_RED_DEL_PUENTE) {
        const d = await diagnosticoDeRedLocal(cfg.sql).catch(() => null);
        res.writeHead(d ? 200 : 500, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(d ?? { error: "sin diagnóstico" }));
        return;
      }
    }
    /* Ping sin SQL: el navegador lo usa para saber si el bridge está en ESTA
     * PC (src/lib/erp/ruta-al-bridge.ts). */
    if (req.method === "GET" && (req.url ?? "").split("?")[0] === "/erp/ping") {
      const o = req.headers.origin;
      if (o && cfg.origenes.some((x) => origenCoincide(x, o))) {
        res.setHeader("Access-Control-Allow-Origin", o);
        res.setHeader("Vary", "Origin");
      }
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end('{"ok":true}');
      return;
    }
    const origen = req.headers.origin;
    const origenPermitido = !!origen && cfg.origenes.some((o) => origenCoincide(o, origen));
    if (origenPermitido) {
      res.setHeader("Access-Control-Allow-Origin", origen);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-Api-Key, X-Unitam-Sesion",
      );
      res.setHeader("Access-Control-Expose-Headers", "X-Erp-Aviso, X-Erp-Al, ETag, Retry-After");
      /* Chrome (Private Network Access): una página pública (https://…vercel.app)
       * que pide a 127.0.0.1 manda antes un preflight con este encabezado; sin
       * la respuesta, el navegador bloquea la llamada. Sólo a orígenes permitidos. */
      if (req.headers["access-control-request-private-network"] === "true")
        res.setHeader("Access-Control-Allow-Private-Network", "true");
    }
    if (req.method === "OPTIONS") {
      // Preflight de un origen que no está en la lista: 403, no un 204 vacío.
      res.writeHead(origenPermitido ? 204 : 403).end();
      return;
    }
    const enviar = (s: Salida, cacheControl = "no-store") => {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", cacheControl);
      res.setHeader("X-Content-Type-Options", "nosniff");
      // Los encabezados HTTP son latin-1: el aviso viaja codificado.
      if (s.aviso) res.setHeader("X-Erp-Aviso", encodeURIComponent(s.aviso));
      const al = (s.cuerpo as { al?: unknown } | null)?.al;
      if (typeof al === "string") res.setHeader("X-Erp-Al", al);
      const json = Buffer.from(JSON.stringify(s.cuerpo), "utf8");
      const aceptaGzip = /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
      res.setHeader("Vary", origenPermitido ? "Origin, Accept-Encoding" : "Accept-Encoding");
      if (aceptaGzip && json.length >= GZIP_DESDE) {
        res.setHeader("Content-Encoding", "gzip");
        res.writeHead(s.status).end(gzipSync(json, { level: 6 }));
      } else res.writeHead(s.status).end(json);
    };
    const ref = () => randomUUID().slice(0, 8);
    const rutaLimpia = new URL(req.url ?? "/", "http://bridge").pathname.replace(/\/+$/, "");
    /* QUIÉN LLAMA. Por el puente todo llega de 127.0.0.1: se cuenta por la IP
     * que Vercel manda en su cabecera (sólo se le cree porque ya se verificó la
     * llave del puente). Por el puerto local, `ipDelCliente`. */
    const delPuente = porElPuente
      ? String(req.headers[CABECERA_CLIENTE_DEL_PUENTE] ?? "").slice(0, 64)
      : "";
    const ip = porElPuente
      ? `puente:${delPuente || "?"}`
      : ipDelCliente(req.socket.remoteAddress, req.headers["x-forwarded-for"]);
    const limitar = (): boolean => {
      if (limite.permitir(ip)) return true;
      res.setHeader("Retry-After", "60");
      enviar({
        status: 429,
        cuerpo: { error: "Demasiadas consultas al bridge; espera un minuto" },
        aviso: null,
      });
      return false;
    };
    const ocupado = () => {
      res.setHeader("Retry-After", "2");
      enviar({
        status: 503,
        cuerpo: { error: "El bridge está ocupado; reintenta en unos segundos", codigo: "ocupado" },
        aviso: null,
      });
    };
    /* LA SESIÓN DE QUIEN LLAMA (cabecera X-Unitam-Sesion). */
    const cabeceraDeSesion = req.headers[CABECERA_DE_SESION];
    const firmaDeCabecera = (
      Array.isArray(cabeceraDeSesion) ? cabeceraDeSesion[0] : cabeceraDeSesion
    )?.trim();
    const sesion = secreto && firmaDeCabecera ? leerSesionFirmada(firmaDeCabecera, secreto) : null;
    const sinSesion = () =>
      enviar({
        status: 401,
        cuerpo: {
          ok: false,
          error: {
            codigo: "sin_sesion",
            mensaje: "Inicia sesión para consultar el ERP",
            ref: ref(),
          },
        },
        aviso: null,
      });
    /* IMÁGENES Y CONTORNO (públicos: se cargan por <img>). Detrás del límite de
     * frecuencia, con la FORMA de la clave revisada antes de tocar el SQL o el
     * servidor de imágenes, y con tope de concurrencia propio. */
    if (req.method === "GET") {
      const u = new URL(req.url ?? "/", "http://bridge");
      const claveImg = claveDeRutaImagen(rutaLimpia);
      const pos = claveImg === null ? rutaImagenDePosicion(rutaLimpia) : null;
      if (claveImg !== null || pos !== null) {
        if (!limitar()) return;
        const suc = u.searchParams.get("sucursal");
        const formaOk =
          claveImg !== null
            ? FORMA_CLAVE_LOGO.test(claveImg.trim()) &&
              (suc === null || suc === "" || FORMA_SUCURSAL.test(suc.trim()))
            : FORMA_POSICION.test(pos!.clave.trim());
        res.setHeader("X-Content-Type-Options", "nosniff");
        if (!formaOk) {
          res.setHeader("Cache-Control", "no-store");
          res.writeHead(404).end();
          return;
        }
        let img: Awaited<ReturnType<typeof imagenDelLogotipo>> = null;
        try {
          img = await semaforos.imagen.correr(() =>
            (claveImg !== null
              ? imagenDelLogotipo(claveImg, suc)
              : imagenDePosicion(pos!.tipo, pos!.clave)
            ).catch(() => null),
          );
        } catch (e) {
          if (!(e instanceof ErrorOcupado)) throw e;
          res.setHeader("Retry-After", "2");
          res.setHeader("Cache-Control", "no-store");
          res.writeHead(503).end();
          return;
        }
        if (!img) {
          res.setHeader("Cache-Control", "no-store");
          res.writeHead(404).end();
          return;
        }
        res.setHeader("Content-Type", img.tipo);
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.writeHead(200).end(img.bytes);
        return;
      }
      /* EL CONTORNO DE UN LOGOTIPO DEL NT (2026-10-23): SELECT TOP de
       * pvuPuntContornoImgLogo, sólo lectura. */
      const claveContorno = claveDeRutaContorno(rutaLimpia);
      if (claveContorno !== null) {
        if (!limitar()) return;
        /* El contorno NO se carga por <img>: lo pide la app con su sesión. Sin
         * sesión sólo contesta el puerto local de un bridge en legado
         * (auditoría del 2026-12-15: era la única lectura del ERP abierta). */
        if (!sesion && (porElPuente || !op.legadoSinLlave)) {
          sinSesion();
          return;
        }
        if (!FORMA_CLAVE_LOGO.test(claveContorno.trim())) {
          enviar({ status: 400, cuerpo: { error: "Clave de logotipo no válida." }, aviso: null });
          return;
        }
        try {
          const c = await semaforos.imagen.correr(() => contornoDelLogotipo(claveContorno));
          if (!c)
            enviar({ status: 400, cuerpo: { error: "Clave de logotipo no válida." }, aviso: null });
          else enviar({ status: 200, cuerpo: c, aviso: null });
        } catch (e) {
          if (e instanceof ErrorOcupado) ocupado();
          else
            enviar({
              status: 503,
              cuerpo: { error: "No se pudo leer el contorno del NT." },
              aviso: null,
            });
        }
        return;
      }
    }
    /* EL ALIAS `/erp/v1/*` (precios, existencias, catálogo): con sesión
     * siempre; sin sesión sólo en el puerto local de un bridge en legado. */
    if (req.method === "GET" && /^\/erp\/v1(\/|\?|$)/.test(req.url ?? "")) {
      const abierto = Boolean(sesion) || (!porElPuente && Boolean(op.legadoSinLlave));
      if (!abierto && porElPuente) {
        if (limitar()) sinSesion();
        return;
      }
      if (abierto) {
        req.url = PREFIJO_V1 + (req.url ?? "").slice("/erp/v1".length);
        const r = await apiLegado.manejar(req, ip);
        for (const [k, v] of Object.entries(r.encabezados)) res.setHeader(k, v);
        if (r.status === 304) {
          res.writeHead(304).end();
          return;
        }
        enviar({ status: r.status, cuerpo: r.cuerpo, aviso: null }, r.encabezados["Cache-Control"]);
        return;
      }
    }
    /* API v1: su propio límite por llave (detrás del túnel todas las peticiones
     * llegan de 127.0.0.1, así que un límite por IP las ahogaría juntas). */
    const crudo = req.url ?? "/";
    if (
      crudo === PREFIJO_V1 ||
      crudo.startsWith(`${PREFIJO_V1}/`) ||
      crudo.startsWith(`${PREFIJO_V1}?`)
    ) {
      /* GET, y POST sólo para la imagen del logotipo (api-v1 decide por ruta). */
      if (req.method !== "GET" && req.method !== "POST") {
        enviar({
          status: 405,
          cuerpo: {
            error: {
              codigo: "metodo",
              mensaje: "Sólo GET (el flete va por POST /erp/autorizar-flete)",
              ref: randomUUID().slice(0, 8),
            },
          },
          aviso: null,
        });
        return;
      }
      try {
        const r = await api.manejar(req);
        for (const [k, v] of Object.entries(r.encabezados)) res.setHeader(k, v);
        if (r.status === 304) {
          res.writeHead(304).end();
          return;
        }
        enviar({ status: r.status, cuerpo: r.cuerpo, aviso: null }, r.encabezados["Cache-Control"]);
      } catch (e) {
        const ref = randomUUID().slice(0, 8);
        console.error(
          `[bridge] api v1 ref=${ref}: ${sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql)}`,
        );
        enviar({
          status: 500,
          cuerpo: { error: { codigo: "interno", mensaje: "Error interno del bridge", ref } },
          aviso: null,
        });
      }
      return;
    }

    if (!limitar()) return;
    /* QUIÉN PUEDE PASAR.
     *  · Puerto del puente (internet): sesión firmada en TODO lo que no es
     *    público, haya o no legado. La llave del puente sólo dice que la
     *    petición viene de la plataforma, no quién la hace.
     *  · Puerto local sin legado: sesión firmada o una llave de la API.
     *  · Puerto local con ERP_BRIDGE_LEGADO_SIN_LLAVE=1: abierto (sitio V10
     *    viejo, red interna), temporal. */
    const esPublica =
      (req.method === "GET" && GET_PUBLICOS.has(rutaLimpia)) ||
      (req.method === "POST" && POST_SIN_CABECERA.has(rutaLimpia));
    let llave: RegistroDeLlave | null = null;
    if (porElPuente) {
      if (!sesion && !esPublica) {
        sinSesion();
        return;
      }
    } else if (!op.legadoSinLlave) {
      llave = verificar(extraerLlave(req.headers));
      if (!llave && !sesion && !esPublica) {
        enviar({
          status: 401,
          cuerpo: {
            ok: false,
            error: {
              codigo: "no_autorizado",
              mensaje: "Sesión o llave ausente, inválida o vencida",
              ref: ref(),
            },
          },
          aviso: null,
        });
        return;
      }
    }
    const identificado = Boolean(sesion) || Boolean(llave);
    /* LAS VENTAS (auditoría 2026-11-12): llave propia siempre; por el puente,
     * nunca (Vercel no reenvía la llave de quien llama: siempre 401 ahí). */
    if (RUTAS_DE_VENTAS.has((req.url ?? "").split("?")[0]!.replace(/\/+$/, ""))) {
      const deVentas = op.llaveDelPuente ? null : (llave ?? verificar(extraerLlave(req.headers)));
      if (!deVentas?.scopes.includes("ventas:leer")) {
        enviar({
          status: 401,
          cuerpo: {
            error: {
              codigo: "no_autorizado",
              mensaje: "Las ventas piden una llave con el permiso ventas:leer",
              ref: randomUUID().slice(0, 8),
            },
          },
          aviso: null,
        });
        return;
      }
    }
    /* LA SOLICITUD DE LOGOTIPO SIN PEDIDO (bridge/solicitud-logotipo.ts). Una
     * llamada = un logotipo. Sin el SP o sin escritura: 501, NUNCA un pedido. */
    const rutaSol = (req.url ?? "").replace(/\/+$/, "");
    const solRevisar = rutaSol === "/erp/solicitud-logotipo/revisar";
    if (req.method === "POST" && (rutaSol === "/erp/solicitud-logotipo" || solRevisar)) {
      const sol = op.solicitudLogo;
      if (!sol) {
        enviar({
          status: 501,
          cuerpo: {
            ok: false,
            error: { tipo: "sp", codigo: CODIGO_SP_NO_INSTALADO, mensaje: MENSAJE_SP_NO_INSTALADO },
          },
          aviso: null,
        });
        return;
      }
      const partes: Buffer[] = [];
      let largo = 0;
      let excedido = false;
      req.on("data", (c: Buffer) => {
        largo += c.length;
        if (largo > TOPE_CUERPO_PEDIDO) excedido = true;
        else partes.push(c);
      });
      req.on("end", () => {
        const inicio = Date.now();
        if (excedido) {
          enviar({
            status: 413,
            cuerpo: {
              ok: false,
              error: { tipo: "validacion", mensaje: "La solicitud con su imagen pesa demasiado" },
            },
            aviso: null,
          });
          return;
        }
        let crudo: unknown = null;
        try {
          crudo = JSON.parse(Buffer.concat(partes).toString("utf8"));
        } catch {
          /* null → 400 de forma */
        }
        if (firmaDeCabecera && crudo && typeof crudo === "object" && !Array.isArray(crudo)) {
          const c = crudo as { sesion?: unknown };
          if (c.sesion === undefined || c.sesion === null || c.sesion === "")
            c.sesion = firmaDeCabecera;
        }
        (solRevisar ? sol.revisar(crudo) : sol.manejar(crudo)).then(
          (s) => {
            console.log(`[bridge] POST ${rutaSol} ${s.status} ${Date.now() - inicio} ms`);
            enviar({ status: s.status, cuerpo: s.cuerpo, aviso: null });
          },
          (e: unknown) => {
            const msg = sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql);
            const r = ref();
            console.error(`[bridge] POST ${rutaSol} ref=${r}: ${msg}`);
            enviar({
              status: 502,
              cuerpo: {
                ok: false,
                error: { tipo: "sql", mensaje: `No se pudo hablar con el ERP (ref ${r}).`, ref: r },
              },
              aviso: null,
            });
          },
        );
      });
      return;
    }
    /* EL PEDIDO AL PUNTO DE VENTA: la única escritura (bridge/pedido-pv.ts).
     * `/erp/pedido-pv/revisar` (bitácora 4-dic-2026) es la MISMA revisión SIN
     * escritura: sale por `envio.revisar`, que nunca ejecuta el SP. */
    const rutaPv = (req.url ?? "").replace(/\/+$/, "");
    const soloRevisar = rutaPv === "/erp/pedido-pv/revisar";
    if (req.method === "POST" && (rutaPv === "/erp/pedido-pv" || soloRevisar)) {
      const envio = op.pedidoPv;
      if (!envio) {
        enviar({
          status: 503,
          cuerpo: {
            ok: false,
            error: { tipo: "sql", mensaje: "El bridge no tiene conexión de escritura al ERP" },
          },
          aviso: null,
        });
        return;
      }
      const partes: Buffer[] = [];
      let largo = 0;
      let excedido = false;
      req.on("data", (c: Buffer) => {
        largo += c.length;
        if (largo > TOPE_CUERPO_PEDIDO) excedido = true;
        else partes.push(c);
      });
      req.on("end", () => {
        const inicioPv = Date.now();
        if (excedido) {
          enviar({
            status: 413,
            cuerpo: {
              ok: false,
              error: { tipo: "validacion", mensaje: "El pedido con sus imágenes pesa demasiado" },
            },
            aviso: null,
          });
          return;
        }
        let crudo: unknown = null;
        try {
          crudo = JSON.parse(Buffer.concat(partes).toString("utf8"));
        } catch {
          /* null → 400 de forma */
        }
        /* La firma puede venir en la cabecera (contrato nuevo) o en el cuerpo. */
        if (firmaDeCabecera && crudo && typeof crudo === "object" && !Array.isArray(crudo)) {
          const c = crudo as { sesion?: unknown };
          if (c.sesion === undefined || c.sesion === null || c.sesion === "")
            c.sesion = firmaDeCabecera;
        }
        (soloRevisar ? envio.revisar(crudo) : envio.manejar(crudo)).then(
          (s) => {
            console.log(`[bridge] POST ${rutaPv} ${s.status} ${Date.now() - inicioPv} ms`);
            enviar({ status: s.status, cuerpo: s.cuerpo, aviso: null });
          },
          (e: unknown) => {
            const msg = sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql);
            const r = ref();
            console.error(`[bridge] POST /erp/pedido-pv ref=${r}: ${msg}`);
            enviar({
              status: 502,
              cuerpo: {
                ok: false,
                error: { tipo: "sql", mensaje: `No se pudo hablar con el ERP (ref ${r}).`, ref: r },
              },
              aviso: null,
            });
          },
        );
      });
      return;
    }
    /* Única excepción al «solo GET»: la contraseña no viaja en la URL (queda
     * en logs e historial). No escribe en el ERP: sólo lee y compara. */
    if (req.method === "POST" && (req.url ?? "").replace(/\/+$/, "") === "/erp/autorizar-flete") {
      if (llave && !llave.scopes.includes("flete:autorizar")) {
        enviar({
          status: 403,
          cuerpo: {
            error: {
              codigo: "sin_permiso",
              mensaje: "La llave no tiene el permiso flete:autorizar",
              ref: randomUUID().slice(0, 8),
            },
          },
          aviso: null,
        });
        return;
      }
      let cuerpo = "";
      req.on("data", (c: Buffer) => {
        if (cuerpo.length < 512) cuerpo += c.toString("utf8");
      });
      req.on("end", () => {
        let d: { sucursal?: unknown; contrasena?: unknown } = {};
        try {
          d = JSON.parse(cuerpo || "{}");
        } catch {
          /* cuerpo inválido → 400 abajo */
        }
        const suc = String(d.sucursal ?? "").slice(0, 32);
        const fallos = op.fallosDeFlete ?? FALLOS_DE_FLETE;
        if (!fallos.permitir(ip, suc)) {
          console.warn(`[bridge] POST /erp/autorizar-flete 429 (demasiados intentos) ${ip}`);
          res.setHeader("Retry-After", "900");
          enviar({
            status: 429,
            cuerpo: {
              error:
                "Demasiados intentos con contraseña equivocada. Espera 15 minutos o pide al encargado que la teclee.",
            },
            aviso: null,
          });
          return;
        }
        servicio.autorizarFlete(suc, String(d.contrasena ?? "")).then(
          (s) => {
            const sb = s.cuerpo as { autorizado?: unknown } | null;
            if (s.status === 200 && typeof sb?.autorizado === "boolean") {
              fallos.anotar(ip, suc, sb.autorizado);
              if (!sb.autorizado) console.warn(`[bridge] autorizar-flete: fallo desde ${ip}`);
            }
            enviar(s);
          },
          () => enviar({ status: 500, cuerpo: { error: "Error interno del bridge" }, aviso: null }),
        );
        console.log("[bridge] POST /erp/autorizar-flete");
      });
      return;
    }
    /* INICIO DE SESIÓN (2026-12-07). Como el flete: POST para que la contraseña
     * no quede en la URL; no escribe en el ERP, sólo lee y compara. En el log
     * va la ruta y el resultado, nunca el usuario ni la contraseña. */
    if (req.method === "POST" && (req.url ?? "").replace(/\/+$/, "") === "/erp/iniciar-sesion") {
      let cuerpo = "";
      req.on("data", (c: Buffer) => {
        if (cuerpo.length < 512) cuerpo += c.toString("utf8");
      });
      req.on("end", () => {
        let d: { usuario?: unknown; contrasena?: unknown; sucursal?: unknown } = {};
        try {
          d = JSON.parse(cuerpo || "{}");
        } catch {
          /* cuerpo inválido → 400 abajo */
        }
        const usuario = String(d.usuario ?? "")
          .trim()
          .slice(0, 32);
        const fallos = op.fallosDeSesion ?? FALLOS_DE_SESION;
        const origenDeIntento = porElPuente ? "puente" : "interno";
        const demasiados = () => {
          console.warn(`[bridge] POST /erp/iniciar-sesion 429 (demasiados intentos) ${ip}`);
          res.setHeader("Retry-After", "900");
          enviar({
            status: 429,
            cuerpo: {
              error: "Demasiados intentos equivocados. Espera 15 minutos antes de volver a probar.",
            },
            aviso: null,
          });
        };
        if (!fallos.permitir(ip, usuario, origenDeIntento)) {
          demasiados();
          return;
        }
        /* Retardo creciente con cada fallo, DENTRO del turno del semáforo: una
         * ráfaga en paralelo no prueba más contraseñas que una fila. */
        const bloqueado = Symbol("bloqueado");
        semaforos.sesion
          .correr(async () => {
            const espera = fallos.retardoMs(ip, usuario, origenDeIntento);
            if (espera > 0) await esperar(espera);
            if (!fallos.permitir(ip, usuario, origenDeIntento)) return bloqueado;
            const s = await servicio.iniciarSesion({
              usuario,
              contrasena: String(d.contrasena ?? ""),
              sucursal: String(d.sucursal ?? "").slice(0, 32),
            });
            const sb = s.cuerpo as { ok?: unknown; motivo?: unknown } | null;
            if (s.status === 200 && s.aviso !== "simulado" && typeof sb?.ok === "boolean") {
              /* Sólo la contraseña equivocada cuenta como fallo; con la
               * contraseña buena (aunque falte elegir sucursal) se limpia. */
              const acerto = sb.ok || sb.motivo !== "credenciales";
              fallos.anotar(ip, usuario, origenDeIntento, acerto);
              /* Para poder decir POR QUÉ alguien no entró: hora, origen y
               * motivo. Nunca el usuario ni la contraseña. */
              console.warn(
                `[bridge] ${new Date().toISOString()} iniciar-sesion desde ${ip}: ${sb.ok ? "entró" : `no entró (${String(sb.motivo)})`}`,
              );
            }
            return s;
          })
          .then(
            (s) => {
              if (s === bloqueado) {
                demasiados();
                return;
              }
              /* Al entrar, la sesión sale FIRMADA: es lo que después autoriza
               * cada consulta y cada pedido (`bridge/pedido-pv.ts`, `autorizar`). */
              const dentro = s.cuerpo as {
                ok?: unknown;
                usuario?: { clave?: string };
                sucursal?: { clave?: string };
              } | null;
              if (s.status === 200 && dentro?.ok === true && dentro.usuario?.clave && secreto)
                enviar({
                  ...s,
                  cuerpo: {
                    ...dentro,
                    sesion: firmarSesion(dentro.usuario.clave, secreto, Date.now(), {
                      origen: porElPuente ? "p" : "l",
                      ...(dentro.sucursal?.clave ? { sucursal: dentro.sucursal.clave } : {}),
                    }),
                  },
                });
              else enviar(s);
            },
            (e: unknown) => {
              if (e instanceof ErrorOcupado) {
                ocupado();
                return;
              }
              const r = ref();
              console.error(
                `[bridge] iniciar-sesion ref=${r}: ${sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql)}`,
              );
              enviar({
                status: 500,
                cuerpo: { error: "Error interno del bridge", ref: r },
                aviso: null,
              });
            },
          );
        console.log("[bridge] POST /erp/iniciar-sesion");
      });
      return;
    }
    /* CERRAR SESIÓN (2026-12-14): esa firma deja de valer aquí hasta que
     * venza. Contesta lo mismo valga o no la firma (no sirve de oráculo). */
    if (req.method === "POST" && rutaLimpia === "/erp/cerrar-sesion") {
      let cuerpo = "";
      req.on("data", (c: Buffer) => {
        if (cuerpo.length < 2048) cuerpo += c.toString("utf8");
      });
      req.on("end", () => {
        let d: { sesion?: unknown } = {};
        try {
          d = JSON.parse(cuerpo || "{}");
        } catch {
          /* sin cuerpo: vale la cabecera */
        }
        const firma = typeof d?.sesion === "string" && d.sesion ? d.sesion : firmaDeCabecera;
        if (secreto && firma) revocarSesion(firma, secreto);
        enviar({ status: 200, cuerpo: { ok: true }, aviso: null });
        console.log("[bridge] POST /erp/cerrar-sesion");
      });
      return;
    }
    /* LOS VENDEDORES DE UNA SUCURSAL (2026-12-07): sólo con sesión firmada
     * (son nombres de personas). POST para que la firma no quede en la URL. */
    if (req.method === "POST" && (req.url ?? "").replace(/\/+$/, "") === "/erp/vendedores") {
      let cuerpo = "";
      req.on("data", (c: Buffer) => {
        if (cuerpo.length < 2048) cuerpo += c.toString("utf8");
      });
      req.on("end", () => {
        let d: { sesion?: unknown; sucursal?: unknown } = {};
        try {
          d = JSON.parse(cuerpo || "{}");
        } catch {
          /* cuerpo inválido → 401 abajo */
        }
        if (!secreto || !usuarioDeSesionFirmada(d.sesion ?? firmaDeCabecera, secreto)) {
          enviar({ status: 401, cuerpo: { error: "Sesión vencida o inválida" }, aviso: null });
          return;
        }
        servicio.vendedores(String(d.sucursal ?? "").slice(0, 32)).then(
          (s) => enviar(s),
          (e: unknown) => {
            console.error(
              `[bridge] vendedores: ${sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql)}`,
            );
            enviar({ status: 500, cuerpo: { error: "Error interno del bridge" }, aviso: null });
          },
        );
        console.log("[bridge] POST /erp/vendedores");
      });
      return;
    }
    if (req.method !== "GET") {
      enviar({
        status: 405,
        cuerpo: { error: "El bridge es de solo lectura: solo GET" },
        aviso: null,
      });
      return;
    }

    const inicio = Date.now();
    const url = new URL(req.url ?? "/", "http://bridge");
    const ruta = url.pathname.replace(/\/+$/, "");
    const fresco = url.searchParams.get("fresco") === "1";
    let salida: Salida;
    /* ¿LA SESIÓN SIGUE VIVA? Sin efectos: no toca el ERP ni renueva nada. */
    if (ruta === "/erp/sesion/vigente") {
      enviar(
        sesion
          ? {
              status: 200,
              cuerpo: {
                ok: true,
                usuario: sesion.usuario,
                sucursal: sesion.sucursal,
                vence: new Date(sesion.vence).toISOString(),
                venceMs: sesion.vence,
              },
              aviso: null,
            }
          : { status: 401, cuerpo: { ok: false }, aviso: null },
      );
      return;
    }
    const atenderGet = async (): Promise<Salida> => {
      let salida: Salida;
      if (ruta === "/erp/health") {
        salida = await servicio.salud();
        /* La versión del SQL Server (@@VERSION) sólo para quien se identificó:
         * a un desconocido le dice qué parches le faltan al servidor. */
        const c = salida.cuerpo as { datos?: { version?: unknown; porSp?: unknown } } | null;
        if (!identificado && c?.datos && typeof c.datos === "object")
          salida = { ...salida, cuerpo: { ...c, datos: { ...c.datos, version: null } } };
      } else if (ruta === "/erp/capacidades") {
        salida = await servicio.capacidades();
        const c = salida.cuerpo;
        /* Lo que este bridge ya entiende (contrato 2026-12-14). */
        if (salida.status === 200 && c && typeof c === "object")
          salida = {
            ...salida,
            cuerpo: {
              ...c,
              sesionEnCabecera: true,
              cerrarSesion: true,
              /* ¿Está instalado Usp_InsSolicitudLogoPv? Sin él la tablet guarda
               * la solicitud como pendiente; nunca la manda como pedido. */
              solicitudDeLogotipo: op.solicitudLogo
                ? await op.solicitudLogo.instalado().catch(() => false)
                : false,
            },
          };
      } else if (ruta === "/erp/salud-escritura") {
        /* Sólo lee (SELECT 1 + HAS_PERMS_BY_NAME) por el MISMO pool del pedido. */
        const t0 = Date.now();
        const r = op.saludEscritura
          ? await op.saludEscritura()
          : {
              status: 503,
              cuerpo: { ok: false, escritura: { pool: "falla", error: "Bridge sin escritura" } },
            };
        if (r.status === 200) servicio.metricas.exito("salud-escritura", Date.now() - t0);
        else servicio.metricas.fallo("salud-escritura", new ErrorDeRed("salud-escritura"));
        salida = { status: r.status, cuerpo: r.cuerpo, aviso: null };
      } else if (ruta === "/erp/clientes") {
        salida = await servicio.clientes(
          url.searchParams.get("q") ?? "",
          url.searchParams.get("clave") ?? undefined,
          url.searchParams.get("sucursal"),
        );
        salida = { ...salida, cuerpo: listaConRfcEnmascarado(salida.cuerpo) };
      } else if (/^\/erp\/cliente\/[^/]+\/pedidos$/.test(ruta))
        salida = await servicio.pedidosDelCliente(
          decodeURIComponent(ruta.slice("/erp/cliente/".length, -"/pedidos".length)),
          Object.fromEntries(url.searchParams),
        );
      else if (/^\/erp\/cliente\/[^/]+\/prendas$/.test(ruta))
        salida = await servicio.prendasDelCliente(
          decodeURIComponent(ruta.slice("/erp/cliente/".length, -"/prendas".length)),
          Object.fromEntries(url.searchParams),
        );
      else if (/^\/erp\/cliente\/[^/]+\/hilos-de-texto$/.test(ruta))
        salida = await servicio.hilosDeTextoDelCliente(
          decodeURIComponent(ruta.slice("/erp/cliente/".length, -"/hilos-de-texto".length)),
          Object.fromEntries(url.searchParams),
        );
      else if (/^\/erp\/cliente\/[^/]+\/ventas-acumuladas$/.test(ruta))
        salida = await servicio.ventasAcumuladasDelCliente(
          decodeURIComponent(ruta.slice("/erp/cliente/".length, -"/ventas-acumuladas".length)),
        );
      else if (/^\/erp\/pedido\/[^/]+\/[^/]+\/hoja$/.test(ruta)) {
        const [, , , serie, folio] = ruta.split("/");
        salida = await servicio.hojaDelPedido(
          decodeURIComponent(serie ?? ""),
          decodeURIComponent(folio ?? ""),
        );
      } else if (/^\/erp\/pedido\/[^/]+\/[^/]+$/.test(ruta)) {
        const [, , , serie, folio] = ruta.split("/");
        salida = await servicio.pedido(
          decodeURIComponent(serie ?? ""),
          decodeURIComponent(folio ?? ""),
        );
      } else if (ruta.startsWith("/erp/cliente/"))
        salida = await servicio.cliente(
          decodeURIComponent(ruta.slice("/erp/cliente/".length)),
          fresco,
          url.searchParams.get("sucursal"),
        );
      else if (ruta === "/erp/sucursales") salida = await servicio.sucursales();
      else if (ruta === "/erp/productos") salida = await servicio.productos(fresco);
      else if (ruta.startsWith("/erp/articulo/"))
        salida = await servicio.articulo(
          decodeURIComponent(ruta.slice("/erp/articulo/".length)),
          fresco,
          url.searchParams.get("sucursal"),
        );
      else if (ruta === "/erp/familias") salida = await servicio.familias();
      else if (ruta === "/erp/tipos-prenda") salida = await servicio.tiposPrenda();
      else if (ruta.startsWith("/erp/tipo-prenda/"))
        salida = await servicio.tipoPrenda(
          decodeURIComponent(ruta.slice("/erp/tipo-prenda/".length)),
        );
      else if (ruta === "/erp/vistas")
        salida = await servicio.vistas(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/posiciones")
        salida = await servicio.posiciones(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/posiciones-agregadas")
        salida = await servicio.posicionesAgregadas(Object.fromEntries(url.searchParams));
      else if (ruta.startsWith("/erp/logotipos/")) {
        /* Ficha de recodificación, buscador por sucursal y digitalizaciones por
         * sucursal (bridge/consultas-logotipos.ts, sólo SELECT). */
        const l = await legadoDeLogotipos(ruta, url.searchParams);
        salida = l
          ? { ...l, aviso: null }
          : { status: 404, cuerpo: { error: "Ruta desconocida" }, aviso: null };
      } else if (ruta === "/erp/tamano-logo")
        salida = await servicio.tamanoLogo(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/cliente-logotipos")
        salida = await servicio.logotiposDelCliente(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/cliente-logotipos-uso")
        salida = await servicio.usoDeLogotiposDelCliente(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/ventas-resumen")
        salida = await ventasResumen(url.searchParams.get("seccion"));
      else if (ruta === "/erp/ventas-por-modelo")
        salida = await ventasPorModelo(url.searchParams.get("meses"));
      else if (ruta === "/erp/reglas/mangas")
        salida = await servicio.reglasMangas(url.searchParams.get("sku") ?? "");
      else salida = { status: 404, cuerpo: { error: "Ruta desconocida" }, aviso: null };
      return salida;
    };
    try {
      /* Salud y capacidades no hacen fila: son las que dicen si hay ERP. */
      salida =
        ruta === "/erp/health" || ruta === "/erp/capacidades" || ruta === "/erp/salud-escritura"
          ? await atenderGet()
          : await (PESADA.test(ruta) ? semaforos.pesada : semaforos.lectura).correr(atenderGet);
    } catch (e) {
      if (e instanceof ErrorOcupado) {
        console.warn(`[bridge] GET ${rutaParaLog(ruta)} 503 (ocupado)`);
        ocupado();
        return;
      }
      const msg = sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql);
      const r = ref();
      console.error(`[bridge] ${rutaParaLog(ruta)} ref=${r}: ${msg}`);
      salida = { status: 500, cuerpo: { error: "Error interno del bridge", ref: r }, aviso: null };
    }
    // Log sin parámetros de búsqueda (pueden ser nombres de personas).
    console.log(`[bridge] GET ${rutaParaLog(ruta)} ${salida.status} ${Date.now() - inicio} ms`);
    enviar(salida);
  };
  /* NADA TUMBA AL BRIDGE (V8, 2026-12-03). El manejador es asíncrono: una URL
   * torcida (`%FF` en la clave de una imagen hace lanzar a decodeURIComponent)
   * o cualquier error fuera de un try era una promesa rechazada sin dueño, y
   * Node termina el proceso con eso: todas las tablets sin ERP hasta que el
   * supervisor lo relanza. Ahora esa petición recibe su 400/500 y las demás
   * siguen. */
  const servidor = createServer((req, res) => {
    atender(req, res).catch((e: unknown) => {
      const torcida =
        e instanceof URIError || (e instanceof TypeError && /Invalid URL/i.test(e.message));
      console.error(
        `[bridge] petición sin atender (${torcida ? "URL torcida" : "error interno"}): ${sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql)}`,
      );
      try {
        if (!res.headersSent)
          res.writeHead(torcida ? 400 : 500, {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
          });
        res.end(
          JSON.stringify({ error: torcida ? "Petición no válida" : "Error interno del bridge" }),
        );
      } catch {
        res.destroy();
      }
    });
  });
  /* DETRÁS DE IIS (ARR reutiliza sus conexiones al bridge): Node cierra una
   * conexión ociosa a los 5 s y, si ARR manda una petición justo entonces, IIS
   * contesta 502 por una consulta que nunca llegó. Se sostienen más que el
   * proxy (2 min) para que quien cierre sea siempre él. */
  servidor.keepAliveTimeout = 125_000;
  servidor.headersTimeout = 130_000;
  return servidor;
}

async function main() {
  /* Red de seguridad del proceso: se anota y se sigue atendiendo. */
  process.on("unhandledRejection", (e) => {
    console.error(
      `[bridge] promesa rechazada sin atender: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`,
    );
  });
  cargarEnvLocal();
  const cfg = leerConfig();
  if (!cfg.simulado && !cfg.sql) {
    console.error(
      `[bridge] faltan variables en .env.local: ${cfg.faltan.join(", ")}. ` +
        "Para probar sin ERP: ERP_BRIDGE_SIMULADO=1.",
    );
    process.exit(1);
  }
  const ejecutor = cfg.simulado || !cfg.sql ? new EjecutorSimulado() : new EjecutorSql(cfg.sql);
  const servicio = crearServicio({
    ejecutor,
    simulado: cfg.simulado,
    dirSnapshot: cfg.dirSnapshot,
    /* Búsqueda de clientes con SELECT rápidos (2026-11-30): el SP tardaba hasta 12 s. */
    clientesRapido: Boolean(cfg.sql) && !cfg.simulado,
  });
  const legadoSinLlave = ["1", "true", "si", "sí"].includes(
    (process.env["ERP_BRIDGE_LEGADO_SIN_LLAVE"] ?? "").trim().toLowerCase(),
  );
  if (legadoSinLlave)
    console.warn(
      "[bridge] AVISO DE SEGURIDAD: ERP_BRIDGE_LEGADO_SIN_LLAVE=1 — el puerto LOCAL contesta /erp/* sin sesión (sólo para el sitio V10 viejo, en red interna). Con el sitio nuevo, apágalo. El puerto del puente exige sesión siempre.",
    );
  else console.log("[bridge] /erp/* exige sesión firmada (X-Unitam-Sesion) o llave de la API");
  if (
    ["1", "true", "si", "sí"].includes(
      (process.env["ERP_PUENTE_REMOTO"] ?? "").trim().toLowerCase(),
    ) &&
    !(process.env["ERP_PUENTE_LLAVE"] ?? "").trim()
  )
    console.warn(
      "[bridge] AVISO: el puente usa la llave del buzón (BUZON_PV_LLAVE). Dale la suya: ERP_PUENTE_LLAVE aquí y en Vercel, la MISMA en los dos lados.",
    );
  /* DOS CREDENCIALES (2026-12-14): con UNITAM_SQL_USER_ESCRITURA y su contraseña,
   * el pedido y el alta de cliente (los únicos EXECUTE) entran con ese usuario y
   * UNITAM_SQL_USER puede quedar de sólo lectura. Sin ellas, uno solo como siempre. */
  const usuarioEscritura = (process.env["UNITAM_SQL_USER_ESCRITURA"] ?? "").trim();
  const claveEscritura = (process.env["UNITAM_SQL_PASSWORD_ESCRITURA"] ?? "").trim();
  const sqlEscritura =
    cfg.sql && usuarioEscritura && claveEscritura
      ? { ...cfg.sql, user: usuarioEscritura, password: claveEscritura }
      : cfg.sql;
  if (sqlEscritura && sqlEscritura !== cfg.sql) {
    registrarSecreto(claveEscritura);
    registrarSecreto(usuarioEscritura);
    console.log("[bridge] SQL: lectura y escritura con usuarios distintos");
  } else if (cfg.sql)
    console.warn(
      "[bridge] AVISO: un solo usuario de SQL lee y escribe (UNITAM_SQL_USER_ESCRITURA vacío)",
    );
  if (cfg.sql && !cfg.sql.encrypt)
    console.warn("[bridge] AVISO: la conexión al SQL viaja sin cifrar (UNITAM_SQL_ENCRYPT)");
  if (cfg.sql && /^sa$/i.test(cfg.sql.user))
    console.warn("[bridge] AVISO DE SEGURIDAD: el bridge entra al SQL como 'sa'");
  const accesoPv = cfg.simulado || !sqlEscritura ? null : new AccesoPedidoPvSql(sqlEscritura);
  /* Alta del cliente nuevo (spu_GuardaCliente): ENSAYO salvo ERP_ALTA_CLIENTE_REAL=1. */
  const accesoAlta = cfg.simulado || !sqlEscritura ? null : new AccesoAltaClienteSql(sqlEscritura);
  const altaReal = esAltaReal();
  const saludEscritura = () =>
    salidaSaludEscritura(
      accesoPv?.firme ?? null,
      {
        altaClienteReal: altaReal,
        logotiposSimular: cfg.simulado || process.env["ERP_LOGOTIPOS_SIMULAR"]?.trim() !== "0",
        buzonEnsayo: esEnsayo(),
        puenteRemoto: ["1", "true", "si", "sí"].includes(
          (process.env["ERP_PUENTE_REMOTO"] ?? "").trim().toLowerCase(),
        ),
        simulado: cfg.simulado,
        sinSql: !cfg.sql,
      },
      (m) => sanearMensaje(m, cfg.sql),
    );
  console.log(
    `[bridge] alta de cliente nuevo: ${altaReal ? "REAL (spu_GuardaCliente)" : "ENSAYO (sin EXEC; un pedido real con cliente nuevo no sale)"}`,
  );
  /* El secreto de las sesiones vive junto a los registros del bridge: un
   * reinicio no saca a nadie. */
  const secretoDeSesion = secretoDeSesiones(
    join(dirname(rutaRegistroPedidosPv()), "sesion.secreto"),
  );
  usarArchivoDeRevocadas(join(dirname(rutaRegistroPedidosPv()), "sesiones-revocadas.json"));
  /* EL REGISTRO DE PEDIDOS ILEGIBLE NO TUMBA EL BRIDGE (2026-12-16): con los permisos
   * de `pedidos-pv.jsonl` dañados, `crearEnvioPedidoPv` tronaba al leerlo, `main` no
   * llegaba a escuchar y el sitio entero decía «No hay conexión con el ERP». Ahora el
   * bridge arranca (consultas e inicio de sesión funcionan) y sólo queda apagado el
   * envío de pedidos, que sin ese registro no puede garantizar que no se repitan. */
  let pedidoPv: ReturnType<typeof crearEnvioPedidoPv> | null = null;
  try {
    pedidoPv =
      !accesoPv || !cfg.sql
        ? null
        : crearEnvioPedidoPv({
            sesiones: { secreto: secretoDeSesion },
            acceso: accesoPv,
            imagen: () => configImagen(process.env, cfg.simulado),
            sql: cfg.sql,
            alta: { acceso: accesoAlta, real: altaReal },
          });
  } catch (e) {
    console.error(
      `[bridge] NO SE PUEDEN ENVIAR PEDIDOS: no pude leer el registro de pedidos (${e instanceof Error ? e.message : String(e)}). ` +
        "Corre REPARAR.cmd como administrador y reinicia el bridge.",
    );
  }
  /* La solicitud de logotipo usa la compuerta del pedido (`autorizar`): sin
   * envío de pedidos tampoco hay solicitudes. Su registro es propio. */
  let solicitudLogo: EnvioSolicitud | null = null;
  try {
    solicitudLogo =
      pedidoPv && sqlEscritura && !cfg.simulado
        ? crearEnvioSolicitud({
            acceso: new AccesoSolicitudSql(sqlEscritura),
            autorizar: pedidoPv.autorizar,
            imagen: () => configImagen(process.env, cfg.simulado),
            sql: cfg.sql,
          })
        : null;
  } catch (e) {
    console.error(
      `[bridge] NO SE PUEDEN ENVIAR SOLICITUDES DE LOGOTIPO: no pude leer su registro (${e instanceof Error ? e.message : String(e)}).`,
    );
  }
  /* EL BUZÓN (docs/erp/buzon-pedido-pv.md): los pedidos levantados fuera de
   * esta red llegan por Redis y salen por el MISMO `pedidoPv`. */
  void arrancarSondeoDelBuzon({
    envio: pedidoPv,
    accesoReal: accesoPv,
    accesoAlta,
    ensayo: esEnsayo(),
    bridgeSimulado: cfg.simulado,
    sesiones: { secreto: secretoDeSesion },
  });
  crearServidor(servicio, cfg, undefined, {
    simulado: cfg.simulado,
    legadoSinLlave,
    pedidoPv,
    solicitudLogo,
    saludEscritura,
    secretoDeSesion,
  }).listen(cfg.puerto, cfg.host, () => {
    console.log(
      `[bridge] escuchando en http://${cfg.host}:${cfg.puerto} · ${cfg.simulado ? "MODO SIMULADO (datos de ejemplo)" : "ERP en vivo, solo lectura"}`,
    );
  });
  /* EL PUENTE REMOTO (docs/erp/puente-remoto.md): segundo puerto, todo con
   * llave, detrás de un túnel rápido de Cloudflare que se anuncia a Vercel.
   * Sin ERP_PUENTE_REMOTO=1 no arranca. El pedido NO viaja por aquí. */
  arrancarPuenteRemoto((llave) =>
    crearServidor(servicio, cfg, undefined, {
      simulado: cfg.simulado,
      /* Por el puente NUNCA hay legado: todo lo que no es público pide sesión. */
      legadoSinLlave: false,
      llaveDelPuente: llave,
      saludEscritura,
      secretoDeSesion,
    }),
  );
}

/* ¿Este archivo es el que se lanzó? Se comparan las rutas REALES y sin distinguir
 * mayúsculas (2026-12-16): con la URL tal cual, lanzar el bridge por un enlace de
 * carpeta, una ruta corta de Windows (SISTEM~1) o con otra capitalización hacía
 * que `main()` nunca corriera y el proceso terminaba en silencio, sin una línea
 * en la bitácora. */
function esElArchivoLanzado(): boolean {
  const lanzado = process.argv[1];
  if (!lanzado) return false;
  const real = (r: string) => {
    try {
      return realpathSync.native(r).toLowerCase();
    } catch {
      return r.toLowerCase();
    }
  };
  return real(fileURLToPath(import.meta.url)) === real(lanzado);
}

if (esElArchivoLanzado()) {
  void main();
}
