import { bloqueosConPaso, MOTIVO_SIN_AGENTE, motivoDeTelas } from "@/lib/cierre";
import { evaluarPedido, type ContextoDeReglas } from "@/lib/reglas/catalogo";
import {
  alarmaDeAlerta,
  alarmaDeBloqueo,
  alarmaDeNotificacion,
  lugarDelPunto,
  puntoDelBloqueo,
} from "@/lib/alarmas/adaptadores";
import { alarmaCompleta, ordenarAlarmas } from "@/lib/alarmas/modelo";
import { encabezado, entrega, opciones, partidas } from "./fixture-plan-al-nt";

/* v45 · EL MODELO ÚNICO DE ALARMA (`src/lib/alarmas/`). Toda alarma —campana,
 * «Falta en …» del cierre, restricción aplicada— dice qué pasa, da un tip y
 * lleva a un control exacto; lo que bloquea va primero. Corre con
 * `npx tsx evals/datos/reglas-alarmas-unicas.ts`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const totales = { prendas: 0, subtotal: 0, iva: 0, total: 100 } as never;
const base: ContextoDeReglas = {
  encabezado: { ...encabezado, prioridad: 0, agente: "" } as never,
  partidas,
  totales,
  entrega,
  firma: null,
  opciones,
  pagos: [],
  erpConectado: false,
};

const alertas = [
  ...evaluarPedido(base),
  ...evaluarPedido({
    ...base,
    partidas: [],
    encabezado: { ...base.encabezado, cliente: "" },
  }),
];
const alarmas = alertas.map((a) => alarmaDeAlerta(a, partidas));
comprobar(
  "toda alerta de la campana dice qué pasa, da tip y lleva a un control",
  alarmas.length > 0 && alarmas.every(alarmaCompleta),
  alarmas
    .filter((a) => !alarmaCompleta(a))
    .map((a) => a.id)
    .join(", ") || `${alarmas.length} alarmas`,
);
comprobar(
  "el tip es verbo + objeto (empieza con mayúscula y no repite «Falta»)",
  alarmas.every((a) => /^[A-ZÁÉÍÓÚÑ¡]/.test(a.tip) && !/^Falta/.test(a.tip)),
);
comprobar(
  "toda alarma cita su origen",
  alarmas.every((a) => a.origen.regla && a.origen.cita),
);

const cli = alarmas.find((a) => a.id === "cierre.cliente");
comprobar(
  "sin cliente → bloque de cliente, al campo del nombre",
  cli?.destino.pantalla === "cliente" && cli.destino.control === "cliente-nombre",
);
const ag = lugarDelPunto("agente", partidas);
comprobar(
  "sin quién atiende → el chip del pie, en cualquier pantalla",
  ag.destino.pantalla === "aqui" && ag.destino.control === "pie-quien-atiende",
);
const vacio = alarmas.find((a) => a.id === "cierre.prendas");
comprobar(
  "pedido vacío → el buscador del catálogo",
  vacio?.destino.pantalla === "prendas" && vacio.destino.control === "buscador-de-prendas",
);
const erp = alarmas.find((a) => a.id === "erp.sin-respuesta");
comprobar("ERP sin respuesta → aviso que deja seguir", erp?.severidad === "importante");

/* Los motivos del cierre (`bloqueosConPaso`) → su punto y su lugar. */
comprobar(
  "motivo sin agente → agente",
  puntoDelBloqueo({ paso: "cliente", que: MOTIVO_SIN_AGENTE }, partidas) === "agente",
);
comprobar(
  "motivo de telas → telas",
  puntoDelBloqueo({ paso: "pedido", que: motivoDeTelas(false) }, partidas) === "telas",
);
comprobar(
  "firma → la casilla del consentimiento",
  alarmaDeBloqueo({ paso: "firma", que: "Falta la firma de aprobación del bordado." }, partidas)
    .destino.control === "consentimiento-casilla",
);
const bloqueos = bloqueosConPaso({
  encabezado: base.encabezado,
  partidas,
  totales,
  entrega,
  firma: null,
  incluirLogo: true,
  pagos: [],
  aCobrar: 0,
});
const deCierre = bloqueos.map((b) => alarmaDeBloqueo(b, partidas));
comprobar(
  "todo motivo de «Falta en …» es una alarma completa que bloquea",
  deCierre.every((a) => alarmaCompleta(a) && a.severidad === "bloquea"),
  `${deCierre.length} motivos`,
);

const n = alarmaDeNotificacion({
  id: 1,
  tipo: "restriccion",
  texto: "Ajusté el logotipo.",
  clave: "x",
  cuando: 0,
  leida: false,
  destino: { pantalla: "estudio", partidaId: "p1", clave: "0803Q6", control: "panel-del-tamano" },
});
comprobar(
  "restricción aplicada con destino → la posición de esa prenda",
  n.destino.partidaId === "p1" && n.destino.clave === "0803Q6" && alarmaCompleta(n),
);

const orden = ordenarAlarmas([
  { severidad: "aviso" as const },
  { severidad: "bloquea" as const },
  { severidad: "importante" as const },
]).map((a) => a.severidad);
comprobar("lo que bloquea va primero", orden.join(",") === "bloquea,importante,aviso");

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
