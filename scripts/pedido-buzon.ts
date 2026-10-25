/* npm run pedido:buzon [N] · los últimos N envíos del buzón del pedido al PV
 * con su estado (docs/erp/buzon-pedido-pv.md). Lee KV_REST_API_URL/TOKEN de
 * .env.local; no imprime el JSON (lleva datos del cliente), sólo el resumen. */
import { cargarEnvLocal } from "../bridge/config";
import { credencialesDelBuzon } from "../bridge/buzon";
import { leerRegistro, LLAVE_COLA, LLAVE_RECIENTES, llaveDeEnvio } from "@/lib/erp/pedido-pv/buzon";

cargarEnvLocal();
const n = Math.max(1, Math.min(200, Number(process.argv[2]) || 20));
const cred = credencialesDelBuzon();
if (!cred) {
  console.error("Faltan KV_REST_API_URL / KV_REST_API_TOKEN en .env.local (vercel env pull).");
  process.exit(1);
}
const { Redis } = await import("@upstash/redis");
const r = new Redis({ ...cred, automaticDeserialization: false });
const ids = (await r.lrange(LLAVE_RECIENTES, 0, n - 1)).map(String);
const enCola = await r.llen(LLAVE_COLA);
console.log(`Buzón: ${enCola} en cola · últimos ${ids.length} envíos\n`);
for (const id of ids) {
  const reg = leerRegistro(await r.get<string>(llaveDeEnvio(id)));
  if (!reg) {
    console.log(`${id}  (vencido)`);
    continue;
  }
  const x = reg.resultado;
  const que = x ? (x.ok ? `${x.serie} ${x.folio}` : `${x.tipo}: ${x.mensaje}`) : "";
  const s = reg.resumen;
  console.log(
    `${reg.creadoEn.slice(0, 19).replace("T", " ")}  ${reg.estado.padEnd(8)}  ${s.sucursal} · ${s.partidas} partidas · $${s.total ?? "?"} · ${s.imagenes} img  ${id}\n    ${que}`,
  );
}
