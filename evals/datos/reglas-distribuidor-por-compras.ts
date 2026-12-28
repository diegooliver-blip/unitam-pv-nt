import {
  SQL_CLASIFICACION,
  SQL_CLASIFICACION_CON_MONTO,
  decidirListas,
  esCuentaDeMostrador,
  prioridadPorCompras,
  type EntradaDecision,
} from "../../bridge/consultas-clientes";
import { SQL_CLASIFICACION_DEL_PEDIDO, prioridadDelGuardado } from "../../bridge/pedido-pv";
import { prioridadParaLevantar } from "@/server/clientes/prioridad-del-cliente.server";

/* DISTRIBUIDOR POR SUS COMPRAS (Diego, 2026-12-28: «sigue sin dejar que se
 * levante un pedido que tenga lista de precio de distribuidor… debe de dejarme
 * levantar el pedido si ese cliente SÍ es distribuidor, con base en sus compras
 * de los últimos 6 meses»).
 *
 * Causa raíz, medida en vivo el 28-dic: `fncClasifCli` (definición viva) hace
 * `if @RFC = 'XAXX010101000' or @Tipo = 20 → devuelve @Tipo` SIN sumar compras.
 * 8 de los 10 primeros clientes con más de $50,000 propios en 6 meses y
 * prioridad 0 tenían RFC genérico: la hoja «Ventas acumuladas» decía «ya
 * alcanza DISTRIBUIDOR» y pantalla, servidor y bridge rechazaban la lista.
 *
 * Qué fija esta regla:
 *  1. compras propias de 6 meses + subtotal del pedido ≥ 50 000 → 20; ≥ 35 000 → 19;
 *  2. sólo sube: nunca baja lo que diga el ERP;
 *  3. la consulta las trae con la misma fórmula del ERP (notas restan, sin G ni I);
 *  4. el subtotal del pedido entra al juicio en las tres capas;
 *  5. el candado de RFC autorizado de Torreón sigue en pie. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "✓" : "✗"} ${que}${!ok && detalle ? ` — ${detalle}` : ""}`);
}

// 1 · umbrales de fncClasifCli
comprobar("$50,000 propios → distribuidor (20)", prioridadPorCompras(50_000) === 20);
comprobar("$49,999 propios → mayoreo (19)", prioridadPorCompras(49_999) === 19);
comprobar("$35,000 propios → mayoreo (19)", prioridadPorCompras(35_000) === 19);
comprobar("$34,999 propios → 0", prioridadPorCompras(34_999) === 0);
comprobar("$40,000 + pedido de $12,000 → 20", prioridadPorCompras(40_000, 12_000) === 20);
comprobar("sin dato de compras → 0 (nunca se inventa)", prioridadPorCompras(null) === 0);
comprobar("un monto negativo no resta", prioridadPorCompras(50_000, -20_000) === 20);

// 2 · el caso real: RFC genérico, fncClasifCli devuelve 0
const generico: EntradaDecision = {
  sucursal: "NORTE",
  listasConPrecio: ["MENUDEO", "MAYOREO", "DISTRIBUID"],
  sucursalPla: false,
  prioridadGp: 0,
  prioridadClasif: 0,
  rfcAutorizados: 0,
  listaPreferida: null,
  ventasPropias: 52_083,
};
const d = decidirListas(generico);
comprobar(
  "RFC genérico con $52,083 propios: DISTRIBUIDOR habilitada",
  d.habilitadas.includes("DISTRIBUID") && d.prioridad === 20,
  `${d.prioridad} · ${d.habilitadas.join(",")}`,
);
comprobar(
  "el mismo sin compras: sigue sin DISTRIBUIDOR",
  !decidirListas({ ...generico, ventasPropias: 0 }).habilitadas.includes("DISTRIBUID"),
);
comprobar(
  "con el pedido en curso cuenta: $40,000 + $10,000",
  decidirListas({ ...generico, ventasPropias: 40_000, monto: 10_000 }).habilitadas.includes(
    "DISTRIBUID",
  ),
);
comprobar(
  "sólo sube: un 20 del ERP sin compras sigue en 20",
  decidirListas({ ...generico, prioridadGp: 20, prioridadClasif: 20, ventasPropias: 0 })
    .prioridad === 20,
);
comprobar(
  "Torreón sin RFC autorizado: aunque compre, baja a 19 (spu_Pedidos_Ins_Upd:177-181)",
  decidirListas({ ...generico, sucursal: "TORREON" }).prioridad === 19,
);
// 2b · las cuentas genéricas de mostrador no suben (el porqué del ERP)
for (const [c, n] of [
  ["1-EJE", "CLIENTE MOSTRADOR EJERCITO"],
  ["1-VIL", "CLIENTE MOSTRADOR"],
  ["WEBVTALINEA", "CLIENTE DE MOSTRADOR"],
  ["XAXX01010188895", "CLIENTE GENERICO"],
  ["CLIENTE_SINRFC", "CLIENTE SIN RFC"],
  ["2-VER....", "CLIENTES NUEVOS"],
  ["AQCSP3", "A QUIEN CORRESPONDA SAN PEDRO"],
  ["CLIENTEPRV", "CLIENTEPRV"],
  ["MOST-E", "MOST-E"],
  ["1-CUE", "1-CUE"],
] as const)
  comprobar(`mostrador ${c}: no sube por compras`, esCuentaDeMostrador(c, n));
for (const [c, n] of [
  ["INSTRIUTOTTRCNL", "INSTITUTO TECNOLOGICO SUPERIOR DE LOS RIOS"],
  ["JORGEALBERTOCHA", "JORGE ALBERTO CHAN JIMENEZ"],
  ["CFEANGOSTX", "CFE ANGOSTURA"],
] as const)
  comprobar(`cliente real ${c}: sí cuenta`, !esCuentaDeMostrador(c, n));
comprobar(
  "1-EJE con $2 M: sigue sin DISTRIBUIDOR",
  !decidirListas({
    ...generico,
    ventasPropias: 2_046_726,
    cuentaDeMostrador: true,
  }).habilitadas.includes("DISTRIBUID"),
);
comprobar(
  "la consulta trae clave y nombre para reconocer el mostrador",
  /AS claveGp/.test(SQL_CLASIFICACION) && /AS nombreGp/.test(SQL_CLASIFICACION),
);
comprobar("prioridadDelGuardado toma lo más alto", prioridadDelGuardado(0, 0, 20) === 20);
comprobar("prioridadDelGuardado sin compras: igual que antes", prioridadDelGuardado(0, null) === 0);

// 3 · la consulta
const norm = (s: string) => s.replace(/\s+/g, " ");
comprobar(
  "la consulta suma pvventas de esa clave, 6 meses, notas restan, sin G ni I",
  /AS ventasPropias/.test(SQL_CLASIFICACION) &&
    norm(SQL_CLASIFICACION).includes("v.id_cte = r.CUSTNMBR") &&
    norm(SQL_CLASIFICACION).includes("DATEADD(MM, -6, GETDATE())") &&
    norm(SQL_CLASIFICACION).includes("v.tipo_docto = 'N' THEN v.subtotal * -1") &&
    norm(SQL_CLASIFICACION).includes("NOT IN ('G', 'I')"),
);
comprobar(
  "pantalla y guardado usan la misma consulta, con el subtotal en fncClasifCli",
  SQL_CLASIFICACION_DEL_PEDIDO === SQL_CLASIFICACION_CON_MONTO &&
    SQL_CLASIFICACION_CON_MONTO.includes("fncClasifCli(r.CUSTNMBR, @monto, r.CUSTPRIORITY)"),
);
comprobar("sólo lectura", !/\b(INSERT|UPDATE|DELETE|MERGE|EXEC)\b/i.test(SQL_CLASIFICACION));

// 4 · el servidor manda el subtotal al preguntar
let visto: number | undefined;
await prioridadParaLevantar(
  "CLIENTE1",
  async (_c, _s, monto) => {
    visto = monto;
    return 20;
  },
  "NORTE",
  12_345,
);
comprobar("el servidor pregunta con el subtotal del pedido", visto === 12_345, String(visto));

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nDistribuidor por compras: todas pasan.");
process.exit(fallas ? 1 : 0);
