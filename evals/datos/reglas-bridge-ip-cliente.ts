import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { crearServidor, ipDelCliente } from "../../bridge/servidor";
import { crearServicio } from "../../bridge/servicio";
import { EjecutorSimulado } from "../../bridge/simulado";
import { LimiteDePeticiones, topeDeGetPorMinuto } from "../../bridge/resiliencia";

/* LA IP DEL LÍMITE DETRÁS DE IIS+ARR (v7, 2026-12-02). Toda tablet llegaba
 * como 127.0.0.1 y compartía un cubo de 240 GET/min → 429 con 2–3 tablets.
 * Desde loopback se cuenta por la ÚLTIMA IP de X-Forwarded-For —la que agrega
 * el proxy propio; lo anterior lo escribe quien llama y se falsea (auditoría
 * 2026-12-14)—; desde otra IP la cabecera se ignora. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

console.log("\nipDelCliente");
comprobar(
  "loopback + XFF → la ÚLTIMA IP (la del proxy propio), no la que dice quien llama",
  ipDelCliente("127.0.0.1", "1.2.3.4, 10.0.0.5, 10.0.0.9") === "10.0.0.9",
);
comprobar(
  "::1 + XFF con puerto → sin puerto",
  ipDelCliente("::1", "10.0.0.6:51234") === "10.0.0.6",
);
comprobar(
  "::ffff:127.0.0.1 + XFF IPv6 entre corchetes → sin corchetes ni puerto",
  ipDelCliente("::ffff:127.0.0.1", "[fe80::1]:443") === "fe80::1",
);
comprobar("IPv6 sin puerto queda igual", ipDelCliente("::1", "fe80::2") === "fe80::2");
comprobar(
  "XFF desde IP NO loopback → se ignora",
  ipDelCliente("172.16.0.40", "1.2.3.4") === "172.16.0.40",
);
comprobar("loopback sin XFF → loopback", ipDelCliente("127.0.0.1", undefined) === "127.0.0.1");
comprobar("XFF vacío → loopback", ipDelCliente("127.0.0.1", " ") === "127.0.0.1");
comprobar("tope de 64 caracteres", ipDelCliente("127.0.0.1", "x".repeat(200)).length === 64);

console.log("\npor HTTP, límite de 1 GET por cubo");
const servicio = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-ip-")),
});
const servidor = crearServidor(servicio, { origenes: [], sql: null }, new LimiteDePeticiones(1), {
  bitacora: null,
  legadoSinLlave: true,
  simulado: true,
});
await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
const get = (xff?: string, ruta = "/erp/salud-escritura") =>
  fetch(base + ruta, { headers: xff ? { "X-Forwarded-For": xff } : {} }).then((r) => r.status);

const a1 = await get("10.0.0.1");
const b1 = await get("10.0.0.2");
const a2 = await get("10.0.0.1");
comprobar("dos tablets (XFF distintos) = cubos distintos", a1 !== 429 && b1 !== 429, `${a1}/${b1}`);
comprobar("la misma tablet pasa su tope → 429", a2 === 429);
comprobar("/erp/salud-escritura sin pool de escritura (simulado) → 503", a1 === 503, String(a1));

/* V8 (2026-12-03): 240 GET/min los pasaba UNA persona levantando un pedido y el
 * 429 dejaba la prenda sin puntos verdes. El tope por omisión es 3000 y se
 * cambia con ERP_BRIDGE_GET_POR_MINUTO (nunca por debajo de 240). */
comprobar("tope por omisión = 3000 GET/min", topeDeGetPorMinuto({}) === 3000);
comprobar(
  "ERP_BRIDGE_GET_POR_MINUTO lo cambia",
  topeDeGetPorMinuto({ ERP_BRIDGE_GET_POR_MINUTO: "6000" }) === 6000,
);
comprobar(
  "un valor roto o menor a 240 no baja el tope",
  topeDeGetPorMinuto({ ERP_BRIDGE_GET_POR_MINUTO: "10" }) === 3000 &&
    topeDeGetPorMinuto({ ERP_BRIDGE_GET_POR_MINUTO: "abc" }) === 3000,
);
/* V8 (2026-12-03) · NADA TUMBA AL BRIDGE: una URL torcida recibe su 400 y el
 * proceso sigue atendiendo (antes era una promesa rechazada sin dueño). */
const torcida = await fetch(base + "/erp/logotipos/%FF/imagen").then((r) => r.status);
const despues = await fetch(base + "/erp/ping").then((r) => r.status);
comprobar("URL torcida (%FF) → 400, no se cae", torcida === 400, String(torcida));
comprobar("el bridge sigue vivo después", despues === 200, String(despues));
comprobar(
  "sostiene las conexiones más que el proxy de IIS (2 min)",
  servidor.keepAliveTimeout >= 120_000 && servidor.headersTimeout > servidor.keepAliveTimeout,
);
/* El alias /erp/v1 (precios, existencias) se cuenta por tablet, no entre todas. */
{
  const v1 = (xff: string) =>
    fetch(base + "/erp/v1/sucursales", { headers: { "X-Forwarded-For": xff } }).then(
      (r) => r.status,
    );
  const t1 = await Promise.all(Array.from({ length: 5 }, () => v1("10.9.0.1")));
  const t2 = await v1("10.9.0.2");
  comprobar(
    "alias /erp/v1: una tablet no agota a la otra",
    !t1.includes(429) && t2 !== 429,
    `${t1.join(",")}/${t2}`,
  );
}
servidor.closeAllConnections();
await new Promise<void>((r) => servidor.close(() => r()));

console.log(fallas ? `\n${fallas} FALLA(S)` : "\ntodo ok");
process.exitCode = fallas ? 1 : 0;
