import {
  calcularTotales,
  ELECCION_INICIAL,
  type Eleccion,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import {
  claveLgDe,
  esPendiente,
  planDeTransacciones,
  PlanDeTransacciones,
} from "@/lib/erp/transacciones-del-pedido";
import type { MontosCalculados } from "@/server/pedidos/contrato";

/* El plan (DRY-RUN) de transacciones hacia el NT, sobre un pedido de ejemplo:
 * 2 partidas, un logotipo NUEVO bordado mediano + uno de catálogo.
 * Fuente: conocimiento/negocio/transacciones-del-pedido.md. Nada toca el ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const nuevo: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "arte-cliente-1",
  logoNombre: "Logo nuevo de ejemplo",
  arteDelCliente: true,
  tipo: "Bordado",
  tamano: "mediano",
  descripcion: "EJEMPLO LOGO NUEVO",
  generado: true,
};
const deCatalogo: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "L000123",
  logoNombre: "Logo de catálogo de ejemplo",
  arteDelCliente: false,
  tipo: "Bordado",
  tamano: "chico",
  generado: true,
};
const partida = (id: string, sku: string, e: Eleccion): Partida => ({
  id,
  grupo: "",
  modelo: sku,
  descripcion: "prenda de ejemplo",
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
      sku,
      talla: "M",
      cantidad: 2,
      precio: 300,
      manga: "Original",
      recorte: false,
      elecciones: { PECHO_IZQ: e },
    },
    {
      sku,
      talla: "G",
      cantidad: 1,
      precio: 300,
      manga: "Original",
      recorte: false,
      elecciones: { PECHO_IZQ: e },
    },
  ],
});
const partidas = [
  partida("p1", "CAMISA0000001", nuevo),
  partida("p2", "PLAYERA000002", deCatalogo),
];
const opciones: Opciones = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const encabezado = {
  cliente: "CLIENTE DE EJEMPLO",
  clienteClave: "C-EJEMPLO",
  registrado: true,
  ordenCompra: "",
  correo: "",
  telefono: "",
  sucursal: "NORTE",
};

/* ── 1. Sin montos del servidor: todos los montos van PENDIENTE ─────────── */
const plan = planDeTransacciones({ encabezado, partidas, opciones });
comprobar("el plan cumple su esquema Zod", PlanDeTransacciones.safeParse(plan).success);
comprobar("es simulación", plan.simulacion === true);
comprobar("sucursal NORTE", plan.sucursal === "NORTE");

const orden = plan.pasos.map((p) => p.paso).join(">");
comprobar(
  "orden: solicitud > hilos > encabezado-partidas-personalizacion > pagos",
  orden === "solicitud>hilos>encabezado-partidas-personalizacion>pagos",
  orden,
);
comprobar("transacciones 1,1,2,3", plan.pasos.map((p) => p.transaccion).join() === "1,1,2,3");
comprobar(
  "SP en el orden del NT",
  plan.pasos.map((p) => p.sp).join() ===
    "Spu_SolLogInsertaNvoLog,Spu_SolLogInsertaHilos,spu_Pedidos_Ins_Upd,spu_GenerarFactPed",
);
comprobar(
  "un solo alta: el logo de catálogo no se da de alta",
  plan.pasos.filter((p) => p.paso === "solicitud").length === 1,
);

const sol = plan.pasos[0]!;
comprobar(
  "solicitud: tamaño mediano → LG001C",
  sol.parametros["cvetamano"] === "LG001C",
  String(sol.parametros["cvetamano"]),
);
comprobar("solicitud: tamano «Mediano» (texto del combo)", sol.parametros["tamano"] === "Mediano");
comprobar(
  "solicitud: lleva el nombre del cliente",
  sol.parametros["nombre_cliente"] === "CLIENTE DE EJEMPLO",
);
comprobar("solicitud: tipo de bordado", sol.parametros["tipologo"] === "Bordado");
comprobar(
  "solicitud: usuario PRUEBAS (perfil fijo, DEFINIDO-POR-DIEGO)",
  sol.parametros["qgenera"] === "PRUEBAS",
);
comprobar(
  "solicitud: agente JBARRIOS (fijo, DEFINIDO-POR-DIEGO)",
  sol.parametros["agente"] === "JBARRIOS",
);
comprobar("solicitud: sucursal NORTE", sol.parametros["cve_sucursal"] === "NORTE");
comprobar(
  "origen declarado para cada parámetro",
  plan.pasos.every((p) => Object.keys(p.parametros).every((k) => k in p.origen)),
);

comprobar("mapeo chico → LG001A", claveLgDe("Bordado", "chico") === "LG001A");
comprobar("mapeo mediano → LG001C", claveLgDe("Bordado", "mediano") === "LG001C");
comprobar("mapeo grande → LG001B", claveLgDe("Bordado", "grande") === "LG001B");

const pedido = plan.pasos[2]!;
const cveLogo = sol.devuelve;
comprobar("el pedido depende del cve_logo del paso 1", pedido.dependeDe.includes(cveLogo), cveLogo);
comprobar("hilos depende del cve_logo", plan.pasos[1]!.dependeDe.includes(cveLogo));
const items = pedido.parametros["pLogotipos"] as Record<string, unknown>[];
for (const pos of ["001", "002"]) {
  comprobar(
    `partida ${pos} tiene su personalización (pvPedKitLog)`,
    items.some((i) => i["POS"] === pos),
  );
}
const it1 = items.find((i) => i["POS"] === "001")!;
const it2 = items.find((i) => i["POS"] === "002")!;
comprobar(
  "partida 001: logo = ‹cve_logo del paso 1›, cve_logotipo LG001C",
  it1["Clave"] === cveLogo && it1["Tamanio"] === "LG001C",
);
comprobar(
  "partida 002: logo = clave del catálogo, cve_logotipo LG001A",
  it2["Clave"] === "L000123" && it2["Tamanio"] === "LG001A",
);
comprobar(
  "pPartidas: un renglón por talla (4)",
  (pedido.parametros["pPartidas"] as unknown[]).length === 4,
);
comprobar(
  "encabezado: usuario PRUEBAS, agente JBARRIOS, sucursal NORTE, lista MENUDEO",
  pedido.parametros["pCve_Usuario"] === "PRUEBAS" &&
    pedido.parametros["pAgente"] === "JBARRIOS" &&
    pedido.parametros["pCve_Sucursal"] === "NORTE" &&
    pedido.parametros["pLista"] === "MENUDEO",
);
comprobar("pagos depende del folio del pedido", plan.pasos[3]!.dependeDe.includes(pedido.devuelve));

comprobar(
  "sin montos del servidor, todo monto es PENDIENTE",
  ["pMontoApartado", "pSubtotal", "pIVA", "pTotal"].every((k) => esPendiente(pedido.parametros[k])),
);
comprobar(
  "ningún precio se calcula en el plan",
  items.every((i) => esPendiente(i["Precio"])) &&
    (pedido.parametros["pPartidas"] as Record<string, unknown>[]).every((r) =>
      esPendiente(r["Precio"]),
    ),
);
comprobar(
  "la lista de PENDIENTE está declarada",
  plan.pendientes.length > 0 &&
    plan.pendientes.some((p) => p.includes("pCve_Entrega")) &&
    !plan.pendientes.some((p) => p.includes("pAgente") || p.includes("pCve_Usuario")),
);
comprobar(
  "la salvedad Chico/Grande de la ruta web está declarada",
  plan.salvedades.some((s) => s.includes("Mediano")),
);

/* ── 2. Con montos del servidor: el plan los copia, no los recalcula ────── */
const t = calcularTotales(partidas, opciones, "NORTE"); // la misma función que corre el servidor
const montos: MontosCalculados = {
  moneda: "MXN",
  subtotalPrendas: t.subtotalPrendas,
  subtotalBordados: t.subtotalBordados,
  cargos: t.cargos,
  subtotal: t.subtotal,
  tasaIva: t.tasaIva,
  iva: t.iva,
  total: t.total,
  anticipoMinimo: t.total / 2,
  apartado: 1000,
  quedaADeber: t.total - 1000,
  metodoPago: "PPD",
  origen: "servidor",
};
const conMontos = planDeTransacciones({ encabezado, partidas, opciones, montos });
const p2 = conMontos.pasos[2]!.parametros;
comprobar(
  "montos = los del servidor",
  p2["pTotal"] === montos.total &&
    p2["pIVA"] === montos.iva &&
    p2["pSubtotal"] === montos.subtotal &&
    p2["pMontoApartado"] === 1000,
  `${p2["pTotal"]} / ${montos.total}`,
);
comprobar("método de pago del servidor", conMontos.pasos[3]!.parametros["MetodoPago"] === "PPD");
const noServidor = planDeTransacciones({
  encabezado,
  partidas,
  opciones,
  montos: { ...montos, origen: "tablet" as never },
});
comprobar(
  "montos que no vienen del servidor se ignoran",
  esPendiente(noServidor.pasos[2]!.parametros["pTotal"]),
);

/* ── 3. Cliente sin alta ─────────────────────────────────────────────────── */
const sinAlta = planDeTransacciones({
  encabezado: { ...encabezado, registrado: false },
  partidas,
  opciones,
});
comprobar(
  "cliente sin alta: cve_cte PENDIENTE",
  esPendiente(sinAlta.pasos[2]!.parametros["pCve_Cte"]),
);

console.log(
  `\n${fallas === 0 ? "TODO BIEN" : `${fallas} FALLA(S)`} · ${plan.pendientes.length} PENDIENTE declarados`,
);
if (fallas) process.exit(1);
