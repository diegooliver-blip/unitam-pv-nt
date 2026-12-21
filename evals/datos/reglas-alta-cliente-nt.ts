import {
  altaDelClienteNuevo,
  claveDelPedido,
  telefonoDelAlta,
  validarRfcComoElNt,
  type AltaClienteNt,
} from "@/lib/erp/pedido-pv/alta-cliente";
import { darDeAltaAntesDelPedido, type AccesoAltaCliente } from "../../bridge/alta-cliente";
import {
  crearEnvioPedidoPv,
  llavePrecio,
  type AccesoPedidoPv,
  type JsonPedidoPv,
} from "../../bridge/pedido-pv";

/* EL CLIENTE NUEVO AL NT · spu_GuardaCliente antes de Usp_InsPedidoPv.
 * Reglas: src/lib/erp/pedido-pv/alta-cliente.ts y bridge/alta-cliente.ts.
 * Acceso SQL de mentira: ninguna prueba toca el ERP ni ejecuta el alta real. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const nuevo = {
  nombre: "Juana Pérez López",
  clave: "JUANAPEREZ",
  registrado: false,
  rfc: "XAXX010101000",
  regimenFiscal: "616 · Sin obligaciones fiscales",
  usoCfdi: "",
  correo: "",
  telefono: "+52 833 123 4567",
};

/* ── Puro: la clave y los parámetros ── */
comprobar(
  "registrado → su clave",
  claveDelPedido({ clave: "AARON MARIN", registrado: true }) === "AARON MARIN",
);
comprobar(
  "nuevo con clave válida → en mayúsculas",
  claveDelPedido({ clave: "juana-1", registrado: false }) === "JUANA-1",
);
comprobar(
  "nuevo con espacio → null",
  claveDelPedido({ clave: "JUANA P", registrado: false }) === null,
);
comprobar(
  "WhatsApp con lada 52 → 10 dígitos",
  telefonoDelAlta("+52 833 123 4567") === "8331234567",
);

const sinFactura = altaDelClienteNuevo(nuevo, "");
const d = sinFactura.datos;
comprobar(
  "sin factura: alta sin pendientes",
  !!d && sinFactura.pendientes.length === 0,
  JSON.stringify(sinFactura.pendientes),
);
comprobar(
  "sin factura: defaults del NT (616, S01, MEXICO, categoría 8, iva vacío)",
  d?.Regimen === 616 &&
    d.usocfdi === "S01" &&
    d.pais === "MEXICO" &&
    d.Categoria === 8 &&
    d.iva === "",
);
comprobar("sin factura y sin CP: cp vacío (lo pone el bridge)", d?.cp === "");
comprobar(
  "nombre en mayúsculas y sucursal PRUEBAS",
  d?.nombre === "JUANA PÉREZ LÓPEZ" && d.sucursal === "PRUEBAS",
);
comprobar(
  "registrado → no hay alta",
  altaDelClienteNuevo({ ...nuevo, registrado: true }, "").datos === null,
);

const conFactura = altaDelClienteNuevo(
  {
    ...nuevo,
    rfc: "PELJ800830FG2",
    regimenFiscal: "612 · Personas físicas",
    usoCfdi: "G01 · Adquisición de mercancías",
  },
  "89000",
);
comprobar(
  "con factura: régimen, uso y CP del cliente",
  conFactura.datos?.Regimen === 612 &&
    conFactura.datos.usocfdi === "G01" &&
    conFactura.datos.cp === "89000",
);
const facturaSinCp = altaDelClienteNuevo(
  { ...nuevo, rfc: "PELJ800830FG2", regimenFiscal: "612 · x", usoCfdi: "G01 · x" },
  "",
);
comprobar(
  "con factura sin CP → pendiente de captura",
  facturaSinCp.pendientes.some((p) => p.campo === "clienteNuevo.cp" && p.tipo === "captura"),
);
/* Teléfono o correo, uno de los dos (Diego, 2026-11-13). */
const soloCorreo = altaDelClienteNuevo(
  { ...nuevo, telefono: "", correo: "cliente@ejemplo.com" },
  "",
);
comprobar(
  "sin WhatsApp pero con correo: el alta sale con tel1 vacío",
  !soloCorreo.pendientes.some((p) => p.campo === "clienteNuevo.tel1") &&
    soloCorreo.datos?.tel1 === "",
);
const soloTel = altaDelClienteNuevo({ ...nuevo, correo: "" }, "");
comprobar(
  "con WhatsApp y sin correo: no falta contacto",
  !soloTel.pendientes.some((p) => p.campo === "clienteNuevo.tel1"),
);
const ninguno = altaDelClienteNuevo({ ...nuevo, telefono: "", correo: "" }, "");
comprobar(
  "sin WhatsApp ni correo: falta un contacto",
  ninguno.pendientes.some((p) => p.campo === "clienteNuevo.tel1" && /correo/.test(p.motivo)),
);
const sinTel = altaDelClienteNuevo({ ...nuevo, telefono: "833" }, "");
comprobar(
  "sin WhatsApp → pendiente",
  sinTel.datos === null && sinTel.pendientes.some((p) => p.campo === "clienteNuevo.tel1"),
);

/* spValidaRFC en puro */
comprobar("RFC genérico pasa", validarRfcComoElNt("XAXX010101000").ok);
comprobar("RFC con mes 13 no pasa", !validarRfcComoElNt("PELJ801330FG2").ok);
comprobar("homoclave que termina en letra ≠ A no pasa", !validarRfcComoElNt("PELJ800830FGZ").ok);
comprobar("persona moral válida pasa", validarRfcComoElNt("MAC170903GRA").ok);

/* ── Bridge: el alta antes del pedido, con un SQL de mentira ── */
let guardados: AltaClienteNt[] = [];
const claves = new Set<string>(["YAEXISTE"]);
const rfcs = new Map<string, { clave: string; suspendido: boolean }[]>([
  ["MAC170903GRA", [{ clave: "MAC170903GRA", suspendido: false }]],
  ["SUS800830FG2", [{ clave: "SUSP", suspendido: true }]],
]);
const accesoAlta: AccesoAltaCliente = {
  claveExiste: async (c) => claves.has(c),
  clientesConRfc: async (r) => rfcs.get(r) ?? [],
  cpDeSucursal: async () => "89000",
  guardar: async (p) => {
    guardados.push(p);
    claves.add(p.idcliente);
    return { error: 0, mensaje: "" };
  },
};
const hechas = new Map<string, string>();
const op = (real: boolean) => ({ acceso: accesoAlta, real, hechas });

const ens = await darDeAltaAntesDelPedido("llave-ensayo-01", d, "JUANAPEREZ", op(false));
comprobar("ensayo: pasa sin EXEC", ens.ok && ens.modo === "ensayo" && guardados.length === 0);
const otraClave = await darDeAltaAntesDelPedido("llave-x-000001", d, "OTRA", op(false));
comprobar("clave del alta ≠ cve_cte → 400", !otraClave.ok && otraClave.status === 400);
/* 2026-12-21 (comentario 14 de sucursal): la clave ocupada ya NO rechaza —el
 * 409 llegaba después de cobrar y firmar—; el bridge le busca sufijo libre y
 * NUNCA ejecuta el SP sobre la clave existente (la sobrescribiría). En ensayo,
 * para no gastar el EXEC de las pruebas de abajo. */
const ya = await darDeAltaAntesDelPedido(
  "llave-x-000002",
  { ...d, idcliente: "YAEXISTE", nombre: "OTRA PERSONA" },
  "YAEXISTE",
  op(false),
);
comprobar(
  "clave existente → se resuelve una libre (YAEXISTE-2), nunca la ocupada",
  ya.ok && ya.clave === "YAEXISTE-2" && guardados.length === 0,
);
const rfcRep = await darDeAltaAntesDelPedido(
  "llave-x-000003",
  { ...d, rfc: "MAC170903GRA" },
  "JUANAPEREZ",
  op(true),
);
comprobar(
  "RFC ya registrado → 409 con su clave",
  !rfcRep.ok && rfcRep.status === 409 && (rfcRep.detalles ?? []).includes("MAC170903GRA"),
);
const susp = await darDeAltaAntesDelPedido(
  "llave-x-000004",
  { ...d, rfc: "SUS800830FG2" },
  "JUANAPEREZ",
  op(true),
);
comprobar("RFC suspendido → 409 (error 99 del SP)", !susp.ok && /SUSPENDIDO/.test(susp.mensaje));

const real1 = await darDeAltaAntesDelPedido("llave-real-0001", d, "JUANAPEREZ", op(true));
comprobar(
  "real: un EXEC, con el CP de la sucursal",
  real1.ok && real1.modo === "real" && guardados.length === 1 && guardados[0]?.cp === "89000",
);
const real2 = await darDeAltaAntesDelPedido("llave-real-0001", d, "JUANAPEREZ", op(true));
comprobar(
  "reintento con la misma llave → la misma clave, sin otro EXEC",
  real2.ok && real2.modo === "repetido" && guardados.length === 1,
);

/* ── El envío completo ── */
const json = (): JsonPedidoPv => ({
  general: { cve_sucursal: "PRUEBAS", cve_cte: "NUEVO1", agente: "JBARRIOS", qgenera: "JBARRIOS" },
  logotipos: [],
  pedidoEnc: {
    mc: "N",
    plazo: "CONTADO",
    subtotal: 2012.04,
    iva: 321.9264,
    total: 2333.97,
    id_direccion: "BO",
    cve_lp: "MENUDEO",
    cve_iva: "16",
    monto_apartado: 1000,
    fechaent: "20261030",
    cve_entrega: "01",
  },
  PedidoPartidas: [
    {
      clave: "CACSML0A2238C",
      talla: "34",
      cantidad: 6,
      preciou: 335.34,
      iva: 321.9264,
      total: 2012.04,
      cve_lp: "MENUDEO",
      cant_tienda: 0,
      cant_almpt: 6,
      num_part: "001",
    },
  ],
  Pedlogos: [],
});
let pedidos = 0;
const accesoPv: AccesoPedidoPv = {
  precios: async () => new Map([[llavePrecio("CACSML0A2238C34", "MENUDEO"), 335.34]]),
  ejecutar: async () => {
    pedidos++;
    return { serie: "PB", folio: 1, mapa: new Map() };
  },
};
const alta = { ...d!, idcliente: "NUEVO1" };
const img = () => ({ url: "http://no-se-usa", simular: true });

const enEnsayo = crearEnvioPedidoPv({
  acceso: accesoPv,
  imagen: img,
  registro: null,
  alta: { acceso: accesoAlta, real: false },
});
const r1 = await enEnsayo.manejar({ idempotencia: "envio-0001", json: json(), clienteNuevo: alta });
comprobar(
  "alta en ensayo + pedido real → 409 y el pedido NO se ejecuta",
  r1.status === 409 && !r1.cuerpo.ok && r1.cuerpo.error.tipo === "cliente" && pedidos === 0,
  JSON.stringify(r1.cuerpo),
);

guardados = [];
const real = crearEnvioPedidoPv({
  acceso: accesoPv,
  imagen: img,
  registro: null,
  alta: { acceso: accesoAlta, real: true },
});
const [x, y] = await Promise.all([
  real.manejar({ idempotencia: "envio-0002", json: json(), clienteNuevo: alta }),
  real.manejar({ idempotencia: "envio-0002", json: json(), clienteNuevo: alta }),
]);
comprobar(
  "alta real + pedido: una sola alta y un solo pedido, con la clave en la respuesta",
  x.cuerpo.ok &&
    y.cuerpo.ok &&
    guardados.length === 1 &&
    pedidos === 1 &&
    x.cuerpo.cliente?.clave === "NUEVO1",
  JSON.stringify(x.cuerpo),
);
const sinAlta = crearEnvioPedidoPv({ acceso: accesoPv, imagen: img, registro: null });
const r3 = await sinAlta.manejar({
  idempotencia: "envio-0003",
  json: { ...json(), general: { ...json().general, cve_cte: "CLIENTE1" } },
});
comprobar(
  "cliente registrado: sin clienteNuevo, el pedido sale como siempre",
  r3.cuerpo.ok && pedidos === 2,
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
if (fallas) process.exit(1);
