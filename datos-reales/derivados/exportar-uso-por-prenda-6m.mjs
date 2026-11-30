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
// NIVEL TALLA (Diego, 2026-10-26: «la posición que más se utiliza para esa
// prenda, en esa talla, de ese modelo y ese tipo de tela»): además del genérico
// de 10, agrupa por la clave COMPLETA de pvPedKitLog (modelo de 13 + talla) y
// escribe uso-por-prenda-talla-6m.json: `porModelo` (13) y `porModeloTalla`
// («modelo|talla»). La tela va en el genérico (sus 10 caracteres la incluyen).
//
// Uso (cwd = repo, con VPN):  node datos-reales/derivados/exportar-uso-por-prenda-6m.mjs
//
// VENTANA PARAMETRIZABLE (v44 P5, 2026-11-30): `--meses N` (por omisión 6).
//   node datos-reales/derivados/exportar-uso-por-prenda-6m.mjs --meses 24
// escribe uso-por-prenda-24m.json y uso-por-prenda-talla-24m.json (con 6 los
// nombres de siempre). La pantalla hoy lee los de 6 meses
// (src/lib/erp/uso-reciente.ts); usar los de 24 es cambiar ese import.
// Lee UNITAM_SQL_* de .env.local (o de UNITAM_ENV_LOCAL=<ruta>); nunca imprime sus valores.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const iMeses = process.argv.indexOf("--meses");
const MESES = iMeses >= 0 ? Number(process.argv[iMeses + 1]) : 6;
if (!Number.isInteger(MESES) || MESES < 1 || MESES > 120) {
  console.error("--meses debe ser un entero de 1 a 120");
  process.exit(1);
}

const require = createRequire(path.join(process.cwd(), "package.json"));
const sql = require("mssql");

for (const l of fs
  .readFileSync(process.env.UNITAM_ENV_LOCAL || ".env.local", "utf8")
  .split(/\r?\n/)) {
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

const CONSULTA = `SELECT UPPER(RTRIM(k.clave)) AS sku,
  RTRIM(k.cve_linea)+RTRIM(k.cve_sublinea)+RTRIM(k.cve_posic) AS posicion,
  COUNT(*) AS usos
FROM pvPedKitLog k
JOIN pvpedidos p ON p.cve_sucursal = k.cve_sucursal AND p.serie = k.serie AND p.folio = k.folio
WHERE p.fechagen >= DATEADD(month, -${MESES}, CAST(GETDATE() AS date)) AND p.cve_sucursal <> 'PRUEBAS'
  AND LEN(RTRIM(k.clave)) >= 10
GROUP BY UPPER(RTRIM(k.clave)), RTRIM(k.cve_linea)+RTRIM(k.cve_sublinea)+RTRIM(k.cve_posic)`;

const filas = (await pool.request().query(CONSULTA)).recordset;
await pool.close();

const hoy = new Date();
const desde = new Date(hoy);
desde.setMonth(desde.getMonth() - MESES);
const iso = (d) => d.toISOString().slice(0, 10);

const sumar = (mapa, llave, posicion, usos) => {
  const m = (mapa[llave] ??= {});
  m[posicion] = (m[posicion] ?? 0) + usos;
};
const porPrenda = {};
const porModelo = {};
const porModeloTalla = {};
for (const f of filas) {
  const sku = String(f.sku);
  const usos = Number(f.usos);
  sumar(porPrenda, sku.slice(0, 10), f.posicion, usos);
  if (sku.length >= 13) {
    sumar(porModelo, sku.slice(0, 13), f.posicion, usos);
    const talla = sku.slice(13).trim();
    if (talla) sumar(porModeloTalla, `${sku.slice(0, 13)}|${talla}`, f.posicion, usos);
  }
}
const ordenar = (mapa) =>
  Object.fromEntries(
    Object.keys(mapa)
      .sort()
      .map((g) => [g, Object.fromEntries(Object.entries(mapa[g]).sort((a, b) => b[1] - a[1]))]),
  );
const ordenado = ordenar(porPrenda);

const salida = {
  _meta: {
    fuente:
      "REAL: SELECT al ERP vivo (base UNITAM). COUNT(*) de pvPedKitLog por UPPER(LEFT(RTRIM(clave),10)) " +
      "+ cve_linea+cve_sublinea+cve_posic, unido a pvpedidos por cve_sucursal+serie+folio; " +
      `pvpedidos.fechagen >= hoy-${MESES} meses, cve_sucursal <> 'PRUEBAS'. Script: ` +
      "datos-reales/derivados/exportar-uso-por-prenda-6m.mjs",
    desde: iso(desde),
    hasta: iso(hoy),
    generado: iso(hoy),
    meses: MESES,
    pendiente: false,
    motivo:
      "Popularidad por prenda (genérico de 10). Una posición ausente de su prenda = 0 usos en la ventana; " +
      "una prenda ausente = sin bordados en la ventana (se cae al ranking general).",
  },
  usos: ordenado,
};
fs.writeFileSync(
  `datos-reales/derivados/uso-por-prenda-${MESES}m.json`,
  JSON.stringify(salida, null, 1) + "\n",
);
fs.writeFileSync(
  `datos-reales/derivados/uso-por-prenda-talla-${MESES}m.json`,
  JSON.stringify(
    {
      _meta: {
        ...salida._meta,
        fuente: salida._meta.fuente.replace(
          "UPPER(LEFT(RTRIM(clave),10))",
          "UPPER(RTRIM(clave)) (modelo de 13 + talla)",
        ),
        motivo:
          "Popularidad por modelo de 13 (porModelo) y por modelo + talla (porModeloTalla, «modelo|talla»). " +
          "Sin renglón = sin bordados en la ventana: la pantalla cae al modelo, luego al genérico de 10, luego al general.",
      },
      porModelo: ordenar(porModelo),
      porModeloTalla: ordenar(porModeloTalla),
    },
    null,
    1,
  ) + "\n",
);
console.log(
  `prendas: ${Object.keys(ordenado).length}, modelos: ${Object.keys(porModelo).length}, ` +
    `modelo+talla: ${Object.keys(porModeloTalla).length}, renglones: ${filas.length}`,
);
