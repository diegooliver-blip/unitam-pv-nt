/* LA PRIORIDAD DE CADA CLIENTE DEL ÍNDICE, DESDE EL ERP (2026-10-14).
 *
 * Qué listas puede usar un cliente lo decide UN número: `UNITA..RM00101.CUSTPRIORITY`
 * (0 = MENUDEO/MEDIO MAYOREO/APROMOCION; 19 = + MAYOREO; 20 = + DISTRIBUIDOR), que el
 * job nocturno «Clasifica Clientes y Cíclico NoExi» (`spClasificaClientes`) recalcula
 * por ventas de 6 meses. El candado vive en `spu_Pedidos_Ins_Upd` (:173, :432-444). No
 * hay tabla de listas por cliente (revisado en la base viva y en NT-ventas).
 *
 * Producción no alcanza el ERP (sin túnel), así que el índice de clientes
 * (`indice.server.ts`) no traía la prioridad y todos caían en la regla de prioridad 0
 * o, peor, el servidor cobraba con cualquier lista. Este script trae la prioridad de
 * las claves del índice y la bandera de RFC autorizado de Torreón (`pvDistRFCs` ⨝
 * `pvDistribuidor`, `qAutoriza = 'X'`). SÓLO SELECT. Sin nombres, RFC ni contacto.
 *
 * Uso: node scripts/generar-prioridad-clientes.mjs   (VPN arriba; lee .env.local)
 * Volver a correr cuando cambie la clasificación (el ERP la recalcula cada noche). */
import fs from "node:fs";
import sql from "mssql";

const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);

const indice = fs.readFileSync("src/server/clientes/indice.server.ts", "utf8");
const claves = [
  ...new Set(
    [...indice.matchAll(/^\s*\[".*?", "(.*?)"\],?$/gm)].map((m) => m[1].trim()).filter(Boolean),
  ),
];
if (claves.length === 0) throw new Error("No se leyó ninguna clave del índice.");

const pool = await sql.connect({
  server: env.UNITAM_SQL_SERVER,
  port: Number(env.UNITAM_SQL_PORT) || 1433,
  database: env.UNITAM_SQL_DATABASE,
  user: env.UNITAM_SQL_USER,
  password: env.UNITAM_SQL_PASSWORD,
  options: {
    encrypt: false,
    trustServerCertificate: true,
    instanceName: env.UNITAM_SQL_INSTANCE || undefined,
  },
  requestTimeout: 120000,
});

const r = await pool.request().input("claves", sql.NVarChar(sql.MAX), JSON.stringify(claves))
  .query(`
    SELECT RTRIM(r.CUSTNMBR) AS clave, r.CUSTPRIORITY AS prioridad,
      (SELECT COUNT(*) FROM pvDistRFCs a
         JOIN pvDistribuidor b ON b.DexDist = a.DexDist AND b.qAutoriza = 'X'
        WHERE a.Clave = r.CUSTNMBR) AS rfcAutorizados
    FROM UNITA..RM00101 r
    WHERE RTRIM(r.CUSTNMBR) IN (SELECT value FROM OPENJSON(@claves))`);
/* TODOS los de prioridad 19/20, no sólo los del índice (2026-10-27): en modo
 * directo la tablet busca en el ERP vivo y elige cualquier cliente; uno de
 * prioridad 20 fuera del índice se juzgaba como 0 y el servidor le rechazaba
 * DISTRIBUIDOR (EPR000106NW6-N, entrenamiento de pedidos). Consulta aparte: con
 * un OR en la de arriba la subconsulta corría por cada uno de 836 mil clientes. */
const altos = await pool.request().query(`
    SELECT RTRIM(CUSTNMBR) AS clave, CUSTPRIORITY AS prioridad, 0 AS rfcAutorizados
    FROM UNITA..RM00101 WHERE CUSTPRIORITY IN (19, 20)`);
r.recordset.push(...altos.recordset.filter((f) => !claves.includes(f.clave)));
await pool.close();

const prioridad = {};
const autorizados = [];
for (const f of r.recordset) {
  const p = Number(f.prioridad);
  if (p === 19 || p === 20) prioridad[f.clave] = p;
  if (f.rfcAutorizados > 0) autorizados.push(f.clave);
}
const delIndice = new Set(claves);
const encontradas = r.recordset
  .map((f) => f.clave)
  .filter((c) => delIndice.has(c))
  .sort();
const fecha = new Date().toISOString().slice(0, 10);
const cuenta = (n) => Object.values(prioridad).filter((p) => p === n).length;

const salida = `/* ARCHIVO GENERADO por scripts/generar-prioridad-clientes.mjs — no editar a mano.
 *
 * Prioridad del ERP (\`UNITA..RM00101.CUSTPRIORITY\`) de las claves del índice de
 * clientes y de TODOS los clientes con prioridad 19 o 20, leída el ${fecha} (sólo SELECT). Decide qué listas puede usar cada cliente
 * (\`listasHabilitadas\`, \`src/lib/erp/listas-del-cliente.ts\`). Sólo claves y números:
 * sin nombres, RFC ni contacto.
 *
 * ${claves.length} claves en el índice · ${encontradas.length} encontradas en RM00101 ·
 * ${cuenta(20)} con prioridad 20 · ${cuenta(19)} con 19 · ${autorizados.length} con RFC autorizado (Torreón).
 * Una clave encontrada que no está en PRIORIDAD tiene prioridad 0. SOLO SERVIDOR. */

export const PRIORIDAD_LEIDA_EL = ${JSON.stringify(fecha)};

/** Claves que sí existen en RM00101 (las demás: prioridad desconocida). */
export const CLAVES_EN_EL_ERP: ReadonlySet<string> = new Set(${JSON.stringify(encontradas)});

/** Sólo las claves con prioridad distinta de 0. */
export const PRIORIDAD: Readonly<Record<string, 19 | 20>> = ${JSON.stringify(prioridad, null, 2)};

/** Clientes con RFC autorizado en \`pvDistRFCs\` (\`qAutoriza = 'X'\`). */
export const RFC_AUTORIZADO: ReadonlySet<string> = new Set(${JSON.stringify(autorizados)});
`;
fs.writeFileSync("src/server/clientes/prioridad.server.ts", salida);
console.log(
  `claves ${claves.length} · en el ERP ${encontradas.length} · 20: ${cuenta(20)} · 19: ${cuenta(19)} · RFC autorizado: ${autorizados.length}`,
);
