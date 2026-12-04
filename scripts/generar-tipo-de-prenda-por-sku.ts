import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cargarEnvLocal, leerConfig } from "../bridge/config";
import { crearConsultorSql } from "../bridge/consultar-catalogo";

/* TIPO DE PRENDA DE CADA SKU PADRE · `npx tsx scripts/generar-tipo-de-prenda-por-sku.ts`
 *
 * Lee de la base viva (VPN + .env.local, sólo SELECT con TOP) la tabla completa
 * `pvuTiposPrendaDetalle` (SKU de 10 → `Id_TipoPrenda`) con el nombre del tipo
 * (`pvuTiposPrenda.Descripcion`) y escribe
 * `src/lib/erp/tipo-de-prenda-por-sku.generado.ts`, que consume
 * `src/lib/erp/familia.ts` para la regla `spu_ValTipoLogoXTipoPrenda`
 * (bitácora de ingenieros, Prueba 6 · BOR-01). Sin VPN: el archivo no se toca. */

cargarEnvLocal(process.env.UNITAM_ENV_LOCAL);
const cfg = leerConfig();
if (!cfg.sql) {
  console.error("Faltan variables UNITAM_SQL_* en .env.local: el archivo se queda como está.");
  process.exit(1);
}
const q = crearConsultorSql(cfg.sql);
export const SQL_TIPOS = `SELECT TOP 5000 RTRIM(d.SKU) AS sku, d.Id_TipoPrenda AS tipo, RTRIM(t.Descripcion) AS descripcion, RTRIM(t.Id_Clase) AS clase FROM pvuTiposPrendaDetalle d WITH (NOLOCK) LEFT JOIN pvuTiposPrenda t WITH (NOLOCK) ON t.Id_TipoPrenda = d.Id_TipoPrenda ORDER BY d.Id_TipoPrenda, d.SKU`;
const filas = await q({
  nombre: "tipos_prenda_sku",
  texto: SQL_TIPOS,
  parametros: [],
  timeoutMs: 120_000,
});

/* Un SKU repetido en dos tipos: gana el de id más bajo (como `tipoPrendaDeSku`
 * del bridge, la primera coincidencia) y se cuenta. */
const tipoDeSku: Record<string, number> = {};
const nombres: Record<number, string> = {};
let repetidos = 0;
for (const f of filas) {
  const sku = String(f.sku ?? "").toUpperCase();
  const tipo = Number(f.tipo);
  if (!sku || !Number.isFinite(tipo)) continue;
  if (tipoDeSku[sku] != null) repetidos++;
  else tipoDeSku[sku] = tipo;
  nombres[tipo] ??= String(f.descripcion ?? "");
}
const hoy = new Date().toISOString().slice(0, 10);
const texto = `/* GENERADO por scripts/generar-tipo-de-prenda-por-sku.ts el ${hoy} con el ERP vivo. NO EDITAR A MANO.
 * pvuTiposPrendaDetalle completa (${filas.length} renglones, ${Object.keys(tipoDeSku).length} SKU padre de 10, ${repetidos} repetidos: gana el tipo de id más bajo)
 * y el nombre de cada tipo (pvuTiposPrenda.Descripcion). Un SKU ausente = el ERP no le tiene tipo de prenda. */

export const TIPO_DE_PRENDA_GENERADO_EL = ${JSON.stringify(hoy)};
export const NOMBRE_DEL_TIPO_DE_PRENDA: Readonly<Record<number, string>> = ${JSON.stringify(nombres, null, 1)};
export const TIPO_DE_PRENDA_DE_SKU10: Readonly<Record<string, number>> = ${JSON.stringify(tipoDeSku, null, 1)};
`;
writeFileSync(
  fileURLToPath(new URL("../src/lib/erp/tipo-de-prenda-por-sku.generado.ts", import.meta.url)),
  texto,
);
console.log(
  `${filas.length} renglones, ${Object.keys(tipoDeSku).length} SKU, ${repetidos} repetidos`,
);
process.exit(0);
