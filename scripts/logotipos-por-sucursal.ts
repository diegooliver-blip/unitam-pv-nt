import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cargarEnvLocal, leerConfig } from "../bridge/config";
import { crearConsultorSql } from "../bridge/consultar-catalogo";
import {
  configurarConsultorLogotipos,
  digitalizacionesPorSucursal,
  SQL_LOGOS_POR_SUCURSAL,
} from "../bridge/consultas-logotipos";

/* COPIA DE LAS DIGITALIZACIONES POR SUCURSAL · `npm run datos:logotipos-por-sucursal`.
 *
 * Lee de la base viva (VPN + .env.local, sólo SELECT: `SQL_LOGOS_POR_SUCURSAL`)
 * cuántos logotipos tiene cada sucursal y escribe
 * `datos-reales/derivados/logotipos-por-sucursal.json`. Es la copia que la
 * plataforma enseña cuando el bridge no contesta (`resumenPorSucursal`).
 * Sólo conteos y fechas: ni clientes, ni descripciones, ni RFC. */

cargarEnvLocal();
const cfg = leerConfig();
if (!cfg.sql) {
  console.error("Faltan variables UNITAM_SQL_* en .env.local");
  process.exit(1);
}
configurarConsultorLogotipos(crearConsultorSql(cfg.sql));
const filas = await digitalizacionesPorSucursal();
const salida = {
  leidoEl: new Date().toISOString(),
  fuente: `UNITAM.pvcatlogotipos agrupado por cve_sucursal (bridge/consultas-logotipos.ts SQL_LOGOS_POR_SUCURSAL, ${SQL_LOGOS_POR_SUCURSAL.length} car.)`,
  filas,
};
const ruta = fileURLToPath(
  new URL("../datos-reales/derivados/logotipos-por-sucursal.json", import.meta.url),
);
writeFileSync(ruta, JSON.stringify(salida, null, 1) + "\n", "utf8");
console.log(
  `${filas.length} sucursales, ${filas.reduce((s, f) => s + f.total, 0)} logotipos → ${ruta}`,
);
process.exit(0);
