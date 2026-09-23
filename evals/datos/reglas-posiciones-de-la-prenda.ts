import {
  coberturaDePosiciones,
  partesQueFaltan,
  genericoDeSku,
  medidaEnTalla,
  posicionesDeLaPrenda,
  reparosDeLaEleccion,
  SUBLINEAS_QUE_NO_SE_BORDAN,
  TECNICA_GORRA,
  variaPorTalla,
} from "@/lib/posiciones-de-la-prenda";
import { MEDIDAS_POR_TALLA, POSICIONES_BORDADO } from "@/lib/datos-reales";
import { POSICIONES } from "@/lib/ajuste-logo";

/* Qué posiciones admite esta prenda · `posiciones-de-la-prenda.ts`.
 *
 * Esta batería defiende dos cosas a la vez, y la segunda importa más que la
 * primera:
 *
 *   1. Que la resolución sea CORRECTA cuando hay datos: la posición, su medida
 *      en la talla que se pide, y las sublíneas que no se bordan.
 *   2. Que sea HONESTA cuando no los hay. El catálogo del ERP cubre un tipo de
 *      prenda de ocho; 494 de las 512 prendas no tienen ni una posición. Antes
 *      de esto, el estudio del bordado usaba un Polo Caballero escrito a mano
 *      para TODAS, así que una bata clínica se medía contra un polo y nadie se
 *      enteraba.
 *
 * La segunda parte es la que no se puede aflojar: si algún día estas
 * aserciones fallan porque «ya devuelve posiciones para todo», lo primero que
 * hay que mirar es de dónde salieron. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const POLO = "PLCSTPCJ6316C"; // tiene posiciones reales
const BATA = "BAISTCBA6830U"; // no las tiene

console.log("\nEl generico es lo que indexa el catalogo: los primeros 10 del SKU");
comprobar("de un SKU de 13 salen 10", genericoDeSku(POLO) === "PLCSTPCJ63", genericoDeSku(POLO));
comprobar("se normaliza a mayusculas", genericoDeSku("plcstpcj6316c") === "PLCSTPCJ63");
comprobar("se recortan los espacios", genericoDeSku("  PLCSTPCJ6316C  ") === "PLCSTPCJ63");
comprobar("un SKU vacio da vacio", genericoDeSku("") === "");

console.log("\nCUANDO HAY DATOS: la prenda resuelve contra SU catalogo");
const polo = posicionesDeLaPrenda(POLO);
comprobar("el origen es el catalogo de la prenda", polo.origen === "catalogo-de-la-prenda");
comprobar(
  "trae las 131 posiciones",
  polo.posiciones.length === 131,
  String(polo.posiciones.length),
);
comprobar("la medida SI esta verificada", !polo.medidaSinVerificar);
comprobar("y no arrastra aviso", polo.aviso === null);

const soloBordado = posicionesDeLaPrenda(POLO, { soloBordado: true });
comprobar(
  "solo bordado deja 91",
  soloBordado.posiciones.length === 91,
  String(soloBordado.posiciones.length),
);
comprobar(
  "y ninguna es de las sublineas que no se bordan",
  soloBordado.posiciones.every(
    (p) => !(SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(p.sublinea),
  ),
);
comprobar("las excluidas son 05 (DTF) y 09 (vinil)", SUBLINEAS_QUE_NO_SE_BORDAN.join() === "05,09");

console.log("\nCUANDO NO HAY DATOS: se dice, y se nombra la prenda");
const bata = posicionesDeLaPrenda(BATA);
comprobar("el origen es sin-datos", bata.origen === "sin-datos");
comprobar("no se ofrece ninguna posicion", bata.posiciones.length === 0);
comprobar("la medida queda SIN VERIFICAR", bata.medidaSinVerificar);
comprobar("y hay aviso", bata.aviso !== null);
comprobar(
  "el aviso NOMBRA la prenda",
  bata.aviso!.includes("BATA"),
  String(bata.aviso).slice(0, 80),
);
comprobar("dice que solo esta cargado Polo Caballero", bata.aviso!.includes("Polo Caballero"));
comprobar(
  "y manda a confirmar antes de cerrar",
  bata.aviso!.includes("confírmala antes de cerrar"),
);

console.log("\nUn SKU que no existe tampoco inventa");
const fantasma = posicionesDeLaPrenda("NOEXISTE12345");
comprobar("sin-datos", fantasma.origen === "sin-datos" && fantasma.medidaSinVerificar);
comprobar("un SKU vacio igual", posicionesDeLaPrenda("").origen === "sin-datos");

console.log("\nLA TALLA MANDA: la medida no es un numero, es un numero por talla");
const cv = soloBordado.posiciones.find((p) => p.clave === "CV" && p.sublinea === "03");
comprobar("03-CV existe", Boolean(cv));
comprobar("y varia por talla", variaPorTalla(cv!));
comprobar("en CH el aro es 11", medidaEnTalla(cv!, "CH")?.diametroCm === 11);
comprobar("en 3L el aro es 13", medidaEnTalla(cv!, "3L")?.diametroCm === 13);
comprobar("minusculas se normalizan", medidaEnTalla(cv!, "ch")?.diametroCm === 11);
comprobar("una talla sin medida devuelve null, no la de otra", medidaEnTalla(cv!, "4L") === null);

console.log("\nGORRA: el ERP exige una posicion de gorra y el catalogo no tiene ninguna");
/* `UscManualMedidas.cs:615-635`. Mientras no llegue el vaciado de PT_GORRA,
 * un logotipo de gorra levantado hoy seria rechazado del otro lado. */
const reparos = reparosDeLaEleccion(TECNICA_GORRA, soloBordado.posiciones);
comprobar("la tecnica de gorra es la 5", TECNICA_GORRA === 5);
comprobar("se reporta el reparo", reparos.length === 1, String(reparos.length));
comprobar("y dice que el ERP lo rechazaria", reparos[0]!.includes("rechazaría"));
comprobar(
  "ninguna de las 131 posiciones es de gorra",
  !(POSICIONES as readonly { descripcion: string }[]).some((p) => /GORRA/i.test(p.descripcion)),
);
comprobar(
  "una tecnica que no es gorra no arrastra reparos",
  reparosDeLaEleccion(1, soloBordado.posiciones).length === 0,
);

console.log("\nLA COBERTURA REAL, declarada y sin redondear");
const c = coberturaDePosiciones();
comprobar("512 prendas en el catalogo", c.prendasTotales === 512, String(c.prendasTotales));
comprobar(
  "18 tienen posiciones del ERP",
  c.prendasConPosiciones === 18,
  String(c.prendasConPosiciones),
);
comprobar("131 posiciones cargadas", c.posicionesEnElCatalogo === 131);
comprobar(
  "y de UN solo tipo de prenda",
  c.tiposDePrendaCubiertos.length === 1 && c.tiposDePrendaCubiertos[0] === "Polo Caballero",
  c.tiposDePrendaCubiertos.join(","),
);
comprobar(
  "494 prendas se quedan sin posicion propia",
  c.prendasTotales - c.prendasConPosiciones === 494,
);

console.log("\nEL DEFECTO DE MEDIDA QUE SE CORRIGIO EN EL GENERADOR");
/* Siete claves existen en dos sublineas —bordado e impreso DTF— y el generador
 * las fusionaba por clave, mezclando medidas de tecnicas distintas. Doce
 * posiciones de 131 acababan con una medida que no existe en ninguna fila. */
type FilaDePosicion = {
  sublinea: string;
  clave: string;
  ancho: number | null;
  alto: number | null;
  diametro: number | null;
  variaPorTalla?: boolean;
};
const filas = POSICIONES_BORDADO as readonly FilaDePosicion[];

const dz01 = filas.find((p) => p.sublinea === "01" && p.clave === "DZ");
const dz05 = filas.find((p) => p.sublinea === "05" && p.clave === "DZ");
comprobar(
  "01-DZ es bordado: solo aro 13",
  dz01?.diametro === 13 && dz01?.ancho === null && dz01?.alto === null,
);
comprobar(
  "05-DZ es impreso: 6 x 36, sin aro",
  dz05?.ancho === 6 && dz05?.alto === 36 && dz05?.diametro === null,
);
const c2 = filas.find((p) => p.sublinea === "03" && p.clave === "C2");
comprobar("03-C2 mide 27 x 27, no 36 x 35", c2?.ancho === 27 && c2?.alto === 27);
const b6 = filas.find((p) => p.sublinea === "03" && p.clave === "B6");
comprobar("03-B6 mide 13 x 2, no 13 x 58", b6?.ancho === 13 && b6?.alto === 2);

console.log("\nY la medida guardada es la MENOR: prometer la mayor es prometer lo que no cabe");
const cvPlano = filas.find((p) => p.sublinea === "03" && p.clave === "CV");
comprobar(
  "03-CV guarda 11, que es la de 5 de sus 6 tallas",
  cvPlano?.diametro === 11,
  String(cvPlano?.diametro),
);
comprobar("y se marca que varia por talla", cvPlano?.variaPorTalla === true);
comprobar(
  "la tabla por talla tiene las 131 posiciones",
  (MEDIDAS_POR_TALLA as readonly unknown[]).length === 131,
);

console.log("\nLAS PARTES QUE LA PANTALLA NO OFRECIA");
/* El flujo rapido reduce las 131 posiciones a cinco encuadres, y en esa
 * reduccion se perdian cuatro partes enteras de la prenda: cuello, puño,
 * costado y la parte baja del frente existen en el catalogo del ERP, con su
 * medida y su instruccion de taller, y no se podian ni tocar. */
const partes = partesQueFaltan(POLO);
comprobar("un polo tiene 4 partes que no se ofrecian", partes.length === 4, String(partes.length));
const nombres = partes
  .map((x) => x.region)
  .sort()
  .join(",");
comprobar(
  "son cuello, costado, puno y parte baja",
  nombres === "bajo-frente,costado,cuello,puno",
  nombres,
);
const cuello = partes.find((x) => x.region === "cuello");
comprobar("el cuello trae 10 posiciones reales", cuello?.cuantas === 10, String(cuello?.cuantas));
comprobar("y su clave sale del catalogo", (cuello?.clave ?? "").length === 6, cuello?.clave);

const puno = partes.find((x) => x.region === "puno");
comprobar("el puno se marca SOLO IMPRESO", puno?.soloImpreso === true);
comprobar("y el cuello no", cuello?.soloImpreso === false);

comprobar(
  "una prenda sin posiciones no ofrece partes inventadas",
  partesQueFaltan(BATA).length === 0,
);
comprobar("ni un SKU que no existe", partesQueFaltan("NOEXISTE12345").length === 0);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
