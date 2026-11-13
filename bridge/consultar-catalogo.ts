import sql from "mssql";
import { leerConfig, sanearMensaje, type ConfigSql } from "./config";
import { ErrorDeRed, esDeRed } from "./sql";

/* CONSULTOR DEL CATÁLOGO (API v1) · SELECT parametrizados, solo lectura.
 *
 * Contrato (docs/erp/api-v1-contrato.md): `request.input` para todo valor,
 * `TOP` en cada consulta, timeout por consulta, sin EXEC ni concatenación.
 * Cada consulta lleva un `nombre` estable: el simulado contesta por nombre
 * (fixtures sintéticos) y la bitácora mide por nombre, sin datos.
 */

export type ParametroSql =
  | { nombre: string; tipo: "varchar"; largo: number; valor: string }
  | { nombre: string; tipo: "int"; valor: number };

export type FilaSql = Record<string, unknown>;

export type ConsultaSql = {
  nombre: string;
  texto: string;
  parametros: ParametroSql[];
  timeoutMs: number;
};

export type Consultor = (c: ConsultaSql) => Promise<FilaSql[]>;

const PROHIBIDAS =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|EXEC|EXECUTE|CREATE|MERGE|TRUNCATE|GRANT|INTO)\b|#/i;

/** Guarda local: sólo SELECT/WITH, con TOP, sin tablas temporales ni escritura. */
export function revisarConsulta(c: ConsultaSql): void {
  if (!/^\s*(SELECT|WITH)\b/i.test(c.texto)) throw new Error(`${c.nombre}: no es SELECT`);
  if (PROHIBIDAS.test(c.texto)) throw new Error(`${c.nombre}: palabra prohibida en la consulta`);
  if (!/\bTOP\s*\(?\s*\d+/i.test(c.texto)) throw new Error(`${c.nombre}: falta TOP`);
}

export function crearConsultorSql(cfg: ConfigSql): Consultor {
  let pool: Promise<sql.ConnectionPool> | null = null;
  const conectar = () => {
    if (!pool) {
      const p = new sql.ConnectionPool({
        server: cfg.server,
        database: cfg.database,
        user: cfg.user,
        password: cfg.password,
        connectionTimeout: 15_000,
        requestTimeout: 60_000,
        pool: { max: 3, min: 0, idleTimeoutMillis: 30_000 },
        options: {
          encrypt: cfg.encrypt,
          trustServerCertificate: cfg.trustServerCertificate,
          enableArithAbort: true,
          appName: "unitam-erp-bridge-catalogo",
          ...(cfg.puerto ? {} : cfg.instancia ? { instanceName: cfg.instancia } : {}),
        },
        ...(cfg.puerto ? { port: cfg.puerto } : {}),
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
  };
  return async (c) => {
    revisarConsulta(c);
    let req: sql.Request | null = null;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    try {
      req = (await conectar()).request();
      for (const p of c.parametros) {
        if (p.tipo === "int") req.input(p.nombre, sql.Int, p.valor);
        else req.input(p.nombre, sql.VarChar(p.largo), p.valor);
      }
      const r = req;
      const tope = new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => {
          r.cancel();
          rechazar(new ErrorDeRed(`${c.nombre}: excedió ${c.timeoutMs} ms`));
        }, c.timeoutMs);
      });
      const res = await Promise.race([r.query<FilaSql>(c.texto), tope]);
      return res.recordset ?? [];
    } catch (e) {
      if (e instanceof ErrorDeRed) throw e;
      const msg = sanearMensaje(e instanceof Error ? e.message : String(e), cfg);
      /* Sólo lo que de verdad es de red se reporta como red. Un error del SQL
       * (columna renombrada, permiso, sintaxis) sale como error interno y al
       * log: no debe apuntar a la VPN ni abrir el circuito. */
      if (esDeRed(e)) throw new ErrorDeRed(`${c.nombre}: ${msg}`);
      console.error(`[erp] ${c.nombre} falló en el SQL: ${msg}`);
      throw new Error(`${c.nombre}: ${msg}`);
    } finally {
      if (reloj) clearTimeout(reloj);
    }
  };
}

/** Simulado: contesta por nombre de consulta desde un mapa de filas sintéticas.
 *  Las filas pueden traer `_param` → sólo se devuelven las que casan con los parámetros. */
export function crearConsultorSimulado(datos: Record<string, FilaSql[]>): Consultor {
  return async (c) => {
    revisarConsulta(c);
    const filas = datos[c.nombre] ?? [];
    return filas.filter((f) => {
      const filtro = f["_param"] as Record<string, string | number> | undefined;
      if (!filtro) return true;
      return Object.entries(filtro).every(
        ([k, v]) => c.parametros.find((p) => p.nombre === k)?.valor === v,
      );
    });
  };
}

let consultorActual: Consultor | null = null;

/** El router o una eval inyectan el consultor; si nadie lo hizo, se arma desde el entorno. */
export function configurarConsultorCatalogo(c: Consultor | null): void {
  consultorActual = c;
}

export async function consultorCatalogo(): Promise<Consultor> {
  if (consultorActual) return consultorActual;
  const cfg = leerConfig();
  if (cfg.simulado || !cfg.sql) {
    const { readFileSync } = await import("node:fs");
    const ruta = new URL("./fixtures/api-v1-catalogo.json", import.meta.url);
    const fx = JSON.parse(readFileSync(ruta, "utf8")) as { consultas: Record<string, FilaSql[]> };
    consultorActual = crearConsultorSimulado(fx.consultas);
  } else {
    consultorActual = crearConsultorSql(cfg.sql);
  }
  return consultorActual;
}
