import { readFileSync } from "node:fs";

import {
  ARTICULOS_ERP,
  articulosVigentesDe,
  MODELOS_SIN_ARTICULO_VIGENTE,
  precioPrenda,
  PRENDAS,
  rangoPrenda,
  tallaDescontinuadaEnCopia,
} from "@/lib/catalogo-oficial";
import { paraComparar } from "@/lib/busqueda-rapida";
import { coincideTexto } from "@/lib/busqueda-semantica";
import {
  AVISO_CATALOGO_SIN_VERIFICAR,
  catalogoVerificado,
  catalogoVivo,
} from "@/lib/erp/catalogo-vivo";
import type { ProductoDelErp, TallaDelErp } from "@/lib/erp/contrato-bridge";
import {
  estadoDeCapturaDeTalla,
  marcaDeDescontinuado,
  MSG_DESCONTINUADO,
  topadaPorDescontinuado,
  topar,
} from "@/lib/erp/estado-de-talla";
import { motivoClaveIncompleta } from "@/lib/erp/restricciones-catalogo";
import { LISTAS, PRODUCTOS } from "@/lib/precios";
import {
  llaveDePrecio,
  precioDelRenglon,
  preciosDeFilas,
  tablaDeLaRespuesta,
} from "@/server/pedidos/precio-vivo";

/* UNA TARJETA POR ARTÍCULO · bitácora de ingenieros, 4-dic-2026.
 *
 *   npx tsx evals/datos/reglas-una-tarjeta-por-articulo.ts
 *
 * PRE-01 · ninguna tarjeta de modelo sin color (10); el precio de la tarjeta es
 *          el de su artículo; el servidor rechaza una clave de menos de 13.
 * CAT-01 · la talla descontinuada lleva marca visible y el tope se explica con
 *          el mensaje del ERP; sin ERP el catálogo se declara sin verificar.
 * REV-4  · la búsqueda incluye el color y la descripción completa del ERP, y
 *          encuentra por SKU completo o parcial. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nPRE-01 · una tarjeta por artículo (modelo + color = 13)");
const cortas = PRENDAS.filter((p) => p.sku.length < 13);
comprobar(
  "ninguna tarjeta con clave de menos de 13 caracteres",
  cortas.length === 0,
  cortas
    .slice(0, 5)
    .map((p) => p.sku)
    .join(" "),
);
comprobar(
  "ninguna clave repetida",
  new Set(PRENDAS.map((p) => p.sku)).size === PRENDAS.length,
  String(PRENDAS.length),
);
const sinTarjeta = PRODUCTOS.filter((p) => !PRENDAS.some((x) => x.sku.startsWith(p.sku))).map(
  (p) => p.sku,
);
comprobar(
  "todo modelo de la Lista OFICIAL saca tarjeta, salvo los declarados sin artículo vigente",
  sinTarjeta.length === MODELOS_SIN_ARTICULO_VIGENTE.length &&
    sinTarjeta.every((m) => articulosVigentesDe(m).length === 0),
  `${sinTarjeta.length} sin tarjeta: ${sinTarjeta.join(" ")}`,
);
comprobar(
  "cada artículo vigente del ERP de un modelo de la Lista OFICIAL tiene su tarjeta",
  PRODUCTOS.every((p) => articulosVigentesDe(p.sku).every((a) => PRENDAS.some((x) => x.sku === a))),
);
const sinFoto = PRENDAS.filter((p) => !p.foto);
comprobar(
  "sin foto → campo vacío (nunca imagen de relleno)",
  sinFoto.every((p) => p.foto === "" && p.vistas === 0),
  `${sinFoto.length} sin foto`,
);
const delErp = PRENDAS.filter((p) => ARTICULOS_ERP[p.sku]);
comprobar(
  "la tarjeta que sale de IV00101 no ofrece una talla que el ERP no trae",
  PRENDAS.filter((p) => ARTICULOS_ERP[p.sku] && !p.corridaSinConfirmar).length === delErp.length,
);

console.log("\nPRE-01 · el caso de la bitácora: BAISTCBA68");
comprobar("ya no existe la tarjeta BAISTCBA68", !PRENDAS.some((p) => p.sku === "BAISTCBA68"));
const b40 = PRENDAS.find((p) => p.sku === "BAISTCBA6840U");
comprobar("existe la tarjeta del artículo vigente BAISTCBA6840U", Boolean(b40));
const r40 = rangoPrenda("BAISTCBA6840U", "MENUDEO");
comprobar(
  "su «desde» es su propio precio ($344.83), no el del color 30U ($321.55)",
  r40?.min === 344.83 && precioPrenda("BAISTCBA6840U", "34", "MENUDEO") === 344.83,
  JSON.stringify(r40),
);
comprobar(
  "en TODAS las tarjetas y listas, el mínimo anunciado es un precio de SU artículo",
  PRENDAS.every((p) =>
    LISTAS.every((l) => {
      const r = rangoPrenda(p.sku, l);
      if (!r) return true;
      const propios = p.tallas
        .map((t) => precioPrenda(p.sku, t, l))
        .filter((v): v is number => v != null);
      return propios.length === 0 || propios.includes(r.min) || r.min <= Math.min(...propios);
    }),
  ),
);

console.log("\nPRE-01 · el precio vivo es el del artículo, no el máximo entre colores");
const FILAS = [
  { sku: "BAISTCBA6840U34", talla: "34", precio: 344.83 },
  { sku: "BAISTCBA6830U34", talla: "34", precio: 321.55 },
  { sku: "BAISTCBA6821U34", talla: "34", precio: 399 },
];
const AL = "2026-12-04T12:00:00Z";
const de30 = preciosDeFilas(FILAS, AL, "BAISTCBA6830U").porTalla.get("34");
const de40 = preciosDeFilas(FILAS, AL, "BAISTCBA6840U").porTalla.get("34");
comprobar("30U cobra 321.55 y 40U cobra 344.83", de30 === 321.55 && de40 === 344.83);
const tabla = tablaDeLaRespuesta("BAISTCBA6840U", "MENUDEO", { datos: { precios: FILAS }, al: AL });
comprobar(
  "la ficha (tablaDeLaRespuesta) cobra lo mismo que el servidor para ese artículo",
  precioDelRenglon(tabla, "BAISTCBA6840U", "34", "MENUDEO").precio === 344.83 &&
    Boolean(tabla?.get(llaveDePrecio("BAISTCBA6840U", "MENUDEO"))),
);
comprobar(
  "filas sin SKU (bridge viejo, lo firmado) siguen contando",
  preciosDeFilas([{ talla: "34", precio: 10 }], AL, "BAISTCBA6840U").porTalla.get("34") === 10,
);

console.log("\nPRE-01 · el servidor rechaza una clave de menos de 13");
comprobar(
  "clave de 10 → motivo claro",
  /sin color/.test(motivoClaveIncompleta("BAISTCBA68") ?? "") &&
    /13 caracteres/.test(motivoClaveIncompleta("BAISTCBA68") ?? ""),
  motivoClaveIncompleta("BAISTCBA68") ?? "",
);
comprobar(
  "clave de 13 → pasa",
  motivoClaveIncompleta("BAISTCBA6840U") === null &&
    motivoClaveIncompleta(" baistcba6840u ") === null,
);
comprobar("clave vacía → no pasa", motivoClaveIncompleta("") !== null);
const calcular = readFileSync("src/server/pedidos/calcular.ts", "utf8");
comprobar(
  "calcularPedido lo mete a los bloqueos (se frena antes de levantar)",
  /motivoClaveIncompleta\(clave\)/.test(calcular) && /bloqueos\.push\(motivo\)/.test(calcular),
);

console.log("\nCAT-01 · descontinuados");
const talla = (o: Partial<TallaDelErp>): TallaDelErp =>
  ({
    sku: "BAISTCBA6830U34",
    talla: "34",
    tienda: 0,
    almacen: 0,
    precios: { MENUDEO: 321.55 },
    descontinuada: false,
    ...o,
  }) as TallaDelErp;
const conExistencia = estadoDeCapturaDeTalla(
  "34",
  talla({ descontinuada: true, tienda: 2, almacen: 3 }),
  "MENUDEO",
);
comprobar(
  "descontinuada con existencia: marca «Descontinuado · quedan 5» y tope 5",
  marcaDeDescontinuado(conExistencia) === "Descontinuado · quedan 5" &&
    conExistencia.leyenda === "Descontinuado · quedan 5" &&
    conExistencia.tope === 5,
  conExistencia.leyenda,
);
comprobar(
  "pedir 6 se topa a 5 y se explica con el mensaje del ERP",
  topadaPorDescontinuado(conExistencia, 6) &&
    !topadaPorDescontinuado(conExistencia, 5) &&
    topar(6, conExistencia.tope) === 5 &&
    MSG_DESCONTINUADO ===
      "La cantidad debe ser menor a la existencia ya que el producto está descontinuado",
);
const sinExistencia = estadoDeCapturaDeTalla("34", talla({ descontinuada: true }), "MENUDEO");
comprobar(
  "descontinuada sin existencia: no se captura y lo dice",
  !sinExistencia.habilitada &&
    marcaDeDescontinuado(sinExistencia) === "Descontinuado · sin existencia",
);
const vigente = estadoDeCapturaDeTalla("34", talla({ tienda: 4 }), "MENUDEO");
comprobar(
  "vigente: sin marca y sin tope de descontinuado",
  marcaDeDescontinuado(vigente) === null && !topadaPorDescontinuado(vigente, 999),
);
comprobar(
  "la copia de IV00101 sabe que BAISTCBA6830U talla 34 está descontinuada (aviso sin ERP)",
  tallaDescontinuadaEnCopia("BAISTCBA6830U", "34") &&
    !tallaDescontinuadaEnCopia("BAISTCBA6840U", "34"),
);
comprobar(
  "sin ERP el catálogo NO está verificado y hay aviso; con ERP sí",
  !catalogoVerificado(null) &&
    !catalogoVerificado(undefined) &&
    catalogoVerificado([]) &&
    /sin verificar con el ERP/.test(AVISO_CATALOGO_SIN_VERIFICAR),
);
const producto = (sku: string, descontinuado: boolean): ProductoDelErp => ({
  sku,
  descripcion: `PRENDA ${sku}`,
  clase: "PT_BATA",
  genero: "Unisex",
  color: null,
  descontinuado,
  permiteMC: null,
  precioMaximo: 100,
  tipo: descontinuado ? 2 : 1,
  nombreClase: null,
});
const vivo = catalogoVivo(PRENDAS, [
  producto("BAISTCBA6840U", false),
  producto("BAISTCBA6830U", true),
  producto("BAISTCBA6821U", true),
  producto("BAISTCBA6899U", false),
]);
comprobar(
  "con ERP: sale 30U (descontinuado), queda 40U y entra el artículo nuevo del ERP por su clave",
  !vivo.some((p) => p.sku === "BAISTCBA6830U") &&
    vivo.some((p) => p.sku === "BAISTCBA6840U") &&
    vivo.some((p) => p.sku === "BAISTCBA6899U") &&
    vivo.every((p) => p.sku.length >= 13),
);

console.log("\nREV-4 · la búsqueda incluye color y descripción completa del ERP");
const busca = (q: string) => PRENDAS.filter((p) => coincideTexto(p, paraComparar(q)));
/* La tela del ERP se enseña pero no se busca: la de las Oxford se llama
 * «POLO COLORES 100% ALGODÓN» y «polo» traía camisas antes que playeras. */
const polo = busca("polo");
comprobar(
  "«polo» no trae las camisas Oxford por el nombre de su tela",
  polo.length > 0 && !polo.some((p) => p.sku === "CACSML0A2979C"),
  String(polo.length),
);
comprobar(
  "y todo lo que trae dice POLO en su nombre",
  polo.every((p) => /POLO/i.test(p.descripcion)),
  polo
    .filter((p) => !/POLO/i.test(p.descripcion))
    .map((p) => p.sku)
    .slice(0, 5)
    .join(" "),
);
const rosa = busca("blusa casual poly rosa").map((p) => p.sku);
comprobar(
  "«blusa casual poly rosa» encuentra BLCSMLPK1687D",
  rosa.includes("BLCSMLPK1687D"),
  rosa.join(" "),
);
comprobar(
  "SKU completo: «blcsmlpk1687d» da exactamente esa prenda",
  busca("blcsmlpk1687d").length === 1 && busca("blcsmlpk1687d")[0]!.sku === "BLCSMLPK1687D",
);
const parcial = busca("BLCSMLPK16").map((p) => p.sku);
comprobar(
  "SKU parcial (modelo de 10): «BLCSMLPK16» trae todos sus artículos",
  parcial.length > 1 && parcial.every((s) => s.startsWith("BLCSMLPK16")),
  parcial.join(" "),
);
comprobar(
  "SKU parcial al medio: «K1687» encuentra BLCSMLPK1687D",
  busca("K1687").some((p) => p.sku === "BLCSMLPK1687D"),
);
comprobar(
  "el color del ERP se busca aunque la tarjeta no lo traiga en su descripción",
  busca("gris oxford oscuro").some((p) => p.sku === "BAISTCBA6840U"),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
