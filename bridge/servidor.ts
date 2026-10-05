import { createServer, type Server } from "node:http";
import { pathToFileURL } from "node:url";
import { cargarEnvLocal, leerConfig, sanearMensaje, type ConfigBridge } from "./config";
import { crearServicio, type Salida, type Servicio } from "./servicio";
import { EjecutorSimulado } from "./simulado";
import { EjecutorSql } from "./sql";

/* EL BRIDGE DEL ERP (v41 · 7-A) · servicio HTTP de SOLO LECTURA.
 *
 *   npx tsx bridge/servidor.ts            (puerto ERP_BRIDGE_PUERTO, default 8787)
 *   ERP_BRIDGE_SIMULADO=1 npx tsx bridge/servidor.ts   (sin VPN, fixtures)
 *
 * Solo GET. Rutas: /erp/health, /erp/clientes?q=, /erp/cliente/:clave, /erp/sucursales,
 * /erp/productos, /erp/familias, /erp/articulo/:sku, /erp/reglas/mangas?sku=, /erp/tipos-prenda,
 * /erp/tipo-prenda/:sku, /erp/vistas?clase=&idTipoPrenda=…, /erp/posiciones?vista=….
 * CORS solo para los orígenes de ERP_BRIDGE_ORIGENES (coma separada).
 * Ver bridge/README.md.
 */

export function crearServidor(
  servicio: Servicio,
  cfg: Pick<ConfigBridge, "origenes" | "sql">,
): Server {
  return createServer(async (req, res) => {
    const origen = req.headers.origin;
    if (origen && cfg.origenes.includes(origen)) {
      res.setHeader("Access-Control-Allow-Origin", origen);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Expose-Headers", "X-Erp-Aviso");
      /* Chrome (Private Network Access): una página pública (https://…vercel.app)
       * que pide a 127.0.0.1 manda antes un preflight con este encabezado; sin
       * la respuesta, el navegador bloquea la llamada. Sólo a orígenes permitidos. */
      if (req.headers["access-control-request-private-network"] === "true")
        res.setHeader("Access-Control-Allow-Private-Network", "true");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
    const enviar = (s: Salida) => {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      // Los encabezados HTTP son latin-1: el aviso viaja codificado.
      if (s.aviso) res.setHeader("X-Erp-Aviso", encodeURIComponent(s.aviso));
      res.writeHead(s.status).end(JSON.stringify(s.cuerpo));
    };
    /* Única excepción al «solo GET»: la contraseña no viaja en la URL (queda
     * en logs e historial). No escribe en el ERP: sólo lee y compara. */
    if (req.method === "POST" && (req.url ?? "").replace(/\/+$/, "") === "/erp/autorizar-flete") {
      let cuerpo = "";
      req.on("data", (c: Buffer) => {
        if (cuerpo.length < 512) cuerpo += c.toString("utf8");
      });
      req.on("end", () => {
        let d: { sucursal?: unknown; contrasena?: unknown } = {};
        try {
          d = JSON.parse(cuerpo || "{}");
        } catch {
          /* cuerpo inválido → 400 abajo */
        }
        servicio
          .autorizarFlete(String(d.sucursal ?? ""), String(d.contrasena ?? ""))
          .then(enviar, () =>
            enviar({ status: 500, cuerpo: { error: "Error interno del bridge" }, aviso: null }),
          );
        console.log("[bridge] POST /erp/autorizar-flete");
      });
      return;
    }
    if (req.method !== "GET") {
      enviar({
        status: 405,
        cuerpo: { error: "El bridge es de solo lectura: solo GET" },
        aviso: null,
      });
      return;
    }

    const inicio = Date.now();
    const url = new URL(req.url ?? "/", "http://bridge");
    const ruta = url.pathname.replace(/\/+$/, "");
    let salida: Salida;
    try {
      if (ruta === "/erp/health") salida = await servicio.salud();
      else if (ruta === "/erp/clientes")
        salida = await servicio.clientes(
          url.searchParams.get("q") ?? "",
          url.searchParams.get("clave") ?? undefined,
        );
      else if (ruta.startsWith("/erp/cliente/"))
        salida = await servicio.cliente(decodeURIComponent(ruta.slice("/erp/cliente/".length)));
      else if (ruta === "/erp/sucursales") salida = await servicio.sucursales();
      else if (ruta === "/erp/productos") salida = await servicio.productos();
      else if (ruta.startsWith("/erp/articulo/"))
        salida = await servicio.articulo(
          decodeURIComponent(ruta.slice("/erp/articulo/".length)),
          url.searchParams.get("fresco") === "1",
        );
      else if (ruta === "/erp/familias") salida = await servicio.familias();
      else if (ruta === "/erp/tipos-prenda") salida = await servicio.tiposPrenda();
      else if (ruta.startsWith("/erp/tipo-prenda/"))
        salida = await servicio.tipoPrenda(
          decodeURIComponent(ruta.slice("/erp/tipo-prenda/".length)),
        );
      else if (ruta === "/erp/vistas")
        salida = await servicio.vistas(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/posiciones")
        salida = await servicio.posiciones(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/posiciones-agregadas")
        salida = await servicio.posicionesAgregadas(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/tamano-logo")
        salida = await servicio.tamanoLogo(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/cliente-logotipos")
        salida = await servicio.logotiposDelCliente(Object.fromEntries(url.searchParams));
      else if (ruta === "/erp/reglas/mangas")
        salida = await servicio.reglasMangas(url.searchParams.get("sku") ?? "");
      else salida = { status: 404, cuerpo: { error: `Ruta desconocida: ${ruta}` }, aviso: null };
    } catch (e) {
      const msg = sanearMensaje(e instanceof Error ? e.message : String(e), cfg.sql);
      console.error(`[bridge] ${ruta}: ${msg}`);
      salida = { status: 500, cuerpo: { error: "Error interno del bridge" }, aviso: null };
    }
    // Log sin parámetros de búsqueda (pueden ser nombres de personas).
    console.log(
      `[bridge] GET ${ruta.startsWith("/erp/articulo/") ? "/erp/articulo/:sku" : ruta.startsWith("/erp/tipo-prenda/") ? "/erp/tipo-prenda/:sku" : ruta} ${salida.status} ${Date.now() - inicio} ms`,
    );
    enviar(salida);
  });
}

async function main() {
  cargarEnvLocal();
  const cfg = leerConfig();
  if (!cfg.simulado && !cfg.sql) {
    console.error(
      `[bridge] faltan variables en .env.local: ${cfg.faltan.join(", ")}. ` +
        "Para probar sin ERP: ERP_BRIDGE_SIMULADO=1.",
    );
    process.exit(1);
  }
  const ejecutor = cfg.simulado || !cfg.sql ? new EjecutorSimulado() : new EjecutorSql(cfg.sql);
  const servicio = crearServicio({
    ejecutor,
    simulado: cfg.simulado,
    dirSnapshot: cfg.dirSnapshot,
  });
  crearServidor(servicio, cfg).listen(cfg.puerto, cfg.host, () => {
    console.log(
      `[bridge] escuchando en http://${cfg.host}:${cfg.puerto} · ${cfg.simulado ? "MODO SIMULADO (datos de ejemplo)" : "ERP en vivo, solo lectura"}`,
    );
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
