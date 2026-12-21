import { readFileSync } from "node:fs";
import {
  calcularTotales,
  importeDe,
  importeDeRenglon,
  subtotalPrendasDe,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { redondear } from "@/lib/centavos";
import { SUCURSALES_IVA_8, tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";

/* EL IMPORTE POR TALLA DEL CARRITO (sucursal, 2026-12-21).
 *
 * El carrito enseña, por cada talla, cuatro cifras en su lugar: talla · piezas
 * · precio de una pieza · importe. El importe NO se multiplica en la pantalla:
 * sale de `importeDeRenglon` (`calculo.ts`), el mismo sumando con el que
 * `subtotalPrendasDe` arma la parte de prenda de `importeDe`. Aquí se fija:
 *   1. cada talla con su precio (las extendidas cuestan más) da su importe;
 *   2. la suma de los renglones es la parte de prenda de la partida y del pie;
 *   3. el bordado y los cargos no entran al importe por talla;
 *   4. el importe por talla va sin IVA: no cambia con la sucursal (8 % o 16 %);
 *   5. 99 piezas y más de $10,000 salen exactos;
 *   6. la pantalla usa el helper y no hace la cuenta por su lado. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const OPC = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: true,
};

const renglon = (talla: string, cantidad: number, precio: number): RenglonTalla => ({
  sku: `S-${talla}`,
  talla,
  cantidad,
  precio,
  manga: "Original",
  recorte: false,
  elecciones: {},
});

const partida = (renglones: RenglonTalla[], id = "p1"): Partida => ({
  id,
  grupo: "G",
  modelo: "M",
  descripcion: "Polo",
  color: "BLANCO",
  genero: "CABALLERO",
  material: "",
  mangaBase: "Corta",
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones,
});

const centavos = (n: number) => Math.round(n * 100);

console.log("\nCuatro tallas con precio distinto (las extendidas cuestan más)");
const cuatro = partida([
  renglon("M", 3, 289),
  renglon("G", 5, 289),
  renglon("2XL", 2, 318.5),
  renglon("3XL", 1, 347.25),
]);
const esperados = [867, 1445, 637, 347.25];
cuatro.renglones.forEach((r, i) => {
  comprobar(
    `talla ${r.talla}: ${r.cantidad} × ${r.precio} = ${esperados[i]}`,
    centavos(importeDeRenglon(r)) === centavos(esperados[i]!),
    String(importeDeRenglon(r)),
  );
});
const suma = cuatro.renglones.reduce((a, r) => a + importeDeRenglon(r), 0);
comprobar(
  "la suma de las tallas es la parte de prenda de la partida",
  suma === subtotalPrendasDe(cuatro),
  `${suma} vs ${subtotalPrendasDe(cuatro)}`,
);
comprobar(
  "sin bordado ni cargos, es también el importe de la partida",
  suma === importeDe(cuatro, OPC),
  `${suma} vs ${importeDe(cuatro, OPC)}`,
);
comprobar("y son $3,296.25", centavos(suma) === 329625, String(suma));

console.log("\nLo que es de la partida no entra en la talla");
const conCintas: Partida = { ...cuatro, costoCintas: 150 };
comprobar(
  "las cintas suben el importe de la partida",
  importeDe(conCintas, OPC) === suma + 150,
  String(importeDe(conCintas, OPC)),
);
comprobar(
  "pero no el de ninguna talla",
  conCintas.renglones.reduce((a, r) => a + importeDeRenglon(r), 0) === suma,
);
comprobar(
  "la talla sólo mira sus piezas y su precio",
  importeDeRenglon({ cantidad: 3, precio: 289 }) === importeDeRenglon(cuatro.renglones[0]!),
);
comprobar("una talla en 0 piezas importa 0", importeDeRenglon(renglon("CH", 0, 289)) === 0);

console.log("\nEl pie sale de los totales, con el IVA de la sucursal");
const frontera = Object.keys(SUCURSALES_IVA_8)[0]!;
for (const [sucursal, tasa] of [
  ["EJERCITO", 0.16],
  [frontera, 0.08],
] as const) {
  comprobar(
    `${sucursal} cobra ${tasa * 100} %`,
    tasaIvaDeSucursal(sucursal).tasa === tasa,
    String(tasaIvaDeSucursal(sucursal).tasa),
  );
  const t = calcularTotales([cuatro], OPC, sucursal);
  comprobar(
    `${sucursal}: «Prendas» del pie = suma de los importes por talla`,
    centavos(t.subtotalPrendas) === centavos(suma),
    `${t.subtotalPrendas} vs ${suma}`,
  );
  comprobar(
    `${sucursal}: el importe por talla va sin IVA (no cambia con la tasa)`,
    centavos(importeDeRenglon(cuatro.renglones[2]!)) === 63700,
  );
  comprobar(
    `${sucursal}: IVA = subtotal × ${tasa}`,
    t.iva === redondear(t.subtotal * tasa),
    `${t.iva}`,
  );
  comprobar(
    `${sucursal}: total = subtotal + IVA`,
    centavos(t.total) === centavos(t.subtotal) + centavos(t.iva),
    `${t.total}`,
  );
}
const t16 = calcularTotales([cuatro], OPC, "EJERCITO");
const t8 = calcularTotales([cuatro], OPC, frontera);
comprobar("16 %: total $3,823.65", centavos(t16.total) === 382365, String(t16.total));
comprobar("8 %: total $3,559.95", centavos(t8.total) === 355995, String(t8.total));

console.log("\n99 piezas y más de $10,000");
const grande = partida([renglon("M", 99, 289), renglon("3XL", 99, 347.25)], "p2");
comprobar(
  "99 × 289 = 28,611",
  centavos(importeDeRenglon(grande.renglones[0]!)) === 2861100,
  String(importeDeRenglon(grande.renglones[0]!)),
);
comprobar(
  "99 × 347.25 = 34,377.75",
  centavos(importeDeRenglon(grande.renglones[1]!)) === 3437775,
  String(importeDeRenglon(grande.renglones[1]!)),
);
comprobar(
  "y suman la parte de prenda",
  grande.renglones.reduce((a, r) => a + importeDeRenglon(r), 0) === subtotalPrendasDe(grande),
);
const dos = calcularTotales([cuatro, grande], OPC, "EJERCITO");
comprobar(
  "dos partidas: «Prendas» del pie = todas las tallas de las dos",
  centavos(dos.subtotalPrendas) ===
    centavos(
      [cuatro, grande].flatMap((p) => p.renglones).reduce((a, r) => a + importeDeRenglon(r), 0),
    ),
  String(dos.subtotalPrendas),
);

console.log("\nLa pantalla no hace la cuenta por su lado");
const editor = readFileSync("src/components/EditorDePartida.tsx", "utf8");
const hoja = readFileSync("src/components/CarritoHoja.tsx", "utf8");
const estilos = readFileSync("src/components/carrito-tabla.css", "utf8");
comprobar(
  "el editor enseña el importe con `importeDeRenglon`",
  editor.includes("formatoMXN(importeDeRenglon(r))"),
);
comprobar(
  "ni el editor ni la hoja multiplican piezas por precio",
  !/cantidad\s*\*\s*r?\.?precio|precio\s*\*\s*r?\.?cantidad/.test(editor + hoja),
);
comprobar(
  "la celda del importe sólo sale con `conImporte`",
  /\{conImporte && \(\s*<span[^>]*?data-testid="importe-de-talla"/s.test(editor),
);
comprobar("y sólo el carrito la pide", hoja.includes("<EditorDePartida partida={p} conImporte />"));
comprobar(
  "con folio la lista fija usa el mismo helper",
  hoja.includes("formatoMXN(importeDeRenglon(r))"),
);
comprobar(
  "el pie sigue saliendo de `totales`",
  hoja.includes("formatoMXN(totales.subtotalPrendas)") &&
    hoja.includes("formatoMXN(totales.subtotal)") &&
    hoja.includes("formatoMXN(totales.total)"),
);
comprobar(
  "el panel conserva sus ganchos (dialog y testid)",
  hoja.includes('role="dialog"') && hoja.includes('data-testid="panel-del-pedido"'),
);
comprobar(
  "el panel va centrado, no pegado abajo",
  hoja.includes("items-center justify-center") &&
    !hoja.includes("items-end") &&
    !hoja.includes("rounded-t-["),
);
comprobar(
  "con tope de ancho y de alto, y radio completo de token",
  estilos.includes("width: min(92vw, 760px)") &&
    estilos.includes("max-height: min(86dvh, 860px)") &&
    estilos.includes("border-radius: var(--radius-panel)"),
);
comprobar(
  "las cifras del renglón van en mono tabular y no se parten",
  /\.carrito-fila \.ep-importe \{[^}]*var\(--font-family-mono\)[^}]*tabular-nums[^}]*white-space: nowrap/s.test(
    estilos,
  ) &&
    /\.carrito-fila \.ep-cant \{[^}]*var\(--font-family-mono\)[^}]*tabular-nums[^}]*white-space: nowrap/s.test(
      estilos,
    ),
);
comprobar(
  "los estilos del renglón están acotados al carrito",
  [...estilos.matchAll(/^[^\n{}]*\.ep-[a-z_-]+[^\n{}]*[{,]$/gm)].every((m) =>
    /\.carrito-fila|\.carrito-tabla/.test(m[0]),
  ),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
