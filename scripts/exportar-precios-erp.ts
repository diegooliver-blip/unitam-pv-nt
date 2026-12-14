/* PRECIOS DEL ERP POR SKU Y TALLA · UNITA..IV00108 (Diego, 2026-10-13).
 *
 * El bridge rechazó PB 10566 porque la plataforma cobraba de más: la Lista
 * OFICIAL del 10-sep se leía por tramos al revés en blusas (XL al precio de 4L)
 * y además ya no es la vigente (749 de 2 466 precios por talla distintos del
 * ERP). Este script baja el precio REAL de cada SKU de 15 del catálogo en las
 * listas de la plataforma (PRCLEVEL va cortado a 10 letras: «DISTRIBUID»).
 * Sólo SELECT. Uso: npx tsx scripts/exportar-precios-erp.ts
 * Sale a datos-reales/derivados/precios-iv00108.json; `precioPrenda` lo usa
 * primero y la lista oficial queda de respaldo. */
import sql from "mssql";
import fs from "node:fs";
import { ID_DE_LISTA_EN_ERP, LISTAS } from "../src/lib/precios";
import { PRENDAS } from "../src/lib/catalogo-oficial";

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
const p = await sql.connect({
  server: env.UNITAM_SQL_SERVER!,
  database: env.UNITAM_SQL_DATABASE!,
  user: env.UNITAM_SQL_USER!,
  password: env.UNITAM_SQL_PASSWORD!,
  port: Number(env.UNITAM_SQL_PORT || 1433),
  options: { encrypt: false, trustServerCertificate: true },
  requestTimeout: 120000,
});
/* 2026-12-14 · por el ID del ERP (`ID_DE_LISTA_EN_ERP`), no por las 10 primeras
 * letras del nombre: «MEDIO MAYO» y «FL DISTRIB» no son `MED MAYORE` ni
 * `FLDISTRIBU`, y esas dos listas se quedaban fuera de la copia. */
const corta = new Map(LISTAS.map((l) => [ID_DE_LISTA_EN_ERP[l], l]));
const filas = (
  await p
    .request()
    .query(
      "SELECT RTRIM(ITEMNMBR) i, RTRIM(PRCLEVEL) l, UOMPRICE u FROM UNITA..IV00108 WITH(NOLOCK) " +
        "WHERE CURNCYID='MXP' AND UOMPRICE>0 AND LEN(RTRIM(ITEMNMBR)) BETWEEN 12 AND 17",
    )
).recordset as { i: string; l: string; u: number }[];
await p.close();
const modelos = new Set(PRENDAS.map((x) => x.sku));
const precios: Record<string, Partial<Record<string, number>>> = {};
for (const f of filas) {
  const lista = corta.get(f.l);
  if (!lista) continue;
  const m = [...modelos].find((x) => f.i.startsWith(x) && f.i.length > x.length);
  if (!m) continue;
  (precios[f.i] ??= {})[lista] = Math.round(f.u * 100) / 100;
}
fs.writeFileSync(
  "datos-reales/derivados/precios-iv00108.json",
  JSON.stringify({
    fuente: "UNITA..IV00108 (CURNCYID MXP, UOMPRICE>0), SKU de 15 del catálogo",
    fecha: new Date().toISOString().slice(0, 10),
    precios,
  }) + "\n",
);
console.log("SKU con precio del ERP:", Object.keys(precios).length);
