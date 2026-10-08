import { planDelEnvio, textoJsonDelPlan } from "@/lib/erp/plan-json";
import { entradaDelPlan } from "./fixture-plan-al-nt";

/* EL PLAN AL NT SIEMPRE ES JSON (Diego, 2026-10-06 — DEFINIDO-POR-DIEGO) y es
 * UN SOLO PLAN: `planDelEnvio` se construye con los armadores del envío real
 * (`armarAltaDelLogotipo`, `armarPedidoNT`). Esta prueba fija que el texto es
 * JSON válido, que trae las variables obligatorias de cada SP y que no trae
 * lo que no es parámetro. Sale 1 si algo falla. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const plan = planDelEnvio(entradaDelPlan());
const texto = textoJsonDelPlan(plan);

let leido: unknown = null;
try {
  leido = JSON.parse(texto);
} catch (e) {
  comprobar("el texto es JSON válido", false, String(e));
}
comprobar("el texto es JSON válido", leido !== null);
comprobar("ida y vuelta sin pérdida", JSON.stringify(leido) === JSON.stringify(plan));
comprobar(
  "orden 1..n",
  plan.transacciones.every((t, i) => t.orden === i + 1),
);
const alta = plan.transacciones.find((t) => t.sp === "Spu_SolLogInsertaNvoLog");
comprobar("hay un alta para el logotipo nuevo", Boolean(alta));
const obligatorios = [
  "descripcion",
  "cve_tipotela",
  "art",
  "num_hilos",
  "observacion",
  "tieneImagen",
  "tipo",
  "opcionTamano",
  "xmlPosiciones",
  "xmlContorno",
];
comprobar(
  "el alta trae los parámetros obligatorios del SP",
  obligatorios.every((k) => alta && k in alta.parametros),
  obligatorios.filter((k) => !alta || !(k in alta.parametros)).join(", "),
);
comprobar("sin nombre_cliente (no es parámetro)", !/"nombre_cliente"/.test(texto));
/* En el armado ANTERIOR cve_logotipo es OUTPUT del alta; en Usp_InsPedidoPv
 * `pvPedKitLog.cve_logotipo` es la LG00xx del tamaño (entrada legítima). */
const textoAnterior = JSON.stringify(plan.transacciones);
comprobar(
  "sin cve_logotipo «‹OUTPUT›» como entrada (armado anterior)",
  !/cve_logotipo|‹OUTPUT›/.test(textoAnterior),
);
comprobar(
  "el envío oficial es Usp_InsPedidoPv, con su JSON y sus pendientes",
  plan.envio.sp === "Usp_InsPedidoPv" &&
    "pvpedidos" in plan.envio.json &&
    Array.isArray(plan.envio.pendientes) &&
    /ANTERIOR/.test(plan.anterior),
);
comprobar(
  "con pendientes, el envío oficial no está listo",
  plan.envio.pendientes.length === 0 || plan.envio.listoParaEnviar === false,
);
comprobar("lo interno (contexto, idempotencia) no viaja", !/"contexto"|"idempotencia"/.test(texto));
comprobar(
  "los pendientes se declaran",
  Array.isArray(plan.pendientes) && plan.pendientes.length > 0,
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
