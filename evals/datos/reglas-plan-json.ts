import { aLlavesDelSp, deLlavesDelSp } from "@/lib/erp/pedido-pv/llaves-del-sp";
import {
  LLAVE_EXPLICACION,
  SECCIONES_EXPLICADAS,
  sinExplicaciones,
} from "@/lib/erp/explicacion-del-plan";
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
/* El texto que se copia lleva las llaves del SP vivo (camelCase, 2026-10-13). */
comprobar(
  "ida y vuelta sin pérdida (json con las llaves del SP vivo)",
  JSON.stringify(sinExplicaciones(leido)) ===
    JSON.stringify({ ...plan, envio: { ...plan.envio, json: aLlavesDelSp(plan.envio.json) } }),
);

/* LAS EXPLICACIONES (Diego, 2026-10-22): cada proceso trae la suya como
 * primera llave, cada campo de cada sección tiene su texto, y al enviar no
 * llega ninguna al SP. */
type Obj = Record<string, unknown>;
const l = leido as Obj & { envio: Obj & { json: Obj }; transacciones: Obj[] };
const primera = (o: Obj) => Object.keys(o)[0] === LLAVE_EXPLICACION;
comprobar(
  "raíz, envío, json y cada transacción traen «_explicacion» primero",
  primera(l) && primera(l.envio) && primera(l.envio.json) && l.transacciones.every(primera),
);
const sinTexto: string[] = [];
for (const [seccion, valor] of Object.entries(l.envio.json)) {
  if (seccion === LLAVE_EXPLICACION) continue;
  const doc = SECCIONES_EXPLICADAS[seccion];
  if (!doc) {
    sinTexto.push(seccion);
    continue;
  }
  const filas = (Array.isArray(valor) ? valor : [valor]) as Obj[];
  for (const k of new Set(filas.flatMap((f) => Object.keys(f ?? {}))))
    if (k !== LLAVE_EXPLICACION && !(k in doc.campos)) sinTexto.push(`${seccion}.${k}`);
}
/* Desde el 2026-10-23 cada nodo trae su propia «_explicacion» (Diego no la
 * veía: sólo estaba en la raíz y en json._explicacion.secciones). */
for (const [seccion, valor] of Object.entries(l.envio.json)) {
  if (seccion === LLAVE_EXPLICACION) continue;
  const nodo = (Array.isArray(valor) ? valor[0] : valor) as Obj | undefined;
  if (nodo && typeof nodo === "object" && !Array.isArray(nodo))
    comprobar(
      `el nodo «${seccion}» trae su «_explicacion» primero, con OBLIGATORIA/opcional y máximo`,
      primera(nodo) &&
        Object.values(
          ((nodo[LLAVE_EXPLICACION] as Obj)?.llaves ?? {}) as Record<string, string>,
        ).some((t) => /OBLIGATORIA|opcional/.test(t)),
    );
}
comprobar(
  "cada sección y campo del JSON tiene su explicación",
  sinTexto.length === 0,
  sinTexto.join(", "),
);
const alSp = deLlavesDelSp(sinExplicaciones(l.envio.json));
comprobar(
  "al enviar no llega ninguna «_explicacion»",
  !JSON.stringify(alSp).includes(LLAVE_EXPLICACION) &&
    !JSON.stringify(deLlavesDelSp(l.envio.json)).includes(LLAVE_EXPLICACION),
);
comprobar(
  "lo que se envía es idéntico con o sin explicaciones",
  JSON.stringify(alSp) === JSON.stringify(deLlavesDelSp(aLlavesDelSp(plan.envio.json))),
);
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
    "pedidoEnc" in plan.envio.json &&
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

/* LLAVE COMPARTIDA (falta de la simulación de Diego, 2026-10-08): las altas
 * que arma el cierre traen `llaveDeLogo`, así que el alta y sus renglones de
 * Pedlogos comparten `ref_logo`. */
{
  const env = plan.envio;
  const refs = new Set(env.json.logotipos.map((l) => l.ref_logo));
  comprobar(
    "envío: ningún alta sin llaveDeLogo",
    !env.pendientes.some((p) => /no trae `llaveDeLogo`/.test(p)),
    env.pendientes.join(" | "),
  );
  comprobar(
    "envío: ningún ref_logo huérfano en kit/digit",
    !env.pendientes.some((p) => /no está en pvcatlogotipos/.test(p)),
  );
  const ligados = [...env.json.Pedlogos].filter((k) => k.ref_logo);
  comprobar(
    "Pedlogos con ref_logo comparten el de su alta",
    ligados.length > 0 && ligados.every((k) => refs.has(k.ref_logo!)),
    JSON.stringify([...refs]),
  );
  const total = Object.values(env.porTipo).reduce((a, x) => a + x.length, 0);
  comprobar("pendientes agrupados por tipo, sin perder ninguno", total === env.pendientes.length);
  comprobar(
    "listo para enviar sólo mira captura + plataforma",
    env.listoParaEnviar === false ||
      env.porTipo.captura.length + env.porTipo.plataforma.length === 0,
  );
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
