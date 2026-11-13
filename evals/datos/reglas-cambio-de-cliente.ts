import { readFileSync } from "node:fs";
import { encabezadoDesdeFicha, encabezadoSinCliente } from "@/lib/erp/ficha-del-cliente";
import type { FichaClienteDelErp } from "@/lib/erp/contrato-bridge";

/* CAMBIAR DE CLIENTE EMPIEZA EN BLANCO (auditoría, 2026-11-12).
 *
 * `setEncabezado` fusiona (`{ ...e, ...p }`, pedido-erp.tsx): lo que el
 * parche no trae se queda. Elegir a B después de A dejaba el RFC, correo,
 * teléfono, régimen, uso CFDI, plazo y la clave de A cuando B no los traía.
 * Aquí se simula esa fusión y se exige que de A no quede nada. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const fusionar = <T extends object>(e: T, ...ps: Partial<T>[]): T =>
  ps.reduce<T>((acc, p) => ({ ...acc, ...p }), e);

/* Cliente A elegido, con todo lo que trae su ficha. */
const conA = {
  cliente: "CLIENTE A",
  clienteClave: "CLAVEA",
  rfc: "AAA010101AAA",
  correo: "a@ejemplo.mx",
  telefono: "8331234567",
  regimenFiscal: "601 · General de Ley Personas Morales",
  usoCfdi: "G03 · Gastos en general",
  tipoPersona: "MORAL",
  condicionPago: "30 DIAS",
  lista: "DISTRIBUIDOR",
  registrado: true,
  factura: true as boolean | null,
  listasHabilitadas: ["MENUDEO", "DISTRIBUIDOR"] as string[] | undefined,
  prioridad: 20 as number | null | undefined,
  agente: "AGENTE",
  sucursal: "PRUEBAS",
  ordenCompra: "OC-1",
};

const sin = encabezadoSinCliente();
const enBlanco = fusionar(conA, sin);
const dependientes = [
  "clienteClave",
  "rfc",
  "correo",
  "telefono",
  "regimenFiscal",
  "usoCfdi",
  "tipoPersona",
] as const;
for (const k of dependientes) {
  comprobar(`«${k}» queda vacío al soltar al cliente`, enBlanco[k] === "", String(enBlanco[k]));
}
comprobar("el plazo vuelve a CONTADO", enBlanco.condicionPago === "CONTADO");
comprobar("la lista vuelve a MENUDEO", enBlanco.lista === "MENUDEO");
comprobar("deja de estar «registrado»", enBlanco.registrado === false);
comprobar("«¿factura?» vuelve a sin preguntar", enBlanco.factura === null);
comprobar(
  "listas habilitadas y prioridad se olvidan",
  enBlanco.listasHabilitadas === undefined && enBlanco.prioridad === undefined,
);
comprobar(
  "nombre, agente, sucursal y orden de compra no se tocan",
  enBlanco.cliente === "CLIENTE A" &&
    enBlanco.agente === "AGENTE" &&
    enBlanco.sucursal === "PRUEBAS" &&
    enBlanco.ordenCompra === "OC-1",
);
comprobar("cada llamada da un parche nuevo", encabezadoSinCliente() !== sin);

/* B llega del ERP sin correo, sin plazo, sin régimen ni RFC: el pedido NO
 * lleva los de A. Es la misma secuencia que `elegirDelErp` + la ficha. */
const fichaB = {
  clave: "CLAVEB",
  nombre: "CLIENTE B",
  rfc: null,
  regimen: null,
  usoCfdi: null,
  telefono: null,
  correo: null,
  plazo: null,
  prioridad: 0,
  distribuidor: false,
  listaPreferida: null,
} as unknown as FichaClienteDelErp;
const conB = fusionar(
  conA,
  { ...encabezadoSinCliente(), cliente: "CLIENTE B", clienteClave: "CLAVEB", registrado: true },
  encabezadoDesdeFicha(fichaB),
);
comprobar("B no hereda el RFC de A", conB.rfc === "", conB.rfc);
comprobar("B no hereda el correo de A", conB.correo === "", conB.correo);
comprobar("B no hereda el teléfono de A", conB.telefono === "", conB.telefono);
comprobar("B no hereda el régimen de A", conB.regimenFiscal === "");
comprobar("B no hereda el uso CFDI de A", conB.usoCfdi === "");
comprobar("B no hereda el plazo de A", conB.condicionPago === "CONTADO", conB.condicionPago);
comprobar("B lleva su clave, no la de A", conB.clienteClave === "CLAVEB");
comprobar("B no queda en la lista DISTRIBUIDOR de A", conB.lista !== "DISTRIBUIDOR", conB.lista);

/* La pantalla usa el parche en los cuatro caminos y ya no arrastra lo viejo. */
const p1 = readFileSync("src/components/flujo/Paso1Cliente.tsx", "utf8");
comprobar(
  "Paso1Cliente aplica el parche en blanco (elegir del ERP, del índice y soltar)",
  (p1.match(/\.\.\.encabezadoSinCliente\(\)/g) ?? []).length >= 3,
);
comprobar("ya no hay `?? e.rfc` ni `rfc: e.rfc`", !/\?\? e\.rfc|rfc: e\.rfc/.test(p1));
comprobar("ya no hay `c[1] || e.clienteClave`", !/c\[1\] \|\| e\.clienteClave/.test(p1));
comprobar(
  "el cliente ficticio de demo ya no sale en la búsqueda",
  !p1.includes('from "@/lib/clientes-demo"'),
);
comprobar(
  "las listas del cliente ya no van por la server fn de la API v1 (503 en producción)",
  !/@\/server\/erp\/clientes/.test(p1) && /bridge\.listasDelCliente/.test(p1),
);
comprobar(
  "la respuesta de listas se tira si ya es otro cliente",
  /fichaPedida\.current !== clave\) return/.test(p1),
);
comprobar(
  "una búsqueda que falla no dice «no está en la base»",
  /fallaLaBusqueda/.test(p1) && /No pude buscar en la base de clientes/.test(p1),
);
comprobar(
  "una ficha que no se pudo leer no dice «Sin correo registrado»",
  /No pude consultar el ERP/.test(p1),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nCambio de cliente: todas pasan.");
process.exit(fallas ? 1 : 0);
