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
  FUENTES_PARA_PRENDA,
  FUENTE_POR_OMISION,
  fuenteDeTexto,
  anchoDePosicionCm,
  revisarTextoBordado,
  corregirInitCap,
  cobroDeTexto,
  codigoDeTextos,
  armarTextosNt,
  atributosDeCobroNt,
} from "@/lib/texto-bordado";
import { anchoDelErpCm } from "@/lib/erp/textos-bordados";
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

/* ── §7-9 · El texto bordado completo (Diego, 2026-10-16) ─────────────────
 * Contra el snapshot erp-catalogo-letras.json y la lista oficial. */
console.log("\nTexto completo · fuentes reales, la letra es el tamaño");
comprobar(
  "16 fuentes para prenda",
  FUENTES_PARA_PRENDA.length === 16,
  `${FUENTES_PARA_PRENDA.length}`,
);
comprobar(
  "altos de la fuente: 7, 8.5, 10, 10.5, 13, 15, 22 mm",
  [...new Set(FUENTES_PARA_PRENDA.map((f) => f.altoMm))].join(",") === "7,8.5,10,10.5,13,15,22",
  [...new Set(FUENTES_PARA_PRENDA.map((f) => f.altoMm))].join(","),
);
comprobar(
  "fuente por omisión 14 = Normal Chica 7mm",
  fuenteDeTexto(FUENTE_POR_OMISION)?.altoMm === 7,
);
comprobar(
  "ancho de posición: Ancho ?? Diámetro ?? 13",
  anchoDePosicionCm(["CH", null, null, 8.5]) === 8.5 &&
    anchoDePosicionCm(null) === 13 &&
    anchoDePosicionCm(["CH", 9, 3, 8]) === 9,
);

const R = (texto: string, cveLetra: string | null = "14", cveColor: string | null = "01") => ({
  texto,
  cveLetra,
  cveColor,
});
const POS_TEXTO = { clave: "0806CU", descripcion: "BORDAR TEXTO LADO IZQUIERDO" };
const CTX = { sucursal: "PRUEBAS", piezasPorTalla: { CH: 2, MD: 3 } };
const revisa = (
  renglones: ReturnType<typeof R>[],
  extra: Partial<typeof CTX> & Record<string, unknown> = {},
  nombresPorPieza?: { textos: string[]; talla: string; cantidad: number }[],
) =>
  revisarTextoBordado(
    { renglones, posicion: POS_TEXTO, ...(nombresPorPieza ? { nombresPorPieza } : {}) },
    { ...CTX, ...extra },
  );

const okBase = revisa([R("JUAN PEREZ")]);
comprobar(
  "«JUAN PEREZ» en Normal Chica pasa",
  okBase.ok,
  okBase.fallos.map((f) => f.mensaje).join(" | "),
);
comprobar(
  "ancho real = Σ TamanioX + 1 mm entre letras (W3)",
  okBase.medidas[0]?.anchoCm === anchoDelErpCm("JUAN PEREZ", "14") &&
    (okBase.medidas[0]?.anchoCm ?? 0) > 0,
  `${okBase.medidas[0]?.anchoCm} cm`,
);
const cinco = revisa([R("JUAN"), R("VENTAS")]);
comprobar(
  "medido en cada talla de la partida contra 13 cm por omisión",
  cinco.medidas.filter((m) => m.renglon === 1).length === 2 &&
    cinco.medidas.every((m) => m.disponibleCm === 13),
);

const caracter = revisa([R("JUAN€")]);
comprobar(
  "carácter inexistente en la fuente bloquea (C1) y lo nombra",
  caracter.fallos.some((f) => f.regla === "C1" && f.mensaje.includes("«€»")),
  caracter.fallos[0]?.mensaje,
);
comprobar("y no se mide (C1 corre antes que W3)", caracter.medidas.length === 0);

const nombreLargo = "MARIA GUADALUPE HERNANDEZ";
const ancho = revisa([R(nombreLargo)], { anchoPorTallaCm: { CH: 8.5, MD: 8.5 } });
const w3 = ancho.fallos.find((f) => f.regla === "W3");
comprobar(
  "ancho que no cabe bloquea (W3) con el dato exacto",
  !!w3 && /mide \d+\.\d cm; en .* caben 8\.5 cm con Normal Chica 7mm/.test(w3.mensaje),
  w3?.mensaje,
);

const cursiva = revisa([R("JUAN PEREZ", "15")]);
const m1 = cursiva.fallos.find((f) => f.regla === "M1");
comprobar("cursiva con mayúsculas de más bloquea (M1)", !!m1, m1?.mensaje);
comprobar("y ofrece la corrección «Juan Perez»", m1?.correccion === "Juan Perez", m1?.correccion);
comprobar(
  "corregido, pasa",
  revisa([R(corregirInitCap("JUAN PEREZ"), "15")]).fallos.every((f) => f.regla !== "M1"),
);
comprobar(
  "Normal Chica no aplica InitCap",
  okBase.fallos.every((f) => f.regla !== "M1"),
);

comprobar(
  "sin color de hilo bloquea (G2)",
  revisa([R("JUAN", "14", null)]).fallos.some((f) => f.regla === "G2"),
);
comprobar(
  "letra PIN/inactiva no se ofrece (L1)",
  revisa([R("JUAN", "20")]).fallos.some((f) => f.regla === "L1"),
);
comprobar(
  "más de 50 caracteres bloquea",
  revisa([R("A".repeat(51))]).fallos.some((f) => f.regla === "L50"),
);
comprobar(
  "posición de logotipo rechaza el texto (P1)",
  !revisarTextoBordado(
    { renglones: [R("JUAN")], posicion: { clave: "0803O6", descripcion: "LOGO PECHO IZQUIERDO" } },
    CTX,
  ).ok,
);
comprobar(
  "texto 2 sin su cobro bloquea (V1)",
  revisa([R("JUAN"), R("VENTAS")], { codigoCobrado: "1" }).fallos.some(
    (f) => f.regla === "V1" && f.renglon === 2,
  ),
);
const matriz = revisa([R("JUAN€", "15", null)], { sucursal: "MATRIZ" });
comprobar(
  "MATRIZ se salta las validaciones (V2) y avisa",
  matriz.ok && matriz.matriz && matriz.avisos.length === 1,
);

console.log("\nNombres por pieza");
const cuadra = revisa([R("JUAN"), R("VENTAS")], {}, [
  { textos: ["Ana"], talla: "CH", cantidad: 2 },
  { textos: ["Luis", "Caja"], talla: "MD", cantidad: 3 },
]);
comprobar(
  "lista que cuadra con 2 CH + 3 MD pasa",
  cuadra.ok,
  cuadra.fallos.map((f) => f.mensaje).join(" | "),
);
const noCuadra = revisa([R("JUAN")], {}, [{ textos: ["Ana"], talla: "CH", cantidad: 1 }]);
comprobar(
  "faltan nombres: dice cuántos por talla",
  noCuadra.fallos.some((f) => f.regla === "N" && f.talla === "CH" && /Faltan 1/.test(f.mensaje)) &&
    noCuadra.fallos.some((f) => f.regla === "N" && f.talla === "MD"),
);
comprobar(
  "talla que la partida no lleva",
  revisa([R("JUAN")], {}, [{ textos: ["Ana"], talla: "XL", cantidad: 5 }]).fallos.some(
    (f) => f.talla === "XL",
  ),
);

console.log("\nCobro LG006A / LG007A por pieza");
const c1 = cobroDeTexto("1", 10, "MENUDEO");
comprobar(
  "1 texto = LG006A $31.90 × 10 = $319.00, código «1»",
  c1.partidas.length === 1 &&
    c1.partidas[0]!.sku === "LG006A" &&
    c1.partidas[0]!.precioUnitario === 31.9 &&
    c1.partidas[0]!.importe === 319 &&
    c1.partidas[0]!.codigoTexto === "1",
);
const c2 = cobroDeTexto("12", 4, "DISTRIBUIDOR");
comprobar(
  "2 textos = LG007A $50.00, código «12»",
  c2.partidas.length === 1 &&
    c2.partidas[0]!.sku === "LG007A" &&
    c2.partidas[0]!.importe === 200 &&
    c2.partidas[0]!.codigoTexto === "12",
);
const c3 = cobroDeTexto("123", 4, "MENUDEO");
comprobar(
  "3 textos = LG007A + texto 3 SIN PRECIO declarado (hueco)",
  c3.partidas.length === 2 &&
    c3.partidas[1]!.precioUnitario === null &&
    c3.huecos.length === 1 &&
    c3.partidas[0]!.codigoTexto === "123",
);
comprobar(
  "FL DISTRIBUIDOR = $0 (IV00108 FLDISTRIBU)",
  cobroDeTexto("1", 3, "FL DISTRIBUIDOR").partidas[0]!.precioUnitario === 0 &&
    cobroDeTexto("12", 3, "FL DISTRIBUIDOR").partidas[0]!.importe === 0,
);
comprobar(
  "PLATINO sin precio (null), no cero",
  cobroDeTexto("1", 3, "PLATINO").partidas[0]!.precioUnitario === null,
);
comprobar(
  "sin digitalización de texto, declarado como ausencia",
  c1.digitalizacion === null && /ausencia/.test(c1.motivoSinDigitalizacion),
);
comprobar(
  "código de textos según renglones",
  codigoDeTextos({ renglones: [R("A")], posicion: POS_TEXTO }) === "1" &&
    codigoDeTextos({ renglones: [R("A"), R("B")], posicion: POS_TEXTO }) === "12" &&
    /* La ruta real del ERP: texto 3 sin texto 2 es «13» (LG007A, 120 filas
     * en pvpedkitlog); «123» el ERP nunca la cobró. */
    codigoDeTextos({ renglones: [R("A"), R(""), R("C")], posicion: POS_TEXTO }) === "13" &&
    codigoDeTextos({ renglones: [R("A"), R("B"), R("C")], posicion: POS_TEXTO }) === "123",
);

console.log("\nEnvío al NT");
const env = armarTextosNt([
  {
    pos: 1,
    skuPorTalla: { CH: "CACSML0A2414CCH", MD: "CACSML0A2414CMD" },
    piezasPorTalla: { CH: 2, MD: 3 },
    texto: {
      renglones: [R("JUAN"), R("VENTAS")],
      posicion: POS_TEXTO,
      nombresPorPieza: [
        { textos: ["Ana"], talla: "CH", cantidad: 2 },
        { textos: ["Luis", "Caja"], talla: "MD", cantidad: 3 },
      ],
    },
  },
]);
comprobar(
  "pNombres: un consecutivo por nombre",
  (env.pNombres?.match(/<Nombre /g) ?? []).length === 2 &&
    /Consecutivo="2" Nombre="Luis" Departamento="Caja" ColorN="01" LetraN="14"/.test(
      env.pNombres ?? "",
    ),
  env.pNombres ?? "",
);
comprobar(
  "pNombresPartidas: una fila por pieza (5)",
  (env.pNombresPartidas?.match(/<Item /g) ?? []).length === 5 && env.faltas.length === 0,
);
comprobar(
  "pLogotipos lleva Clave y Texto",
  JSON.stringify(atributosDeCobroNt(c2.partidas[0]!)) ===
    JSON.stringify({ Clave: "LG007A", Tamanio: "LG007A", Texto: "12" }),
);
comprobar("texto 3 sin artículo no viaja", atributosDeCobroNt(c3.partidas[1]!) === null);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
