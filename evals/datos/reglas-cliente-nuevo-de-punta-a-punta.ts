import {
  calcularTotales,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { bloqueosParaLevantar } from "@/lib/cierre";
import { faltaDelClienteNuevo } from "@/lib/cliente-nuevo-al-final";
import { envioPedidoPvDelPlan } from "@/lib/erp/plan-json";
import { sucursalDelEnvio } from "@/lib/erp/identidad";
import { solicitudSinFirma } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { calcularPedido } from "@/server/pedidos/calcular";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { juzgarListasAlLevantar } from "@/server/pedidos/listas-al-levantar";
import { esDeLaBase, type AccesoAltaCliente } from "../../bridge/alta-cliente";
import { claveDelEncabezado } from "@/lib/clave-cliente";
import {
  crearEnvioPedidoPv,
  llavePrecio,
  type AccesoPedidoPv,
  type JsonPedidoPv,
} from "../../bridge/pedido-pv";

/* CLIENTE NUEVO DE PUNTA A PUNTA (comentario 12 de Diego, 2026-12-28: «NO
 * DEJA LEVANTAR PEDIDOS POR EL CAMINO DE CLIENTE NUEVO… diseña una solución
 * definitiva»).
 *
 * Cada eslabón ya tenía su regla suelta y todas pasaban, y aun así el camino
 * no levantaba: nadie recorría la cadena completa con el código REAL de cada
 * lado. Esta regla lo hace, para un cliente de mostrador (sin RFC, sólo nombre
 * y WhatsApp) y para uno con RFC y factura:
 *
 *   tablet  · candado del cierre (`faltaDelClienteNuevo`) y el JSON del plan
 *             (`envioPedidoPvDelPlan`: `listoParaEnviar`, `clienteNuevo`);
 *   servidor· el contrato (Zod), el recálculo (`calcularPedido`) y el juicio
 *             de listas (`juzgarListasAlLevantar`) con la respuesta que da el
 *             ERP a una clave que no existe;
 *   bridge  · la revisión previa SIN escritura (con `clienteNuevo`, como la
 *             manda `RevisionDelErp.tsx`) y el envío con el alta REAL contra un
 *             SQL de mentira: alta → pedido colgado de la clave que quedó.
 * Más los tropiezos de la vida real: clave base ocupada (sufijo), reintento
 * después de un pedido rechazado (no se da de alta dos veces ni choca con «RFC
 * ya registrado») y un bridge reiniciado entre los dos intentos. */

let fallas = 0;
function ok(que: string, cond: boolean, detalle = "") {
  console.log(`${cond ? "  ok   " : " FALLA "} ${que}${!cond && detalle ? ` — ${detalle}` : ""}`);
  if (!cond) fallas++;
}

const MODELO = "CACSML0A2238C";
const SUC = sucursalDelEnvio();
const opciones: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const entrega: Entrega = {
  tipo: "TIENDA",
  calle: "",
  numExt: "",
  numInt: "",
  colonia: "",
  codigoPostal: "",
  municipio: "",
  estado: "",
  atencionA: "",
  telefono: "",
  paqueteria: "TIENDA",
  fechaEntrega: "2026-12-30",
  fechaAceptada: true,
};

const prenda = (): Partida =>
  ({
    id: "par1",
    grupo: "par1",
    modelo: MODELO,
    descripcion: "CAMISA DE PRUEBA",
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    renglones: [
      {
        sku: `${MODELO}-34`,
        talla: "34",
        cantidad: 3,
        precio: precioOficialDe(MODELO, "34", "MENUDEO"),
        manga: "Original",
        recorte: false,
        elecciones: {},
      },
    ],
  }) as unknown as Partida;

/** El encabezado que deja «¿A nombre de quién?» para un cliente nuevo. */
const encabezadoNuevo = (extra: Partial<Record<string, unknown>> = {}) =>
  ({
    cliente: "Juana Pérez López",
    clienteClave: "",
    rfc: "",
    correo: "",
    telefono: "833 123 4567",
    ordenCompra: "",
    agente: "JBARRIOS",
    sucursal: SUC,
    lista: "MENUDEO",
    condicionPago: "CONTADO",
    tipoDocumento: "BO",
    montoApartado: 0,
    registrado: false,
    factura: false,
    regimenFiscal: "",
    usoCfdi: "",
    tipoPersona: "mostrador",
    ...extra,
  }) as unknown as Encabezado;

/* ── El SQL de mentira del bridge ─────────────────────────────────────────── */
type Mundo = {
  claves: Set<string>;
  rfcs: Map<string, string>;
  altas: string[];
  pedidos: JsonPedidoPv[];
};
const mundo = (): Mundo => ({
  claves: new Set(["JUANAPEREZLOPEZ"]), // la base ya es de OTRA persona
  rfcs: new Map(),
  altas: [],
  pedidos: [],
});
const accesoAlta = (m: Mundo): AccesoAltaCliente => ({
  claveExiste: async (c) => m.claves.has(c.toUpperCase()),
  clientesConRfc: async (r) =>
    m.rfcs.has(r) ? [{ clave: m.rfcs.get(r)!, suspendido: false }] : [],
  cpDeSucursal: async () => "89000",
  guardar: async (p) => {
    m.claves.add(p.idcliente);
    if (p.rfc !== "XAXX010101000") m.rfcs.set(p.rfc, p.idcliente);
    m.altas.push(p.idcliente);
    return { error: 0, mensaje: "" };
  },
});
/** IV00108 de mentira: el mismo precio con que cobró la tablet. */
const accesoPv = (m: Mundo, json: JsonPedidoPv, rechazar = { veces: 0 }): AccesoPedidoPv => ({
  precios: async () =>
    new Map(json.PedidoPartidas.map((p) => [llavePrecio(p.clave + p.talla, p.cve_lp), p.preciou])),
  /* Lo que el bridge ya hace con un cliente nuevo: nace sin prioridad. */
  clasificacion: async () => ({ prioridad: 0, distribuidorAutorizado: false }),
  ejecutar: async (j) => {
    if (rechazar.veces > 0) {
      rechazar.veces--;
      throw Object.assign(new Error("Error 50000: falla de prueba del SP"), { number: 50000 });
    }
    m.pedidos.push(j as JsonPedidoPv);
    return { serie: "PB", folio: 10000 + m.pedidos.length, mapa: new Map() };
  },
});
const img = () => ({ url: "http://no-se-usa", simular: true });

async function recorrer(nombre: string, enc: Encabezado) {
  const partidas = [prenda()];
  const t = calcularTotales(partidas, opciones, enc.sucursal);
  const estado = {
    encabezado: enc,
    opciones,
    partidas,
    entrega,
    observaciones: "",
    pagos: [{ id: "p0", clave: "EF", importe: t.total, referencia: "", autorizacion: "" }] as never,
    totalMostrado: t.total,
    digitalizaciones: [],
  };

  // tablet
  const faltas = faltaDelClienteNuevo(enc as never, entrega.codigoPostal);
  ok(
    `${nombre} · tablet: «¿A nombre de quién?» queda completo`,
    faltas.length === 0,
    faltas.join(" | "),
  );
  const candados = bloqueosParaLevantar({
    encabezado: enc,
    partidas,
    totales: t,
    entrega,
    firma: "data:image/png;base64,x",
    incluirLogo: true,
    pagos: estado.pagos,
    aCobrar: t.total,
  });
  const delCliente = candados.filter((c) => /cliente/i.test(c));
  ok(
    `${nombre} · tablet: el cierre no frena por el cliente`,
    delCliente.length === 0,
    delCliente.join(" | "),
  );

  // servidor
  const sol = solicitudSinFirma(estado as never, "00000000-0000-4000-8000-00000000000c");
  const zod = SolicitudLevantarPedido.safeParse(sol);
  ok(
    `${nombre} · servidor: el contrato acepta al cliente nuevo`,
    zod.success,
    zod.success ? "" : zod.error.message.slice(0, 300),
  );
  const calc = calcularPedido(sol);
  ok(
    `${nombre} · servidor: el recálculo no bloquea`,
    calc.bloqueos.length === 0,
    calc.bloqueos.join(" | "),
  );
  const listas = juzgarListasAlLevantar(
    sol as never,
    { prioridad: null, distribuidorAutorizado: false, origen: "copia" },
    true,
  );
  ok(
    `${nombre} · servidor: las listas pasan sin ficha en el ERP`,
    listas.motivos.length === 0,
    listas.motivos.join(" | "),
  );

  // plan de la tablet
  const envio = envioPedidoPvDelPlan({
    estado: estado as never,
    altas: [],
    hoy: new Date("2026-12-28T12:00:00Z"),
  });
  const bloquean = envio.porTipo.captura.concat(envio.porTipo.plataforma);
  ok(`${nombre} · plan: listo para enviar`, envio.listoParaEnviar, bloquean.join(" | "));
  ok(`${nombre} · plan: lleva los datos del alta`, !!envio.clienteNuevo && !envio.clienteSinAlta);
  ok(
    `${nombre} · plan: la clave del alta es la del pedido`,
    envio.clienteNuevo?.idcliente === envio.json.general.cve_cte,
    `${envio.clienteNuevo?.idcliente} vs ${envio.json.general.cve_cte}`,
  );
  return envio;
}

/* ── 1 · mostrador: nombre y WhatsApp ─────────────────────────────────────── */
{
  const envio = await recorrer("mostrador", encabezadoNuevo());
  const m = mundo();
  const bridge = crearEnvioPedidoPv({
    acceso: accesoPv(m, envio.json),
    imagen: img,
    registro: null,
    alta: { acceso: accesoAlta(m), real: true },
  });
  const rev = await bridge.revisar({ json: envio.json, clienteNuevo: envio.clienteNuevo });
  ok(
    "mostrador · bridge: la revisión previa pasa",
    rev.cuerpo.ok === true,
    JSON.stringify(rev.cuerpo).slice(0, 300),
  );
  const r = await bridge.manejar({
    idempotencia: "c12-mostrador-01",
    json: envio.json,
    imagenes: [],
    clienteNuevo: envio.clienteNuevo,
  });
  ok(
    "mostrador · bridge: el pedido sale",
    r.cuerpo.ok === true,
    JSON.stringify(r.cuerpo).slice(0, 400),
  );
  ok(
    "mostrador · bridge: clave base ocupada → alta con sufijo, una sola",
    m.altas.length === 1 && m.altas[0] === "JUANAPEREZLOP-2",
    m.altas.join(","),
  );
  ok(
    "mostrador · bridge: el pedido cuelga de la clave que quedó",
    r.cuerpo.ok === true &&
      r.cuerpo.cliente?.clave === "JUANAPEREZLOP-2" &&
      JSON.stringify(m.pedidos[0]).includes("JUANAPEREZLOP-2") &&
      !JSON.stringify(m.pedidos[0]).includes('"JUANAPEREZLOPEZ"'),
    JSON.stringify(r.cuerpo).slice(0, 200),
  );
}

/* ── 2 · con RFC y factura; el primer intento del SP falla ────────────────── */
{
  const enc = encabezadoNuevo({
    cliente: "Comercializadora del Golfo",
    rfc: "CGO1701019A1",
    factura: true,
    regimenFiscal: "601 · General de Ley Personas Morales",
    usoCfdi: "G03 · Gastos en general",
    correo: "compras@golfo.example",
    telefono: "",
    tipoPersona: "moral",
  });
  const conCp = { ...entrega, codigoPostal: "89000" };
  Object.assign(entrega, conCp);
  const envio = await recorrer("factura", enc);
  const m = mundo();
  const rechazo = { veces: 1 };
  const bridge = crearEnvioPedidoPv({
    acceso: accesoPv(m, envio.json, rechazo),
    imagen: img,
    registro: null,
    alta: { acceso: accesoAlta(m), real: true },
  });
  const r1 = await bridge.manejar({
    idempotencia: "c12-factura-01",
    json: envio.json,
    imagenes: [],
    clienteNuevo: envio.clienteNuevo,
  });
  ok("factura · primer intento: el SP falla (de prueba)", r1.cuerpo.ok === false);
  /* «Corregir pedido» vuelve a mandar con OTRA llave: el cliente ya quedó. */
  const r2 = await bridge.manejar({
    idempotencia: "c12-factura-02",
    json: envio.json,
    imagenes: [],
    clienteNuevo: envio.clienteNuevo,
  });
  ok(
    "factura · reintento con otra llave: sale",
    r2.cuerpo.ok === true,
    JSON.stringify(r2.cuerpo).slice(0, 400),
  );
  ok(
    "factura · reintento: el cliente se dio de alta UNA vez",
    m.altas.length === 1,
    m.altas.join(","),
  );

  /* El mismo reintento, pero con el bridge reiniciado entre los dos (su
   * memoria se pierde; el ERP ya tiene al cliente y su RFC). */
  const m2 = mundo();
  const b1 = crearEnvioPedidoPv({
    acceso: accesoPv(m2, envio.json, { veces: 1 }),
    imagen: img,
    registro: null,
    alta: { acceso: accesoAlta(m2), real: true },
  });
  await b1.manejar({
    idempotencia: "c12-factura-11",
    json: envio.json,
    imagenes: [],
    clienteNuevo: envio.clienteNuevo,
  });
  const b2 = crearEnvioPedidoPv({
    acceso: accesoPv(m2, envio.json),
    imagen: img,
    registro: null,
    alta: { acceso: accesoAlta(m2), real: true },
  });
  const r3 = await b2.manejar({
    idempotencia: "c12-factura-12",
    json: envio.json,
    imagenes: [],
    clienteNuevo: envio.clienteNuevo,
  });
  ok(
    "factura · bridge reiniciado: el reintento sale (no choca con «RFC ya registrado»)",
    r3.cuerpo.ok === true,
    JSON.stringify(r3.cuerpo).slice(0, 400),
  );
  ok("factura · bridge reiniciado: sin alta duplicada", m2.altas.length === 1, m2.altas.join(","));
}

/* ── 3 · una sola verdad para la clave ─────────────────────────────────────── */
ok(
  "clave vacía de un cliente nuevo → la base de su nombre (la misma del candado)",
  claveDelEncabezado({ cliente: "Juana Pérez López", clienteClave: "", registrado: false }) ===
    "JUANAPEREZLOPEZ",
);
ok(
  "registrado: su clave tal cual, nunca una inventada",
  claveDelEncabezado({ cliente: "X", clienteClave: "", registrado: true }) === "",
);
ok(
  "esDeLaBase: la base y base-2",
  esDeLaBase("COMERDELGOLFO", "COMERDELGOLFO") && esDeLaBase("COMERDELGOLF-2", "COMERDELGOLFO"),
);
ok(
  "esDeLaBase: otra clave no",
  !esDeLaBase("MAC170903GRA", "COMERDELGOLFO") && !esDeLaBase("COMERDELGOLFO-1", "COMERDELGOLFO"),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nCliente nuevo de punta a punta: todo pasa.");
process.exit(fallas ? 1 : 0);
