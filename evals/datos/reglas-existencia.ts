import {
  disponibleDe,
  estadoDeCantidad,
  faltaExistencia,
  motivoExistencia,
  proximaEntrada,
  sinVerificar,
  sucursalEsLibre,
  type Disponibilidad,
} from "@/lib/existencia";
import type { Partida, RenglonTalla } from "@/lib/calculo";

/* R1 y R2 · Existencia.
 *
 * Los casos salen de Unitam.Core/Pedidos/Models/ValidarInventario.cs del ERP,
 * leído el 2026-09-11. No son casos inventados: son los dos que el ERP evalúa.
 *
 *   npm run datos:probar:existencia
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const renglon = (talla: string, cantidad: number, d?: Disponibilidad): RenglonTalla => ({
  sku: `SKU-${talla}`,
  talla,
  cantidad,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones: {},
  ...(d ? { disponibilidad: d } : {}),
});

const partida = (r: RenglonTalla[]): Partida => ({
  id: "p1",
  grupo: "G",
  modelo: "M",
  descripcion: "D",
  color: "BLANCO",
  genero: "CABALLERO",
  material: "",
  mangaBase: "Corta",
  lista: "MENUDEO",
  mc: false,
  renglones: r,
  express: false,
  costoCintas: 0,
});

console.log("\nR1 · no se toma más de lo que hay");

// El caso literal del ERP: "Partida 003 - Talla M: 12/7"
const seExcede = [partida([renglon("M", 12, { existencia: 7, deTienda: 0, deTraspaso: 0 })])];
const f1 = faltaExistencia(seExcede, null);
comprobar("12 piezas contra 7 de existencia es falta", f1.length === 1);
comprobar(
  "y dice las dos cifras",
  f1[0]?.pedido === 12 && f1[0]?.hay === 7,
  `${f1[0]?.pedido}/${f1[0]?.hay}`,
);
comprobar(
  "el motivo se lee en palabras, no como 12/7",
  motivoExistencia(f1).includes("se piden 12 y hay 7"),
  motivoExistencia(f1),
);

const justo = [partida([renglon("M", 7, { existencia: 7, deTienda: 0, deTraspaso: 0 })])];
comprobar(
  "7 contra 7 alcanza: el ERP compara con >, no con >=",
  faltaExistencia(justo, null).length === 0,
);

// El traspaso SUMA contra la existencia del almacén, no la sustituye.
const conTraspaso = [partida([renglon("M", 10, { existencia: 8, deTienda: 0, deTraspaso: 3 })])];
comprobar(
  "el traspaso cuenta contra la existencia del almacén",
  faltaExistencia(conTraspaso, null).length === 1,
);

console.log("\nR2 · tomar de tienda solo en sucursal libre");

const deTienda = [partida([renglon("M", 5, { existencia: 2, deTienda: 3, deTraspaso: 0 })])];
comprobar(
  "sucursal NO libre: tomar de tienda es falta",
  faltaExistencia(deTienda, false).some((x) => x.porTienda),
);
comprobar(
  "sucursal libre: tomar de tienda se permite",
  faltaExistencia(deTienda, true).length === 0,
);
comprobar(
  "sucursal desconocida: no se acusa a nadie",
  faltaExistencia(deTienda, null).length === 0,
);

console.log("\nSin feed de inventario");

const sinDato = [partida([renglon("M", 40), renglon("G", 5)])];
comprobar("sin dato no hay faltantes inventados", faltaExistencia(sinDato, null).length === 0);
comprobar(
  "pero sí se cuentan los renglones sin verificar",
  sinVerificar(sinDato) === 2,
  `${sinVerificar(sinDato)}`,
);
comprobar(
  "un renglón en cero no cuenta como pendiente de verificar",
  sinVerificar([partida([renglon("M", 0)])]) === 0,
);
comprobar("SucLib sigue siendo PENDIENTE y lo dice", sucursalEsLibre("EJERCITO") === null);

console.log("\nEl semáforo de la pantalla");
comprobar("sin dato → sin verificar", estadoDeCantidad(5, undefined, null) === "sin-verificar");
comprobar(
  "con existencia suficiente → en almacén",
  estadoDeCantidad(3, { existencia: 9, deTienda: 0, deTraspaso: 0 }, null) === "en-almacen",
);
comprobar(
  "tomando de tienda en sucursal libre → de tienda",
  estadoDeCantidad(5, { existencia: 2, deTienda: 3, deTraspaso: 0 }, true) === "de-tienda",
);
comprobar(
  "tomando de tienda sin permiso → no alcanza",
  estadoDeCantidad(5, { existencia: 2, deTienda: 3, deTraspaso: 0 }, false) === "insuficiente",
);
comprobar(
  "pidiendo de más → no alcanza",
  estadoDeCantidad(12, { existencia: 7, deTienda: 0, deTraspaso: 0 }, null) === "insuficiente",
);

console.log("\nAsignado y disponible - Spu_ExistenciaxSuc del ERP");

// Lo asignado ya tiene dueno: validar contra la existencia bruta vende dos
// veces la misma prenda.
const conAsignado = [
  partida([renglon("M", 8, { existencia: 10, asignado: 6, deTienda: 0, deTraspaso: 0 })]),
];
comprobar(
  "8 piezas contra 10 de existencia pero 6 asignadas: no alcanza",
  faltaExistencia(conAsignado, null).length === 1,
);
comprobar(
  "y el faltante reporta lo DISPONIBLE, no lo bruto",
  faltaExistencia(conAsignado, null)[0]?.hay === 4,
  String(faltaExistencia(conAsignado, null)[0]?.hay),
);
comprobar(
  "disponibleDe resta lo asignado",
  disponibleDe({ existencia: 10, asignado: 6, deTienda: 0, deTraspaso: 0 }) === 4,
);
comprobar(
  "lo asignado nunca deja el disponible en negativo",
  disponibleDe({ existencia: 3, asignado: 9, deTienda: 0, deTraspaso: 0 }) === 0,
);

console.log("\nLo que viene en camino - segunda tabla del SP");
const enCamino = {
  existencia: 2,
  asignado: 0,
  deTienda: 0,
  deTraspaso: 0,
  enProduccion: [
    { op: "OP-2", fecha: "2026-10-20", cantidad: 30 },
    { op: "OP-1", fecha: "2026-09-30", cantidad: 5 },
  ],
};
comprobar("para 4 que faltan basta la OP mas proxima", proximaEntrada(enCamino, 4)?.op === "OP-1");
comprobar(
  "para 20 que faltan hay que esperar a la segunda",
  proximaEntrada(enCamino, 20)?.op === "OP-2",
);
comprobar("si no alcanza ni con todo, no promete nada", proximaEntrada(enCamino, 500) === null);
comprobar(
  "el motivo dice CUANDO entra, no solo que no hay",
  motivoExistencia(faltaExistencia([partida([renglon("M", 10, enCamino)])], null)).includes(
    "entran",
  ),
);

console.log(fallas === 0 ? "\nExistencia: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
