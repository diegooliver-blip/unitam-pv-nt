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
  armarSolicitud,
  enviarSolicitud,
  estadoDeLaRespuesta,
  faltasDeSolicitud,
  MOTIVO_SP_NO_INSTALADO,
  type SolicitudArmada,
  type Transporte,
} from "@/lib/solicitud-sin-pedido";

import {
  enviarLote,
  entradaDeRenglon,
  faltasDelCliente,
  faltasDelRenglon,
  MAXIMO_DE_RENGLONES,
  nombreAcotado,
  planDelLote,
  renglonNuevo,
  repartirImagenes,
  resumenDelLote,
  solicitudInstalada,
  textoDeEnviar,
  type ComunesDelLote,
  type RenglonDeVentana,
} from "@/lib/lote-de-solicitudes";

/* REGLAS DE LA SOLICITUD DE LOGOTIPO SIN PEDIDO (comentario 12, 2026-12-21).
 * Corre con `npx tsx evals/datos/reglas-solicitud-sin-pedido.ts`. Sin ERP. */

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

  console.log("\nVentana · el lote de solicitudes (comentarios 12 y 7)");
  const comunes: ComunesDelLote = {
    cliente: { clave: "C0001", nombre: "CLIENTE UNO", esMostrador: false },
    celular: "8331234567", correo: "", sucursal: "PRUEBAS", agente: "AGENTE1", usuario: "USUARIO1",
  };
  /* Un renglón «completo» para el lote: las faltas de bordado/imagen dependen del
   * estudio; aquí se mide el LOTE, así que se parte de lo que el módulo acepte. */
  const completo = (nombre: string): RenglonDeVentana => ({
    ...renglonNuevo("Bordado", "data:image/png;base64,AAAA"),
    nombre,
    jpg: { mime: "image/jpeg", base64: "AAAA", anchoPx: 350, altoPx: 200, origen: { anchoPx: 700, altoPx: 400 } } as never,
  });
  const cinco = ["UNO", "DOS", "TRES", "CUATRO", "CINCO"].map(completo);
  ok("5 renglones → 5 llaves distintas", new Set(cinco.map((r) => r.llave)).size === 5);
  const faltasBase = faltasDelRenglon(cinco[0]!, comunes).map((f) => f.que);
  /* Sin estudio faltan medida/hilos/tela: el renglón lo dice y no se manda. */
  ok("renglón sin ajustar dice qué le falta (texto de faltasDeSolicitud)", faltasBase.length > 0 && faltasBase.every((q) => q.length > 5), faltasBase.join(" | "));
  ok("armarSolicitud del renglón: nombre → descripcion, sin importe, nota de cobro pendiente", (() => {
    const a = armarSolicitud(entradaDeRenglon(cinco[0]!, comunes));
    return a.json.logotipos[0].descripcion === "UNO" && a.cobro.pendiente === true && !/\$|\d+\.\d{2}/.test(a.cobro.nota) &&
      a.json.general.cve_cte === "C0001" && a.json.logotipos[0].autorizacion.Celular === "8331234567";
  })());
  ok("nombre vacío → faltasDeSolicitud lo dice en el paso «nombre»", faltasDeSolicitud(entradaDeRenglon({ ...cinco[0]!, nombre: "  " }, comunes)).some((f) => f.paso === "nombre"));
  ok("nombre de 61 → falta", faltasDeSolicitud(entradaDeRenglon({ ...cinco[0]!, nombre: "X".repeat(61) }, comunes)).some((f) => f.paso === "nombre"));
  ok("nombreAcotado corta a 60", nombreAcotado("X".repeat(80)).length === 60);
  ok("sin imagen → falta la imagen", faltasDelRenglon({ ...cinco[0]!, imagen: null, jpg: null }, comunes).some((f) => f.paso === "imagen"));
  const mostrador = { ...comunes, cliente: { clave: "MOSTRADOR", nombre: "", esMostrador: true } };
  ok("cliente de mostrador → pide datos y no se manda ninguno", faltasDelCliente(mostrador).length > 0 && planDelLote(cinco, mostrador).seMandan.length === 0);
  ok("sin celular ni correo → pide el contacto", faltasDelCliente({ ...comunes, celular: "833" }).length === 1 && faltasDelCliente({ ...comunes, celular: "", correo: "a@b.mx" }).length === 0);
  ok("lo del cliente no se repite en cada renglón", faltasDelRenglon(cinco[0]!, mostrador).every((f) => f.paso !== "cliente"));

  /* El envío se mide sobre `enviarLote` con las faltas de nombre e imagen: las
   * del estudio (medida, hilos, tela) tienen sus propias reglas. */
  const soloLote = (r: RenglonDeVentana) => faltasDelRenglon(r, comunes).filter((f) => f.paso === "nombre" || f.paso === "imagen");
  const mandar = (rs: RenglonDeVentana[], tr: Transporte, instalada?: boolean, solo?: string) =>
    enviarLote(rs, comunes, { transporte: tr, instalada, soloLlave: solo, faltasDe: soloLote });
  const vistas: string[] = [];
  let n = 0;
  const bueno: Transporte = async (_r, cuerpo) => {
    vistas.push(cuerpo.idempotencia);
    return { status: 200, cuerpo: { ok: true, cve_logo: `PB${500 + ++n}`, logo: { imagen: "subida" } } };
  };
  const r5x = await mandar(cinco, bueno);
  ok("5 en una ventana → 5 llamadas, 5 llaves, 5 códigos distintos", vistas.length === 5 && new Set(vistas).size === 5 && new Set(resumenDelLote(r5x).enviadas.map((e) => e.codigo)).size === 5);
  ok("cada llamada lleva la llave de SU renglón", cinco.every((r) => vistas.includes(r.llave)));

  const llaveMala = cinco[2]!.llave;
  const llamadasMala: string[] = [];
  let falla = true;
  const unoFalla: Transporte = async (_r, cuerpo) => {
    if (cuerpo.idempotencia === llaveMala) {
      llamadasMala.push(cuerpo.idempotencia);
      if (falla) throw new Error("red");
    }
    return { status: 200, cuerpo: { ok: true, cve_logo: `PB6${cuerpo.idempotencia.slice(0, 4)}`, logo: {} } };
  };
  const conFalla = await mandar(cinco, unoFalla);
  ok("uno falla → 4 entran y el fallido queda pendiente y reintentable", resumenDelLote(conFalla).enviadas.length === 4 && conFalla[2]!.envio.estado === "pendiente");
  falla = false;
  const reintento = await mandar(conFalla, unoFalla, undefined, llaveMala);
  ok("el reintento usa la MISMA llave y entra; los otros 4 no se vuelven a mandar", llamadasMala.length === 2 && llamadasMala[0] === llamadasMala[1] && reintento[2]!.envio.estado === "enviada" && resumenDelLote(reintento).enviadas.length === 5);

  const conVacio = cinco.map((r, i) => (i === 1 ? { ...r, nombre: "" } : r));
  const vistas2: string[] = [];
  const cuenta: Transporte = async (_r, cuerpo) => { vistas2.push(cuerpo.idempotencia); return { status: 200, cuerpo: { ok: true, cve_logo: "PB700" + vistas2.length, logo: {} } }; };
  const rv = await mandar(conVacio, cuenta);
  ok("nombre vacío → ese no se manda, sigue en borrador y dice por qué; los demás sí", !vistas2.includes(conVacio[1]!.llave) && rv[1]!.envio.estado === "borrador" && vistas2.length === 4 &&
    planDelLote(conVacio, comunes, soloLote).seQuedan.some((q) => q.llave === conVacio[1]!.llave && q.faltas.some((f) => f.paso === "nombre")));

  let tocado = 0;
  const noDebe: Transporte = async () => { tocado++; return { status: 200, cuerpo: { ok: true, cve_logo: "NO" } }; };
  const sinSp = await mandar(cinco, noDebe, false);
  ok("SP no instalado (capacidades) → todos «pendiente», sin llamadas, sin código", tocado === 0 && sinSp.every((r) => r.envio.estado === "pendiente" && r.envio.motivo === MOTIVO_SP_NO_INSTALADO) && !resumenDelLote(sinSp).hayCodigos);
  let llamadas501 = 0;
  const t501: Transporte = async (ruta) => { llamadas501++; if (ruta !== "/erp/solicitud-logotipo") pedidos++; return { status: 501, cuerpo: { ok: false, error: { codigo: "SP_NO_INSTALADO" } } }; };
  const r501 = await mandar(cinco, t501);
  ok("501 SP_NO_INSTALADO → todos pendientes, ninguno como pedido, y se deja de insistir", r501.every((r) => r.envio.estado === "pendiente") && pedidos === 0 && llamadas501 <= 2);

  /* Un renglón ya ajustado (medida, hilo, tela de muestra): pasa las faltas REALES. */
  const ajustado = (nombre: string): RenglonDeVentana => ({
    ...completo(nombre),
    eleccion: {
      modo: "imagen", logo: "ARTE", logoNombre: "data:image/png;base64,AAAA", arteDelCliente: true, tamano: "chico", tipo: "Bordado", texto: "", generado: false,
      arte: { aro: 5.5, anchoCm: 4, altoCm: 3, vertices: [], segmentos: [], claveTamano: "", confianza: 0.9, anchoPx: 800, altoPx: 640, telaMuestra: { cve_tipotela: "TEALG100I300AMB", art: "OVIMLRCA2730C" } },
      mapaHilos: { confirmado: true, catalogoDemo: false, areas: [{ id: "area-1", color: { r: 0, g: 0, b: 0 }, poblacion: 1, hiloClave: "1900", hiloNombre: "NEGRO", hiloRgb: "#000000", origen: "sugerido", confianza: null, deltaE: null }] },
    } as never,
  });
  const mixto = [ajustado("LISTO UNO"), completo("SIN AJUSTAR"), ajustado("LISTO DOS")];
  ok("renglón ajustado → sin faltas (reglas reales, sin atajo)", faltasDelRenglon(mixto[0]!, comunes).length === 0, JSON.stringify(faltasDelRenglon(mixto[0]!, comunes)));
  const idas: string[] = [];
  const rm = await enviarLote(mixto, comunes, { transporte: async (_r, cu) => { idas.push(cu.idempotencia); return { status: 200, cuerpo: { ok: true, cve_logo: "PB80" + idas.length, logo: {} } }; } });
  ok("lote mixto con las reglas reales: los 2 ajustados entran, el que no se ajustó se queda", idas.length === 2 && !idas.includes(mixto[1]!.llave) && rm[1]!.envio.estado === "borrador" && resumenDelLote(rm).enviadas.length === 2);
  const dichas = faltasDelRenglon(mixto[1]!, comunes).map((f) => f.que);
  ok("lo que falta del bordado se dice en palabras de mostrador (sin tablas ni archivos del ERP)", dichas.length >= 3 && dichas.every((q) => !/pvu|Spu_|\.cs:|Cve_|Elección humana/.test(q)), dichas.join(" | "));

  const rep = repartirImagenes([renglonNuevo("Bordado"), { ...renglonNuevo("Bordado", "x"), nombre: "YA" }], ["a", "b", "c"], "Bordado");
  ok("varias imágenes: llenan el renglón vacío y crean los que faltan", rep.renglones.length === 4 && rep.renglones[0]!.imagen === "a" && rep.renglones[1]!.imagen === "x" && rep.renglones[3]!.imagen === "c" && rep.sobran === 0);
  ok("el reparto respeta el tope de la ventana", repartirImagenes([], Array.from({ length: 20 }, (_, i) => String(i)), "Bordado").sobran === 20 - MAXIMO_DE_RENGLONES);
  ok("el botón dice cuántas", textoDeEnviar(1) === "Enviar solicitud" && textoDeEnviar(5) === "Enviar 5 solicitudes");
  ok("capacidades: sólo un booleano cuenta", solicitudInstalada({ solicitudDeLogotipo: false }) === false && solicitudInstalada({ envioReal: true }) === undefined && solicitudInstalada(null) === undefined);
  const ventana = readFileSync("src/components/solicitudes/VentanaDeSolicitudes.tsx", "utf8");
  ok("la ventana manda por enviarLote y no agrega nada al pedido", ventana.includes("enviarLote(") && !ventana.includes("agregarDigitalizacion"));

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
