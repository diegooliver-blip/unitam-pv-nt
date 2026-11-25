import {
  aplicarEnFila,
  filaDeSeleccion,
  filaVecina,
  filasDePartida,
  gruposDelMenu,
  medidaEnTextoDelTamano,
  paraLevantarDelEstudio,
  parcheDeTamano,
  posicionConMedidaDelErp,
  precioPorPieza,
} from "@/lib/menu-de-tamano";
import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import { cmDeTamano, precioBordado, type PosicionPrevia } from "@/lib/bordado";
import { formatoMXN } from "@/lib/precios";
import { sinPrecio, TIPOS_LOGO } from "@/lib/variantes-logo";

/* El menú de tamaño del estudio (sub-paso 4.3): agrupado de tallas, selección,
 * escritura por fila y el pedido grande. Lógica pura de `menu-de-tamano.ts`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const EL = {
  modo: "imagen",
  logo: "LOGO1",
  logoNombre: "",
  arteDelCliente: false,
  tamano: "mediano",
  tipo: "Bordado",
  texto: { texto: "" },
  generado: false,
} as unknown as Eleccion;

function renglon(sku: string, talla: string, cantidad: number, el: Record<string, Eleccion>) {
  return { sku, talla, cantidad, elecciones: el } as unknown as RenglonTalla;
}
function partida(id: string, renglones: RenglonTalla[]): Partida {
  return { id, modelo: id, descripcion: `Prenda ${id}`, renglones } as unknown as Partida;
}

console.log("\nLas tallas con la misma elección van en una sola fila");
const p1 = partida("P1", [
  renglon("S1", "S", 2, { PI: EL, ES: { ...EL, tamano: "grande" } }),
  renglon("S2", "M", 3, { PI: EL, ES: { ...EL, tamano: "grande" } }),
  renglon("S3", "L", 1, { PI: EL, ES: { ...EL, tamano: "grande" } }),
  renglon("S4", "XL", 0, { PI: { ...EL, tamano: "chico" } }),
]);
const f1 = filasDePartida(p1);
comprobar("dos posiciones, dos filas", f1.length === 2, String(f1.length));
comprobar("la fila del pecho junta las tres tallas vivas", f1[0].skus.join() === "S1,S2,S3");
comprobar("y suma sus piezas", f1[0].piezas === 6, String(f1[0].piezas));
comprobar("cubre todas: una sola decisión", f1[0].todas);
comprobar("la talla con 0 piezas no cuenta", !f1.some((f) => f.skus.includes("S4")));

console.log("\nUna posición sin logotipo ni texto no es fila (la gorra, 2026-10-27)");
const vacia = { ...EL, logo: "" } as Eleccion;
const fv = filasDePartida(
  partida("PV", [renglon("G1", "UN", 4, { PI: vacia, FC: EL, ES: { ...EL, sinPosicion: true } })]),
);
comprobar(
  "sólo queda la que lleva logotipo",
  fv.map((f) => f.clave).join() === "FC",
  fv.map((f) => f.clave).join(),
);

console.log("\nSi una talla difiere, tiene fila propia");
const p2 = partida("P2", [
  renglon("A", "S", 1, { PI: EL }),
  renglon("B", "M", 1, { PI: { ...EL, tamano: "grande" } }),
  renglon("C", "L", 1, { PI: EL }),
]);
const f2 = filasDePartida(p2);
comprobar("dos filas en la misma posición", f2.length === 2, String(f2.length));
comprobar("S y L juntas, M sola", f2[0].skus.join() === "A,C" && f2[1].skus.join() === "B");
comprobar(
  "ninguna cubre todas",
  f2.every((f) => !f.todas),
);
comprobar(
  "cambiar sólo la nota también separa",
  filasDePartida(
    partida("N", [
      renglon("A", "S", 1, { PI: EL }),
      renglon("B", "M", 1, { PI: { ...EL, nota: "arriba" } }),
    ]),
  ).length === 2,
);
comprobar(
  "`generado` no separa",
  filasDePartida(
    partida("G", [
      renglon("A", "S", 1, { PI: EL }),
      renglon("B", "M", 1, { PI: { ...EL, generado: true } }),
    ]),
  ).length === 1,
);

console.log("\naplicarEnFila escribe como setEleccion");
const todas = aplicarEnFila(f1[0], { tamano: "chico" });
comprobar(
  "fila de todas las tallas: una llamada sin soloEsta",
  todas.length === 1 && !todas[0].soloEsta && todas[0].posicion === "PI",
);
const parcial = aplicarEnFila(f2[0], { tamano: "chico" });
comprobar(
  "fila parcial: una llamada por talla, con soloEsta",
  parcial.length === 2 &&
    parcial.every((l) => l.soloEsta) &&
    parcial.map((l) => l.sku).join() === "A,C",
);

console.log("\nSelección y vecina");
const g = gruposDelMenu([p1, p2], { partidaId: "P2", clave: "PI", sku: "B" });
comprobar(
  "la selección cae en la fila de su talla",
  filaDeSeleccion(g, { partidaId: "P2", clave: "PI", sku: "B" })?.skus.join() === "B",
);
comprobar(
  "talla sin fila: la primera de la posición",
  filaDeSeleccion(g, { partidaId: "P2", clave: "PI", sku: "Z" })?.skus.join() === "A,C",
);
comprobar(
  "partida desconocida: la primera fila del menú",
  filaDeSeleccion(g, { partidaId: "X", clave: "PI", sku: "A" })?.id === g[0].filas[0].id,
);
const primera = g[0].filas[0];
comprobar(
  "la vecina de la última de P1 es la primera de P2",
  filaVecina(g, g[0].filas[1].id, 1)?.partidaId === "P2",
);
comprobar("en la orilla no da la vuelta", filaVecina(g, primera.id, -1) === null);

console.log("\nUn pedido de 50 piezas no es una página infinita");
const muchas = Array.from({ length: 10 }, (_, i) =>
  partida(`M${i}`, [
    renglon(`M${i}a`, "M", 3, { PI: EL }),
    renglon(`M${i}b`, "L", 2, { PI: EL, ES: EL }),
  ]),
);
const gm = gruposDelMenu(muchas, { partidaId: "M7", clave: "PI", sku: "M7a" });
comprobar("50 piezas en 10 prendas", gm.reduce((s, x) => s + x.piezas, 0) === 50);
comprobar(
  "sólo la prenda seleccionada va abierta",
  gm
    .filter((x) => x.abierto)
    .map((x) => x.partidaId)
    .join() === "M7",
);
comprobar(
  "sin selección, la primera",
  gruposDelMenu(muchas, null).filter((x) => x.abierto).length === 1,
);
comprobar("con una sola prenda, abierta", gruposDelMenu([p1], null)[0].abierto);
comprobar(
  "prendas sin bordado no ocupan lugar",
  gruposDelMenu([partida("V", [renglon("v", "M", 4, {})])], null).length === 0,
);

console.log("\nLo que sale de Editor.tsx da lo mismo");
const pos = {
  clave: "PI",
  nombre: "Pecho izquierdo",
  descripcion: "",
  maxCm: 10,
} as unknown as PosicionPrevia;
/* Tres medidas (Diego, 2026-11-25 noche): Chico ≤ 13, Mediano ≤ 20, Grande ≤ 28
 * por lado mayor, acotados al máximo de la posición. En una de 10 cm sólo
 * existe Chico: el Mediano que traiga la elección enseña el cm del Chico (10). */
comprobar(
  "sin ajuste, la medida es la del tamaño (posición de 18: Mediano = 18)",
  medidaEnTextoDelTamano(EL, { ...pos, maxCm: 18 } as PosicionPrevia) ===
    `${cmDeTamano({ ...pos, maxCm: 18 } as PosicionPrevia, "mediano")} cm` &&
    medidaEnTextoDelTamano(EL, { ...pos, maxCm: 18 } as PosicionPrevia) === "18 cm",
);
comprobar(
  "posición de 10: Mediano no existe, se enseña el Chico (10 cm)",
  cmDeTamano(pos, "mediano") === null && medidaEnTextoDelTamano(EL, pos) === "10 cm",
);
const P = (maxCm: number) => ({ ...pos, maxCm }) as PosicionPrevia;
comprobar(
  "pecho (aro 13): sólo Chico 13; Mediano y Grande no existen",
  cmDeTamano(P(13), "chico") === 13 &&
    cmDeTamano(P(13), "mediano") === null &&
    cmDeTamano(P(13), "grande") === null,
);
comprobar(
  "espalda (28): Chico 13 · Mediano 20 · Grande 28; de 36: Grande se queda en 28",
  cmDeTamano(P(28), "chico") === 13 &&
    cmDeTamano(P(28), "mediano") === 20 &&
    cmDeTamano(P(28), "grande") === 28 &&
    cmDeTamano(P(36), "grande") === 28,
);
comprobar(
  "sin maxCm, «sin medida»",
  medidaEnTextoDelTamano(EL, { ...pos, maxCm: undefined } as PosicionPrevia) === "sin medida",
);
comprobar(
  "posicionConMedidaDelErp pone el maxCm del ERP",
  posicionConMedidaDelErp(pos, 12).maxCm === 12,
);
comprobar("y sin dato deja la de siempre", posicionConMedidaDelErp(pos, null) === pos);
const t = TIPOS_LOGO.find((x) => !sinPrecio(x, "Mediano")) ?? "Bordado";
const pp = precioPorPieza(t, "mediano", "MENUDEO");
comprobar(
  "precio por pieza = precioBordado",
  pp.texto === formatoMXN(precioBordado(t, "mediano", "MENUDEO")),
  pp.texto,
);
const sp = TIPOS_LOGO.flatMap((x) =>
  (["chico", "mediano", "grande"] as const).map((z) => [x, z] as const),
).find(([x, z]) => sinPrecio(x, z === "chico" ? "Chico" : z === "mediano" ? "Mediano" : "Grande"));
if (sp)
  comprobar("sin precio se dice", precioPorPieza(sp[0], sp[1], "MENUDEO").texto === "sin precio");
let llamado = false;
const parche = parcheDeTamano(EL, pos, "grande", () => ((llamado = true), {} as never));
comprobar(
  "sin ajuste el parche sólo cambia el tamaño",
  parche.tamano === "grande" && !("arte" in parche) && !llamado,
);

console.log("\n«Para levantar»: sólo lo obligatorio, de las reglas que bloquean el cierre");
const pl = partida("PL", [renglon("S1", "S", 2, { PI: { ...EL, lista: "MENUDEO" } as Eleccion })]);
(pl as unknown as { lista: string }).lista = "MENUDEO";
const lv = paraLevantarDelEstudio([pl]);
const ids = lv.map((l) => l.id);
comprobar(
  "trae posición, precio, bordado posible y generar",
  ["posicion", "precio", "posible", "generar"].every((i) => ids.includes(i as never)),
  ids.join(),
);
/* Generar es opcional desde el 2026-11-14 (Diego): se informa, no detiene. */
comprobar(
  "sin generar: «generar» no detiene y lo dice",
  lv.find((l) => l.id === "generar")?.listo === true &&
    /sin generar/.test(lv.find((l) => l.id === "generar")?.detalle ?? ""),
);
comprobar("con posición: «posición» lista", lv.find((l) => l.id === "posicion")?.listo === true);
comprobar(
  "la autorización del logotipo NO es obligatoria (no está)",
  !lv.some((l) => /autoriz/i.test(l.titulo)),
);
const gen = paraLevantarDelEstudio([
  partida("PG", [renglon("S1", "S", 2, { PI: { ...EL, generado: true } as Eleccion })]),
]);
comprobar("generado: «generar» listo", gen.find((l) => l.id === "generar")?.listo === true);
comprobar(
  "cada falta dice por qué",
  lv.every((l) => l.listo || l.detalle.length > 0),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
