import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

/* POST /api/v1/logotipos/imagen (Diego 2026-10-08) · el bridge reenvía la
 * imagen al servicio PHP del ERP con los campos EXACTOS de `GuardaImagen`
 * (AccionesLogotipos.cs:132-163). El PHP es un fetch FALSO: este eval nunca
 * toca 172.16.0.17. */

const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "bridge-img-")));
process.env["ERP_BRIDGE_LLAVES"] = join(dir, "llaves.json");
process.env["ERP_BRIDGE_PEPPER"] = "pepper-de-prueba-0123456789";
process.env["ERP_BRIDGE_ENTORNO"] = "test";
delete process.env["ERP_LOGOTIPOS_SIMULAR"];
delete process.env["ERP_LOGOTIPOS_URL"];

const { emitirLlave } = await import("../../bridge/llaves");
const { crearServicio } = await import("../../bridge/servicio");
const { crearServidor } = await import("../../bridge/servidor");
const { crearApiV1 } = await import("../../bridge/api-v1");
const { EjecutorSimulado } = await import("../../bridge/simulado");
const { URL_LOGOTIPOS_POR_OMISION } = await import("../../bridge/logotipos-imagen");

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* El PHP falso: guarda lo que recibe y contesta lo que se le diga. */
type Recibido = { url: string; partes: [string, string, string | null][] };
const recibidos: Recibido[] = [];
let statusPhp = 200;
const phpFalso: typeof fetch = async (url, init) => {
  const f = init?.body as FormData;
  const partes: Recibido["partes"] = [];
  for (const [k, v] of f.entries())
    partes.push(
      typeof v === "string" ? [k, v, null] : [k, `${v.type}:${v.size}`, (v as File).name],
    );
  recibidos.push({ url: String(url), partes });
  return new Response("OK", { status: statusPhp });
};

const servicio = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-img-snap-")),
});
/* simulado:false para que el interruptor ERP_LOGOTIPOS_SIMULAR decida. */
const api = crearApiV1({ servicio, simulado: false, bitacora: null, fetchImagenes: phpFalso });
const servidor = crearServidor(servicio, { origenes: [], sql: null }, undefined, { api });
await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;

const llave = emitirLlave({
  nombre: "imagen",
  scopes: ["logotipos:imagen"],
  sucursales: ["PRUEBAS"],
  rpm: 100,
}).secreto;
const sinScope = emitirLlave({
  nombre: "sólo leer",
  scopes: ["logotipos:leer"],
  sucursales: ["PRUEBAS"],
  rpm: 100,
}).secreto;

/* Un JPG mínimo: SOI FF D8 FF … EOI FF D9. */
const JPG = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(200, 7),
  Buffer.from([0xff, 0xd9]),
]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

async function post(cuerpo: unknown, k = llave, metodo = "POST") {
  const r = await fetch(`${base}/api/v1/logotipos/imagen`, {
    method: metodo,
    headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
    ...(metodo === "POST" ? { body: JSON.stringify(cuerpo) } : {}),
  });
  const t = await r.text();
  return { status: r.status, json: t ? JSON.parse(t) : null };
}
const ok = { cve_sucursal: "pruebas", cve_logo: "PB370", jpg: JPG.toString("base64") };

try {
  /* 1 · Simulado por omisión: no sale nada y dice qué habría mandado. */
  const s = await post(ok);
  comprobar(
    "simulado por omisión → 200, origen simulado",
    s.status === 200 && s.json?.origen === "simulado",
  );
  comprobar("simulado: el PHP no recibió nada", recibidos.length === 0);
  const d = s.json?.datos ?? {};
  comprobar(
    "simulado: servicio = dato de Diego",
    d.servicio === URL_LOGOTIPOS_POR_OMISION &&
      d.servicio === "http://172.16.0.17/ServiciosPHP/SolicitudLogotiposweb.php",
  );
  comprobar(
    "simulado: archivo PB370.jpg y ruta PRUEBAS\\PB370.jpg",
    d.archivo === "PB370.jpg" && d.rutaEnElErp === "PRUEBAS\\PB370.jpg",
  );
  comprobar(
    "simulado: campos exactos del ERP (alta: sucursalLogo y logosOriginal vacíos)",
    JSON.stringify(d.campos) ===
      JSON.stringify({
        Sucursal: "PRUEBAS",
        sucursalLogo: "",
        NombreLogo: "PB370",
        logosOriginal: "",
      }),
    JSON.stringify(d.campos),
  );
  comprobar("simulado: bytes y sha256", d.bytes === JPG.length && /^[0-9a-f]{64}$/.test(d.sha256));

  /* 2 · Apagado el simulador: el multipart exacto llega al PHP. */
  process.env["ERP_LOGOTIPOS_SIMULAR"] = "0";
  process.env["ERP_LOGOTIPOS_URL"] = "http://php.falso/ServiciosPHP/SolicitudLogotipos.php";
  const v = await post(ok);
  comprobar(
    "real → 200, origen vivo, status 200 del PHP",
    v.status === 200 && v.json?.origen === "vivo" && v.json?.datos?.status === 200,
  );
  const r0 = recibidos[0];
  comprobar(
    "real: una sola llamada a ERP_LOGOTIPOS_URL",
    recibidos.length === 1 && r0?.url === "http://php.falso/ServiciosPHP/SolicitudLogotipos.php",
  );
  comprobar(
    "real: campos y orden exactos (fileToUpload, Sucursal, sucursalLogo, NombreLogo, logosOriginal)",
    JSON.stringify(r0?.partes.map((p) => p[0])) ===
      JSON.stringify(["fileToUpload", "Sucursal", "sucursalLogo", "NombreLogo", "logosOriginal"]),
  );
  comprobar(
    "real: fileToUpload = image/jpeg con nombre <cve_logo>.jpg",
    r0?.partes[0]?.[2] === "PB370.jpg" && r0?.partes[0]?.[1] === `image/jpeg:${JPG.length}`,
  );
  comprobar(
    "real: valores de texto",
    JSON.stringify(r0?.partes.slice(1).map((p) => p[1])) ===
      JSON.stringify(["PRUEBAS", "", "PB370", ""]),
  );

  statusPhp = 500;
  const e5 = await post(ok);
  comprobar(
    "PHP responde 500 → 502 imagen_rechazada",
    e5.status === 502 && e5.json?.error?.codigo === "imagen_rechazada",
  );
  statusPhp = 200;
  process.env["ERP_LOGOTIPOS_SIMULAR"] = "1";

  /* 3 · Validaciones. */
  const png = await post({ ...ok, jpg: PNG.toString("base64") });
  comprobar(
    "PNG → 400 (sólo JPG real)",
    png.status === 400 && png.json?.error?.codigo === "validacion",
  );
  const truncado = await post({ ...ok, jpg: JPG.subarray(0, 50).toString("base64") });
  comprobar("JPG sin EOI → 400", truncado.status === 400);
  for (const malo of ["370", "PB-370", "PB370X", "../x", "PB37O", "ABCDEFG1234567890"]) {
    const m = await post({ ...ok, cve_logo: malo });
    comprobar(`cve_logo «${malo}» → 400`, m.status === 400);
  }
  const extra = await post({ ...ok, otro: 1 });
  comprobar("campo de más → 400", extra.status === 400);
  const grande = await post({
    ...ok,
    jpg: Buffer.concat([
      JPG.subarray(0, 4),
      Buffer.alloc(2.2 * 1024 * 1024),
      Buffer.from([0xff, 0xd9]),
    ]).toString("base64"),
  });
  comprobar(
    "JPG de más de 2 MB → 400/413",
    grande.status === 400 || grande.status === 413,
    String(grande.status),
  );

  /* 4 · Llave, scope, sucursal y método. */
  const ajena = await post({ ...ok, cve_sucursal: "NORTE" });
  comprobar(
    "sucursal que no es de la llave → 403",
    ajena.status === 403 && ajena.json?.error?.codigo === "sucursal_ajena",
  );
  const ss = await post(ok, sinScope);
  comprobar("llave sin logotipos:imagen → 403", ss.status === 403);
  const sl = await post(ok, "unt_test_aaaaaaaaaaaa_0000000000000000000000");
  comprobar("llave inválida → 401", sl.status === 401);
  const g = await post(ok, llave, "GET");
  comprobar("GET a la ruta de imagen → 405", g.status === 405);
  const otra = await fetch(`${base}/api/v1/salud`, {
    method: "POST",
    headers: { Authorization: `Bearer ${llave}` },
  });
  comprobar("POST a otra ruta de la v1 → 405 (el bridge no escribe)", otra.status === 405);
} finally {
  servidor.close();
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
