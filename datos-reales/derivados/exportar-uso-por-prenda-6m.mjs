// Exporta del ERP (solo SELECT) la POPULARIDAD DE CADA POSICIÓN POR PRENDA en los
// últimos 6 meses: COUNT(*) de pvPedKitLog (un renglón = un bordado en una
// partida) por genérico de la prenda (LEFT(clave,10), el índice de
// erp-posiciones-por-prenda / matriz-posiciones) y por cve_linea+cve_sublinea+
// cve_posic (la misma llave que uso-reciente-6m.json). Misma ventana y mismo
// filtro de sucursal que scripts/uso-reciente-6m.ts.
//
// Orden de Diego 2026-10-23: lo que se ofrece y en qué orden lo decide la
// popularidad real de ESA prenda, no la de la polo para todas.
//
// Uso (cwd = repo, con VPN):  node datos-reales/derivados/exportar-uso-por-prenda-6m.mjs
// Lee UNITAM_SQL_* de .env.local; nunca imprime sus valores.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(path.join(process.cwd(), "package.json"));
const sql = require("mssql");

for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z_]+)\s*=\s*(.*)$/.exec(l);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
}

const pool = await sql.connect({
  server: process.env.UNITAM_SQL_SERVER,
  port: process.env.UNITAM_SQL_PORT ? Number(process.env.UNITAM_SQL_PORT) : undefined,
  database: process.env.UNITAM_SQL_DATABASE,
  user: process.env.UNITAM_SQL_USER,
  password: process.env.UNITAM_SQL_PASSWORD,
  options: { encrypt: false, trustServerCertificate: true },
  connectionTimeout: 15000,
  requestTimeout: 300000,
});

const CONSULTA = `SELECT UPPER(LEFT(RTRIM(k.clave),10)) AS generico,
  RTRIM(k.cve_linea)+RTRIM(k.cve_sublinea)+RTRIM(k.cve_posic) AS posicion,
  COUNT(*) AS usos
FROM pvPedKitLog k
JOIN pvpedidos p ON p.cve_sucursal = k.cve_sucursal AND p.serie = k.serie AND p.folio = k.folio
WHERE p.fechagen >= DATEADD(month, -6, CAST(GETDATE() AS date)) AND p.cve_sucursal <> 'PRUEBAS'
  AND LEN(RTRIM(k.clave)) >= 10
GROUP BY UPPER(LEFT(RTRIM(k.clave),10)), RTRIM(k.cve_linea)+RTRIM(k.cve_sublinea)+RTRIM(k.cve_posic)`;

const filas = (await pool.request().query(CONSULTA)).recordset;
await pool.close();

const hoy = new Date();
const desde = new Date(hoy);
desde.setMonth(desde.getMonth() - 6);
const iso = (d) => d.toISOString().slice(0, 10);

const porPrenda = {};
for (const f of filas) {
  (porPrenda[f.generico] ??= {})[f.posicion] = Number(f.usos);
}
const ordenado = Object.fromEntries(
  Object.keys(porPrenda)
    .sort()
    .map((g) => [g, Object.fromEntries(Object.entries(porPrenda[g]).sort((a, b) => b[1] - a[1]))]),
);

const salida = {
  _meta: {
    fuente:
      "REAL: SELECT al ERP vivo (base UNITAM). COUNT(*) de pvPedKitLog por UPPER(LEFT(RTRIM(clave),10)) " +
      "+ cve_linea+cve_sublinea+cve_posic, unido a pvpedidos por cve_sucursal+serie+folio; " +
      "pvpedidos.fechagen >= hoy-6 meses, cve_sucursal <> 'PRUEBAS'. Script: " +
      "datos-reales/derivados/exportar-uso-por-prenda-6m.mjs",
    desde: iso(desde),
    hasta: iso(hoy),
    generado: iso(hoy),
    pendiente: false,
    motivo:
      "Popularidad por prenda (genérico de 10). Una posición ausente de su prenda = 0 usos en la ventana; " +
      "una prenda ausente = sin bordados en la ventana (se cae al ranking general).",
  },
  usos: ordenado,
};
fs.writeFileSync(
  "datos-reales/derivados/uso-por-prenda-6m.json",
  JSON.stringify(salida, null, 1) + "\n",
);
console.log(`prendas: ${Object.keys(ordenado).length}, renglones: ${filas.length}`);
