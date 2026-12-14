/* «Así se borda cada nombre» en el resumen del pedido
 * (src/lib/textos/nombres-por-pieza.ts; orden de Diego, 2026-12-14: «en el
 * resumen del pedido se vea la previsualización de cómo se va a bordar cada uno
 * de los 10 nombres»).
 *   npx tsx evals/datos/reglas-cada-nombre-en-el-resumen.ts
 * Datos SINTÉTICOS sobre una prenda real del catálogo. */
import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, type Eleccion, type Partida, type RenglonTalla } from "@/lib/calculo";
import { POSICION_DEFAULT, textoDeVista, type TextoBordado } from "@/lib/bordado";
import { HILOS_DISPONIBLES } from "@/lib/catalogo-hilos";
import { separarPiezas } from "@/lib/personalizacion/grupos-de-piezas";
import {
  conteoDeNombres,
  nombresPorPiezaDeLaPartida,
  renglonesImpresosDeNombres,
} from "@/lib/textos/nombres-por-pieza";
import { readFileSync } from "node:fs";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const prenda = PRENDAS.find((p) => ["CH", "XL"].every((t) => p.tallas.includes(t)));
if (!prenda) throw new Error("Ninguna prenda del catálogo tiene CH y XL");
const HILO = HILOS_DISPONIBLES[0]!.clave;
const POS = POSICION_DEFAULT.clave;

const texto = (t: Partial<TextoBordado>): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "texto",
  texto: { ...ELECCION_INICIAL.texto, ...t },
});
const renglon = (talla: string, cantidad: number, elecciones = {}): RenglonTalla => ({
  sku: `${prenda.sku}${talla}`,
  talla,
  cantidad,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones,
});
const partida = (renglones: RenglonTalla[], id = "p1"): Partida => ({
  id,
  grupo: id,
  modelo: prenda.sku,
  descripcion: prenda.descripcion,
  color: prenda.color,
  genero: prenda.genero,
  material: prenda.material,
  mangaBase: prenda.manga,
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones,
});
const piezas = (porTalla: Record<string, string[]>) =>
  Object.entries(porTalla).flatMap(([talla, nombres]) =>
    nombres.map((n) => ({ talla, cantidad: 1, textos: [n] })),
  );
/** La misma elección en todas las tallas, como la deja el estudio. */
const conLista = (
  lista: ReturnType<typeof piezas>,
  tallas: Record<string, number>,
  mas: Partial<TextoBordado> = {},
) => {
  const e = texto({ texto: "X", hiloClave: HILO, nombresPorPieza: lista, ...mas });
  return partida(Object.entries(tallas).map(([t, n]) => renglon(t, n, { [POS]: e })));
};

console.log("— 10 PIEZAS, 10 NOMBRES —");
const DIEZ = ["ANA", "LUIS", "EVA", "JOSÉ", "MARÍA", "PEDRO", "SOFÍA", "RAÚL", "INÉS", "ÓSCAR"];
{
  const p = conLista(piezas({ CH: DIEZ.slice(0, 6), XL: DIEZ.slice(6) }), { CH: 6, XL: 4 });
  const s = nombresPorPiezaDeLaPartida(p);
  comprobar("1 · una sola sección (las tallas comparten la lista)", s.length === 1, `${s.length}`);
  const x = s[0]!;
  comprobar("2 · salen 10 entradas", x.entradas.length === 10, `${x.entradas.length}`);
  comprobar(
    "3 · en el orden de la lista, con su texto",
    x.entradas.map((e) => e.texto).join(",") === DIEZ.join(","),
    x.entradas.map((e) => e.texto).join(","),
  );
  comprobar(
    "4 · cada una con su número de pieza 1…10",
    x.entradas.every((e, i) => e.pieza === i + 1 && e.indice === i),
  );
  comprobar(
    "5 · cada una con su talla",
    x.entradas.map((e) => e.talla).join("") === "CH".repeat(6) + "XL".repeat(4),
  );
  comprobar(
    "6 · rótulo «CH · pieza 3» y «XL · pieza 7»",
    x.entradas[2]!.rotulo === "CH · pieza 3" && x.entradas[6]!.rotulo === "XL · pieza 7",
    `${x.entradas[2]!.rotulo} | ${x.entradas[6]!.rotulo}`,
  );
  comprobar("7 · conteo «10 nombres · 10 piezas»", x.conteo === "10 nombres · 10 piezas", x.conteo);
  comprobar("8 · ninguna falta", x.faltan === 0 && x.entradas.every((e) => !e.falta));
  comprobar(
    "9 · el índice es el que dibuja la previa (`piezaEnVista`): la miniatura 4 dice JOSÉ",
    textoDeVista({ ...x.bordado, piezaEnVista: x.entradas[3]!.indice! }).texto === "JOSÉ",
  );
  comprobar(
    "10 · la posición lleva su nombre de mostrador",
    x.posicion.length > 0 && x.clave === POS,
  );
}

console.log("— PIEZAS SIN TEXTO: se marcan, no se inventan —");
{
  const p = conLista(piezas({ CH: ["ANA", "", "EVA"], XL: ["  "] }), { CH: 3, XL: 1 });
  const x = nombresPorPiezaDeLaPartida(p)[0]!;
  comprobar(
    "11 · las vacías salen como falta y sin texto",
    x.entradas.map((e) => (e.falta ? "F" : e.texto)).join(",") === "ANA,F,EVA,F",
    x.entradas.map((e) => (e.falta ? "F" : e.texto)).join(","),
  );
  comprobar("12 · la vacía NO hereda el nombre de otra", x.entradas[1]!.texto === "");
  comprobar(
    "13 · conteo «2 de 4 nombres · 4 piezas»",
    x.conteo === "2 de 4 nombres · 4 piezas",
    x.conteo,
  );
  comprobar("14 · faltan 2", x.faltan === 2 && x.nombres === 2 && x.piezas === 4);
}
{
  /* La lista trae 2 renglones de CH y la prenda lleva 4 piezas CH. */
  const p = conLista(piezas({ CH: ["ANA", "LUIS"] }), { CH: 4 });
  const x = nombresPorPiezaDeLaPartida(p)[0]!;
  const ultima = x.entradas[x.entradas.length - 1]!;
  comprobar(
    "15 · lista más corta que las piezas: las que sobran salen como falta, al final",
    x.entradas.length === 3 && ultima.falta && ultima.pieza === null && ultima.cantidad === 2,
    JSON.stringify(ultima),
  );
  comprobar("16 · y cuentan como piezas", x.piezas === 4 && x.faltan === 2, x.conteo);
}
{
  const p = conLista(piezas({ CH: ["ANA"], XL: ["EVA"] }), { CH: 1, XL: 0 });
  const x = nombresPorPiezaDeLaPartida(p)[0]!;
  comprobar("17 · una talla en 0 piezas no enseña sus nombres", x.entradas.length === 1, x.conteo);
}

console.log("— LO QUE NO ES TEXTO POR PIEZA —");
comprobar(
  "18 · un texto igual para todas no abre sección",
  nombresPorPiezaDeLaPartida(
    partida([renglon("CH", 3, { [POS]: texto({ texto: "UNITAM", hiloClave: HILO }) })]),
  ).length === 0,
);
comprobar(
  "19 · sin bordado, nada",
  nombresPorPiezaDeLaPartida(partida([renglon("CH", 3)])).length === 0,
);
comprobar(
  "20 · un texto estacionado sin lugar no sale",
  nombresPorPiezaDeLaPartida(
    partida([
      renglon("CH", 1, {
        [POS]: {
          ...texto({ texto: "X", nombresPorPieza: piezas({ CH: ["ANA"] }) }),
          sinPosicion: true,
        },
      }),
    ]),
  ).length === 0,
);

console.log("— RENGLONES COMUNES Y FILAS DE VARIAS PIEZAS —");
{
  const p = conLista(piezas({ CH: ["ANA", "LUIS"] }), { CH: 2 }, { texto: "ANA\nCOCINA" });
  const x = nombresPorPiezaDeLaPartida(p)[0]!;
  comprobar(
    "21 · el renglón 2 común se declara aparte",
    x.renglonesComunes.join("|") === "COCINA",
    x.renglonesComunes.join("|"),
  );
  comprobar(
    "22 · y la previa de la pieza 2 lo conserva",
    textoDeVista({ ...x.bordado, piezaEnVista: 1 }).texto === "LUIS\nCOCINA",
  );
}
{
  const lista = [
    { talla: "CH", cantidad: 2, textos: ["ANA"] },
    { talla: "CH", cantidad: 1, textos: ["LUIS"] },
  ];
  const x = nombresPorPiezaDeLaPartida(conLista(lista, { CH: 3 }))[0]!;
  comprobar(
    "23 · una fila con 2 piezas lo dice en su rótulo y cuenta 2",
    x.entradas[0]!.rotulo === "CH · pieza 1 · 2 piezas" && x.piezas === 3 && x.nombres === 3,
    `${x.entradas[0]!.rotulo} | ${x.conteo}`,
  );
}

console.log("— GRUPOS DE PIEZAS: cada grupo con su lista —");
{
  const eA = texto({
    texto: "X",
    hiloClave: HILO,
    nombresPorPieza: piezas({ CH: ["ANA", "LUIS"] }),
  });
  /* 5 piezas CH; se separan 3 (grupo nuevo, activo) y se le pone otra lista. */
  const separado = separarPiezas(renglon("CH", 5, { [POS]: eA }), 3, true);
  const eB = texto({
    texto: "X",
    hiloClave: HILO,
    nombresPorPieza: piezas({ CH: ["EVA", "INÉS", "RAÚL"] }),
  });
  const r: RenglonTalla = { ...separado, elecciones: { [POS]: eB } };
  const s = nombresPorPiezaDeLaPartida(partida([r]));
  const todos = s.flatMap((x) => x.entradas.map((e) => e.texto)).sort();
  comprobar("24 · dos secciones, una por grupo", s.length === 2, `${s.length}`);
  comprobar(
    "25 · entre las dos cubren las 5 piezas con sus 5 nombres",
    s.reduce((t, x) => t + x.piezas, 0) === 5 &&
      todos.join(",") === ["ANA", "EVA", "INÉS", "LUIS", "RAÚL"].sort().join(","),
    todos.join(","),
  );
  comprobar(
    "26 · cada sección dice de qué grupo es",
    s.every((x) => x.grupo != null && /^CH · grupo de \d+ piezas?$/.test(x.grupo)),
    s.map((x) => x.grupo).join(" | "),
  );
  comprobar(
    "27 · los ids de sección no chocan (son la `key`)",
    new Set(s.map((x) => x.id)).size === s.length,
  );
}

console.log("— EL DOCUMENTO IMPRESO —");
{
  const p = conLista(piezas({ CH: ["ANA", ""], XL: ["EVA"] }), { CH: 2, XL: 1 });
  const l = renglonesImpresosDeNombres(p);
  comprobar(
    "28 · un renglón por posición con los N textos, su talla y su pieza",
    l.length === 1 &&
      l[0]!.includes("CH · pieza 1: ANA") &&
      l[0]!.includes("CH · pieza 2: (falta el texto)") &&
      l[0]!.includes("XL · pieza 3: EVA"),
    l.join(" || "),
  );
  comprobar(
    "29 · sin texto por pieza no imprime nada",
    renglonesImpresosDeNombres(partida([renglon("CH", 2)])).length === 0,
  );
}
comprobar("30 · conteo en singular", conteoDeNombres(1, 1) === "1 nombre · 1 pieza");

console.log("— DÓNDE SE VE —");
const lee = (f: string) => readFileSync(f, "utf8");
{
  const comp = lee("src/components/flujo/cierre/AsiSeBordaCadaNombre.tsx");
  comprobar(
    "31 · la miniatura usa el motor de la previa (TextoEnLaPrenda + piezaEnVista)",
    comp.includes("<TextoEnLaPrenda") && comp.includes("piezaEnVista: indice"),
  );
  comprobar(
    "32 · la sección nace ABIERTA y se puede plegar",
    comp.includes("useState(true)") && comp.includes("<details"),
  );
  comprobar(
    "33 · las miniaturas entran por tandas",
    comp.includes("usePorTandas") && comp.includes("IntersectionObserver"),
  );
  comprobar("34 · la pieza sin texto dice «Falta el texto»", comp.includes("Falta el texto"));
  comprobar(
    "35 · la hoja del pedido la monta en cada prenda",
    lee("src/components/flujo/cierre/HojaDelPedido.tsx").includes(
      "<AsiSeBordaCadaNombre partida={v.partida} />",
    ),
  );
  comprobar(
    "36 · el documento impreso lista los textos por pieza",
    lee("src/components/DocumentoPedido.tsx").includes("renglonesImpresosDeNombres(p)"),
  );
}

console.log(fallas === 0 ? "\nTODO BIEN" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
