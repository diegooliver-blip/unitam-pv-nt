import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { ventasPorModelo, ventasResumen } from "./consultas-ventas";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import { crearApiV1, PREFIJO_V1, type ApiV1 } from "./api-v1";
import { extraerLlave, SCOPES, verificarLlave, type RegistroDeLlave } from "./llaves";
import { FallosDeFlete, LimiteDePeticiones, topeDeGetPorMinuto } from "./resiliencia";
import { cargarEnvLocal, leerConfig, sanearMensaje, type ConfigBridge } from "./config";
import { dirname, join } from "node:path";
import { firmarSesion, secretoDeSesiones, usuarioDeSesionFirmada } from "./sesion";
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
  /** Puerto del puente remoto: TODA petición exige esta llave (x-puente-llave). */
  llaveDelPuente?: string | null;
  /** Fallos de la contraseña del flete; por omisión el del proceso (lo
   *  comparten el puerto local y el del puente). */
  fallosDeFlete?: FallosDeFlete;
  /** Fallos del inicio de sesión (por quien llama y por usuario). */
  fallosDeSesion?: FallosDeFlete;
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
 *  loopback, y sólo desde loopback, se cuenta por la PRIMERA IP de
 *  X-Forwarded-For (ARR la pone); de cualquier otra IP la cabecera se ignora. */
export function ipDelCliente(
  remota: string | undefined,
  xff: string | string[] | undefined,
): string {
  const r = remota ?? "?";
  if (!LOOPBACK.has(r) || !xff) return r;
  const crudo = (Array.isArray(xff) ? xff[0] : xff)?.split(",")[0]?.trim() ?? "";
  const ipv6 = /^\[([^\]]+)\](?::\d+)?$/.exec(crudo);
  const v4 = /^([\d.]+):\d+$/.exec(crudo);
  const ip = (ipv6?.[1] ?? v4?.[1] ?? crudo).slice(0, 64);
  return ip || r;
}

/** Compartido por los dos puertos: probar en uno no reinicia la cuenta del otro. */
const FALLOS_DE_FLETE = new FallosDeFlete();
/* El ERP no bloquea por intentos y sus contraseñas son de 1 a 8 caracteres:
 * el tope lo pone el bridge. 8 fallos por tablet o 20 por usuario en 15 min. */
const FALLOS_DE_SESION = new FallosDeFlete(8, 20);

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
  const apiLegado = op.legadoSinLlave
    ? (op.apiLegado ??
      crearApiV1({
        servicio,
        simulado: op.simulado ?? false,
        verificar: () => LLAVE_DEL_ALIAS,
        bitacora: op.bitacora,
      }))
    : null;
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
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Api-Key");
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
    /* LA IMAGEN DE UN LOGOTIPO DEL NT (2026-10-19, bridge/logotipos-lectura.ts).
     * Antes del límite por IP: el buscador pide decenas de miniaturas juntas.
     * Sólo GET, sólo lectura; binario con caché del navegador de un día. */
    if (req.method === "GET") {
      const u = new URL(req.url ?? "/", "http://bridge");
      const clave = claveDeRutaImagen(u.pathname.replace(/\/+$/, ""));
      if (clave !== null) {
        const img = await imagenDelLogotipo(clave, u.searchParams.get("sucursal")).catch(
          () => null,
        );
        res.setHeader("X-Content-Type-Options", "nosniff");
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
    }
    /* LA IMAGEN DE UNA POSICIÓN O CINTA DEL NT (2026-11-25, hoja del pedido;
     * bridge/logotipos-lectura.ts). Sólo GET, sólo lectura. */
    if (req.method === "GET") {
      const u = new URL(req.url ?? "/", "http://bridge");
      const pos = rutaImagenDePosicion(u.pathname.replace(/\/+$/, ""));
      if (pos !== null) {
        const img = await imagenDePosicion(pos.tipo, pos.clave).catch(() => null);
        res.setHeader("X-Content-Type-Options", "nosniff");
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
    /* EL CONTORNO DE UN LOGOTIPO DEL NT (2026-10-23, bridge/logotipos-lectura.ts).
     * Sólo GET, sólo lectura (SELECT TOP de pvuPuntContornoImgLogo). Lo pide el
     * estudio para mostrar los puntos reales del original de una recodificación. */
    if (req.method === "GET") {
      const ruta = new URL(req.url ?? "/", "http://bridge").pathname.replace(/\/+$/, "");
      const clave = claveDeRutaContorno(ruta);
      if (clave !== null) {
        try {
          const c = await contornoDelLogotipo(clave);
          if (!c)
            enviar({ status: 400, cuerpo: { error: "Clave de logotipo no válida." }, aviso: null });
          else enviar({ status: 200, cuerpo: c, aviso: null });
        } catch {
          enviar({
            status: 503,
            cuerpo: { error: "No se pudo leer el contorno del NT." },
            aviso: null,
          });
        }
        return;
      }
    }
    if (apiLegado && req.method === "GET" && /^\/erp\/v1(\/|\?|$)/.test(req.url ?? "")) {
      req.url = PREFIJO_V1 + (req.url ?? "").slice("/erp/v1".length);
      const r = await apiLegado.manejar(
        req,
        op.llaveDelPuente
          ? `puente:${String(req.headers[CABECERA_CLIENTE_DEL_PUENTE] ?? "").slice(0, 64)}`
          : ipDelCliente(req.socket.remoteAddress, req.headers["x-forwarded-for"]),
      );
      for (const [k, v] of Object.entries(r.encabezados)) res.setHeader(k, v);
      if (r.status === 304) {
        res.writeHead(304).end();
        return;
      }
      enviar({ status: r.status, cuerpo: r.cuerpo, aviso: null }, r.encabezados["Cache-Control"]);
      return;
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

    /* Por el puente todo llega de 127.0.0.1: se cuenta por la IP de la laptop
     * que Vercel manda (ya se verificó la llave). */
    const delPuente = op.llaveDelPuente
      ? String(req.headers[CABECERA_CLIENTE_DEL_PUENTE] ?? "").slice(0, 64)
      : "";
    const ip = delPuente
      ? `puente:${delPuente}`
      : ipDelCliente(req.socket.remoteAddress, req.headers["x-forwarded-for"]);
    if (!limite.permitir(ip)) {
      res.setHeader("Retry-After", "60");
      enviar({
        status: 429,
        cuerpo: { error: "Demasiadas consultas al bridge; espera un minuto" },
        aviso: null,
      });
      return;
    }
    /* Los /erp/* viejos también exigen llave (cualquier llave válida; el flete,
     * además, `flete:autorizar`). Mismo 401 genérico que la v1. */
    let llave: RegistroDeLlave | null = null;
    if (!op.legadoSinLlave) {
      llave = verificar(extraerLlave(req.headers));
      if (!llave) {
        enviar({
          status: 401,
          cuerpo: {
            error: {
              codigo: "no_autorizado",
              mensaje: "Llave ausente, inválida o vencida",
              ref: randomUUID().slice(0, 8),
            },
          },
          aviso: null,
        });
        return;
      }
    }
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
        (soloRevisar ? envio.revisar(crudo) : envio.manejar(crudo)).then(
          (s) => {
            console.log(`[bridge] POST ${rutaPv} ${s.status} ${Date.now() - inicioPv} ms`);
            enviar({ status: s.status, cuerpo: s.cuerpo, aviso: null });
          },
          (e: unknown) => {
            const msg = sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql);
            console.error(`[bridge] POST /erp/pedido-pv: ${msg}`);
            enviar({
              status: 502,
              cuerpo: {
                ok: false,
                error: { tipo: "sql", mensaje: `No se pudo hablar con el ERP: ${msg}` },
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
        if (!fallos.permitir(ip, usuario)) {
          console.warn(`[bridge] POST /erp/iniciar-sesion 429 (demasiados intentos) ${ip}`);
          res.setHeader("Retry-After", "900");
          enviar({
            status: 429,
            cuerpo: {
              error: "Demasiados intentos equivocados. Espera 15 minutos antes de volver a probar.",
            },
            aviso: null,
          });
          return;
        }
        servicio
          .iniciarSesion({
            usuario,
            contrasena: String(d.contrasena ?? ""),
            sucursal: String(d.sucursal ?? "").slice(0, 32),
          })
          .then(
            (s) => {
              const sb = s.cuerpo as { ok?: unknown; motivo?: unknown } | null;
              if (s.status === 200 && s.aviso !== "simulado" && typeof sb?.ok === "boolean") {
                /* Sólo la contraseña equivocada cuenta como fallo; con la
                 * contraseña buena (aunque falte elegir sucursal) se limpia. */
                const acerto = sb.ok || sb.motivo !== "credenciales";
                fallos.anotar(ip, usuario, acerto);
                /* Para poder decir POR QUÉ alguien no entró: hora, origen y
                 * motivo. Nunca el usuario ni la contraseña. */
                console.warn(
                  `[bridge] ${new Date().toISOString()} iniciar-sesion desde ${ip}: ${sb.ok ? "entró" : `no entró (${String(sb.motivo)})`}`,
                );
              }
              /* Al entrar, la sesión sale FIRMADA: es lo que después autoriza
               * cada pedido (`bridge/pedido-pv.ts`, `autorizar`). */
              const dentro = s.cuerpo as { ok?: unknown; usuario?: { clave?: string } } | null;
              if (s.status === 200 && dentro?.ok === true && dentro.usuario?.clave && secreto)
                enviar({
                  ...s,
                  cuerpo: { ...dentro, sesion: firmarSesion(dentro.usuario.clave, secreto) },
                });
              else enviar(s);
            },
            (e: unknown) => {
              console.error(
                `[bridge] iniciar-sesion: ${sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql)}`,
              );
              enviar({ status: 500, cuerpo: { error: "Error interno del bridge" }, aviso: null });
            },
          );
        console.log("[bridge] POST /erp/iniciar-sesion");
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
        if (!secreto || !usuarioDeSesionFirmada(d.sesion, secreto)) {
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
    try {
      if (ruta === "/erp/health") salida = await servicio.salud();
      else if (ruta === "/erp/salud-escritura") {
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
      } else if (ruta === "/erp/clientes")
        salida = await servicio.clientes(
          url.searchParams.get("q") ?? "",
          url.searchParams.get("clave") ?? undefined,
          url.searchParams.get("sucursal"),
        );
      else if (/^\/erp\/cliente\/[^/]+\/pedidos$/.test(ruta))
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
      else if (ruta === "/erp/capacidades") salida = await servicio.capacidades();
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
    } catch (e) {
      const msg = sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql);
      console.error(`[bridge] ${ruta}: ${msg}`);
      salida = { status: 500, cuerpo: { error: "Error interno del bridge" }, aviso: null };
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
    console.warn("[bridge] AVISO: /erp/* sin llave (ERP_BRIDGE_LEGADO_SIN_LLAVE=1, temporal)");
  const accesoPv = cfg.simulado || !cfg.sql ? null : new AccesoPedidoPvSql(cfg.sql);
  /* Alta del cliente nuevo (spu_GuardaCliente): ENSAYO salvo ERP_ALTA_CLIENTE_REAL=1. */
  const accesoAlta = cfg.simulado || !cfg.sql ? null : new AccesoAltaClienteSql(cfg.sql);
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
  const pedidoPv =
    !accesoPv || !cfg.sql
      ? null
      : crearEnvioPedidoPv({
          sesiones: { secreto: secretoDeSesion },
          acceso: accesoPv,
          imagen: () => configImagen(process.env, cfg.simulado),
          sql: cfg.sql,
          alta: { acceso: accesoAlta, real: altaReal },
        });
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
      legadoSinLlave: true,
      llaveDelPuente: llave,
      saludEscritura,
      secretoDeSesion,
    }),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
