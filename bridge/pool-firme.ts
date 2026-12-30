import { COLUMNAS_DE_REQUISITOS, requisitosFaltantes } from "./requisitos-del-alta";
import sql from "mssql";
import { configDelPool } from "./sql";
import type { ConfigSql } from "./config";

/* EL POOL DE ESCRITURA QUE NO SE QUEDA MUERTO (v7, 2026-12-02).
 *
 * Síntoma en el servidor: tras ~3 días los pedidos dejaban de llegar al ERP
 * mientras las lecturas seguían bien (/erp/health OK, Usp_InsPedidoPv sin una
 * sola llamada contada). Las escrituras usan un pool APARTE (pedido-pv.ts,
 * alta-cliente.ts) que sólo se tiraba con el evento 'error' del pool: una
 * conexión TCP muerta (VPN o firewall que corta lo ocioso, SQL reiniciado)
 * lo dejaba entregando conexiones rotas o con un connect() que nunca resolvía.
 *
 * Aquí:
 *   - connectionTimeout 15 s y requestTimeout 60 s (los de configDelPool),
 *     idleTimeoutMillis 30 s, min 0, y validación del socket al prestar.
 *   - connect() compite contra un reloj: si no resuelve, el pool se tira.
 *   - Error de clase CONEXIÓN → se cierra y se descarta: la próxima llamada
 *     reconecta desde cero.
 *   - `leer`: reintenta UNA vez tras descartar (las lecturas previas al EXEC).
 *   - `escribir`: NUNCA reintenta (el EXEC puede haber quedado; eso lo decide
 *     la lógica de «dudoso» de pedido-pv.ts) pero sí descarta el pool, para
 *     que el SIGUIENTE pedido salga. */

/** Lo mínimo del ConnectionPool de mssql que se usa (las pruebas lo fingen). */
export interface PoolMinimo {
  connect(): Promise<unknown>;
  close(): Promise<unknown>;
  on(evento: "error", fn: (e: unknown) => void): unknown;
}

const CODIGOS_DE_CONEXION = new Set([
  "ESOCKET",
  "ECONNRESET",
  "ECONNCLOSED",
  "ECONNREFUSED",
  "ENOTOPEN",
  "EINVALIDSTATE",
  "ETIMEDOUT",
  "ETIMEOUT",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EINSTLOOKUP",
  "ECONNECT",
]);

const MENSAJES_DE_CONEXION =
  /connection lost|failed to connect|connection is closed|connection not yet open|pool is closed|socket hang up|read ECONNRESET|LoggedIn state|tope de conexión/i;

/** ¿El error dice que la conexión (no la consulta) está mal? Un ETIMEOUT de
 *  petición también cuenta: sobre un TCP medio muerto la consulta se queda
 *  esperando hasta el requestTimeout, y el pool que la dio no sirve más. */
export function esErrorDeConexion(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const x = e as { name?: unknown; code?: unknown; message?: unknown };
  if (x.name === "ConnectionError" || e instanceof sql.ConnectionError) return true;
  if (typeof x.code === "string" && CODIGOS_DE_CONEXION.has(x.code)) return true;
  return typeof x.message === "string" && MENSAJES_DE_CONEXION.test(x.message);
}

/** connect() que no resolvió a tiempo. `name` = ConnectionError a propósito:
 *  el EXEC nunca empezó, así que `errorDelSpEsSeguro` lo ve como seguro. */
export class ErrorDeConexionColgada extends Error {
  override readonly name = "ConnectionError";
  readonly code = "ETIMEOUT";
}

export interface OpcionesPoolFirme<P extends PoolMinimo> {
  crear: () => P;
  /** Tope para que connect() resuelva (además del connectionTimeout del driver). */
  topeConexionMs?: number;
  etiqueta?: string;
}

export const TOPE_CONEXION_MS = 20_000;

export class PoolFirme<P extends PoolMinimo> {
  private pool: Promise<P> | null = null;
  private crudo: P | null = null;
  /** Cuántas veces se tiró el pool (se ve en /erp/salud-escritura). */
  descartes = 0;
  constructor(private readonly op: OpcionesPoolFirme<P>) {}

  obtener(): Promise<P> {
    if (this.pool) return this.pool;
    const p = this.op.crear();
    this.crudo = p;
    p.on("error", () => {
      if (this.crudo === p) this.descartar();
    });
    const tope = this.op.topeConexionMs ?? TOPE_CONEXION_MS;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const corte = new Promise<never>((_, rechazar) => {
      reloj = setTimeout(
        () =>
          rechazar(new ErrorDeConexionColgada(`connect() pasó el tope de conexión (${tope} ms)`)),
        tope,
      );
    });
    const prometida: Promise<P> = Promise.race([p.connect().then(() => p), corte])
      .catch((e: unknown) => {
        if (this.pool === prometida) this.descartar();
        throw e;
      })
      .finally(() => clearTimeout(reloj));
    this.pool = prometida;
    return prometida;
  }

  /** Cierra y olvida el pool; la próxima llamada reconecta. */
  descartar(): void {
    const viejo = this.crudo;
    this.pool = null;
    this.crudo = null;
    if (!viejo) return;
    this.descartes += 1;
    console.warn(`[${this.op.etiqueta ?? "pool"}] pool de escritura descartado; reconecta solo`);
    viejo.close().catch(() => {});
  }

  /** Lectura: un error de conexión tira el pool y se reintenta UNA vez. */
  async leer<T>(fn: (p: P) => Promise<T>): Promise<T> {
    try {
      return await fn(await this.obtener());
    } catch (e) {
      if (!esErrorDeConexion(e)) throw e;
      this.descartar();
      return this.escribir(fn);
    }
  }

  /** Escritura (EXEC): nunca se reintenta; un error de conexión tira el pool. */
  async escribir<T>(fn: (p: P) => Promise<T>): Promise<T> {
    try {
      return await fn(await this.obtener());
    } catch (e) {
      if (esErrorDeConexion(e)) this.descartar();
      throw e;
    }
  }
}

/** El pool de escritura real sobre mssql. */
export function poolFirmeSql(
  cfg: ConfigSql,
  max: number,
  etiqueta: string,
): PoolFirme<sql.ConnectionPool> {
  return new PoolFirme({
    etiqueta,
    crear: () => {
      const base = configDelPool(cfg);
      return new sql.ConnectionPool({
        ...base,
        connectionTimeout: 15_000,
        requestTimeout: base.requestTimeout ?? 60_000,
        pool: { max, min: 0, idleTimeoutMillis: 30_000 },
        validateConnection: "socket",
      } as sql.config);
    },
  });
}

/** El pool con lo justo para la salud (el de mssql lo cumple). */
export interface PoolConsultable extends PoolMinimo {
  request(): { query<T>(q: string): Promise<{ recordset: T[] }> };
}

export interface SaludDeEscritura {
  pool: "ok" | "falla";
  puedeEjecutar: boolean;
  /** El EXECUTE del SP y TODO lo que toca en otras bases (2026-12-30). */
  puedeAltaCliente?: boolean;
  /** Lo que falta para dar de alta clientes; ausente si no falta nada. */
  faltaParaAlta?: string[];
  latenciaMs: number;
  descartes: number;
  error?: string;
}

export const SQL_SALUD_ESCRITURA = `SELECT 1 AS uno,
       HAS_PERMS_BY_NAME('dbo.Usp_InsPedidoPv', 'OBJECT', 'EXECUTE') AS puede,
       ${COLUMNAS_DE_REQUISITOS}`;

/** SELECT 1 + permiso de EXECUTE por el MISMO pool de escritura. Sólo lee. */
export async function saludDeEscritura<P extends PoolConsultable>(
  pool: PoolFirme<P>,
  op: { altaReal: boolean; sanear: (m: string) => string },
): Promise<SaludDeEscritura> {
  const inicio = Date.now();
  try {
    const r = await pool.leer((p) =>
      p
        .request()
        .query<{ uno: number; puede: number | null } & Record<string, unknown>>(
          SQL_SALUD_ESCRITURA,
        ),
    );
    const f = r.recordset[0];
    const faltan = op.altaReal ? requisitosFaltantes(f) : [];
    return {
      pool: Number(f?.uno) === 1 ? "ok" : "falla",
      puedeEjecutar: Number(f?.puede ?? 0) === 1,
      ...(op.altaReal ? { puedeAltaCliente: faltan.length === 0 } : {}),
      ...(faltan.length ? { faltaParaAlta: faltan } : {}),
      latenciaMs: Date.now() - inicio,
      descartes: pool.descartes,
    };
  } catch (e) {
    return {
      pool: "falla",
      puedeEjecutar: false,
      latenciaMs: Date.now() - inicio,
      descartes: pool.descartes,
      error: op.sanear(e instanceof Error ? e.message : String(e)),
    };
  }
}

export interface ConfigDeEscritura {
  altaClienteReal: boolean;
  logotiposSimular: boolean;
  buzonEnsayo: boolean;
  puenteRemoto: boolean;
  simulado: boolean;
  sinSql: boolean;
}

/** GET /erp/salud-escritura: 200 si el pool de escritura contesta y puede
 *  ejecutar el SP del pedido (y el del alta, si el alta es real); 503 si no. */
export async function salidaSaludEscritura<P extends PoolConsultable>(
  pool: PoolFirme<P> | null,
  config: ConfigDeEscritura,
  sanear: (m: string) => string,
): Promise<{
  status: number;
  cuerpo: { ok: boolean; escritura: SaludDeEscritura; config: ConfigDeEscritura };
}> {
  const escritura: SaludDeEscritura = pool
    ? await saludDeEscritura(pool, { altaReal: config.altaClienteReal, sanear })
    : {
        pool: "falla",
        puedeEjecutar: false,
        latenciaMs: 0,
        descartes: 0,
        error: config.simulado ? "Bridge en modo simulado: sin escritura" : "Bridge sin SQL",
      };
  const ok =
    escritura.pool === "ok" &&
    escritura.puedeEjecutar &&
    (!config.altaClienteReal || escritura.puedeAltaCliente === true);
  return { status: ok ? 200 : 503, cuerpo: { ok, escritura, config } };
}
