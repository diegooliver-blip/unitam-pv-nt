import {
  SQL_CLASIFICACION_DEL_PEDIDO,
  listasNoPermitidas,
  preciosQueHacenFalta,
  prioridadDelGuardado,
  type JsonPedidoPv,
} from "../../bridge/pedido-pv";
import copia from "../../datos-reales/derivados/precios-iv00108.json";
import { listasFueraDelPedido } from "@/lib/erp/listas-del-cliente";
import { precioPrenda } from "@/lib/catalogo-oficial";
import { precioDelRenglon, ORIGEN_COPIA } from "@/server/pedidos/precio-vivo";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { prioridadParaLevantar } from "@/server/clientes/prioridad-del-cliente.server";

/* LISTAS MEZCLADAS EN UN PEDIDO (Diego, 2026-12-14: «sólo me dejas levantar
 * pedidos con menudeo… bordado con distribuidor pero las prendas con medio
 * mayoreo… 8 a menudeo y 2 a mayoreo»).
 *
 * Qué fija esta regla:
 *  · la lista es POR PARTIDA y el bordado lleva la suya (`listaBordado`), y así
 *    llega al SP: `Usp_InsPedidoPv` guarda `cve_lp` por renglón de
 *    `PedidoPartidas` y de `Pedlogos` (docs/erp/Usp_InsPedidoPv.v4.9.sql:775,
 *    :800) y no tiene candado de listas;
 *  · los ÚNICOS candados por lista que quedan, cada uno con su cita del ERP:
 *      1. MAYOREO pide prioridad 19/20 y DISTRIBUIDOR 20
 *         (`spu_Pedidos_Ins_Upd.sql:439-451`), con la prioridad de
 *         `fncClasifCli(cliente, subtotal, CUSTPRIORITY)` (:180-182), no con
 *         CUSTPRIORITY a secas ni con una copia vieja;
 *      2. OUTLET, PLATINO y FL DISTRIBUIDOR por sucursal
 *         (`spu_ListaPrecio_Lkp.sql:6-13`, `spu_Pedidos_Ins_Upd.sql:373-380`);
 *      3. sin precio > 0 en IV00108 para esa lista no se captura (estado 13 de
 *         la búsqueda de SKU; un bordado en 0 bloquea el guardado);
 *  · la copia de precios trae MEDIO MAYOREO y FL DISTRIBUIDOR (antes 0 SKU:
 *    los exportadores cruzaban por 10 letras del nombre). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── 1 · El contrato: lista por partida y lista del bordado aparte ───────── */
const forma = (SolicitudLevantarPedido as unknown as { shape: Record<string, unknown> }).shape;
const partidaZ = (forma["partidas"] as { element: { shape: Record<string, unknown> } }).element
  .shape;
comprobar("contrato: cada partida trae su `lista`", "lista" in partidaZ);
comprobar("contrato: cada partida puede traer `listaBordado`", "listaBordado" in partidaZ);

/* ── 2 · Mezclas que PASAN ──────────────────────────────────────────────── */
comprobar(
  "prioridad 20: prendas MEDIO MAYOREO + bordado DISTRIBUIDOR pasa",
  listasFueraDelPedido({ prenda: ["MEDIO MAYOREO"], bordado: ["DISTRIBUIDOR"] }, 20).length === 0,
);
comprobar(
  "prioridad 19: 8 a MENUDEO y 2 a MAYOREO en el mismo pedido pasa",
  listasFueraDelPedido({ prenda: ["MENUDEO", "MAYOREO"], bordado: ["MENUDEO"] }, 19).length === 0,
);
comprobar(
  "prioridad 0: MENUDEO + MEDIO MAYOREO en prendas y bordado pasa",
  listasFueraDelPedido(
    { prenda: ["MENUDEO", "MEDIO MAYOREO"], bordado: ["MEDIO MAYOREO", "MENUDEO"] },
    0,
  ).length === 0,
);
comprobar(
  "prioridad 20: las cuatro listas a la vez pasan",
  listasFueraDelPedido(
    {
      prenda: ["MENUDEO", "MEDIO MAYOREO", "MAYOREO", "DISTRIBUIDOR"],
      bordado: ["DISTRIBUIDOR", "MENUDEO"],
    },
    20,
  ).length === 0,
);

/* ── 3 · Los candados que quedan, con su cita ───────────────────────────── */
const f0 = listasFueraDelPedido({ prenda: ["MAYOREO", "DISTRIBUIDOR"], bordado: [] }, 0);
comprobar(
  "candado ERP (spu_Pedidos_Ins_Upd:439-451): prioridad 0 no usa MAYOREO ni DISTRIBUIDOR",
  f0.length === 2 && f0.every((f) => /prioridad/.test(f.motivo)),
  JSON.stringify(f0),
);
const fB = listasFueraDelPedido({ prenda: ["APROMOCION"], bordado: ["APROMOCION"] }, 20);
comprobar(
  "candado ERP (bordado en 0 bloquea el guardado): APROMOCION vale en la prenda, no en el bordado",
  fB.length === 1 && fB[0]!.elemento === "bordado",
  JSON.stringify(fB),
);

/* ── 4 · La prioridad es la del guardado: fncClasifCli con el subtotal ──── */
comprobar(
  "bridge: la consulta pasa el subtotal del pedido a fncClasifCli",
  SQL_CLASIFICACION_DEL_PEDIDO.includes("fncClasifCli(r.CUSTNMBR, @monto, r.CUSTPRIORITY)") &&
    !SQL_CLASIFICACION_DEL_PEDIDO.includes("fncClasifCli(r.CUSTNMBR, 0,"),
);
comprobar(
  "bridge: CUSTPRIORITY 0 que fncClasifCli sube a 19 vale 19",
  prioridadDelGuardado(0, 19) === 19,
);
comprobar("bridge: fncClasifCli nunca baja un 20", prioridadDelGuardado(20, 0) === 20);
comprobar("bridge: sin ficha → null (prioridad 0)", prioridadDelGuardado(null, null) === null);

const viva = await prioridadParaLevantar("NO-EXISTE-EN-LA-COPIA", async () => 19);
comprobar(
  "servidor: el ERP vivo manda sobre la copia (cliente fuera de la copia, vivo 19)",
  viva.prioridad === 19 && viva.origen === "erp",
  JSON.stringify(viva),
);
const caido = await prioridadParaLevantar("NO-EXISTE-EN-LA-COPIA", async () => {
  throw new Error("sin túnel");
});
comprobar(
  "servidor: si el ERP no contesta decide la copia, y lo dice",
  caido.prioridad === null && caido.origen === "copia",
);
const sinClave = await prioridadParaLevantar("", async () => 20);
comprobar("servidor: sin clave no se pregunta al ERP", sinClave.prioridad === null);

/* ── 5 · Hasta el SP: una lista por renglón y otra por logotipo ─────────── */
const j = {
  pedidoEnc: { cve_lp: "MENUDEO" },
  PedidoPartidas: [
    { clave: "CACSML0A2238C", talla: "34", cve_lp: "MENUDEO" },
    { clave: "CACSML0A2238C", talla: "34", cve_lp: "MAYOREO" },
    { clave: "CACSML0A2238C", talla: "36", cve_lp: "MED MAYORE" },
  ],
  Pedlogos: [{ clave: "CACSML0A2238C", cve_logotipo: "LG001C", cve_lp: "DISTRIBUID", texto: "" }],
} as unknown as JsonPedidoPv;
comprobar(
  "bridge: MENUDEO + MAYOREO + MED MAYORE en prendas y DISTRIBUID en el bordado pasa con prioridad 20",
  listasNoPermitidas(j, { prioridad: 20, distribuidorAutorizado: false }).length === 0,
  listasNoPermitidas(j, { prioridad: 20, distribuidorAutorizado: false }).join(" | "),
);
comprobar(
  "bridge: el mismo pedido con prioridad 0 se rechaza por MAYOREO y DISTRIBUID, no por MED MAYORE",
  (() => {
    const m = listasNoPermitidas(j, { prioridad: 0, distribuidorAutorizado: false });
    return m.length === 2 && !m.some((x) => x.includes("MED MAYORE"));
  })(),
);
/* La sucursal que juzga es la del PEDIDO, no la fija del bridge (2026-12-15):
 * FL DISTRIBUIDOR sólo existe en FORTLAUDER, NLGUADALUPE y PRUEBAS. */
const fl = (sucursal: string) =>
  ({
    general: { cve_sucursal: sucursal },
    pedidoEnc: { cve_lp: "MENUDEO" },
    PedidoPartidas: [{ clave: "CACSML0A2238C", talla: "34", cve_lp: "FLDISTRIBU" }],
    Pedlogos: [],
  }) as unknown as JsonPedidoPv;
comprobar(
  "bridge: FL DISTRIBUIDOR en un pedido de FORTLAUDER pasa",
  listasNoPermitidas(fl("FORTLAUDER"), { prioridad: 20, distribuidorAutorizado: false }).length ===
    0,
  listasNoPermitidas(fl("FORTLAUDER"), { prioridad: 20, distribuidorAutorizado: false }).join(
    " | ",
  ),
);
comprobar(
  "bridge: FL DISTRIBUIDOR en un pedido de NORTE se rechaza",
  listasNoPermitidas(fl("NORTE"), { prioridad: 20, distribuidorAutorizado: false }).length === 1,
);
const faltan = preciosQueHacenFalta(j).map((p) => `${p.articulo}|${p.lista}`);
comprobar(
  "bridge: cada renglón se cobra contra SU lista (mismo SKU a MENUDEO y a MAYOREO)",
  faltan.includes("CACSML0A2238C34|MENUDEO") &&
    faltan.includes("CACSML0A2238C34|MAYOREO") &&
    faltan.includes("CACSML0A2238C36|MED MAYORE") &&
    faltan.includes("LG001C|DISTRIBUID"),
  faltan.join(","),
);

/* ── 6 · La copia de precios ya trae MEDIO MAYOREO y FL DISTRIBUIDOR ────── */
const P = (copia as unknown as { precios: Record<string, Record<string, number>> }).precios;
const con = (l: string) => Object.values(P).filter((x) => (x[l] ?? 0) > 0).length;
comprobar(
  "copia IV00108: MEDIO MAYOREO con precio en miles de SKU (antes 0)",
  con("MEDIO MAYOREO") > 4000,
  String(con("MEDIO MAYOREO")),
);
comprobar("copia IV00108: FL DISTRIBUIDOR presente (antes 0)", con("FL DISTRIBUIDOR") > 0);
const [sku, fila] = Object.entries(P).find(
  ([, x]) => x["MEDIO MAYOREO"] && x["MENUDEO"] && x["MAYOREO"],
)!;
comprobar(
  "precioPrenda: lista × SKU × talla también en MEDIO MAYOREO",
  precioPrenda(sku, "", "MEDIO MAYOREO") === fila["MEDIO MAYOREO"],
  `${sku} ${precioPrenda(sku, "", "MEDIO MAYOREO")}`,
);
/* Placeholder honesto: lo que una lista no cotiza es 0 declarado, nunca el
 * precio de otra lista. */
const sinMM = Object.entries(P).find(([, x]) => x["MENUDEO"] && !x["MEDIO MAYOREO"]);
if (sinMM) {
  const vivo = new Map([
    [`${sinMM[0].slice(0, 13)}|MED MAYORE`, { porTalla: new Map<string, number>(), al: "" }],
  ]);
  const r = precioDelRenglon(vivo, sinMM[0].slice(0, 13), sinMM[0].slice(13), "MEDIO MAYOREO");
  comprobar(
    "sin precio en la lista (el ERP contestó): 0 declarado, no el de MENUDEO",
    r.precio === 0 && r.origenDelPrecio === "erp",
  );
}
comprobar("la copia sigue declarándose como copia", ORIGEN_COPIA.startsWith("copia"));

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nListas mezcladas: todas pasan.");
process.exit(fallas ? 1 : 0);
