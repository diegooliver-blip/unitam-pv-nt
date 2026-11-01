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
 * `pvDistribuidor`, `qAutoriza = 'X'`). SÓLO SELECT. Sin nombres ni contacto.
 *
 * LAS CLAVES SALEN COMO HUELLA, NUNCA EN CLARO (2026-10-31). Muchas claves de
 * `RM00101.CUSTNMBR` SON el RFC del cliente; la copia del 27-oct las escribió en
 * claro (~8 400 con forma de RFC) y rompió la regla del RFC fuera del repo. Ahora
 * cada clave se guarda como su huella (SHA-256, 16 hex; `huellaDeClave` en
 * `src/server/clientes/huella-de-clave.server.ts`) y la consulta hashea antes de
 * buscar. Este script no tiene ningún camino que escriba una clave en claro.
 *
 * Uso: node scripts/generar-prioridad-clientes.mjs   (VPN arriba; lee .env.local)
 *      node scripts/generar-prioridad-clientes.mjs --convertir <copia-en-claro.ts>
 *        convierte, sin ERP, una copia vieja con claves en claro (el formato del
 *        27-oct, la del commit 19a6b580) a la copia con huellas. Determinista:
 *        misma entrada, mismo archivo.
 * Volver a correr cuando cambie la clasificación (el ERP la recalcula cada noche). */
import fs from "node:fs";
import { createHash } from "node:crypto";

const DESTINO = "src/server/clientes/prioridad.server.ts";

/** Igual que `huellaDeClave` en `src/server/clientes/huella-de-clave.server.ts`. */
const huella = (clave) => createHash("sha256").update(clave, "utf8").digest("hex").slice(0, 16);

const iConv = process.argv.indexOf("--convertir");
const datos = iConv >= 0 ? desdeCopiaEnClaro(process.argv[iConv + 1]) : await desdeElErp();
escribir(datos);

/** Lee una copia vieja (claves en claro) y devuelve los mismos datos. */
function desdeCopiaEnClaro(ruta) {
  if (!ruta) throw new Error("Falta la ruta: --convertir <copia-en-claro.ts>");
  const t = fs.readFileSync(ruta, "utf8");
  const tomar = (re, que) => {
    const m = t.match(re);
    if (!m) throw new Error(`No se encontró ${que} en ${ruta} (¿ya está en huellas?).`);
    return JSON.parse(m[1]);
  };
  if (/NO HAY CLAVES EN CLARO/.test(t)) throw new Error(`${ruta} ya está en huellas.`);
  const fecha = tomar(/PRIORIDAD_LEIDA_EL = ("[^"]*")/, "PRIORIDAD_LEIDA_EL");
  const encontradas = tomar(
    /CLAVES_EN_EL_ERP: ReadonlySet<string> = new Set\((\[[\s\S]*?\])\);/,
    "CLAVES_EN_EL_ERP",
  );
  const prioridad = tomar(
    /PRIORIDAD: Readonly<Record<string, 19 \| 20>> = (\{[\s\S]*?\});/,
    "PRIORIDAD",
  );
  const autorizados = tomar(
    /RFC_AUTORIZADO: ReadonlySet<string> = new Set\((\[[\s\S]*?\])\);/,
    "RFC_AUTORIZADO",
  );
  const enIndice = t.match(/(\d+) claves en el índice/);
  return {
    fecha,
    enIndice: enIndice ? Number(enIndice[1]) : encontradas.length,
    encontradas,
    prioridad,
    autorizados,
  };
}

/** Lee el ERP vivo (sólo SELECT). */
async function desdeElErp() {
  const { default: sql } = await import("mssql");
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
   * DISTRIBUIDOR (entrenamiento de pedidos). Consulta aparte: con un OR en la de
   * arriba la subconsulta corría por cada uno de 836 mil clientes. */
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
  return { fecha, enIndice: claves.length, encontradas, prioridad, autorizados };
}

/** Escribe la copia con huellas. Ninguna clave sale en claro. */
function escribir({ fecha, enIndice, encontradas, prioridad, autorizados }) {
  const vistas = new Map();
  const h = (clave) => {
    const x = huella(clave);
    const otra = vistas.get(x);
    if (otra !== undefined && otra !== clave) throw new Error(`Colisión de huellas (${x}).`);
    vistas.set(x, clave);
    return x;
  };
  const hEncontradas = [...new Set(encontradas.map(h))].sort();
  const hPrioridad = Object.fromEntries(
    Object.entries(prioridad)
      .map(([c, p]) => [h(c), p])
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  const hAutorizados = [...new Set(autorizados.map(h))].sort();
  const cuenta = (n) => Object.values(hPrioridad).filter((p) => p === n).length;

  const salida = `/* ARCHIVO GENERADO por scripts/generar-prioridad-clientes.mjs — no editar a mano.
 *
 * Prioridad del ERP (\`UNITA..RM00101.CUSTPRIORITY\`) de las claves del índice de
 * clientes y de TODOS los clientes con prioridad 19 o 20, leída el ${fecha} (sólo SELECT).
 * Decide qué listas puede usar cada cliente (\`listasHabilitadas\`,
 * \`src/lib/erp/listas-del-cliente.ts\`).
 *
 * NO HAY CLAVES EN CLARO. Muchas claves del ERP son el RFC del cliente, así que cada
 * clave está como su huella (\`huellaDeClave\`: SHA-256 de la clave, 16 hex,
 * \`huella-de-clave.server.ts\`). Sólo huellas y números: sin nombres, RFC, claves
 * ni contacto. Se consulta con \`prioridadDelCliente\` (\`prioridad-del-cliente.server.ts\`),
 * que recorta la clave y busca su huella.
 *
 * ${enIndice} claves en el índice · ${hEncontradas.length} encontradas en RM00101 ·
 * ${cuenta(20)} con prioridad 20 · ${cuenta(19)} con 19 · ${hAutorizados.length} con RFC autorizado (Torreón).
 * Una huella encontrada que no está en PRIORIDAD tiene prioridad 0. SOLO SERVIDOR. */

export const PRIORIDAD_LEIDA_EL = ${JSON.stringify(fecha)};

/** Huellas de las claves que sí existen en RM00101 (las demás: prioridad desconocida). */
export const CLAVES_EN_EL_ERP: ReadonlySet<string> = new Set(${JSON.stringify(hEncontradas)});

/** Por huella de clave; sólo las de prioridad distinta de 0. */
export const PRIORIDAD: Readonly<Record<string, 19 | 20>> = ${JSON.stringify(hPrioridad, null, 2)};

/** Huellas de los clientes con RFC autorizado en \`pvDistRFCs\` (\`qAutoriza = 'X'\`). */
export const RFC_AUTORIZADO: ReadonlySet<string> = new Set(${JSON.stringify(hAutorizados)});
`;
  fs.writeFileSync(DESTINO, salida);
  console.log(
    `claves ${enIndice} · en el ERP ${hEncontradas.length} · 20: ${cuenta(20)} · 19: ${cuenta(19)} · RFC autorizado: ${hAutorizados.length}`,
  );
}
