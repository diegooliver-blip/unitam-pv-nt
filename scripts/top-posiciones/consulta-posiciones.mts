/* Consulta SOLO LECTURA (SELECT con TOP) para la espec de grupo/tipo/vistas y el top-6 por region.
 * Uso, desde la raiz del repo:  npx tsx scripts/top-posiciones/consulta-posiciones.mts
 * Credencial: .env.local del repo (no se imprime). Salidas: crudo-*.json junto a este script
 * (sin datos personales: solo claves, regiones y conteos). Luego: npx tsx scripts/top-posiciones/top6.mts (y del JSON, src/lib/erp/top-posiciones.generado.ts) */
import { writeFileSync } from "node:fs";
import { cargarEnvLocal, leerConfig } from "file:///C:/Users/SISTEMAS%2011/Documents/UNITAM%20PRUEBA%202%20PV-NT/bridge/config";
import { crearConsultorSql } from "file:///C:/Users/SISTEMAS%2011/Documents/UNITAM%20PRUEBA%202%20PV-NT/bridge/consultar-catalogo";

cargarEnvLocal("C:/Users/SISTEMAS 11/Documents/UNITAM PRUEBA 2 PV-NT/.env.local");
const cfg = leerConfig();
if (!cfg.sql) {
  console.error("sin sql");
  process.exit(1);
}
const q = crearConsultorSql(cfg.sql);
const c = (n: string, t: string) => q({ nombre: n, texto: t, parametros: [], timeoutMs: 300000 });
const DIR = new URL(".", import.meta.url);
const guarda = (n: string, x: unknown) =>
  writeFileSync(new URL(`crudo-${n}.json`, DIR), JSON.stringify(x, null, 1));
const MUESTRA = [13, 7, 38, 29, 61, 44];

/* A. Regiones por vista y cuantas posiciones (logo / texto) tiene cada una para el TIPO
 *    (rama bordado normal de spu_RegionesPrendaPosic_Sel: Estatus=1, sublinea fuera de 05/09). */
export const SQL_REGIONES = `SELECT TOP 5000 vp.Id_TipoPrenda tipo, RTRIM(vp.Id_Clase) clase, RTRIM(vp.Descripcion) vista, RTRIM(vp.NombreArchivoVista) archivo,
 r.Id_Region reg, RTRIM(r.NombreRegion) region, r.PoscLeft x, r.PoscTop y,
 SUM(CASE WHEN pt.Id_PosicionPrenda IS NOT NULL AND lin.descr NOT LIKE '%TEXTO%' THEN 1 ELSE 0 END) logo,
 SUM(CASE WHEN pt.Id_PosicionPrenda IS NOT NULL AND lin.descr LIKE '%TEXTO%' THEN 1 ELSE 0 END) texto
FROM pvuVistasTiposPrenda vp WITH (NOLOCK)
JOIN pvuRegionPrenda r WITH (NOLOCK) ON r.vista_nombre = vp.NombreArchivoVista AND r.Id_Clase = vp.Id_Clase
LEFT JOIN pvuPosicionPrenda pt WITH (NOLOCK) ON pt.Id_Region = r.Id_Region AND pt.Id_TipoPrenda = vp.Id_TipoPrenda AND pt.Id_Clase = vp.Id_Clase AND pt.Estatus = 1 AND pt.SubLin NOT IN ('05','09')
LEFT JOIN pvcatloxlin lin WITH (NOLOCK) ON lin.lin = pt.Lin AND lin.sblin = pt.SubLin AND lin.posc = pt.ClavePosic AND lin.cve_gpo_gp = pt.Id_Clase
WHERE vp.Id_TipoPrenda IN (${MUESTRA.join(",")})
GROUP BY vp.Id_TipoPrenda, vp.Id_Clase, vp.Descripcion, vp.NombreArchivoVista, r.Id_Region, r.NombreRegion, r.PoscLeft, r.PoscTop
ORDER BY vp.Id_TipoPrenda, vp.NombreArchivoVista, r.Id_Region`;

/* B. Uso real 12 meses: pvPedKitLog x pvpedidos (sin PRUEBAS) -> tipo (pvuTiposPrendaDetalle por SKU de 10)
 *    -> region (pvuPosicionPrenda activa del tipo). texto = cve_logotipo LG006A/LG007A; logo = lo demas. */
const VENTANA = `p.fechagen >= DATEADD(month,-12,CAST(GETDATE() AS date)) AND p.cve_sucursal<>'PRUEBAS' AND ISNULL(k.cve_posic,'')<>''`;
const TK = `CASE WHEN RTRIM(k.cve_logotipo) IN ('LG006A','LG007A') THEN 'texto' ELSE 'logo' END`;
export const SQL_USO = `WITH k AS (
 SELECT LEFT(UPPER(RTRIM(k.clave)),10) sku, RTRIM(k.cve_linea) lin, RTRIM(k.cve_sublinea) sl, RTRIM(k.cve_posic) po, ${TK} tk
 FROM pvPedKitLog k WITH (NOLOCK) JOIN pvpedidos p WITH (NOLOCK) ON p.cve_sucursal=k.cve_sucursal AND p.serie=k.serie AND p.folio=k.folio
 WHERE ${VENTANA}),
kt AS (SELECT d.Id_TipoPrenda tipo, k.lin, k.sl, k.po, k.tk, COUNT(*) n FROM k
 JOIN (SELECT DISTINCT Id_TipoPrenda, UPPER(RTRIM(SKU)) SKU FROM pvuTiposPrendaDetalle WITH (NOLOCK)) d ON d.SKU=k.sku
 GROUP BY d.Id_TipoPrenda, k.lin, k.sl, k.po, k.tk)
SELECT TOP 200000 kt.tipo, RTRIM(pp.Id_Clase) clase, pp.Id_Region reg, RTRIM(r.NombreRegion) region, RTRIM(r.vista_nombre) archivo,
 kt.lin+kt.sl+kt.po cl, RTRIM(lin.descr) descr, kt.tk, kt.n
FROM kt JOIN (SELECT DISTINCT Id_TipoPrenda, Id_Clase, Lin, SubLin, ClavePosic, Id_Region FROM pvuPosicionPrenda WITH (NOLOCK) WHERE Estatus=1) pp
 ON pp.Id_TipoPrenda=kt.tipo AND pp.Lin=kt.lin AND pp.SubLin=kt.sl AND pp.ClavePosic=kt.po
JOIN pvuRegionPrenda r WITH (NOLOCK) ON r.Id_Region=pp.Id_Region
LEFT JOIN pvcatloxlin lin WITH (NOLOCK) ON lin.lin=pp.Lin AND lin.sblin=pp.SubLin AND lin.posc=pp.ClavePosic AND lin.cve_gpo_gp=pp.Id_Clase`;
export const SQL_USO_TOTAL = `SELECT TOP 10 ${TK} tk, COUNT(*) n
 FROM pvPedKitLog k WITH (NOLOCK) JOIN pvpedidos p WITH (NOLOCK) ON p.cve_sucursal=k.cve_sucursal AND p.serie=k.serie AND p.folio=k.folio
 WHERE ${VENTANA} GROUP BY ${TK}`;

/* C. Es «5 CM ARRIBA/ABAJO» una clave real? Catalogo pvcatloxlin + altas activas en pvuPosicionPrenda. */
export const SQL_CM = `SELECT TOP 3000 RTRIM(l.lin)+RTRIM(l.sblin)+RTRIM(l.posc) cl, RTRIM(l.cve_gpo_gp) clase, RTRIM(l.descr) descr, RTRIM(l.obs) obs, RTRIM(l.status) status,
 (SELECT COUNT(*) FROM pvuPosicionPrenda pp WITH (NOLOCK) WHERE pp.Lin=l.lin AND pp.SubLin=l.sblin AND pp.ClavePosic=l.posc AND pp.Id_Clase=l.cve_gpo_gp AND pp.Estatus=1) tiposActivos
FROM pvcatloxlin l WITH (NOLOCK)
WHERE (l.descr LIKE '%ARRIBA%' OR l.descr LIKE '%ABAJO%' OR l.descr LIKE '%DEBAJO%' OR l.descr LIKE '%ENCIMA%' OR l.descr LIKE '%SOBRE%')
 AND (l.descr LIKE '%[0-9]CM%' OR l.descr LIKE '%[0-9] CM%' OR l.descr LIKE '%[0-9]%CM%')`;

/* D. Medidas maximas por posicion y talla (pvuPosicionPrendaDetalle) para los tipos de muestra. */
export const SQL_MED = `SELECT TOP 100 pt.Id_TipoPrenda tipo, COUNT(DISTINCT pt.Id_PosicionPrenda) posiciones,
 COUNT(DISTINCT CASE WHEN d.Id_PosicionPrenda IS NOT NULL THEN pt.Id_PosicionPrenda END) conMedida, COUNT(d.Talla) renglonesTalla,
 SUM(CASE WHEN d.Ancho>0 OR d.Alto>0 THEN 1 ELSE 0 END) anchoAlto, SUM(CASE WHEN d.Diametro>0 THEN 1 ELSE 0 END) diametro
FROM pvuPosicionPrenda pt WITH (NOLOCK) LEFT JOIN pvuPosicionPrendaDetalle d WITH (NOLOCK) ON d.Id_PosicionPrenda=pt.Id_PosicionPrenda
WHERE pt.Estatus=1 AND pt.Id_TipoPrenda IN (${MUESTRA.join(",")}) GROUP BY pt.Id_TipoPrenda`;
export const SQL_TIPOS = `SELECT TOP 500 Id_TipoPrenda tipo, RTRIM(Id_Clase) clase, RTRIM(Descripcion) descripcion FROM pvuTiposPrenda WITH (NOLOCK)`;
export const SQL_COLS_PED = `SELECT TOP 100 TABLE_NAME t, COLUMN_NAME c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME IN ('pvpedmod','pvPedNombre','pvPedNomMod','pvpedidos') AND (COLUMN_NAME LIKE '%obs%' OR COLUMN_NAME LIKE '%coment%' OR COLUMN_NAME LIKE '%nota%')`;

const t0 = Date.now();
const todas: [string, string][] = [
  ["regiones", SQL_REGIONES],
  ["med", SQL_MED],
  ["cm", SQL_CM],
  ["tipos", SQL_TIPOS],
  ["colsped", SQL_COLS_PED],
  ["usototal", SQL_USO_TOTAL],
  ["uso", SQL_USO],
];
const solo = process.argv[2]?.split(",");
for (const [n, s] of todas) {
  if (solo && !solo.includes(n)) continue;
  try {
    const r = await c(n, s);
    guarda(n, r);
    console.log(n, r.length, `${((Date.now() - t0) / 1000).toFixed(0)}s`);
  } catch (e) {
    console.log(n, "ERROR", (e as Error).message.slice(0, 300));
  }
}
process.exit(0);
