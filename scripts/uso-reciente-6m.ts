import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cargarEnvLocal, leerConfig } from "../bridge/config";
import { crearConsultorSql } from "../bridge/consultar-catalogo";
import { PRENDAS } from "../src/lib/catalogo-oficial";
import { POSICIONES, clavePosicion } from "../src/lib/ajuste-logo";

/* USO RECIENTE (6 MESES) · `npm run datos:uso-reciente`.
 *
 * Lee de la base viva (VPN + .env.local, sólo SELECT con TOP) y escribe
 * `datos-reales/derivados/uso-reciente-6m.json`, que consume
 * `src/lib/erp/uso-reciente.ts`. Sólo conteos: ni clientes, ni folios, ni RFC.
 *  - Modelos: SUM(pvpedmod.cantidad) por pvpedmod.clave (ITEMNMBR[1..13]).
 *  - Posiciones: COUNT(*) de pvPedKitLog por cve_linea+cve_sublinea+cve_posic.
 *  Ambos unidos a pvpedidos por cve_sucursal+serie+folio; ventana por fechagen,
 *  sin la sucursal PRUEBAS. Se guardan sólo los modelos que son SKU de 13 de
 *  PRENDAS y las claves que existen en matriz-posiciones.json; lo que queda
 *  fuera se cuenta en `_meta.fuente`. Sin VPN: el archivo no se toca. */

cargarEnvLocal(process.env.UNITAM_ENV_LOCAL);
const cfg = leerConfig();
if (!cfg.sql) {
  console.error("Faltan variables UNITAM_SQL_* en .env.local: el archivo se queda como está.");
  process.exit(1);
}
const q = crearConsultorSql(cfg.sql);
const VENTANA =
  "p.fechagen >= DATEADD(month, -6, CAST(GETDATE() AS date)) AND p.cve_sucursal <> 'PRUEBAS'";
const JOIN = (a: string) =>
  `JOIN pvpedidos p WITH (NOLOCK) ON p.cve_sucursal = ${a}.cve_sucursal AND p.serie = ${a}.serie AND p.folio = ${a}.folio`;
export const SQL_RANGO = `SELECT TOP 1 CONVERT(varchar(10), DATEADD(month, -6, CAST(GETDATE() AS date)), 23) AS desde, CONVERT(varchar(10), MAX(p.fechagen), 23) AS hasta, COUNT(*) AS pedidos, COUNT(DISTINCT p.cve_sucursal) AS sucursales FROM pvpedidos p WITH (NOLOCK) WHERE ${VENTANA}`;
export const SQL_MODELOS = `SELECT TOP 2000 RTRIM(m.clave) AS modelo, SUM(m.cantidad) AS piezas FROM pvpedmod m WITH (NOLOCK) ${JOIN("m")} WHERE ${VENTANA} GROUP BY RTRIM(m.clave) ORDER BY SUM(m.cantidad) DESC`;
export const SQL_POSICIONES = `SELECT TOP 5000 RTRIM(k.cve_linea) + RTRIM(k.cve_sublinea) + RTRIM(k.cve_posic) AS clave, COUNT(*) AS usos FROM pvPedKitLog k WITH (NOLOCK) ${JOIN("k")} WHERE ${VENTANA} GROUP BY RTRIM(k.cve_linea) + RTRIM(k.cve_sublinea) + RTRIM(k.cve_posic) ORDER BY COUNT(*) DESC`;

const corre = (nombre: string, texto: string) =>
  q({ nombre, texto, parametros: [], timeoutMs: 240_000 });
const [rango] = await corre("uso6m_rango", SQL_RANGO);
const modelos = await corre("uso6m_modelos", SQL_MODELOS);
const posiciones = await corre("uso6m_posiciones", SQL_POSICIONES);

const catalogo = new Set(PRENDAS.map((p) => p.sku).filter((s) => s.length === 13));
const claves = new Set(POSICIONES.map(clavePosicion));
const dentro = modelos.filter((m) => catalogo.has(String(m.modelo)));
const fuera = modelos.filter((m) => !catalogo.has(String(m.modelo)));
const piezasFuera = fuera.reduce((s, m) => s + Number(m.piezas), 0);
const usos: Record<string, number> = {};
let clavesFuera = 0;
let usosFuera = 0;
for (const p of posiciones) {
  const k = String(p.clave);
  if (claves.has(k)) usos[k] = Number(p.usos);
  else {
    clavesFuera++;
    usosFuera += Number(p.usos);
  }
}
const hoy = new Date().toISOString().slice(0, 10);
const salida = {
  _meta: {
    fuente:
      `REAL: SELECT al ERP vivo (base UNITAM, ${hoy}). Ventana: pvpedidos.fechagen >= DATEADD(month,-6,hoy), todas las sucursales salvo PRUEBAS (${rango.pedidos} pedidos, ${rango.sucursales} sucursales, todos los status). ` +
      `Modelos: SUM(pvpedmod.cantidad) por RTRIM(pvpedmod.clave) unido a pvpedidos por cve_sucursal+serie+folio; sólo SKU de 13 de PRENDAS (${dentro.length} de ${modelos.length}; fuera ${fuera.length} claves con ${piezasFuera} piezas). ` +
      `Posiciones: COUNT(*) de pvPedKitLog por cve_linea+cve_sublinea+cve_posic, mismo join; sólo claves de matriz-posiciones.json (${Object.keys(usos).length} de ${posiciones.length}; ${clavesFuera} claves con ${usosFuera} usos fuera).`,
    desde: String(rango.desde),
    hasta: String(rango.hasta),
    generado: hoy,
    pendiente: false,
    motivo: "Ranking leído del ERP; una clave ausente de usosDePosicion = 0 usos en la ventana.",
  },
  modelosMasVendidos: dentro.map((m) => ({ modelo: String(m.modelo), piezas: Number(m.piezas) })),
  usosDePosicion: usos,
};
const ruta = fileURLToPath(
  new URL("../datos-reales/derivados/uso-reciente-6m.json", import.meta.url),
);
writeFileSync(ruta, JSON.stringify(salida, null, 1) + "\n", "utf8");
console.log(`${dentro.length} modelos, ${Object.keys(usos).length} claves → ${ruta}`);
process.exit(0);
