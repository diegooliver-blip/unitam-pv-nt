import { cargarEnvLocal, leerConfig } from "../../bridge/config";
import { crearConsultorSql } from "../../bridge/consultar-catalogo";
cargarEnvLocal();
const q = crearConsultorSql(leerConfig().sql!);
const r = await q({ nombre: "u", texto: process.argv[2] ?? `SELECT TOP 12 folio, cve_cte, fecha, total, estatus FROM pvpedidos WITH (NOLOCK) WHERE cve_sucursal='PRUEBAS' AND serie='PB' ORDER BY folio DESC`, parametros: [], timeoutMs: 60_000 });
console.log(JSON.stringify(r, null, 1).slice(0, 6000));
process.exit(0);
