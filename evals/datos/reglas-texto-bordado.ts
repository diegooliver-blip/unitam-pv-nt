import {
  altoQueEntra,
  ALTO_LETRA_DEFAULT,
  articuloDeTexto,
  CATALOGO_LETRAS_PENDIENTE,
  cuantosTextosDe,
  cuantosTextosDeClave,
  MAX_RENGLONES_TEXTO,
  medirTexto,
  precioTexto,
  renglonesDeTexto,
  renglonesSobrantes,
  revisarTexto,
  SKU_TEXTO_1,
  SKU_TEXTO_2,
} from "@/lib/texto-bordado";
import { articuloPorSku, precioDe } from "@/lib/precios";
import { precioBordado } from "@/lib/bordado";
import { POSICIONES_BORDADO } from "@/lib/datos-reales";

/* EL TEXTO BORDADO · lo que el ERP manda y lo que todavía no sabemos.
 *
 * Estas pruebas cuidan la frontera. Lo que está respaldado —el artículo y su
 * precio, los tres renglones, que el ajuste solo reduzca— se comprueba contra
 * la lista de precios y el catálogo reales. Lo que NO está respaldado —el
 * ancho por carácter, cuántos caracteres caben por posición y talla— tiene que
 * seguir saliendo MARCADO, y eso también se comprueba: el día que alguien
 * borre la bandera de "estimada", esta prueba se pone roja.
 *
 *   npm run datos:probar:texto
 */

let fallas = 0;
function comprobar(que: string, cierto: boolean, detalle = "") {
  console.log(`${cierto ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!cierto) fallas += 1;
}

console.log("\nEl artículo del texto es el de la lista oficial, no el de un logotipo");
comprobar(
  "LG006A existe y se llama «1 BORDADO TEXTO»",
  articuloDeTexto(1).descripcion === "1 BORDADO TEXTO",
  articuloDeTexto(1).descripcion,
);
comprobar(
  "LG007A existe y se llama «2 BORDADO TEXTO 1 Y TEXTO 2»",
  articuloDeTexto(2).descripcion === "2 BORDADO TEXTO 1 Y TEXTO 2",
  articuloDeTexto(2).descripcion,
);
comprobar(
  "un texto cuesta $31.90 en MENUDEO",
  precioTexto(1, "MENUDEO") === 31.9,
  String(precioTexto(1, "MENUDEO")),
);
comprobar(
  "dos textos cuestan $50.00 en MENUDEO",
  precioTexto(2, "MENUDEO") === 50,
  String(precioTexto(2, "MENUDEO")),
);
comprobar(
  "el precio del texto NO cambia por lista en las cuatro que lo cotizan",
  new Set(
    (["MENUDEO", "MEDIO MAYOREO", "MAYOREO", "DISTRIBUIDOR"] as const).map((l) =>
      precioTexto(1, l),
    ),
  ).size === 1,
);

console.log("\nLa lista que no cotiza el texto devuelve null, no cero");
for (const lista of ["FL DISTRIBUIDOR", "PLATINO", "APROMOCION"] as const) {
  comprobar(
    `${lista} devuelve null`,
    precioTexto(1, lista) === null,
    String(precioTexto(1, lista)),
  );
}

console.log("\nY por eso el texto no puede volver a cobrarse como logotipo");
/* El bug que esto cuida: `precioBordado` busca en la matriz técnica × tamaño,
 * donde LG006A no está, así que cobraba el artículo de imagen de ese tamaño. */
comprobar(
  "el texto en MENUDEO vale menos que un logotipo bordado grande",
  (precioTexto(1, "MENUDEO") ?? 0) < precioBordado("Bordado", "grande", "MENUDEO"),
  `${precioTexto(1, "MENUDEO")} vs ${precioBordado("Bordado", "grande", "MENUDEO")}`,
);
comprobar(
  "los dos artículos de texto traen tamaño vacío: el texto no tiene tamaño",
  [SKU_TEXTO_1, SKU_TEXTO_2].every((s) => articuloPorSku(s)?.tamano === ""),
);
comprobar(
  "y un solo tramo sin talla: no encarece por talla extendida",
  [SKU_TEXTO_1, SKU_TEXTO_2].every(
    (s) => articuloPorSku(s)?.tramos.length === 1 && articuloPorSku(s)?.tramos[0]?.talla === "",
  ),
);
comprobar(
  "el tramo único sirve para cualquier talla",
  precioDe(articuloPorSku(SKU_TEXTO_1)!, "3XL", "MENUDEO") === 31.9,
);

console.log("\nCuántos textos cobra una posición lo dice el catálogo, no la vendedora");
comprobar(
  "«BORDAR TEXTO LADO IZQUIERDO» cobra uno",
  cuantosTextosDe("BORDAR TEXTO LADO IZQUIERDO") === 1,
);
comprobar(
  "«BORDAR TEXTO 1 Y TEXTO 2 LADO IZQUIERDO» cobra dos",
  cuantosTextosDe("BORDAR TEXTO 1 Y TEXTO 2 LADO IZQUIERDO") === 2,
);
const dosTextos = POSICIONES_BORDADO.filter((p) => cuantosTextosDe(p.descripcion) === 2);
comprobar(
  "el catálogo real trae posiciones de dos textos",
  dosTextos.length > 0,
  `${dosTextos.length} posiciones`,
);
comprobar(
  "y se reconocen también por su clave",
  dosTextos.every((p) => cuantosTextosDeClave(p.clave) === 2),
);
comprobar(
  "una clave desconocida cae en un texto, no revienta",
  cuantosTextosDeClave("NO-EXISTE") === 1,
);

console.log("\nTres renglones, y los de más se declaran en vez de perderse");
comprobar("tres renglones caben", renglonesDeTexto("JUAN\nGERENTE\nUNITAM").length === 3);
comprobar(
  "el cuarto no se borda",
  renglonesDeTexto("JUAN\nGERENTE\nUNITAM\nDEMÁS").length === MAX_RENGLONES_TEXTO,
);
comprobar("y se dice que sobra uno", renglonesSobrantes("JUAN\nGERENTE\nUNITAM\nDEMÁS") === 1);
comprobar("los renglones en blanco no cuentan", renglonesDeTexto("JUAN\n\n\nGERENTE").length === 2);
comprobar(
  "el sobrante aparece como problema en la revisión",
  revisarTexto({ texto: "A\nB\nC\nD", altoLetraCm: 1 }).problemas.some((m) => /de más/i.test(m)),
);

console.log("\nLa medida crece con el texto y con el alto de letra");
const corto = medirTexto(["JUAN"], 1.2);
const largo = medirTexto(["JUAN CARLOS PEREZ"], 1.2);
comprobar(
  "un texto más largo mide más ancho",
  largo.anchoCm > corto.anchoCm,
  `${corto.anchoCm.toFixed(1)} → ${largo.anchoCm.toFixed(1)}`,
);
comprobar(
  "el mismo texto con letra más alta mide más ancho",
  medirTexto(["JUAN"], 2.4).anchoCm > corto.anchoCm,
);
comprobar(
  "el ancho es proporcional al alto de letra",
  Math.abs(medirTexto(["JUAN"], 2.4).anchoCm - corto.anchoCm * 2) < 0.001,
);
comprobar("un renglón mide de alto lo que la letra", Math.abs(corto.altoCm - 1.2) < 0.001);
comprobar(
  "dos renglones miden más que dos letras sueltas",
  medirTexto(["JUAN", "GERENTE"], 1.2).altoCm > 2.4,
);
comprobar("sin texto no hay medida", medirTexto([], 1.2).anchoCm === 0);
comprobar("con alto cero tampoco", medirTexto(["JUAN"], 0).anchoCm === 0);

console.log("\nEl ajuste REDUCE y nunca amplía (regla del ERP)");
comprobar(
  "un texto que ya cabe se queda igual",
  altoQueEntra(["JUAN"], 1.2, 13) === 1.2,
  String(altoQueEntra(["JUAN"], 1.2, 13)),
);
const bajado = altoQueEntra(["DEPARTAMENTO DE SISTEMAS"], 2.5, 13);
comprobar("uno que se pasa baja de letra", bajado < 2.5, `${bajado} cm`);
comprobar(
  "y con esa letra ya entra",
  medirTexto(["DEPARTAMENTO DE SISTEMAS"], bajado).anchoCm <= 13.0001,
  `${medirTexto(["DEPARTAMENTO DE SISTEMAS"], bajado).anchoCm.toFixed(2)} cm`,
);
comprobar("sin ancho disponible no se inventa un ajuste", altoQueEntra(["JUAN"], 1.2, 0) === 1.2);

console.log("\nLa revisión dice lo que no cabe, con la medida real de la posición");
const noCabe = revisarTexto({
  texto: "DEPARTAMENTO DE SISTEMAS",
  altoLetraCm: 2.5,
  anchoDisponibleCm: 13,
});
comprobar("no se puede bordar así", !noCabe.sePuede);
comprobar(
  "y el motivo trae los dos números",
  /42\.\d cm de ancho/.test(noCabe.problemas[0] ?? "") &&
    /13\.0 cm/.test(noCabe.problemas[0] ?? ""),
  noCabe.problemas[0],
);
const cabeBien = revisarTexto({
  texto: "JUAN PEREZ",
  altoLetraCm: ALTO_LETRA_DEFAULT,
  anchoDisponibleCm: 13,
});
comprobar("un nombre normal en el pecho no tiene impedimento", cabeBien.sePuede);
comprobar("el texto vacío sí lo tiene", !revisarTexto({ texto: "", altoLetraCm: 1.2 }).sePuede);
comprobar(
  "sin medida de la posición no se afirma que quepa",
  revisarTexto({ texto: "JUAN", altoLetraCm: 1.2 }).pendientes.some((m) =>
    /no trae medida/i.test(m),
  ),
);

console.log("\nLo que no sabemos sigue saliendo marcado");
comprobar("el catálogo de letras sigue declarado como pendiente", CATALOGO_LETRAS_PENDIENTE);
comprobar("y por eso toda medida sale estimada", cabeBien.medida.estimada);
comprobar("con su motivo escrito", cabeBien.medida.porQueEstimada.length > 40);
comprobar(
  "nunca se afirma que el ERP vaya a aceptar el texto",
  cabeBien.pendientes.some((m) => /lo decide el ERP/i.test(m)),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
