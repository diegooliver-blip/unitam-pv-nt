import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { dirname, join } from "node:path";
import { ZodError } from "zod";
import {
  extraerLlave,
  rutaDelAlmacen,
  verificarLlave,
  type RegistroDeLlave,
  type Scope,
} from "./llaves";
import { configImagen, rutaImagenDeLogotipo, TOPE_CUERPO_BYTES } from "./logotipos-imagen";
import { LimiteDePeticiones } from "./resiliencia";
import { emparejar, ErrorDeApi, registroDeRutas, SalidaDirecta, type Ruta } from "./rutas";
import type { Salida, Servicio } from "./servicio";
import { ErrorDeRed } from "./sql";

/* API v1 DEL BRIDGE · `/api/v1/*` (contrato: docs/erp/api-v1-contrato.md).
 *
 * Orden de cada petición:
 *   llave (401, cuerpo genérico) → ruta (404) → scope (403) → sucursal de la
 *   llave (403 si `?sucursal=` no le toca) → límite por id de llave (429 +
 *   Retry-After) → params (400) → caché por ruta + ETag débil (304) → manejador.
 * Respuesta `{ datos, origen, al }` (páginas: `{ datos, total, mas, origen, al }`);
 * errores `{ error: { codigo, mensaje, ref } }`.
 * Bitácora JSONL `{ al, keyId, plantilla, status, filas, ms }`: nunca query,
 * clave de cliente, sucursal pedida ni IP.
 */

export const PREFIJO_V1 = "/api/v1";

export type Origen = "vivo" | "snapshot" | "simulado";

export interface RespuestaV1 {
  status: number;
  cuerpo: unknown;
  encabezados: Record<string, string>;
}

export interface OpcionesApiV1 {
  servicio: Servicio;
  simulado: boolean;
  /** Rutas de consultas; por omisión las de `registroDeRutas()`. */
  rutas?: readonly Ruta[];
  verificar?: ((cabecera: string | undefined) => RegistroDeLlave | null) | undefined;
  /** Archivo JSONL; null = sin bitácora. Por omisión ERP_BRIDGE_BITACORA o
   *  `bitacora-api.jsonl` junto al almacén de llaves. */
  bitacora?: string | null | undefined;
  reloj?: (() => number) | undefined;
  /** El fetch hacia el servicio PHP de imágenes (el eval pasa uno falso). */
  fetchImagenes?: typeof fetch | undefined;
}

/** Lee el cuerpo JSON de un POST con tope; null si excede o no es JSON. */
function leerCuerpo(req: IncomingMessage, tope: number): Promise<unknown> {
  return new Promise((resolver) => {
    const trozos: Buffer[] = [];
    let n = 0;
    let excedido = false;
    req.on("data", (c: Buffer) => {
      n += c.length;
      if (n > tope) excedido = true;
      else trozos.push(c);
    });
    req.on("end", () => {
      if (excedido) return resolver(EXCEDIDO);
      try {
        resolver(JSON.parse(Buffer.concat(trozos).toString("utf8") || "null"));
      } catch {
        resolver(null);
      }
    });
    req.on("error", () => resolver(null));
  });
}
const EXCEDIDO = Symbol("excedido");

export function rutaDeBitacora(): string {
  const propia = process.env["ERP_BRIDGE_BITACORA"]?.trim();
  return propia || join(dirname(rutaDelAlmacen()), "bitacora-api.jsonl");
}

const CUERPO_401 = "Llave ausente, inválida o vencida";
const PARAM_VALIDO = /^[^/\\<>]{1,64}$/;
const tieneControl = (v: string) => [...v].some((c) => c.charCodeAt(0) < 32);

function error(status: number, codigo: string, mensaje: string, ref = randomUUID().slice(0, 8)) {
  return { status, cuerpo: { error: { codigo, mensaje, ref } }, ref };
}

function filasDe(datos: unknown): number {
  if (Array.isArray(datos)) return datos.length;
  if (datos && typeof datos === "object") {
    // Formas compuestas (`{regiones, posiciones, medidas}`): suma de sus arreglos.
    const arr = Object.values(datos).filter(Array.isArray) as unknown[][];
    return arr.length ? arr.reduce((n, a) => n + a.length, 0) : 1;
  }
  return datos === null || datos === undefined ? 0 : 1;
}

const etagDe = (datos: unknown) =>
  `W/"${createHash("sha1")
    .update(JSON.stringify(datos ?? null))
    .digest("hex")}"`;

/** Mensaje de error de una Salida vieja (`{ error: "texto" }`). */
function mensajeDeSalida(s: Salida): string {
  const e = (s.cuerpo as { error?: unknown } | null)?.error;
  return typeof e === "string" ? e : "Error del ERP";
}
const CODIGO_POR_STATUS: Record<number, string> = {
  400: "validacion",
  404: "no_encontrado",
  429: "demasiadas",
  502: "contrato",
  503: "erp_no_disponible",
};

/** Alias autenticados de lo que ya servía `/erp/*` (manejadores de servicio.ts). */
function alias(servicio: Servicio, op: OpcionesApiV1): Ruta[] {
  const q = (ctx: { query: URLSearchParams }) => Object.fromEntries(ctx.query);
  const d = (p: Promise<Salida>) => p.then((s) => new SalidaDirecta(s));
  return [
    { plantilla: "/salud", scope: "salud:leer", ttlMs: 0, manejar: () => d(servicio.salud()) },
    {
      plantilla: "/posiciones",
      scope: "posiciones:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.posiciones(q(c))),
    },
    {
      plantilla: "/posiciones/agregadas",
      scope: "posiciones:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.posicionesAgregadas(q(c))),
    },
    {
      plantilla: "/posiciones/tamano-logo",
      scope: "posiciones:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.tamanoLogo(q(c))),
    },
    {
      plantilla: "/vistas",
      scope: "posiciones:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.vistas(q(c))),
    },
    {
      /* Existencias y precio por talla (spu_PedidoPartida_Sel). Para mostrar
       * existencias; el precio que se cobra sale de `/precios`. */
      plantilla: "/articulo/:sku",
      scope: "catalogo:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.articulo(c.params["sku"] ?? "", c.query.get("fresco") === "1")),
    },
    {
      plantilla: "/productos",
      scope: "catalogo:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.productos(c.query.get("fresco") === "1")),
    },
    {
      plantilla: "/tipos-prenda",
      scope: "catalogo:leer",
      ttlMs: 0,
      manejar: () => d(servicio.tiposPrenda()),
    },
    {
      plantilla: "/tipos-prenda/:sku",
      scope: "catalogo:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.tipoPrenda(c.params["sku"] ?? "")),
    },
    {
      plantilla: "/logotipos",
      scope: "logotipos:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.logotiposDelCliente(q(c))),
    },
    {
      plantilla: "/logotipos/uso",
      scope: "logotipos:leer",
      ttlMs: 0,
      manejar: (c) => d(servicio.usoDeLogotiposDelCliente(q(c))),
    },
    {
      plantilla: "/clientes/:clave/pedidos",
      scope: "clientes:historial",
      ttlMs: 0,
      manejar: (c) => d(servicio.pedidosDelCliente(c.params["clave"] ?? "", q(c))),
    },
    {
      plantilla: "/clientes/:clave/prendas",
      scope: "clientes:historial",
      ttlMs: 0,
      manejar: (c) => d(servicio.prendasDelCliente(c.params["clave"] ?? "", q(c))),
    },
    {
      plantilla: "/clientes/:clave/hilos-de-texto",
      scope: "clientes:historial",
      ttlMs: 0,
      manejar: (c) => d(servicio.hilosDeTextoDelCliente(c.params["clave"] ?? "", q(c))),
    },
    {
      plantilla: "/clientes/:clave/ventas-acumuladas",
      scope: "clientes:historial",
      ttlMs: 0,
      manejar: (c) => d(servicio.ventasAcumuladasDelCliente(c.params["clave"] ?? "")),
    },
    {
      plantilla: "/pedidos/:serie/:folio",
      scope: "clientes:historial",
      ttlMs: 0,
      manejar: (c) => d(servicio.pedido(c.params["serie"] ?? "", c.params["folio"] ?? "")),
    },
    /* La hoja del pedido («Vista previa» del NT, sólo lectura): la misma del
     * alias `/erp/pedido/:serie/:folio/hoja`, para el modo «servidor». */
    {
      plantilla: "/pedidos/:serie/:folio/hoja",
      scope: "clientes:historial",
      ttlMs: 0,
      manejar: (c) => d(servicio.hojaDelPedido(c.params["serie"] ?? "", c.params["folio"] ?? "")),
    },
    /* La imagen del logotipo al servicio PHP del ERP (Diego 2026-10-08).
     * Única ruta POST de la v1; simulada salvo ERP_LOGOTIPOS_SIMULAR=0. */
    rutaImagenDeLogotipo(
      () => configImagen(process.env, op.simulado),
      () => op.fetchImagenes ?? globalThis.fetch,
    ),
  ];
}

/** Ruta de clientes: la respuesta nunca se guarda en un intermediario. */
const esDeClientes = (r: Ruta) =>
  r.scope.startsWith("clientes:") || r.plantilla.startsWith("/clientes");

export function crearApiV1(op: OpcionesApiV1) {
  const reloj = op.reloj ?? Date.now;
  const verificar = op.verificar ?? verificarLlave;
  const bitacora = op.bitacora === undefined ? rutaDeBitacora() : op.bitacora;
  const rutas = op.rutas
    ? [...alias(op.servicio, op), ...op.rutas]
    : registroDeRutas(alias(op.servicio, op));
  const origenPorOmision: Origen = op.simulado ? "simulado" : "vivo";
  /** Un limitador por rpm (las llaves con el mismo rpm comparten instancia, no cuenta). */
  const limites = new Map<number, LimiteDePeticiones>();
  const cache = new Map<string, { hasta: number; cuerpo: unknown; etag: string; filas: number }>();

  function anotar(entrada: Record<string, unknown>) {
    if (!bitacora) return;
    try {
      mkdirSync(dirname(bitacora), { recursive: true });
      appendFileSync(bitacora, JSON.stringify(entrada) + "\n", "utf8");
    } catch {
      /* La bitácora es de mejor esfuerzo: nunca tumba una petición. */
    }
  }

  /** Sucursal efectiva: de la llave; `pedida` sólo si la llave la incluye. */
  function sucursalDe(llave: RegistroDeLlave, pedida: string | null): string | null {
    const p = pedida?.trim().toUpperCase();
    const permitidas = llave.sucursales.map((s) => s.trim().toUpperCase());
    if (!p) return permitidas[0] ?? "";
    if (permitidas.length && !permitidas.includes(p)) return null;
    return p;
  }

  /** `quien`: a quién se le cuenta el límite además de la llave (la tablet,
   *  para el alias sin llave que comparten todas). */
  async function manejar(req: IncomingMessage, quien?: string): Promise<RespuestaV1> {
    const inicio = reloj();
    const url = new URL(req.url ?? "/", "http://bridge");
    const path = url.pathname.replace(/\/+$/, "").slice(PREFIJO_V1.length) || "/";
    const encabezados: Record<string, string> = {};
    let keyId: string | null = null;
    let plantilla = "(desconocida)";
    let filas = 0;

    const cerrar = (status: number, cuerpo: unknown, ref?: string): RespuestaV1 => {
      anotar({
        al: new Date(reloj()).toISOString(),
        keyId,
        plantilla,
        status,
        filas,
        ms: reloj() - inicio,
        ...(ref ? { ref } : {}),
      });
      if (!encabezados["Cache-Control"]) encabezados["Cache-Control"] = "no-store";
      return { status, cuerpo, encabezados };
    };
    const fallar = (status: number, codigo: string, mensaje: string, ref?: string) => {
      const e = error(status, codigo, mensaje, ref);
      return cerrar(e.status, e.cuerpo, e.ref);
    };

    const llave = verificar(extraerLlave(req.headers));
    if (!llave) return fallar(401, "no_autorizado", CUERPO_401);
    keyId = llave.id;

    /* GET, salvo la imagen del logotipo (POST, Diego 2026-10-08). El flete
     * quedó FUERA de la API v1 (orden de Diego 2026-10-07, «Flete déjalo fuera
     * por ahora»): sigue en `POST /erp/autorizar-flete`. */
    const metodo = req.method === "POST" ? "POST" : req.method === "GET" ? "GET" : null;
    if (!metodo)
      return fallar(405, "metodo", "La API v1 sólo acepta GET (y POST en la imagen del logotipo)");
    let ruta: Ruta | undefined;
    let params: Record<string, string> = {};
    for (const r of rutas) {
      const m = emparejar(r.plantilla, path);
      if (m) {
        ruta = r;
        params = m;
        plantilla = r.plantilla;
        break;
      }
    }
    /* Un POST fuera de la imagen del logotipo es 405 (el bridge no escribe). */
    if (!ruta && metodo === "POST") return fallar(405, "metodo", "La API v1 sólo acepta GET");
    if (!ruta) return fallar(404, "no_encontrado", "Ruta desconocida");
    if ((ruta.metodo ?? "GET") !== metodo)
      return fallar(405, "metodo", `Esta ruta sólo acepta ${ruta.metodo ?? "GET"}`);

    const scope: Scope = ruta.scope;
    if (!llave.scopes.includes(scope))
      return fallar(403, "sin_permiso", `La llave no tiene el permiso ${scope}`);

    const pedida = url.searchParams.get("sucursal");
    const sucursal = sucursalDe(llave, pedida);
    if (sucursal === null)
      return fallar(403, "sucursal_ajena", "La llave no tiene permiso para esa sucursal");

    let limite = limites.get(llave.rpm);
    if (!limite)
      limites.set(llave.rpm, (limite = new LimiteDePeticiones(llave.rpm, 60_000, reloj)));
    if (!limite.permitir(quien ? `${llave.id}|${quien}` : llave.id)) {
      encabezados["Retry-After"] = "60";
      return fallar(429, "demasiadas", "Demasiadas consultas con esta llave; espera un minuto");
    }

    for (const v of Object.values(params))
      if (!PARAM_VALIDO.test(v) || tieneControl(v))
        return fallar(400, "validacion", "Parámetro de ruta inválido");

    const r = ruta;
    let cuerpoPedido: unknown = undefined;
    if (metodo === "POST") {
      cuerpoPedido = await leerCuerpo(req, TOPE_CUERPO_BYTES);
      if (cuerpoPedido === EXCEDIDO)
        return fallar(413, "demasiado_grande", "El cuerpo de la petición pesa demasiado");
      if (!cuerpoPedido || typeof cuerpoPedido !== "object")
        return fallar(400, "validacion", "El cuerpo debe ser un objeto JSON");
    }
    if (esDeClientes(r) || metodo === "POST") encabezados["Cache-Control"] = "no-store";
    else encabezados["Cache-Control"] = `private, max-age=${Math.floor(r.ttlMs / 1000)}`;

    const consulta = [...url.searchParams].sort(([a], [b]) => a.localeCompare(b));
    const claveCache = JSON.stringify([r.plantilla, params, consulta, sucursal]);
    const inm = req.headers["if-none-match"];
    const responder = (cuerpo: unknown, etag: string) => {
      encabezados["ETag"] = etag;
      if (
        inm &&
        String(inm)
          .split(/\s*,\s*/)
          .includes(etag)
      )
        return cerrar(304, null);
      return cerrar(200, cuerpo);
    };

    const enCache = r.ttlMs > 0 && metodo === "GET" ? cache.get(claveCache) : undefined;
    if (enCache && enCache.hasta > reloj()) {
      filas = enCache.filas;
      return responder(enCache.cuerpo, enCache.etag);
    }

    let resultado: unknown;
    try {
      resultado = await r.manejar({
        params,
        query: url.searchParams,
        llave,
        sucursal,
        ...(metodo === "POST" ? { cuerpo: cuerpoPedido } : {}),
      });
    } catch (e) {
      if (e instanceof ErrorDeApi) return fallar(e.status, e.codigo, e.message);
      if (e instanceof ZodError)
        return fallar(400, "validacion", e.issues[0]?.message ?? "Parámetros inválidos");
      if (e instanceof ErrorDeRed)
        return fallar(503, "erp_no_disponible", "ERP no disponible (¿VPN conectada?)");
      const ref = randomUUID().slice(0, 8);
      console.error(`[api-v1] ${r.plantilla} ref=${ref}: ${e instanceof Error ? e.name : "error"}`);
      return fallar(500, "interno", "Error interno del bridge", ref);
    }

    let cuerpo: Record<string, unknown>;
    if (resultado instanceof SalidaDirecta) {
      const s = resultado.salida;
      if (s.aviso) encabezados["X-Erp-Aviso"] = encodeURIComponent(s.aviso);
      if (s.status < 200 || s.status >= 300)
        return fallar(s.status, CODIGO_POR_STATUS[s.status] ?? "error", mensajeDeSalida(s));
      cuerpo = s.cuerpo as Record<string, unknown>;
    } else if (
      resultado &&
      typeof resultado === "object" &&
      !Array.isArray(resultado) &&
      "datos" in resultado
    ) {
      // El manejador ya trae página (`{datos,total,mas}`) u origen propio.
      const x = resultado as Record<string, unknown>;
      cuerpo = {
        ...x,
        origen: x["origen"] ?? origenPorOmision,
        al: x["al"] ?? new Date(reloj()).toISOString(),
      };
    } else {
      cuerpo = {
        datos: resultado ?? null,
        origen: origenPorOmision,
        al: new Date(reloj()).toISOString(),
      };
    }
    filas = filasDe(cuerpo["datos"]);
    const etag = etagDe(cuerpo["datos"]);
    if (r.ttlMs > 0) {
      cache.set(claveCache, { hasta: reloj() + r.ttlMs, cuerpo, etag, filas });
      if (cache.size > 2000) for (const [k, v] of cache) if (v.hasta <= reloj()) cache.delete(k);
    }
    return responder(cuerpo, etag);
  }

  return { manejar, rutas };
}

export type ApiV1 = ReturnType<typeof crearApiV1>;
