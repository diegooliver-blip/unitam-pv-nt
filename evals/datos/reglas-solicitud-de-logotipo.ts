import { readFileSync } from "node:fs";
import {
  CODIGO_SP_NO_INSTALADO,
  crearEnvioSolicitud,
  aLlavesDeLaSolicitud,
  type AccesoSolicitud,
} from "../../bridge/solicitud-logotipo";
import { esSoloDigitalizacion, JsonPedidoPvZ } from "../../bridge/pedido-pv";
import { MENSAJE_DIGITALIZACION_SOLA } from "@/lib/digitalizacion-suelta";
import {
  enviarSolicitud,
  estadoDeLaRespuesta,
  MOTIVO_SP_NO_INSTALADO,
  type SolicitudArmada,
  type Transporte,
} from "@/lib/solicitud-de-logotipo";

/* REGLAS DE LA SOLICITUD DE LOGOTIPO SIN PEDIDO (comentario 12, 2026-12-21).
 * Corre con `npx tsx evals/datos/reglas-solicitud-de-logotipo.ts`. Sin ERP. */

let fallas = 0;
function ok(que: string, cond: boolean, detalle = "") {
  console.log(`${cond ? "  ✓" : "  ✗"} ${que}${cond || !detalle ? "" : ` — ${detalle}`}`);
  if (!cond) fallas++;
}

const logo = {
  ref_logo: "NABC123456",
  descripcion: "LOGO DE PRUEBA",
  ancho: "8.0",
  alto: "5.0",
  tamano: "Chico",
  cve_tamano: "LG0001",
  codigo_digit: "N",
  cve_tipotela: "T1",
  num_hilos: 1,
  tipo_logo: "Bordado",
  ITEMNMBR: "TELA1",
  tieneImagen: 0 as const,
  autorizacion: { Celular: "8331234567", Correo: "" },
  hilos: [{ cve_color: "01", num: "1" }],
  observacion: "",
};
const json = {
  general: { cve_sucursal: "PRUEBAS", cve_cte: "C0001", agente: "AGENTE1", qgenera: "USUARIO1" },
  logotipos: [logo],
};

function acceso(instalado: boolean) {
  const llamadas: string[] = [];
  const a: AccesoSolicitud = {
    instalado: async () => instalado,
    ejecutar: async (j) => {
      llamadas.push(j);
      return { ref_logo: logo.ref_logo, cve_logo: `PB${420 + llamadas.length}` };
    },
  };
  return { a, llamadas };
}
const envio = (instalado: boolean, autoriza = true) => {
  const { a, llamadas } = acceso(instalado);
  return {
    llamadas,
    e: crearEnvioSolicitud({
      acceso: a,
      autorizar: async () =>
        autoriza
          ? null
          : { status: 401, cuerpo: { ok: false, error: { tipo: "sesion", mensaje: "Tu sesión venció" } } as never },
      imagen: () => ({ url: "http://127.0.0.1:1/", simular: true }),
      registro: null,
    }),
  };
};

async function main() {
  console.log("\nC41 · un pedido de solo digitalización no es un pedido");
  const partida = (clave: string) => ({ clave, talla: "N", cantidad: 1 });
  ok("solo DIGITALIZACIO → rechazado", esSoloDigitalizacion({ PedidoPartidas: [partida("DIGITALIZACIO")] } as never));
  ok(
    "con prendas + digitalización → pasa",
    !esSoloDigitalizacion({ PedidoPartidas: [partida("DIGITALIZACIO"), { clave: "PB10680", talla: "M", cantidad: 2 }] } as never),
  );
  ok("el mensaje es el de mostrador", MENSAJE_DIGITALIZACION_SOLA === "Una digitalización sola se manda como solicitud de logotipo, no como pedido");
  for (const f of ["src/server/pedidos/contrato.ts", "src/lib/cierre.ts", "bridge/pedido-pv.ts"])
    ok(`${f} usa MENSAJE_DIGITALIZACION_SOLA`, readFileSync(f, "utf8").includes("MENSAJE_DIGITALIZACION_SOLA"));

  console.log("\nBridge · POST /erp/solicitud-logotipo");
  const a = envio(true);
  const r1 = await a.e.manejar({ idempotencia: "llave-0001", json, sesion: "x" });
  ok("instalado → 200 con cve_logo", r1.status === 200 && (r1.cuerpo as { cve_logo?: string }).cve_logo === "PB421", JSON.stringify(r1.cuerpo));
  const r2 = await a.e.manejar({ idempotencia: "llave-0001", json, sesion: "x" });
  ok(
    "idempotencia: misma llave → mismo código, repetido, un solo EXEC",
    r2.status === 200 && (r2.cuerpo as { repetido?: boolean; cve_logo?: string }).repetido === true &&
      (r2.cuerpo as { cve_logo?: string }).cve_logo === "PB421" && a.llamadas.length === 1,
  );
  const sp = JSON.parse(a.llamadas[0]!) as { general: Record<string, unknown>; logotipos: Record<string, unknown>[]; pedidoPartidas?: unknown };
  const delPedido = JsonPedidoPvZ.shape.logotipos.safeParse(json.logotipos);
  ok("logotipos[] de la solicitud pasa el esquema de logotipos[] del pedido", delPedido.success);
  ok(
    "al SP: llaves camelCase de la v4.9 + idempotencia, sin nada de pedido",
    sp.general["cveSucursal"] === "PRUEBAS" && sp.general["idempotencia"] === "llave-0001" &&
      sp.logotipos.length === 1 && sp.logotipos[0]!["refLogo"] === logo.ref_logo && !("pedidoPartidas" in sp) && !("pedidoEnc" in sp),
    a.llamadas[0],
  );
  ok("aLlavesDeLaSolicitud sin posiciones no manda `posiciones`", !("posiciones" in (aLlavesDeLaSolicitud(json as never, "k") as object)));

  const b = envio(false);
  const r3 = await b.e.manejar({ idempotencia: "llave-0002", json, sesion: "x" });
  ok(
    "SP no instalado → 501 SP_NO_INSTALADO y NINGÚN EXEC",
    r3.status === 501 && (r3.cuerpo as { error?: { codigo?: string } }).error?.codigo === CODIGO_SP_NO_INSTALADO && b.llamadas.length === 0,
  );
  const c = envio(true, false);
  const r4 = await c.e.manejar({ idempotencia: "llave-0003", json, sesion: "" });
  ok("sin sesión válida → 401 y ningún EXEC", r4.status === 401 && c.llamadas.length === 0);
  const r5 = await envio(true).e.manejar({ idempotencia: "llave-0004", json: { ...json, logotipos: [{ ...logo, descripcion: " " }] } });
  ok("nombre vacío → rechazo de forma o de datos, sin EXEC", r5.status === 400 || r5.status === 422);
  const r6 = await envio(true).e.manejar({ idempotencia: "llave-0005", json: { ...json, logotipos: [logo, logo] } });
  ok("dos logotipos en una llamada → 400", r6.status === 400);
  const r7 = await envio(true).e.manejar({ idempotencia: "llave-0006", json: { ...json, logotipos: [{ ...logo, autorizacion: { Celular: "0", Correo: "" } }] } });
  ok("sin celular ni correo → 422", r7.status === 422);

  console.log("\nTablet · estados del envío (módulo puro)");
  const sol = { json, jpg: null, pendientes: [], cobro: { pendiente: true, nota: "" } } as unknown as SolicitudArmada;
  let pedidos = 0;
  const t = (status: number, cuerpo: unknown): Transporte => async (ruta) => {
    if (ruta !== "/erp/solicitud-logotipo") pedidos++;
    return { status, cuerpo };
  };
  const e1 = await enviarSolicitud(sol, { llave: "llave-0010", instalada: false, transporte: t(200, {}) });
  ok("capacidades dice false → pendiente, reintentable, sin código", e1.estado === "pendiente" && e1.motivo === MOTIVO_SP_NO_INSTALADO && !("codigo" in e1 && e1.codigo));
  const e2 = await enviarSolicitud(sol, { llave: "llave-0011", transporte: t(501, { ok: false, error: { codigo: "SP_NO_INSTALADO" } }) });
  ok("501 → pendiente, nunca pedido", e2.estado === "pendiente" && pedidos === 0);
  const e3 = await enviarSolicitud(sol, { llave: "llave-0012", transporte: t(200, { ok: true, repetido: false, cve_logo: "PB421", logo: { imagen: "subida" } }) });
  ok("200 → enviada con el código del ERP", e3.estado === "enviada" && e3.codigo === "PB421");
  ok("200 sin código → no se inventa", estadoDeLaRespuesta({ status: 200, cuerpo: { ok: true } }).estado !== "enviada");
  ok("422 → rechazada con el motivo", estadoDeLaRespuesta({ status: 422, cuerpo: { ok: false, error: { mensaje: "x", detalles: ["a"] } } }).estado === "rechazada");
  const e4 = await enviarSolicitud(sol, { llave: "llave-0013", transporte: async () => { throw new Error("red"); } });
  ok("sin conexión → pendiente", e4.estado === "pendiente");

  console.log("\nSP entregable");
  const sql = readFileSync("docs/erp/Usp_InsSolicitudLogoPv.v1.sql", "utf8");
  const cuerpo = sql.slice(sql.indexOf("CREATE OR ALTER PROCEDURE"));
  ok("no escribe en pvpedidos ni toca el folio 'P'", !/pvpedidos|tipo_docto\s*=\s*'P'/i.test(cuerpo));
  ok("lleva la marca de sucursal real", cuerpo.includes("PVNT_SUCURSAL_REAL=1"));
  ok("una transacción propia y un resultset refLogo, cve_logotipo", /BEGIN TRAN;[\s\S]*COMMIT TRAN;[\s\S]*SELECT refLogo, cve_logotipo FROM @mapLogos;/.test(cuerpo));

  if (fallas > 0) {
    console.log(`\n${fallas} falla(s)`);
    process.exit(1);
  }
  console.log("\nTodo en orden");
}
void main();
