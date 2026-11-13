import type { Partida } from "@/lib/calculo";
import {
  alertasParaReno,
  evaluarPedido,
  pendientesPorPaso,
  REGLAS,
  type ContextoDeReglas,
} from "@/lib/reglas/catalogo";
import { encabezado, entrega, opciones, partidas } from "./fixture-plan-al-nt";

/* 2026-10-14 · Puntos 4 y 9: TODAS las reglas que avisan o frenan viven en un
 * catálogo (`src/lib/reglas/catalogo.ts`); cada alerta dice qué, por qué y
 * cómo; sin ERP nada se congela (sólo avisa); una lista no habilitada frena. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const totales = { prendas: 0, subtotal: 0, iva: 0, total: 0 } as never;
const base: ContextoDeReglas = {
  encabezado: { ...encabezado, prioridad: 0 } as never,
  partidas,
  totales,
  entrega,
  firma: null,
  opciones,
  pagos: [],
  erpConectado: true,
};

comprobar(
  "cada regla del catálogo tiene id, descripción y cita",
  REGLAS.length >= 4 && REGLAS.every((r) => r.id && r.descripcion && r.cita),
  REGLAS.map((r) => r.id).join(", "),
);
comprobar(
  "los ids de regla no se repiten",
  new Set(REGLAS.map((r) => r.id)).size === REGLAS.length,
);

const alertas = evaluarPedido(base);
comprobar(
  "toda alerta dice qué, por qué y cómo",
  alertas.length > 0 && alertas.every((a) => a.que && a.porque && a.como),
  `${alertas.length} alertas`,
);
comprobar(
  "los ids de alerta no se repiten",
  new Set(alertas.map((a) => a.id)).size === alertas.length,
);

const vacio = evaluarPedido({
  ...base,
  partidas: [],
  encabezado: { ...base.encabezado, cliente: "" },
});
comprobar(
  "pedido sin cliente ni prendas: frena en cliente y en prendas",
  vacio.some((a) => a.paso === "cliente" && a.nivel === "bloquea") &&
    vacio.some((a) => a.paso === "prendas" && a.nivel === "bloquea"),
);

const sinErp = evaluarPedido({ ...base, erpConectado: false });
const inventario = sinErp.find((a) => a.id === "erp.sin-respuesta");
comprobar(
  "ERP sin respuesta: «Inventario sin verificar» como aviso, no bloqueo",
  inventario?.nivel === "aviso" && /Inventario sin verificar/.test(inventario.que),
);
comprobar(
  "sin ERP en el piloto (null): no se avisa nada de inventario",
  !evaluarPedido({ ...base, erpConectado: null }).some((a) => a.id === "erp.sin-respuesta"),
);

const conDistribuidor = partidas.map((p, i) =>
  i === 0 ? ({ ...p, lista: "DISTRIBUIDOR" } as Partida) : p,
);
const lista = evaluarPedido({ ...base, partidas: conDistribuidor }).find(
  (a) => a.regla === "linea" && /DISTRIBUIDOR/.test(a.porque),
);
comprobar(
  "cliente de prioridad 0 con DISTRIBUIDOR en una prenda: frena en prendas",
  lista?.nivel === "bloquea" && lista.paso === "prendas",
  lista?.porque,
);

const registrado: ContextoDeReglas = {
  ...base,
  encabezado: { ...base.encabezado, registrado: true } as never,
};
const solo = evaluarPedido(registrado).find((a) => a.regla === "listas-solo-prenda");
comprobar(
  "APROMOCION del cliente registrado se avisa como «sólo para prendas» (info)",
  solo?.nivel === "info" && /APROMOCION/.test(solo.que),
);
const nuevo: ContextoDeReglas = {
  ...base,
  encabezado: { ...base.encabezado, registrado: false } as never,
};
comprobar(
  "cliente NUEVO: sin aviso de APROMOCION (auditoría 2026-11-14)",
  !evaluarPedido(nuevo).some((a) => a.regla === "listas-solo-prenda"),
);

const cuenta = pendientesPorPaso(vacio);
comprobar(
  "el contador por paso cuenta lo que frena",
  cuenta.cliente >= 1 && cuenta.prendas >= 1,
  JSON.stringify(cuenta),
);
comprobar(
  "RENO recibe una línea por alerta",
  alertasParaReno(alertas).length === alertas.length &&
    alertasParaReno(alertas).every((l) => /^\[(info|aviso|bloquea)\] /.test(l)),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nCatálogo de reglas: todas pasan.");
process.exit(fallas ? 1 : 0);
