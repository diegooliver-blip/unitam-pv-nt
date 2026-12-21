import { readFileSync } from "node:fs";

import { PRENDAS } from "@/lib/catalogo-oficial";
import {
  AVISO_COLORES_PUEDEN_VARIAR,
  colorYTelaDe,
  leyendaDeColorYTela,
} from "@/lib/catalogo/color-y-tela";
import { paraComparar } from "@/lib/busqueda-rapida";
import { coincideTexto } from "@/lib/busqueda-semantica";

/* COLOR EXACTO Y TELA DEL ERP EN LA TARJETA · orden de Diego, 9-dic-2026.
 *
 *   npx tsx evals/datos/reglas-color-y-tela.ts
 *
 * Fija: (1) el color y la tela que se enseñan son, letra por letra, los de la
 * copia de IV00101 (sol_gck00160 / SOL_GCK00140); (2) la cobertura; (3) lo que
 * no tiene dato del ERP no enseña nada; (4) el aviso «los colores pueden
 * variar» vive sólo en la prenda abierta, no en la tarjeta de la rejilla. */

let fallas = 0;
function comprobar(nombre: string, ok: boolean, detalle = ""): void {
  if (!ok) fallas++;
  console.log(`${ok ? "  bien " : "  FALLA"} · ${nombre}${detalle ? ` — ${detalle}` : ""}`);
}

/* La fuente se lee del archivo, no del módulo: si el módulo la tocara, se ve. */
type Articulo = { color: string; tela: string };
const FUENTE = (
  JSON.parse(readFileSync("datos-reales/derivados/articulos-iv00101.json", "utf8")) as {
    articulos: Record<string, Articulo>;
  }
).articulos;

const total = PRENDAS.length;
const conArticulo = PRENDAS.filter((p) => FUENTE[p.sku]);
const sinArticulo = PRENDAS.filter((p) => !FUENTE[p.sku]);

console.log("\n1 · Lo que se enseña es idéntico al dato del ERP");
const colorDistinto = conArticulo.filter((p) => colorYTelaDe(p).color !== FUENTE[p.sku]!.color);
const telaDistinta = conArticulo.filter((p) => colorYTelaDe(p).tela !== FUENTE[p.sku]!.tela);
comprobar(
  "el color de la tarjeta es el de sol_gck00160, letra por letra",
  colorDistinto.length === 0,
  colorDistinto.map((p) => p.sku).join(" "),
);
comprobar(
  "la tela de la tarjeta es la de SOL_GCK00140, letra por letra",
  telaDistinta.length === 0,
  telaDistinta.map((p) => p.sku).join(" "),
);
comprobar(
  "PLCSCR0A3710U dice «AZUL MARINO» y «CAMISETA 100% ALGODÓN», no el recorte «MARINO» / «100% ALG»",
  colorYTelaDe(PRENDAS.find((p) => p.sku === "PLCSCR0A3710U")!).color === "AZUL MARINO" &&
    colorYTelaDe(PRENDAS.find((p) => p.sku === "PLCSCR0A3710U")!).tela === "CAMISETA 100% ALGODÓN",
);
comprobar(
  "la leyenda es «color · tela» con los dos textos tal cual",
  conArticulo.every(
    (p) =>
      leyendaDeColorYTela(p) ===
      [FUENTE[p.sku]!.color, FUENTE[p.sku]!.tela].filter(Boolean).join(" · "),
  ),
);

console.log("\n2 · Cobertura");
const conColor = PRENDAS.filter((p) => colorYTelaDe(p).color !== "");
const conTela = PRENDAS.filter((p) => colorYTelaDe(p).tela !== "");
const sinDato = PRENDAS.filter((p) => leyendaDeColorYTela(p) === "");
console.log(
  `  ${total} prendas · con color exacto ${conColor.length} · con tela ${conTela.length} · sin dato ${sinDato.length}`,
);
comprobar(
  "toda prenda es un artículo de 13 caracteres",
  PRENDAS.every((p) => p.sku.length === 13),
);
comprobar(
  "todo artículo que el ERP trae enseña color Y tela",
  conArticulo.every((p) => colorYTelaDe(p).color !== "" && colorYTelaDe(p).tela !== ""),
  conArticulo
    .filter((p) => !colorYTelaDe(p).color || !colorYTelaDe(p).tela)
    .map((p) => p.sku)
    .join(" "),
);
/* Si el hueco crece, que se note: hoy son 3 de 606 (9-dic-2026). */
comprobar(
  "el hueco declarado no crece: a lo más 3 prendas sin color ni tela",
  sinDato.length <= 3,
  sinDato.map((p) => p.sku).join(" "),
);

console.log("\n3 · Sin dato del ERP no se inventa nada");
comprobar(
  "la prenda que la copia de IV00101 no trae queda sin leyenda",
  sinArticulo.every((p) => leyendaDeColorYTela(p) === "" && colorYTelaDe(p).tela === ""),
  sinArticulo.map((p) => `${p.sku}=${leyendaDeColorYTela(p)}`).join(" "),
);
comprobar(
  "un SKU que no existe no saca el color de otro artículo del mismo modelo",
  leyendaDeColorYTela({ sku: "PLCSCR0A37ZZZ", color: "" }) === "" &&
    leyendaDeColorYTela({ sku: "PLCSCR0A37", color: "" }) === "",
);
comprobar(
  "un modelo del ERP vivo enseña el color que mandó el ERP y ninguna tela",
  leyendaDeColorYTela({ sku: "ZZZZZZZZZZZZZ", color: "AZUL REY", delErp: true }) === "AZUL REY",
);
if (sinDato.length > 0)
  console.log(`  hueco declarado: ${sinDato.map((p) => `${p.sku} (${p.descripcion})`).join("; ")}`);

console.log("\n4 · El color exacto se puede buscar");
const busca = (q: string) => PRENDAS.filter((p) => coincideTexto(p, paraComparar(q)));
for (const [q, sku] of [
  ["azul marino", "PLCSCR0A3710U"],
  ["gris oxford oscuro", "BAISTCBA6840U"],
  ["blanco azul marino", "BACSCC0D0304D"],
] as const)
  comprobar(
    `«${q}» encuentra ${sku}`,
    busca(q).some((p) => p.sku === sku),
  );

console.log("\n5 · «Los colores pueden variar» sólo con la prenda abierta");
const tarjeta = readFileSync("src/components/flujo/TarjetaPrenda.tsx", "utf8");
/* La ficha salió a su archivo el 2026-12-21 (comentario 6): se leen los dos. */
const ficha =
  readFileSync("src/components/flujo/Paso2Prendas.tsx", "utf8") +
  readFileSync("src/components/flujo/FichaPrenda.tsx", "utf8");
comprobar(
  "el texto es el que pidió Diego",
  AVISO_COLORES_PUEDEN_VARIAR === "Los colores pueden variar. Pregunta con el equipo.",
);
comprobar("la tarjeta de la rejilla no lo lleva", !/AVISO_COLORES|pueden variar/i.test(tarjeta));
comprobar(
  "la ficha lo lleva una vez, fuera de la rama con foto / sin foto",
  (ficha.match(/\{AVISO_COLORES_PUEDEN_VARIAR\}/g) ?? []).length === 1 &&
    !/pueden variar/i.test(ficha),
);
comprobar(
  "la tarjeta pinta el color y la tela del módulo, no los de `Prenda`",
  /colorYTelaDe\(m\)/.test(tarjeta) && /data-testid="color-exacto"/.test(tarjeta),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
