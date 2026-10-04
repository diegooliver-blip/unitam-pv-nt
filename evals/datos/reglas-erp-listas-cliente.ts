import { listaValida, ID_DE_LISTA_EN_ERP } from "@/lib/precios";
import { listaInicialDelCliente, listasHabilitadas } from "@/lib/erp/listas-del-cliente";

/* v41 · Qué listas puede usar cada cliente: el candado de spu_Pedidos_Ins_Upd
 * (partidas :373-380, logos :725-731), aplicado en el selector. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const menudeo = listasHabilitadas({ prioridad: 0, sucursal: "NORTE" });
comprobar(
  "cliente sin prioridad: menudeo, medio mayoreo y promoción",
  menudeo.join() === "MENUDEO,MEDIO MAYOREO,APROMOCION",
  menudeo.join(),
);
const mayoreo = listasHabilitadas({ prioridad: 19, sucursal: "NORTE" });
comprobar(
  "prioridad 19 agrega MAYOREO, no DISTRIBUIDOR",
  mayoreo.includes("MAYOREO") && !mayoreo.includes("DISTRIBUIDOR"),
);
const distr = listasHabilitadas({ prioridad: 20, sucursal: "NORTE" });
comprobar(
  "prioridad 20 agrega MAYOREO y DISTRIBUIDOR",
  distr.includes("MAYOREO") && distr.includes("DISTRIBUIDOR"),
);
comprobar("dos clientes con listas distintas no ven lo mismo", menudeo.join() !== distr.join());
comprobar("PLATINO no en NORTE", !distr.includes("PLATINO"));
comprobar(
  "PLATINO sí en PRUEBAS",
  listasHabilitadas({ prioridad: null, sucursal: "PRUEBAS" }).includes("PLATINO"),
);
comprobar(
  "la preferida se aplica si está habilitada",
  listaInicialDelCliente("DISTRIBUID", distr) === "DISTRIBUIDOR",
);
comprobar(
  "la preferida no habilitada cae a MENUDEO",
  listaInicialDelCliente("DISTRIBUID", menudeo) === "MENUDEO",
);
comprobar(
  "FLDISTRIBU ya no cae en silencio a MENUDEO",
  listaValida("FLDISTRIBU") === "FL DISTRIBUIDOR",
);
comprobar(
  "ID de 10 caracteres para el NT",
  ID_DE_LISTA_EN_ERP["MEDIO MAYOREO"] === "MED MAYORE" &&
    ID_DE_LISTA_EN_ERP.DISTRIBUIDOR === "DISTRIBUID",
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nListas por cliente: todas pasan.");
process.exit(fallas ? 1 : 0);
