import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/* CONFIGURACIÓN DEL BRIDGE (v41 · 7-A) · solo de variables de entorno.
 *
 * Lee `.env.local` de la raíz del repo con un parser mínimo (KEY=VALOR, `#`
 * comenta, comillas opcionales) y NO pisa lo que ya venga en el entorno.
 * Ningún valor se imprime: ni aquí ni en los errores (ver `sanearMensaje`).
 */

export function cargarEnvLocal(ruta = fileURLToPath(new URL("../.env.local", import.meta.url))) {
  if (!existsSync(ruta)) return;
  for (const linea of readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][\w]*)\s*=\s*(.*)\s*$/.exec(linea);
    if (!m?.[1] || linea.trimStart().startsWith("#")) continue;
    let valor = m[2] ?? "";
    if (/^(['"]).*\1$/.test(valor)) valor = valor.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = valor;
  }
}

function env(nombre: string): string | undefined {
  const v = process.env[nombre];
  return v === undefined || v.trim() === "" ? undefined : v.trim();
}
function sino(nombre: string, porDefecto: boolean): boolean {
  const v = env(nombre)?.toLowerCase();
  if (v === undefined) return porDefecto;
  return v === "1" || v === "true" || v === "si" || v === "sí" || v === "yes";
}

export interface ConfigSql {
  server: string;
  instancia: string | undefined;
  puerto: number | undefined;
  database: string;
  user: string;
  password: string;
  encrypt: boolean;
  trustServerCertificate: boolean;
  tlsMinimo: string | undefined;
}

export interface ConfigBridge {
  puerto: number;
  host: string;
  origenes: string[];
  simulado: boolean;
  dirSnapshot: string;
  sql: ConfigSql | null;
  /** Qué variables UNITAM_SQL_* faltan (solo nombres, nunca valores). */
  faltan: string[];
}

export function leerConfig(): ConfigBridge {
  const faltan = [
    "UNITAM_SQL_SERVER",
    "UNITAM_SQL_DATABASE",
    "UNITAM_SQL_USER",
    "UNITAM_SQL_PASSWORD",
  ].filter((n) => !env(n));
  const puertoSql = env("UNITAM_SQL_PORT");
  return {
    puerto: Number(env("ERP_BRIDGE_PUERTO") ?? 8787),
    // Por omisión solo escucha en la propia máquina; en el piloto se abre a la
    // red de la tienda con ERP_BRIDGE_HOST=0.0.0.0.
    host: env("ERP_BRIDGE_HOST") ?? "127.0.0.1",
    origenes: (env("ERP_BRIDGE_ORIGENES") ?? "http://localhost:8080")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    simulado: sino("ERP_BRIDGE_SIMULADO", false),
    dirSnapshot:
      env("ERP_BRIDGE_SNAPSHOT_DIR") ?? fileURLToPath(new URL("./.snapshot", import.meta.url)),
    sql: faltan.length
      ? null
      : {
          server: env("UNITAM_SQL_SERVER") as string,
          instancia: env("UNITAM_SQL_INSTANCE"),
          puerto: puertoSql ? Number(puertoSql) : undefined,
          database: env("UNITAM_SQL_DATABASE") as string,
          user: env("UNITAM_SQL_USER") as string,
          password: env("UNITAM_SQL_PASSWORD") as string,
          // SQL Server viejo: sin cifrado por omisión (ver sql.ts).
          encrypt: sino("UNITAM_SQL_ENCRYPT", false),
          trustServerCertificate: sino("UNITAM_SQL_TRUST_CERT", true),
          tlsMinimo: env("UNITAM_SQL_TLS_MIN"),
        },
    faltan,
  };
}

/* Secretos que el bridge LEE del ERP en tiempo de ejecución (hoy: `PassOrig`
 * de spu_pvCatSucursal_Lkp). Viven solo en memoria del proceso: nunca se
 * escriben a disco ni a logs; se registran para que `sanearMensaje` los tache
 * aunque algún error del driver o de Zod llegara a citarlos. */
const secretosEnMemoria = new Set<string>();
export function registrarSecreto(valor: unknown): void {
  if (typeof valor === "string" && valor.trim().length >= 2) secretosEnMemoria.add(valor);
}

/** Quita de un mensaje de error todo lo que pueda ser una credencial o un
 *  dato de conexión: valores de UNITAM_SQL_*, `user 'x'`, cadenas de conexión
 *  y los secretos leídos del ERP (`registrarSecreto`). */
export function sanearMensaje(mensaje: string, sql: ConfigSql | null): string {
  let m = mensaje;
  const secretos = [
    ...secretosEnMemoria,
    ...(sql
      ? [sql.password, sql.user, sql.server, sql.instancia, sql.database]
      : ["UNITAM_SQL_PASSWORD", "UNITAM_SQL_USER", "UNITAM_SQL_SERVER"].map((n) => env(n))),
  ];
  for (const s of secretos) {
    if (s && s.length >= 2) m = m.split(s).join("***");
  }
  return m
    .replace(/(user(?:name)?\s*)'[^']*'/gi, "$1'***'")
    .replace(/(password|pwd)\s*=\s*[^;]*/gi, "$1=***")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "***");
}
