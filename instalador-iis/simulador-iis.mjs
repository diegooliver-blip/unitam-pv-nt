// SIMULADOR DE IIS + URL Rewrite + ARR para la carpeta de instaladores.
//
// Lee el web.config.plantilla de la carpeta y aplica SUS reglas (no las repite a
// mano), y se porta como ARR en lo que afecta a la aplicacion:
//   - mismo origen: /erp/* -> bridge, lo demas -> web (segun las reglas leidas);
//   - Host reescrito al del destino (preserveHostHeader=false, el valor por omision);
//   - X-Forwarded-For "ip:puerto" AGREGADO a lo que traiga el cliente; X-ARR-LOG-ID;
//   - conexiones al destino REUTILIZADAS (keep-alive), como el pool de ARR;
//   - timeout del proxy (3 min, el que fija el instalador) -> 502;
//   - requestLimits del web.config: cuerpo > maxAllowedContentLength -> 413,
//     URL/consulta > maxUrl/maxQueryString -> 404;
//   - respuesta en bufer hasta 256 KB antes de soltarla (responseBufferLimit).
// No es IIS: no prueba el instalador, las tareas programadas ni HTTP.sys.
//
//   node iis-sim.mjs <carpeta> <puertoIIS> <puertoWeb> <urlBridge>
import http from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const [carpeta, puertoIis, puertoWeb, urlBridge] = process.argv.slice(2);
const xml = readFileSync(join(carpeta, "instalar", "web.config.plantilla"), "utf8")
  .replaceAll("{{PUERTO_WEB}}", puertoWeb)
  .replaceAll("{{DESTINO_BRIDGE}}", urlBridge.replace(/\/+$/, ""));
const reglas = [...xml.matchAll(/<rule name="([^"]+)"[^>]*>\s*<match url="([^"]+)" \/>\s*<action type="Rewrite" url="([^"]+)"/g)].map(
  (m) => ({ nombre: m[1], patron: new RegExp(m[2]), destino: m[3] }),
);
const limite = (n, porOmision) => Number(new RegExp(`${n}="(\\d+)"`).exec(xml)?.[1] ?? porOmision);
const MAX_CUERPO = limite("maxAllowedContentLength", 30_000_000);
const MAX_URL = limite("maxUrl", 4096);
const MAX_CONSULTA = limite("maxQueryString", 2048);
const TIMEOUT_PROXY_MS = 180_000;
const BUFER = 256 * 1024;
if (reglas.length < 2) throw new Error("no se leyeron las reglas del web.config");
console.log(`[iis-sim] reglas: ${reglas.map((r) => `${r.nombre}: ${r.patron} -> ${r.destino}`).join(" | ")}`);
console.log(`[iis-sim] limites: cuerpo ${MAX_CUERPO} B, url ${MAX_URL}, consulta ${MAX_CONSULTA}`);

const agente = new http.Agent({ keepAlive: true, maxSockets: 256, keepAliveMsecs: 1000 });
const cuenta = { total: 0, e502: 0, porRegla: {} };

const iis = http.createServer((req, res) => {
  cuenta.total++;
  const crudo = req.url ?? "/";
  const [ruta, consulta = ""] = crudo.split("?");
  const pagina = (codigo, texto) => {
    res.writeHead(codigo, { "Content-Type": "text/html", Server: "Microsoft-IIS/10.0", "X-Powered-By": "ASP.NET" });
    res.end(`<html><body><h2>${codigo} - ${texto}</h2></body></html>`);
  };
  if (crudo === "/__iis-sim") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(cuenta));
  }
  if (ruta.length > MAX_URL || consulta.length > MAX_CONSULTA) return pagina(404, "Not Found (404.14/404.15 request filtering)");
  if (Number(req.headers["content-length"] ?? 0) > MAX_CUERPO) return pagina(413, "Request Entity Too Large (404.13)");
  // URL Rewrite compara la ruta SIN la diagonal inicial.
  const regla = reglas.find((r) => r.patron.test(ruta.replace(/^\//, "")));
  if (!regla) return pagina(404, "Not Found");
  cuenta.porRegla[regla.nombre] = (cuenta.porRegla[regla.nombre] ?? 0) + 1;
  const destino = new URL(regla.destino.replace("{UNENCODED_URL}", crudo));
  const cabeceras = { ...req.headers };
  cabeceras.host = destino.host;
  const previa = req.headers["x-forwarded-for"];
  const yo = `${(req.socket.remoteAddress ?? "").replace(/^::ffff:/, "")}:${req.socket.remotePort}`;
  cabeceras["x-forwarded-for"] = previa ? `${previa}, ${yo}` : yo;
  cabeceras["x-arr-log-id"] = randomUUID();
  cabeceras["x-original-url"] = crudo;
  delete cabeceras.connection;

  const ida = http.request(
    { host: destino.hostname, port: destino.port, path: destino.pathname + destino.search, method: req.method, headers: cabeceras, agent: agente, timeout: TIMEOUT_PROXY_MS },
    (vuelta) => {
      const h = { ...vuelta.headers, "x-powered-by": "ARR/3.0" };
      delete h.connection;
      delete h["keep-alive"];
      // responseBufferLimit: se junta hasta 256 KB (o el final) antes de soltar.
      let juntado = [];
      let n = 0;
      let suelto = false;
      const soltar = () => {
        if (suelto) return;
        suelto = true;
        res.writeHead(vuelta.statusCode ?? 502, h);
        for (const c of juntado) res.write(c);
        juntado = [];
      };
      vuelta.on("data", (c) => {
        if (suelto) return void res.write(c);
        juntado.push(c);
        n += c.length;
        if (n >= BUFER) soltar();
      });
      vuelta.on("end", () => {
        soltar();
        res.end();
      });
      vuelta.on("error", () => res.destroy());
    },
  );
  let clienteCerro = false;
  const falla = (que) => {
    // El navegador cerro antes (cambio de pantalla): no es un 502 del servidor.
    if (clienteCerro) return;
    cuenta.e502++;
    console.log(`[iis-sim] 502 ${req.method} ${ruta} (${que})`);
    if (!res.headersSent) pagina(502, `Web server received an invalid response while acting as a gateway or proxy server (502.3 ${que})`);
    else res.destroy();
  };
  ida.on("timeout", () => ida.destroy(new Error("timeout")));
  ida.on("error", (e) => falla(e.code ?? e.message));
  req.pipe(ida);
  res.on("close", () => {
    if (!res.writableEnded) {
      clienteCerro = true;
      ida.destroy();
    }
  });
});
iis.listen(Number(puertoIis), "127.0.0.1", () => console.log(`[iis-sim] IIS simulado en http://127.0.0.1:${puertoIis}`));
