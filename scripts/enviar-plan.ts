/* MANDAR A PRUEBAS EL JSON DE «SIMULAR ENVÍO», CON SUS IMÁGENES (2026-10-13).
 *
 * Para cuando el pedido se arma en otra computadora (la laptop) y el bridge
 * vive en ésta: se pega el JSON completo de «Simular envío» → «Copiar JSON» en
 * un archivo y se manda tal cual. Lo de este script es sólo transporte:
 *   · `envio.json` (llaves del SP o internas) → nombres internos del bridge;
 *   · `envio.imagenes[].jpg` → las imágenes que el bridge sube a
 *     SolicitudLogotiposweb.php con la clave que devuelva Usp_InsPedidoPv;
 *   · fecha de entrega vacía → la que se pase (--fechaent=AAAAMMDD) o hoy + 2.
 * Los montos los vuelve a revisar el bridge contra IV00108; sólo PRUEBAS.
 * Uso: npx tsx scripts/enviar-plan.ts <archivo.json> [--fechaent=20261015] */
import fs from "node:fs";
import { createHash } from "node:crypto";
import { deLlavesDelSp } from "../src/lib/erp/pedido-pv/llaves-del-sp";
import { sinExplicaciones } from "../src/lib/erp/explicacion-del-plan";

const archivo = process.argv[2];
if (!archivo) throw new Error("Falta el archivo con el JSON de «Simular envío».");
const arg = process.argv.find((a) => a.startsWith("--fechaent="))?.split("=")[1];
/* Las `_explicacion` del texto copiado son sólo para leer: fuera antes de mandar. */
const plan = sinExplicaciones(JSON.parse(fs.readFileSync(archivo, "utf8"))) as {
  envio?: { json?: unknown; imagenes?: { ref_logo?: string; jpg?: string }[] };
};
const json = deLlavesDelSp(plan.envio?.json ?? plan) as Record<string, Record<string, unknown>>;
const enc = json["pedidoEnc"]!;
if (!enc["fechaent"]) {
  const d = new Date(Date.now() + 2 * 86400000);
  enc["fechaent"] =
    arg ??
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}
const imagenes = (plan.envio?.imagenes ?? [])
  .filter((i) => i.ref_logo && i.jpg)
  .map((i) => ({ ref_logo: i.ref_logo!, jpg: i.jpg! }));
const conJpg = new Set(imagenes.map((i) => i.ref_logo));
for (const l of (json["logotipos"] as unknown as Record<string, unknown>[]) ?? [])
  l["tieneImagen"] = conJpg.has(String(l["ref_logo"])) ? 1 : 0;

const idempotencia =
  "plan-" + createHash("sha256").update(JSON.stringify(json)).digest("hex").slice(0, 24);
const r = await fetch("http://127.0.0.1:8787/erp/pedido-pv", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "https://unitam-pv-nt.vercel.app" },
  body: JSON.stringify({ idempotencia, json, imagenes }),
});
console.log(
  `imágenes en el JSON: ${imagenes.length} de ${plan.envio?.imagenes?.length ?? 0} · fechaent ${String(enc["fechaent"])}`,
);
console.log(JSON.stringify(await r.json(), null, 2));
