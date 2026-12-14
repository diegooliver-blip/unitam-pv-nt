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
/* Volcado real de pvuPosicionPrenda (2026-10-02, matriz-posiciones.json): la
 * bata BAISTCBA6830U YA tiene posiciones. Sin ellas quedan 14 de 512; esta es una
 * de las 6 hospitalarias JQCS… (PT_HOSPITA) que el volcado no cubre. */
const BATA = "JQCSCODB6411D"; // no las tiene

console.log("\nEl generico es lo que indexa el catalogo: los primeros 10 del SKU");
comprobar("de un SKU de 13 salen 10", genericoDeSku(POLO) === "PLCSTPCJ63", genericoDeSku(POLO));
comprobar("se normaliza a mayusculas", genericoDeSku("plcstpcj6316c") === "PLCSTPCJ63");
comprobar("se recortan los espacios", genericoDeSku("  PLCSTPCJ6316C  ") === "PLCSTPCJ63");
comprobar("un SKU vacio da vacio", genericoDeSku("") === "");

console.log("\nCUANDO HAY DATOS: la prenda resuelve contra SU catalogo");
const polo = posicionesDeLaPrenda(POLO);
comprobar("el origen es el catalogo de la prenda", polo.origen === "catalogo-de-la-prenda");
/* 132 activas para Polo Caballero en el volcado real: las 131 del volcado
 * parcial + 03-PH «BORDAR TEXTO 1 ABAJO DEL LOGOTIPO» (Id_PosicionPrenda 5935,
 * Estatus 1). Las retiradas (Estatus 2) no cuentan. */
comprobar(
  "trae las 132 posiciones activas",
  polo.posiciones.length === 132,
  String(polo.posiciones.length),
);
comprobar("la medida SI esta verificada", !polo.medidaSinVerificar);
comprobar("y no arrastra aviso", polo.aviso === null);

const soloBordado = posicionesDeLaPrenda(POLO, { soloBordado: true });
comprobar(
  "solo bordado deja 92 (03-PH es bordado)",
  soloBordado.posiciones.length === 92,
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
/* Desde la bitácora PRE-01 (4-dic-2026) toda tarjeta trae la descripción del ERP,
 * así que el aviso nombra la prenda por su descripción; sin ella, por su modelo. */
comprobar(
  "el aviso NOMBRA la prenda",
  bata.aviso!.includes(bata.descripcion ?? BATA.slice(0, 10)),
  String(bata.aviso).slice(0, 80),
);
comprobar(
  "dice que el catalogo del ERP no la cubre, con la cobertura real",
  bata.aviso!.includes("no tiene posiciones") && bata.aviso!.includes("591 de 608"),
);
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

console.log("\nGORRA: el ERP exige una posicion de gorra, y un polo no tiene ninguna");
/* `UscManualMedidas.cs:615-635`. El volcado real (2026-10-02) ya trae posiciones
 * de gorra (36), pero un logotipo de gorra sobre posiciones de polo se
 * rechazaria del otro lado. */
const reparos = reparosDeLaEleccion(TECNICA_GORRA, soloBordado.posiciones);
comprobar("la tecnica de gorra es la 5", TECNICA_GORRA === 5);
comprobar("se reporta el reparo", reparos.length === 1, String(reparos.length));
comprobar("y dice que el ERP lo rechazaria", reparos[0]!.includes("rechazaría"));
comprobar(
  "ninguna posicion del polo es de gorra",
  !soloBordado.posiciones.some((p) => /GORRA/i.test(p.descripcion)),
);
comprobar(
  "pero el catalogo completo si trae 36 de gorra",
  (POSICIONES as readonly { descripcion: string }[]).filter((p) => /GORRA/i.test(p.descripcion))
    .length === 36,
);
comprobar(
  "una tecnica que no es gorra no arrastra reparos",
  reparosDeLaEleccion(1, soloBordado.posiciones).length === 0,
);

console.log("\nLA COBERTURA REAL, declarada y sin redondear");
const c = coberturaDePosiciones();
/* 2026-10-10 · las fotos de Drive de mercadotecnia trajeron 81 modelos nuevos: cada
 * modelo fotografiado es tarjeta del catálogo (MODELOS_FOTOGRAFIADOS), de 512 a 593. */
/* 606 desde la bitácora PRE-01 (4-dic-2026): una tarjeta por artículo de 13. */
/* 608 desde la tanda de fotos del 11-dic-2026 (dos Dry Action gris entran por su foto). */
comprobar("608 prendas en el catalogo", c.prendasTotales === 608, String(c.prendasTotales));
/* matriz-posiciones.json del volcado real (2026-10-02): 5 782 posiciones
 * (llave Id_PosicionPrenda) de 113 tipos de prenda. */
comprobar(
  "591 tienen posiciones del ERP",
  c.prendasConPosiciones === 591,
  String(c.prendasConPosiciones),
);
/* 2026-11-18 · + 48 posiciones vivas del ERP (Estatus 1, 396 posición × talla,
 * mismo SELECT que reglas-v33-ajuste.ts) → 5 830, y un tipo nuevo: «Quirúrgico
 * cuello MAO» → 114.
 * 2026-12-14 · + 67 vigentes del ERP vivo (13 de bordado dadas de alta después
 * del 18-nov y 54 de impreso/vinil, sublíneas 05/09, que la copia no traía) →
 * 5 897. Las medidas de todas pasan a ser las vivas. */
comprobar(
  "5 897 posiciones cargadas",
  c.posicionesEnElCatalogo === 5897,
  String(c.posicionesEnElCatalogo),
);
comprobar(
  "de 114 tipos de prenda, Polo Caballero entre ellos",
  c.tiposDePrendaCubiertos.length === 114 && c.tiposDePrendaCubiertos.includes("Polo Caballero"),
  String(c.tiposDePrendaCubiertos.length),
);
comprobar(
  "17 prendas se quedan sin posicion propia",
  c.prendasTotales - c.prendasConPosiciones === 17,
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
