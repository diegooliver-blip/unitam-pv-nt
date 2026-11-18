// Genera datos-reales/derivados/nivel-de-la-posicion.json: TODAS las claves de
// posición vigentes de la línea 08 (pvuPosicionPrenda.Estatus = 1) clasificadas
// por `clasificarPosicion` (src/lib/erp/nivel-de-la-posicion.ts), con la lista
// `sinClasificar` a la vista (placeholder honesto: no se rellena a ojo).
//
// Uso (cwd = repo):
//   npx tsx datos-reales/derivados/exportar-nivel-de-la-posicion.ts            # ERP vivo, solo SELECT
//   npx tsx datos-reales/derivados/exportar-nivel-de-la-posicion.ts --desde <dir>
//     (<dir> con loxlin.txt y posprenda.txt: volcados JSON de las mismas dos consultas)
// Lee la conexión del bridge (.env.local); nunca imprime credenciales.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  clasificarPosicion,
  UMBRAL_CANESU_CM,
  CM_AL_BORDE,
} from "../../src/lib/erp/nivel-de-la-posicion";

type Lox = { cve: string; descr: string; obs: string; clase: string };
type Pos = {
  clase: string;
  idTipo: number;
  tipo: string;
  cve: string;
  region: string;
  vista: string;
  estatus: number;
};

const SQL_LOX = `SELECT RTRIM(lin)+RTRIM(sblin)+RTRIM(posc) cve, RTRIM(descr) descr, RTRIM(obs) obs, RTRIM(cve_gpo_gp) clase
FROM UNITAM.dbo.pvcatloxlin WHERE lin = '08'`;
const SQL_POS = `SELECT RTRIM(pt.Id_Clase) clase, pt.Id_TipoPrenda idTipo, RTRIM(tp.Descripcion) tipo,
  pt.Lin+pt.SubLin+pt.ClavePosic cve, RTRIM(r.NombreRegion) region, RTRIM(r.vista_nombre) vista, pt.Estatus estatus
FROM UNITAM.dbo.pvuPosicionPrenda pt
JOIN UNITAM.dbo.pvuRegionPrenda r ON r.Id_Region = pt.Id_Region
JOIN UNITAM.dbo.pvuTiposPrenda tp ON tp.Id_TipoPrenda = pt.Id_TipoPrenda
WHERE pt.Estatus = 1 AND pt.Lin = '08'`;

async function cargar(): Promise<{ L: Lox[]; P: Pos[]; fuente: string }> {
  const i = process.argv.indexOf("--desde");
  if (i > 0) {
    const dir = process.argv[i + 1];
    const leer = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8").split("\n-- ")[0]);
    return { L: leer("loxlin.txt"), P: leer("posprenda.txt"), fuente: "volcado" };
  }
  const RAIZ = process.cwd();
  const sql = createRequire(join(RAIZ, "package.json"))("mssql");
  const { cargarEnvLocal, leerConfig } = await import(
    pathToFileURL(join(RAIZ, "bridge/config.ts")).href
  );
  const { configDelPool } = await import(pathToFileURL(join(RAIZ, "bridge/sql.ts")).href);
  cargarEnvLocal(join(RAIZ, ".env.local"));
  const cfg = leerConfig();
  if (!cfg.sql) throw new Error("sin config SQL en .env.local");
  const base = configDelPool(cfg.sql);
  const pool = await new sql.ConnectionPool({
    ...base,
    options: { ...base.options, readOnlyIntent: true },
    requestTimeout: 300000,
  }).connect();
  const L = (await pool.request().query(SQL_LOX)).recordset;
  const P = (await pool.request().query(SQL_POS)).recordset;
  await pool.close();
  return { L, P, fuente: "ERP vivo" };
}

const { L, P, fuente } = await cargar();
const activos = P.filter((p) => Number(p.estatus) === 1);
const porClave = new Map<string, Pos[]>();
for (const p of activos) {
  const k = `${p.clase.trim()}|${p.cve.trim()}`;
  (porClave.get(k) ?? porClave.set(k, []).get(k)!).push(p);
}

const posiciones = [];
for (const r of L) {
  if (!/^08/.test(r.cve)) continue;
  const rows = porClave.get(`${r.clase.trim()}|${r.cve.trim()}`);
  if (!rows?.length) continue; // solo claves vigentes
  const cuenta = new Map<string, number>();
  rows.forEach((x) => cuenta.set(x.region, (cuenta.get(x.region) ?? 0) + 1));
  const regiones = [...cuenta].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const vistas = [...new Set(rows.map((x) => x.vista))];
  const c = clasificarPosicion({
    clase: r.clase.trim(),
    cve: r.cve.trim(),
    descr: r.descr,
    obs: r.obs,
    regiones,
    vistas,
  });
  posiciones.push({
    clase: r.clase.trim(),
    cve: r.cve.trim(),
    descr: (r.descr ?? "").trim(),
    obs: (r.obs ?? "").trim(),
    regiones,
    vistasArchivo: vistas,
    tiposPrenda: [...new Set(rows.map((x) => x.idTipo))].sort((a, b) => a - b),
    vista: c.vista,
    parte: c.parte,
    lado: c.lado,
    nivel: c.nivel,
    ancla: c.ancla,
    cm: c.cm,
    direccion: c.direccion,
    tipoMarca: c.tipoMarca,
    tecnica: c.tecnica,
    grupo: c.grupo,
    sinClasificar: c.sinClasificar,
  });
}
posiciones.sort((a, b) => a.clase.localeCompare(b.clase) || a.cve.localeCompare(b.cve));

const sinClasificar = posiciones
  .filter((p) => !p.parte || p.sinClasificar.length)
  .map((p) => ({
    clase: p.clase,
    cve: p.cve,
    falta: p.sinClasificar,
    region: p.regiones[0],
    descr: p.descr,
  }));
const cuenta = (f: (p: (typeof posiciones)[number]) => string) =>
  posiciones.reduce<Record<string, number>>((a, p) => ((a[f(p)] = (a[f(p)] ?? 0) + 1), a), {});

const salida = {
  fuente: `UNITAM.dbo.pvcatloxlin (lin 08) × pvuPosicionPrenda (Estatus = 1) × pvuRegionPrenda × pvuTiposPrenda (${fuente})`,
  generado: new Date().toISOString().slice(0, 10),
  clasificador: "src/lib/erp/nivel-de-la-posicion.ts",
  umbralCanesuCm: UMBRAL_CANESU_CM,
  cmAlBorde: CM_AL_BORDE,
  resumen: {
    claves: posiciones.length,
    porParte: cuenta((p) => p.parte ?? "∅"),
    porNivelEspalda: cuenta((p) =>
      p.parte === "espalda" || p.parte === "cuello-atras" ? (p.nivel ?? "∅") : "no-aplica",
    ),
    conCm: posiciones.filter((p) => p.cm != null).length,
    sinClasificar: sinClasificar.length,
  },
  sinClasificar,
  posiciones,
};
writeFileSync(
  join(process.cwd(), "datos-reales/derivados/nivel-de-la-posicion.json"),
  JSON.stringify(salida, null, 0).replace(/\},\{"clase"/g, '},\n{"clase"') + "\n",
);
console.log(JSON.stringify(salida.resumen, null, 1));
