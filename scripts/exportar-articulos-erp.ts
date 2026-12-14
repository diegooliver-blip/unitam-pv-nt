/* ARTÍCULOS DEL ERP POR MODELO · UNITA..IV00101 (bitácora de ingenieros, PRE-01, 2026-12-04).
 *
 * En UNITAM cada color es un artículo distinto: modelo (10) + color (3) = 13
 * caracteres, y el SKU que se vende es artículo + talla (15). La Lista de
 * Precios OFICIAL cotiza por modelo de 10; este script baja, para cada modelo
 * de 10 del catálogo, sus artículos reales con el estado de cada talla
 * (ITEMTYPE 1 vigente / 2 descontinuado), la descripción completa del ERP (que
 * trae el color), el color (UNITA..sol_gck00160) y la tela (UNITA..SOL_GCK00140),
 * con los mismos cruces que `spu_Productos_Pedidos_Grd`.
 * Sólo SELECT. Uso: npx tsx scripts/exportar-articulos-erp.ts
 * Sale a datos-reales/derivados/articulos-iv00101.json (lo lee
 * `catalogo-oficial.ts`) y AGREGA a precios-iv00108.json los SKU de 15 de esos
 * artículos que todavía no estaban (no cambia ningún precio ya bajado). */
import fs from "node:fs";
import { cargarEnvLocal, leerConfig } from "../bridge/config";
import { crearConsultorSql } from "../bridge/consultar-catalogo";
import { ID_DE_LISTA_EN_ERP, LISTAS, PRODUCTOS } from "../src/lib/precios";
import { FOTOS } from "../src/lib/fotos";

cargarEnvLocal(process.env.UNITAM_ENV_LOCAL);
const cfg = leerConfig();
if (!cfg.sql) {
  console.error("Faltan variables UNITAM_SQL_* en .env.local: el archivo se queda como está.");
  process.exit(1);
}
const q = crearConsultorSql(cfg.sql);
const corre = (nombre: string, texto: string) =>
  q({ nombre, texto, parametros: [], timeoutMs: 240_000 }) as Promise<Record<string, unknown>[]>;

const prefijos = new Set<string>([
  ...PRODUCTOS.map((p) => p.sku.slice(0, 10)),
  ...Object.keys(FOTOS).map((m) => m.slice(0, 10)),
]);

const articulos = await corre(
  "articulos_iv00101",
  "SELECT TOP 200000 RTRIM(iv.ITEMNMBR) AS sku, RTRIM(iv.ITEMDESC) AS descripcion, RTRIM(iv.ITMCLSCD) AS clase, " +
    "iv.ITEMTYPE AS tipo, RTRIM(col.DSCRIPTN) AS color, RTRIM(tel.Descripcion) AS tela " +
    "FROM UNITA..IV00101 iv WITH (NOLOCK) " +
    "LEFT JOIN UNITA..sol_gck00160 col WITH (NOLOCK) ON col.COLOR = SUBSTRING(iv.ITEMNMBR, 11, 2) " +
    "LEFT JOIN UNITA..SOL_GCK00140 tel WITH (NOLOCK) ON tel.TELAPROC = SUBSTRING(iv.ITEMNMBR, 8, 3) " +
    "WHERE iv.ITMCLSCD LIKE 'PT_%' AND iv.ITEMTYPE IN (1, 2) AND iv.INACTIVE = 0 " +
    "AND LEN(RTRIM(iv.ITEMNMBR)) BETWEEN 14 AND 16",
);
const precios = await corre(
  "precios_iv00108",
  /* EL CALZADO SE COTIZA EN SUS PROPIAS LISTAS. `spu_ConsultaArticulo` las
   * renombra (`MENUD CALZ→MENUDEO`, `MAYOR CALZ→MAYOREO`, `DISTR CALZ→DISTRIBUID`,
   * `MEDMA CALZ→MED MAYORE`; docs/erp/mapa-erp.md, mismo CASE que `SQL_PRECIOS`
   * en bridge/consultas-catalogo.ts). Sin esto el calzado trae 0 en MENUDEO y
   * seis modelos con tallas vigentes se quedaban sin tarjeta (2026-12-04). */
  "SELECT TOP 500000 RTRIM(ITEMNMBR) AS i, CASE PRCLEVEL WHEN 'MENUD CALZ' THEN 'MENUDEO' WHEN 'MAYOR CALZ' THEN 'MAYOREO' " +
    "WHEN 'DISTR CALZ' THEN 'DISTRIBUID' WHEN 'MEDMA CALZ' THEN 'MED MAYORE' ELSE RTRIM(PRCLEVEL) END AS l, " +
    "UOMPRICE AS u FROM UNITA..IV00108 WITH (NOLOCK) " +
    "WHERE CURNCYID = 'MXP' AND UOMPRICE > 0 AND LEN(RTRIM(ITEMNMBR)) BETWEEN 14 AND 16",
);

/* (Hasta el 2026-12-14) las listas se cruzaban por sus 10 primeras
 * letras, así que MEDIO MAYOREO y FL DISTRIBUIDOR (`MED MAYORE`, `FLDISTRIBU` en
 * el ERP) no entran a la copia; esas dos listas se cobran con el precio vivo. */
/* 2026-12-14 · por el ID del ERP (`ID_DE_LISTA_EN_ERP`), no por las 10 primeras
 * letras del nombre: «MEDIO MAYO» y «FL DISTRIB» no son `MED MAYORE` ni
 * `FLDISTRIBU`, y esas dos listas se quedaban fuera de la copia. */
const corta = new Map(LISTAS.map((l) => [ID_DE_LISTA_EN_ERP[l], l]));
const precioDe = new Map<string, Record<string, number>>();
for (const f of precios) {
  const lista = corta.get(String(f.l));
  if (!lista) continue;
  const sku = String(f.i);
  if (!prefijos.has(sku.slice(0, 10))) continue;
  (precioDe.get(sku) ?? precioDe.set(sku, {}).get(sku)!)[lista] =
    Math.round(Number(f.u) * 100) / 100;
}

type Articulo = {
  descripcion: string;
  clase: string;
  color: string;
  tela: string;
  vigentes: string[];
  descontinuadas: string[];
};
const out: Record<string, Articulo> = {};
for (const f of articulos) {
  const sku = String(f.sku);
  if (!prefijos.has(sku.slice(0, 10))) continue;
  /* Igual que el SP: sin precio en ninguna lista no es artículo que se ofrezca. */
  if (!precioDe.has(sku)) continue;
  const modelo = sku.slice(0, 13);
  const talla = sku.slice(13);
  const descripcion = String(f.descripcion ?? "");
  const a = (out[modelo] ??= {
    /* `spu_Productos_Pedidos_Grd`: la descripción del artículo es la del SKU
     * sin sus tres últimos caracteres (espacio + talla). */
    descripcion: descripcion.slice(0, Math.max(0, descripcion.length - 3)).trim(),
    clase: String(f.clase ?? ""),
    color: String(f.color ?? "").trim(),
    tela: String(f.tela ?? "").trim(),
    vigentes: [],
    descontinuadas: [],
  });
  (Number(f.tipo) === 2 ? a.descontinuadas : a.vigentes).push(talla);
}
const ordenado = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(
  "datos-reales/derivados/articulos-iv00101.json",
  JSON.stringify({
    fuente:
      "UNITA..IV00101 (PT_%, ITEMTYPE 1 vigente / 2 descontinuado, INACTIVE 0, con precio MXP > 0 en IV00108) " +
      "+ sol_gck00160 (color) + SOL_GCK00140 (tela); artículos de los modelos de 10 del catálogo",
    fecha: new Date().toISOString().slice(0, 10),
    articulos: ordenado,
  }) + "\n",
);

const archivo = "datos-reales/derivados/precios-iv00108.json";
const ya = JSON.parse(fs.readFileSync(archivo, "utf8")) as {
  precios: Record<string, Record<string, number>>;
};
let agregados = 0;
for (const [modelo, a] of Object.entries(ordenado))
  for (const t of [...a.vigentes, ...a.descontinuadas]) {
    const sku = `${modelo}${t}`;
    if (ya.precios[sku] || !precioDe.has(sku)) continue;
    ya.precios[sku] = precioDe.get(sku)!;
    agregados += 1;
  }
fs.writeFileSync(archivo, JSON.stringify(ya) + "\n");
console.log(
  "Artículos (13):",
  Object.keys(ordenado).length,
  "· con alguna talla vigente:",
  Object.values(ordenado).filter((a) => a.vigentes.length > 0).length,
  "· SKU de 15 agregados a precios-iv00108:",
  agregados,
);
process.exit(0);
