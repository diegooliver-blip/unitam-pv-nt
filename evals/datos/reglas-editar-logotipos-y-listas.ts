import {
  fechaCorta,
  partidasConLista,
  registrarCambioDeLista,
  textoDeTotales,
  textoDelCambio,
} from "@/lib/bitacora-de-listas";
import { nombreDelLogotipo, textoParaQuitarLogotipo } from "@/lib/acciones-de-logotipo";
import { calcularTotales, type Opciones, type Partida } from "@/lib/calculo";
import { conLista } from "@/lib/precio-de-partida";
import { AGENTE_FIJO } from "@/lib/erp/hardcodes";
import { PRENDAS } from "@/lib/catalogo-oficial";

/* MEJORAS-2026-10-14 §2 · Editar logotipos, tamaños y listas: la bitácora del
 * cambio de lista (totales del carrito, quién, cuándo) y la pregunta de
 * «Eliminar» que nombra el logotipo, la prenda y la posición. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const OPC: Opciones = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};

/* Una prenda real cotizable, para que los precios salgan de la lista oficial. */
const prenda = PRENDAS.find((x) => x.cotizable)!;
const base: Partida = {
  id: "p1",
  grupo: "p1",
  modelo: prenda.sku,
  descripcion: prenda.descripcion,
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
      sku: prenda.sku,
      talla: prenda.tallas[0] ?? "M",
      cantidad: 10,
      precio: 0,
      elecciones: {},
    } as unknown as Partida["renglones"][number],
  ],
} as Partida;
const partidas = conLista([base], "MENUDEO");

console.log("\nEl cambio de lista se anota con los totales del carrito");
const ahora = new Date(2026, 9, 14, 12, 40);
const c = registrarCambioDeLista({
  partidas,
  opciones: OPC,
  sucursal: "NORTE",
  alcance: "pedido",
  anterior: "MENUDEO",
  nueva: "MAYOREO",
  ahora,
})!;
comprobar("hay entrada", c != null);
comprobar("quién es el agente fijo", c.quien === AGENTE_FIJO, c.quien);
comprobar("cuándo en ISO", c.cuando === ahora.toISOString(), c.cuando);
const antes = calcularTotales(partidas, OPC, "NORTE").total;
const despues = calcularTotales(conLista(partidas, "MAYOREO"), OPC, "NORTE").total;
comprobar("total anterior = calcularTotales", c.totalAnterior === antes, `${c.totalAnterior}`);
comprobar(
  "total nuevo = calcularTotales con la lista nueva",
  c.totalNuevo === despues,
  `${c.totalNuevo}`,
);
comprobar("MAYOREO no cuesta más que MENUDEO", c.totalNuevo <= c.totalAnterior);
comprobar(
  "texto de totales",
  /^Total anterior \$[\d,.]+ → nuevo \$[\d,.]+$/.test(textoDeTotales(c)),
  textoDeTotales(c),
);
comprobar(
  "línea de bitácora",
  textoDelCambio(c) === "Cambió de MENUDEO a MAYOREO · 14 oct 12:40",
  textoDelCambio(c),
);
comprobar(
  "con motivo y alcance",
  textoDelCambio({ ...c, alcance: "bordado", motivo: " cliente frecuente " }) ===
    "Cambió de MENUDEO a MAYOREO · bordado · 14 oct 12:40 · cliente frecuente",
);
comprobar("fecha inválida no truena", fechaCorta("x") === "");

console.log("\nSin prendas o sin cambio no se anota");
comprobar(
  "pedido vacío",
  registrarCambioDeLista({
    partidas: [],
    opciones: OPC,
    sucursal: "NORTE",
    alcance: "pedido",
    anterior: "MENUDEO",
    nueva: "MAYOREO",
  }) === null,
);
comprobar(
  "misma lista",
  registrarCambioDeLista({
    partidas,
    opciones: OPC,
    sucursal: "NORTE",
    alcance: "pedido",
    anterior: "MENUDEO",
    nueva: "MENUDEO",
  }) === null,
);

console.log("\nLista de una prenda o de su bordado: sólo esa partida");
const otra = { ...partidas[0]!, id: "p2" };
const dos = [partidas[0]!, otra];
const r = partidasConLista(dos, "bordado", "MAYOREO", "p2");
comprobar("la otra no cambia", r[0] === dos[0]);
comprobar(
  "el bordado lleva su lista",
  r[1]!.listaBordado === "MAYOREO" && r[1]!.lista === "MENUDEO",
);
const rp = partidasConLista(dos, "prenda", "MAYOREO", "p2");
comprobar("la prenda se recotiza", rp[1]!.lista === "MAYOREO" && rp[0]!.lista === "MENUDEO");

console.log("\nEliminar pregunta qué logo y dónde");
comprobar(
  "nombre: la descripción del alta",
  nombreDelLogotipo({
    arteDelCliente: true,
    logo: "ARTE-CLIENTE",
    descripcion: "IMSS GOBIERNO",
  }) === "IMSS GOBIERNO",
);
comprobar(
  "nombre: clave del catálogo",
  nombreDelLogotipo({ arteDelCliente: false, logo: "LG123" }) === "LG123",
);
const t = textoParaQuitarLogotipo({
  logo: "IMSS GOBIERNO",
  posiciones: ["Pecho izquierdo"],
  prenda: "POLO PIQUE",
  talla: "M",
});
comprobar(
  "texto",
  t === "¿Quitar el logotipo IMSS GOBIERNO de pecho izquierdo de la prenda POLO PIQUE · talla M?",
  t,
);
comprobar(
  "ya generado avisa",
  textoParaQuitarLogotipo({
    logo: "X",
    posiciones: ["Manga"],
    prenda: "",
    generado: true,
  }).endsWith("habrá que generar y firmar otra vez."),
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
