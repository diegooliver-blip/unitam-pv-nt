/* PANEL INTERNO DE UNITAM PV-NT (Diego, 2026-10-06: «un link local con ese panel
 * de control, perfectamente conectado a la plataforma, por ende a SQL Server, por
 * ende al punto de venta, para ver qué está pasando y cómo están las conexiones»).
 *
 * Un proceso aparte de la plataforma: `npm run panel` → http://127.0.0.1:8090.
 * Sólo escucha en esta máquina. Lee:
 *   · la plataforma en producción y en local (HTTP);
 *   · el bridge del ERP (/erp/health);
 *   · el SQL Server del ERP con consultas FIJAS de sólo lectura (abajo, `CONSULTAS`):
 *     ninguna recibe texto del navegador y la guarda rechaza todo lo que no sea un
 *     SELECT simple;
 *   · lo que llegó al PUNTO DE VENTA en la cuenta PRUEBAS (pvpedidos, pvcatlogotipos);
 *   · git (último commit) y el roadmap versionado (docs/roadmap.json);
 *   · los tiempos de levantamiento (Vercel Blob `tiempos/`) si hay BLOB_READ_WRITE_TOKEN.
 * Las credenciales salen de .env.local y nunca viajan al navegador. */
import { createServer, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import sql from "mssql";
import { cargarEnvLocal, leerConfig, sanearMensaje, type ConfigSql } from "../bridge/config";

cargarEnvLocal();

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const PUERTO = Number(process.env["PANEL_PUERTO"] ?? 8090);
const PRODUCCION = process.env["PANEL_URL_PRODUCCION"] ?? "https://unitam-pv-nt.vercel.app";
const LOCAL = process.env["PANEL_URL_LOCAL"] ?? "http://localhost:8080";
const BRIDGE = (process.env["VITE_ERP_BRIDGE_URL"] ?? "http://127.0.0.1:8787").replace(/\/$/, "");
/** La cuenta del punto de venta donde se ve lo que manda la plataforma. */
const CUENTA_DE_PRUEBAS = "PRUEBAS";
/** Donde se consultan existencias. */
const SUCURSAL_DE_EXISTENCIAS = "NORTE";

const cfg = leerConfig();

/* ── Consultas fijas, sólo lectura ───────────────────────────────────────── */
const CONSULTAS = {
  servidor: `SELECT @@SERVERNAME AS servidor, DB_NAME() AS base, CONVERT(varchar(30), SERVERPROPERTY('ProductVersion')) AS version, GETDATE() AS ahora`,
  pedidos: `SELECT TOP 15 p.serie, p.folio, p.status, p.agente, p.qgenera, p.total, p.fechagen, p.mc
            FROM pvpedidos p WITH (NOLOCK)
            WHERE p.cve_sucursal = @cuenta ORDER BY p.fechagen DESC`,
  pedidosHoy: `SELECT COUNT(*) AS n FROM pvpedidos WITH (NOLOCK)
               WHERE cve_sucursal = @cuenta AND fechagen >= CAST(GETDATE() AS date)`,
  logotipos: `SELECT TOP 15 l.cve_logo, l.tamano, l.cve_tamano, l.codigo_digit, l.agente, l.qgenera, l.fechagen
              FROM pvcatlogotipos l WITH (NOLOCK)
              WHERE l.cve_sucursal = @cuenta ORDER BY l.fechagen DESC`,
  logotiposHoy: `SELECT COUNT(*) AS n FROM pvcatlogotipos WITH (NOLOCK)
                 WHERE cve_sucursal = @cuenta AND fechagen >= CAST(GETDATE() AS date)`,
} as const;

/** La guarda: un SELECT simple, sin `;` ni verbos de escritura. */
function esSoloLectura(q: string): boolean {
  const t = q.replace(/\s+/g, " ").trim().toUpperCase();
  return (
    t.startsWith("SELECT ") &&
    !t.includes(";") &&
    !/\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|CREATE|EXEC|EXECUTE|TRUNCATE|GRANT|DENY|REVOKE|INTO)\b/.test(
      t,
    )
  );
}
for (const [k, q] of Object.entries(CONSULTAS))
  if (!esSoloLectura(q)) throw new Error(`Consulta del panel no es de sólo lectura: ${k}`);

let pool: Promise<sql.ConnectionPool> | null = null;
function conectar(c: ConfigSql): Promise<sql.ConnectionPool> {
  if (!pool) {
    const p = new sql.ConnectionPool({
      server: c.server,
      database: c.database,
      user: c.user,
      password: c.password,
      connectionTimeout: 8_000,
      requestTimeout: 10_000,
      pool: { max: 2, min: 0, idleTimeoutMillis: 30_000 },
      options: {
        encrypt: c.encrypt,
        trustServerCertificate: c.trustServerCertificate,
        enableArithAbort: true,
        appName: "unitam-panel-interno",
        readOnlyIntent: true,
        /* El ERP guarda hora local de la tienda (GETDATE); sin esto se leería como UTC. */
        useUTC: false,
        ...(c.puerto ? {} : c.instancia ? { instanceName: c.instancia } : {}),
      },
      ...(c.puerto ? { port: c.puerto } : {}),
    });
    p.on("error", () => {
      pool = null;
    });
    pool = p.connect().catch((e: unknown) => {
      pool = null;
      throw e;
    });
  }
  return pool;
}

async function consultar(nombre: keyof typeof CONSULTAS): Promise<Record<string, unknown>[]> {
  if (!cfg.sql) throw new Error(`Faltan variables: ${cfg.faltan.join(", ")}`);
  const q = CONSULTAS[nombre];
  if (!esSoloLectura(q)) throw new Error("Consulta rechazada por la guarda");
  const p = await conectar(cfg.sql);
  const r = await p.request().input("cuenta", sql.VarChar(15), CUENTA_DE_PRUEBAS).query(q);
  return r.recordset as Record<string, unknown>[];
}

/* ── Chequeos ─────────────────────────────────────────────────────────────── */
type Chequeo = { estado: "ok" | "aviso" | "falla"; ms: number; detalle: string; datos?: unknown };

async function medir(fn: () => Promise<Omit<Chequeo, "ms">>, tope = 12_000): Promise<Chequeo> {
  const t = performance.now();
  try {
    const r = await Promise.race([
      fn(),
      new Promise<never>((_, no) =>
        setTimeout(() => no(new Error(`sin respuesta en ${tope / 1000} s`)), tope),
      ),
    ]);
    return { ...r, ms: Math.round(performance.now() - t) };
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    return {
      estado: "falla",
      ms: Math.round(performance.now() - t),
      detalle: sanearMensaje(m, cfg.sql),
    };
  }
}

async function http(url: string): Promise<Omit<Chequeo, "ms">> {
  const r = await fetch(url, { redirect: "manual" });
  const ok = r.status < 400;
  return {
    estado: ok ? "ok" : "falla",
    detalle: `HTTP ${r.status}${r.headers.get("x-vercel-id") ? " · Vercel" : ""}`,
  };
}

function tcp(host: string, puerto: number): Promise<Omit<Chequeo, "ms">> {
  return new Promise((si, no) => {
    const s = connect({ host, port: puerto });
    s.setTimeout(5_000);
    s.once("connect", () => {
      s.destroy();
      si({ estado: "ok", detalle: `${host}:${puerto} abierto (VPN arriba)` });
    });
    s.once("timeout", () => {
      s.destroy();
      no(new Error(`${host}:${puerto} no contesta: ¿VPN conectada?`));
    });
    s.once("error", (e) => no(e));
  });
}

async function bridge(): Promise<Omit<Chequeo, "ms">> {
  const r = await fetch(`${BRIDGE}/erp/health`).catch(() => {
    throw new Error(
      `Apagado (puerto ${new URL(BRIDGE).port || "8787"}). Para encenderlo: npm run erp:bridge (la tablet lo necesita para existencias y clientes).`,
    );
  });
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (!r.ok) return { estado: "falla", detalle: `HTTP ${r.status}`, datos: j };
  const origen = String(j?.["origen"] ?? "");
  const datos = (j?.["datos"] ?? {}) as Record<string, unknown>;
  const leeSql = datos["sql"] === true;
  return {
    estado: origen === "simulado" || !leeSql ? "aviso" : "ok",
    detalle:
      origen === "simulado"
        ? "Arriba, pero con datos simulados"
        : leeSql
          ? `Arriba y leyendo el ERP (${String(datos["latenciaMs"] ?? "?")} ms)`
          : String(datos["aviso"] ?? "Arriba, sin SQL"),
    datos: { origen, ...datos },
  };
}

function git(): Omit<Chequeo, "ms"> {
  const run = (a: string[]) => execFileSync("git", a, { cwd: RAIZ, encoding: "utf8" }).trim();
  const ultimo = run(["log", "-1", "--format=%h|%ad|%s", "--date=format:%Y-%m-%d %H:%M"]);
  const [hash, fecha, msg] = ultimo.split("|");
  const sinSubir = Number(run(["rev-list", "--count", "origin/main..main"]) || 0);
  return {
    estado: sinSubir ? "aviso" : "ok",
    detalle: sinSubir ? `${sinSubir} commit(s) sin subir a GitHub` : "Al día con GitHub",
    datos: { hash, fecha, mensaje: msg },
  };
}

async function tiempos(): Promise<Omit<Chequeo, "ms">> {
  const token = process.env["BLOB_READ_WRITE_TOKEN"];
  if (!token)
    return {
      estado: "aviso",
      detalle:
        "Para leer los tiempos agrega BLOB_READ_WRITE_TOKEN a .env.local (el mismo de Vercel).",
      datos: [],
    };
  const { list, get } = await import("@vercel/blob");
  const { blobs } = await list({ prefix: "tiempos/", token, limit: 100 });
  const filas: unknown[] = [];
  for (const b of blobs
    .sort((a, z) => +new Date(z.uploadedAt) - +new Date(a.uploadedAt))
    .slice(0, 40)) {
    try {
      const r = await get(b.pathname, { access: "private", token });
      if (r && "stream" in r && r.stream)
        filas.push(JSON.parse(await new Response(r.stream).text()));
    } catch {
      /* un registro ilegible no tumba el panel */
    }
  }
  return { estado: "ok", detalle: `${blobs.length} pedido(s) con tiempo registrado`, datos: filas };
}

async function estado() {
  const [
    produccion,
    local,
    red,
    sqlServidor,
    puente,
    pedidos,
    pedidosHoy,
    logotipos,
    logotiposHoy,
    tiemposR,
  ] = await Promise.all([
    medir(() => http(PRODUCCION)),
    medir(
      () =>
        http(LOCAL).catch(() => {
          throw new Error("Apagada. Para encenderla: npm run dev (puerto 8080).");
        }),
      4_000,
    ),
    medir(() =>
      cfg.sql
        ? tcp(cfg.sql.server, cfg.sql.puerto ?? 1433)
        : Promise.reject(new Error(`Faltan variables: ${cfg.faltan.join(", ")}`)),
    ),
    medir(async () => {
      const [f] = await consultar("servidor");
      return {
        estado: "ok",
        detalle: `${String(f?.["servidor"])} · base ${String(f?.["base"])} · SQL ${String(f?.["version"])}`,
        datos: f,
      };
    }),
    medir(bridge, 5_000),
    medir(async () => ({
      estado: "ok",
      detalle: "Últimos pedidos de la cuenta PRUEBAS",
      datos: await consultar("pedidos"),
    })),
    medir(async () => {
      const [f] = await consultar("pedidosHoy");
      return { estado: "ok", detalle: "pedidos hoy", datos: Number(f?.["n"] ?? 0) };
    }),
    medir(async () => ({
      estado: "ok",
      detalle: "Últimos logotipos dados de alta en PRUEBAS",
      datos: await consultar("logotipos"),
    })),
    medir(async () => {
      const [f] = await consultar("logotiposHoy");
      return { estado: "ok", detalle: "logotipos hoy", datos: Number(f?.["n"] ?? 0) };
    }),
    medir(tiempos, 15_000),
  ]);
  return {
    generado: new Date().toISOString(),
    configuracion: {
      cuentaDePruebas: CUENTA_DE_PRUEBAS,
      existencias: SUCURSAL_DE_EXISTENCIAS,
      produccion: PRODUCCION,
      local: LOCAL,
      bridge: BRIDGE,
    },
    conexiones: {
      produccion,
      local,
      red,
      sql: sqlServidor,
      bridge: puente,
      git: await medir(async () => git()),
    },
    puntoDeVenta: { pedidos, pedidosHoy, logotipos, logotiposHoy },
    tiempos: tiemposR,
  };
}

/* ── Servidor ─────────────────────────────────────────────────────────────── */
function enviar(res: ServerResponse, codigo: number, tipo: string, cuerpo: string) {
  res.writeHead(codigo, {
    "content-type": tipo,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(cuerpo);
}

/* PEDIDO AL NT (Usp_InsPedidoPv) · la matriz de las 68 columnas de Diego
 * (docs/erp/matriz-columnas-pedido-pv.json, la genera scripts/matriz-pedido-pv.ts)
 * y el estado VIVO de los bloques del SP, leído con OBJECT_DEFINITION (SELECT). */
const BLOQUES_SP = [
  [
    "1",
    "Alta de logotipos (pvcatlogotipos + status + autorización + observ + hilos)",
    "INSERT INTO dbo.pvcatlogotipos",
  ],
  ["2.1", "Cabecera pvpedidos", "INSERT INTO dbo.pvpedidos"],
  ["2.2", "Observaciones pvpedobserv", "INSERT INTO dbo.pvpedobserv"],
  ["2.3", "Prendas pvpedmod", "INSERT INTO dbo.pvpedmod"],
  ["2.4", "Kit de logos pvPedKitLog", "INSERT INTO dbo.pvPedKitLog"],
  ["2.5", "Nombres pvpednombre", "INSERT INTO dbo.pvpednombre"],
  ["2.6", "Digitalización pvpeddigit", "INSERT INTO dbo.pvpeddigit"],
] as const;

async function pedidoPv(): Promise<Record<string, unknown>> {
  const matriz = JSON.parse(
    readFileSync(new URL("../docs/erp/matriz-columnas-pedido-pv.json", import.meta.url), "utf8"),
  ) as unknown;
  let bloques: { bloque: string; que: string; estado: string; linea: number | null }[] = [];
  let aviso: string | null = null;
  try {
    if (!cfg.sql) throw new Error(`Faltan variables: ${cfg.faltan.join(", ")}`);
    const p = await conectar(cfg.sql);
    const r = await p
      .request()
      .query("SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv')) AS def");
    const def = String((r.recordset[0] as { def?: string } | undefined)?.def ?? "");
    if (!def) throw new Error("Usp_InsPedidoPv no existe o no hay permiso para leer su definición");
    const lineas = def.split(String.fromCharCode(10));
    bloques = BLOQUES_SP.map(([bloque, que, marca]) => {
      const i = lineas.findIndex((l) => l.includes(marca));
      return {
        bloque,
        que,
        estado: i < 0 ? "no está" : lineas[i]!.trim().startsWith("--") ? "comentado" : "activo",
        linea: i < 0 ? null : i + 1,
      };
    });
  } catch (e) {
    aviso = sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql);
  }
  return { matriz, bloques, aviso };
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (req.method !== "GET") return enviar(res, 405, "text/plain; charset=utf-8", "Sólo lectura");
    if (url.pathname === "/")
      return enviar(
        res,
        200,
        "text/html; charset=utf-8",
        readFileSync(new URL("./index.html", import.meta.url), "utf8"),
      );
    if (url.pathname === "/api/estado")
      return enviar(res, 200, "application/json; charset=utf-8", JSON.stringify(await estado()));
    if (url.pathname === "/api/pedido-pv")
      return enviar(res, 200, "application/json; charset=utf-8", JSON.stringify(await pedidoPv()));
    if (url.pathname === "/api/roadmap")
      return enviar(
        res,
        200,
        "application/json; charset=utf-8",
        readFileSync(new URL("../docs/roadmap.json", import.meta.url), "utf8"),
      );
    return enviar(res, 404, "text/plain; charset=utf-8", "No existe");
  } catch (e) {
    return enviar(
      res,
      500,
      "text/plain; charset=utf-8",
      sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql),
    );
  }
}).listen(PUERTO, "127.0.0.1", () => {
  console.log(`Panel interno: http://127.0.0.1:${PUERTO}`);
});
