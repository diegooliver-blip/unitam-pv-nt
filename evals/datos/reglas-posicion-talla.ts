import {
  aceptaAro,
  anchoDeTexto,
  CATALOGO_HILOS,
  CATALOGO_LETRAS,
  CATALOGO_POSICIONES,
  CATALOGO_PRODUCTO_HILOS,
  caracteresSinPuntada,
  clavePosicion,
  conflictoDeUnitalla,
  describirTope,
  esMayuscula,
  espaciosImaginarios,
  excedeElTope,
  faltaEnLaMedida,
  faltanMedidasDeTallas,
  faltaParaAltaDeCaracter,
  faltaParaAltaDeHilosDeProducto,
  hayCatalogoDePosiciones,
  hilosDelProducto,
  hilosElegibles,
  LARGO_SKU_SIN_TALLA,
  modoDeMedida,
  modoDePosicion,
  motivoCaracteresSinPuntada,
  motivoDemasiadasPrincipales,
  motivoNoEntra,
  motivoSubLineaSinAro,
  motivoTextoRechazado,
  posicionesDeLaPrenda,
  posicionVigente,
  principalesDe,
  revisarLogotipoEnPosicion,
  rgbDeHilo,
  sinMedidas,
  skuParaHilos,
  SUBLINEAS_SIN_ARO,
  TALLA_UNICA,
  TOPE_PRINCIPALES,
  TOPE_TAMANO_CARACTER,
  topeDeLaTalla,
  topeDeMedida,
  type AnchoDeCaracter,
  type ColorDeHilo,
  type MedidaDeTalla,
  type PosicionDePrenda,
} from "@/lib/posicion-talla";
import { AROS_CONOCIDOS } from "@/lib/medidas-aro";

/* Posición × talla · módulos Posiciones, CatLetrasTamanios, CatProductoHilos y
 * ColoresHilos del ERP.
 *
 * Los datos de prueba de este archivo son INVENTADOS a propósito y se quedan
 * aquí dentro: prueban la regla, no el catálogo. El catálogo real no lo
 * tenemos, y por eso las últimas comprobaciones verifican justo eso — que con
 * el catálogo vacío el sistema dice «no sé» y no se inventa una medida. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const medida = (p: Partial<MedidaDeTalla> & { talla: string }): MedidaDeTalla => ({
  escala: "alfa",
  anchoCm: 0,
  altoCm: 0,
  diametroCm: 0,
  ...p,
});

const posicion = (p: Partial<PosicionDePrenda>): PosicionDePrenda => ({
  idPosicionPrenda: 1,
  idGrupo: "PT_CAMISA",
  idTipoPrenda: 7,
  idRegion: 3,
  idLinea: "01",
  idSubLinea: "02",
  posc: "A1",
  descripcion: "Pecho izquierdo",
  especificacion: "A 10 cm del hombro",
  cDiametro: "N",
  vDiametro: "",
  principal: false,
  girado: false,
  est: 1,
  medidas: [],
  ...p,
});

console.log("\nLa posicion es de una prenda, no del catalogo en general");
comprobar(
  "la llave son linea + sublinea + posicion",
  clavePosicion({ idLinea: "01", idSubLinea: "02", posc: "A1" }) === "0102A1",
);
{
  const catalogo = [
    posicion({ idPosicionPrenda: 1, idGrupo: "PT_CAMISA", idTipoPrenda: 7 }),
    posicion({ idPosicionPrenda: 2, idGrupo: "PT_GORRA", idTipoPrenda: 9 }),
    posicion({ idPosicionPrenda: 3, idGrupo: "PT_CAMISA", idTipoPrenda: 7, est: 2 }),
    posicion({ idPosicionPrenda: 4, idGrupo: "PT_CAMISA", idTipoPrenda: 7, idRegion: 8 }),
  ];
  const deLaCamisa = posicionesDeLaPrenda(catalogo, { idGrupo: "PT_CAMISA", idTipoPrenda: 7 });
  comprobar(
    "la gorra no aparece en la camisa",
    !deLaCamisa.some((p) => p.idGrupo === "PT_GORRA"),
    JSON.stringify(deLaCamisa.map((p) => p.idPosicionPrenda)),
  );
  comprobar(
    "la posicion dada de baja no se ofrece",
    !deLaCamisa.some((p) => p.idPosicionPrenda === 3),
  );
  comprobar(
    "Est = 2 es baja",
    !posicionVigente(posicion({ est: 2 })) && posicionVigente(posicion({})),
  );
  comprobar(
    "filtrando por region solo queda la de esa region",
    posicionesDeLaPrenda(catalogo, { idGrupo: "PT_CAMISA", idTipoPrenda: 7, idRegion: 8 })
      .length === 1,
  );
}

console.log("\nDTF y Vinil Reflejante no se miden con aro: no se bordan, se prensan");
comprobar(`son ${SUBLINEAS_SIN_ARO.length} sublineas`, SUBLINEAS_SIN_ARO.length === 2);
comprobar("la 05 no acepta aro", !aceptaAro("05"));
comprobar("la 09 no acepta aro", !aceptaAro("09"));
comprobar("la 02 si", aceptaAro("02") && motivoSubLineaSinAro("02") === null);
comprobar(
  "y el motivo nombra la sublinea",
  (motivoSubLineaSinAro("05") ?? "").includes("Impreso DTF"),
  motivoSubLineaSinAro("05") ?? "",
);

console.log("\nHay cuatro modos de medida y la columna Ancho no siempre es un ancho");
comprobar("C_Diametro N es centimetros libres", modoDeMedida("N", "") === "ancho-y-alto");
comprobar("S sin V es aro puro", modoDeMedida("S", "") === "diametro");
comprobar("S + W pone el aro en el ancho", modoDeMedida("S", "W") === "diametro-en-ancho");
comprobar("S + H pone el aro en el alto", modoDeMedida("S", "H") === "diametro-en-alto");
comprobar("y no distingue mayusculas", modoDeMedida("s", "w") === "diametro-en-ancho");

{
  const m = medida({ talla: "G", anchoCm: 11, altoCm: 6.5, diametroCm: 8.5 });
  comprobar(
    "en aro puro solo cuenta el diametro",
    describirTope(topeDeMedida("diametro", m)) === "Diámetro 8.5 cm (aro)",
    describirTope(topeDeMedida("diametro", m)),
  );
  comprobar(
    "en aro-en-ancho el ancho se lee como diametro",
    describirTope(topeDeMedida("diametro-en-ancho", m)) === "Diámetro 11.0 cm (aro) · Alto 6.5 cm",
    describirTope(topeDeMedida("diametro-en-ancho", m)),
  );
  comprobar(
    "en aro-en-alto el alto se lee como diametro",
    describirTope(topeDeMedida("diametro-en-alto", m)) === "Ancho 11.0 cm · Diámetro 6.5 cm (aro)",
    describirTope(topeDeMedida("diametro-en-alto", m)),
  );
  comprobar(
    "sin aro los dos son centimetros",
    describirTope(topeDeMedida("ancho-y-alto", m)) === "Ancho 11.0 cm · Alto 6.5 cm",
  );
}

console.log("\nLa lista de aros solo muerde en la columna que el modo usa como aro");
comprobar(
  "13 es aro conocido",
  AROS_CONOCIDOS.includes(13) &&
    faltaEnLaMedida("diametro", medida({ talla: "M", diametroCm: 13 })).length === 0,
);
comprobar(
  "9 no es aro y se rechaza",
  faltaEnLaMedida("diametro", medida({ talla: "M", diametroCm: 9 })).length === 1,
);
comprobar(
  "un ancho de 9 cm SIN aro pasa: son centimetros libres",
  faltaEnLaMedida("ancho-y-alto", medida({ talla: "M", anchoCm: 9, altoCm: 4 })).length === 0,
);
comprobar(
  "el mismo 9 en la columna de aro no pasa",
  faltaEnLaMedida("diametro-en-ancho", medida({ talla: "M", anchoCm: 9, altoCm: 4 })).length === 1,
);
comprobar(
  "y el alto que lo acompaña sigue siendo centimetro libre",
  faltaEnLaMedida("diametro-en-ancho", medida({ talla: "M", anchoCm: 11, altoCm: 7.3 })).length ===
    0,
);
comprobar(
  "el mensaje del aro dice cuales existen",
  (faltaEnLaMedida("diametro", medida({ talla: "M", diametroCm: 9 }))[0] ?? "").includes("5.5"),
);

console.log("\nUna talla marcada sin medida no se guarda");
comprobar(
  "aro puro exige el diametro",
  faltanMedidasDeTallas(
    posicion({ cDiametro: "S", vDiametro: "", medidas: [medida({ talla: "CH" })] }),
  ).length === 1,
);
comprobar(
  "sin aro exige ancho Y alto",
  faltanMedidasDeTallas(posicion({ medidas: [medida({ talla: "CH", anchoCm: 8, altoCm: 0 })] }))
    .length === 1,
);
comprobar(
  "completa no falta nada",
  faltanMedidasDeTallas(posicion({ medidas: [medida({ talla: "CH", anchoCm: 8, altoCm: 5 })] }))
    .length === 0,
);
comprobar(
  "y falla talla por talla",
  faltanMedidasDeTallas(
    posicion({
      medidas: [medida({ talla: "CH" }), medida({ talla: "G", anchoCm: 8, altoCm: 5 })],
    }),
  ).length === 2,
);

console.log("\nDesmarcar una talla borra sus tres medidas: no queda medida huerfana");
{
  const limpia = sinMedidas(medida({ talla: "G", anchoCm: 11, altoCm: 6, diametroCm: 8.5 }));
  comprobar(
    "las tres en cero",
    limpia.anchoCm === 0 && limpia.altoCm === 0 && limpia.diametroCm === 0,
  );
  comprobar("y la talla sigue siendo la misma", limpia.talla === "G" && limpia.escala === "alfa");
}

console.log("\nLa unitalla es excluyente");
comprobar("la clave es UN", TALLA_UNICA === "UN");
comprobar("sola pasa", conflictoDeUnitalla([{ escala: "alfa", talla: "UN" }]) === null);
comprobar(
  "sin unitalla pasa",
  conflictoDeUnitalla([
    { escala: "alfa", talla: "CH" },
    { escala: "numerica", talla: "34" },
  ]) === null,
);
comprobar(
  "con otra alfa se bloquea",
  conflictoDeUnitalla([
    { escala: "alfa", talla: "UN" },
    { escala: "alfa", talla: "G" },
  ]) !== null,
);
comprobar(
  "con una numerica tambien",
  conflictoDeUnitalla([
    { escala: "alfa", talla: "UN" },
    { escala: "numerica", talla: "34" },
  ]) !== null,
);

console.log("\nLa medida sale de la TALLA, no de la posicion sola");
{
  const p = posicion({
    cDiametro: "S",
    vDiametro: "",
    medidas: [
      medida({ escala: "alfa", talla: "CH", diametroCm: 5.5 }),
      medida({ escala: "alfa", talla: "2XL", diametroCm: 11 }),
      medida({ escala: "numerica", talla: "34", diametroCm: 8.5 }),
    ],
  });
  const ch = topeDeLaTalla(p, "alfa", "CH");
  const xxl = topeDeLaTalla(p, "alfa", "2XL");
  comprobar(
    "la CH y la 2XL NO miden lo mismo",
    ch.hay &&
      xxl.hay &&
      ch.tope.modo === "diametro" &&
      xxl.tope.modo === "diametro" &&
      ch.tope.aroCm === 5.5 &&
      xxl.tope.aroCm === 11,
  );
  comprobar(
    "la escala numerica es otra tabla",
    topeDeLaTalla(p, "numerica", "34").hay && !topeDeLaTalla(p, "numerica", "CH").hay,
  );
  const sinConfigurar = topeDeLaTalla(p, "alfa", "5XL");
  comprobar("una talla sin renglon no es medida cero", !sinConfigurar.hay);
  comprobar(
    "y manda preguntar a Bordados en vez de inventar",
    !sinConfigurar.hay && sinConfigurar.porQueNo.includes("Bordados"),
    sinConfigurar.hay ? "" : sinConfigurar.porQueNo,
  );
  comprobar("el modo se lee de la posicion", modoDePosicion(p) === "diametro");
}

console.log("\nContra un aro se compara el LADO MAYOR; contra centimetros, cada lado");
comprobar(
  "un logo de 6 x 12 no entra en aro de 11",
  excedeElTope({ modo: "diametro", aroCm: 11 }, 6, 12).length === 1,
);
comprobar(
  "el mismo logo entra en aro de 13",
  excedeElTope({ modo: "diametro", aroCm: 13 }, 6, 12).length === 0,
);
comprobar(
  "sin aro, 6 x 12 contra 8 x 14 falla solo por el ancho",
  excedeElTope({ modo: "ancho-y-alto", anchoCm: 8, altoCm: 14 }, 6, 12).length === 0 &&
    excedeElTope({ modo: "ancho-y-alto", anchoCm: 5, altoCm: 14 }, 6, 12).length === 1,
);
comprobar(
  "los dos lados fuera dan dos motivos",
  excedeElTope({ modo: "ancho-y-alto", anchoCm: 5, altoCm: 5 }, 6, 12).length === 2,
);
comprobar(
  "en aro-en-ancho el ancho se compara contra el aro",
  excedeElTope({ modo: "diametro-en-ancho", aroCm: 8.5, altoCm: 20 }, 9, 3).length === 1,
);
comprobar(
  "en aro-en-alto el alto se compara contra el aro",
  excedeElTope({ modo: "diametro-en-alto", anchoCm: 20, aroCm: 8.5 }, 3, 9).length === 1,
);
comprobar(
  "el motivo se lee y dice que hacer",
  motivoNoEntra(excedeElTope({ modo: "diametro", aroCm: 11 }, 6, 12)).includes(
    "cambiar de posición",
  ),
);
comprobar("sin faltantes no dice nada", motivoNoEntra([]) === "");

console.log("\nEl logotipo contra la posicion y la talla, de una pasada");
{
  const p = posicion({
    cDiametro: "S",
    vDiametro: "",
    medidas: [medida({ talla: "CH", diametroCm: 5.5 }), medida({ talla: "2XL", diametroCm: 11 })],
  });
  comprobar(
    "en 2XL cabe",
    revisarLogotipoEnPosicion(p, "alfa", "2XL", { anchoCm: 9, altoCm: 6 }).cabe,
  );
  comprobar(
    "el MISMO logotipo en CH no cabe",
    !revisarLogotipoEnPosicion(p, "alfa", "CH", { anchoCm: 9, altoCm: 6 }).cabe,
  );
  comprobar(
    "y en una talla sin configurar tampoco se promete",
    !revisarLogotipoEnPosicion(p, "alfa", "M", { anchoCm: 1, altoCm: 1 }).cabe,
  );
}

console.log("\nPosiciones principales: hasta 5, y solo se revisa al marcar");
{
  const cinco = Array.from({ length: 5 }, (_, i) =>
    posicion({ idPosicionPrenda: i + 1, principal: true }),
  );
  comprobar(`el tope son ${TOPE_PRINCIPALES}`, TOPE_PRINCIPALES === 5);
  comprobar("cinco marcadas son cinco", principalesDe(cinco).length === 5);
  comprobar("la sexta se bloquea", motivoDemasiadasPrincipales(cinco, true) !== null);
  comprobar("desmarcar nunca se bloquea", motivoDemasiadasPrincipales(cinco, false) === null);
  comprobar(
    "con cuatro se puede marcar",
    motivoDemasiadasPrincipales(cinco.slice(0, 4), true) === null,
  );
}

console.log("\nEl texto bordado se mide letra por letra, no a ojo");
const LETRAS: AnchoDeCaracter[] = [
  { tipoLetra: "BLOCK", caracter: "A", anchoCm: 0.6, altoCm: 0.8, esMayuscula: true },
  { tipoLetra: "BLOCK", caracter: "N", anchoCm: 0.6, altoCm: 0.8, esMayuscula: true },
  { tipoLetra: "BLOCK", caracter: "a", anchoCm: 0.4, altoCm: 0.5, esMayuscula: false },
  { tipoLetra: "BLOCK", caracter: " ", anchoCm: 0.3, altoCm: 0, esMayuscula: false },
  { tipoLetra: "CURSIVA", caracter: "A", anchoCm: 0.9, altoCm: 1.1, esMayuscula: true },
];
comprobar(
  "una letra que ese tipo no tiene se nombra",
  caracteresSinPuntada(LETRAS, "BLOCK", "ANA").join("") === "",
);
comprobar(
  "y la que falta se lista una sola vez",
  caracteresSinPuntada(LETRAS, "BLOCK", "ÑAÑA").join("") === "Ñ",
  caracteresSinPuntada(LETRAS, "BLOCK", "ÑAÑA").join(","),
);
comprobar(
  "el tipo de letra importa: CURSIVA no tiene la N",
  caracteresSinPuntada(LETRAS, "CURSIVA", "ANA").join("") === "N",
);
comprobar(
  "el motivo dice que hacer",
  motivoCaracteresSinPuntada("ÑAÑA", ["Ñ"]).includes("otro tipo de letra"),
);
comprobar("sin faltantes no hay motivo", motivoCaracteresSinPuntada("ANA", []) === "");

console.log("\nLos espacios imaginarios son las separaciones ENTRE letras de cada palabra");
comprobar("ANA tiene 2", espaciosImaginarios("ANA") === 2);
comprobar("una sola letra no tiene ninguna", espaciosImaginarios("A") === 0);
comprobar(
  "dos palabras de cinco letras tienen 8",
  espaciosImaginarios("ANITA MARIA".slice(0, 5) + " " + "MARIA") === 8,
);
comprobar("el espacio real no cuenta", espaciosImaginarios("A A") === 0);
comprobar("los espacios de sobra no inventan palabras", espaciosImaginarios("  AN   NA  ") === 2);
comprobar("texto vacio, cero", espaciosImaginarios("") === 0 && espaciosImaginarios("   ") === 0);

console.log("\nEl ancho del texto suma los anchos tabulados, y declara lo que no sabe");
{
  const r = anchoDeTexto(LETRAS, "BLOCK", "ANA");
  comprobar(
    "0.6 + 0.6 + 0.6 = 1.8",
    r.calculado && Math.abs(r.cm - 1.8) < 1e-9,
    r.calculado ? String(r.cm) : r.porQueNo,
  );
  comprobar("cuenta los caracteres", r.calculado && r.caracteres === 3);
  comprobar(
    "y reporta las separaciones aparte, sin sumarlas a los cm",
    r.calculado && r.separaciones === 2,
  );
  comprobar(
    "mayuscula y minuscula miden distinto",
    (() => {
      const may = anchoDeTexto(LETRAS, "BLOCK", "A");
      const min = anchoDeTexto(LETRAS, "BLOCK", "a");
      return may.calculado && min.calculado && may.cm !== min.cm;
    })(),
  );
  const conFalta = anchoDeTexto(LETRAS, "BLOCK", "ÑA");
  comprobar(
    "una letra que no existe NO devuelve un numero",
    !conFalta.calculado,
    conFalta.calculado ? String(conFalta.cm) : conFalta.porQueNo,
  );
  comprobar("texto vacio tampoco", !anchoDeTexto(LETRAS, "BLOCK", "   ").calculado);
  comprobar(
    "y con el catalogo vacio dice que no se puede prometer",
    (() => {
      const r2 = anchoDeTexto([], "BLOCK", "ANA");
      return !r2.calculado && r2.porQueNo.includes("Bordados");
    })(),
  );
}

console.log("\nAlta de un caracter del catalogo de letras");
comprobar(`el tope es ${TOPE_TAMANO_CARACTER}`, TOPE_TAMANO_CARACTER === 1000);
comprobar(
  "un alta correcta no tiene faltas",
  faltaParaAltaDeCaracter({ tipoLetra: "BLOCK", caracter: "B", anchoCm: 0.6, altoCm: 0.8 })
    .length === 0,
);
comprobar(
  "dos caracteres no",
  faltaParaAltaDeCaracter({ tipoLetra: "BLOCK", caracter: "AB", anchoCm: 1, altoCm: 1 }).some((f) =>
    f.includes("un carácter"),
  ),
);
comprobar(
  "vacio tampoco (el ERP aqui revienta)",
  faltaParaAltaDeCaracter({ tipoLetra: "BLOCK", caracter: " ", anchoCm: 1, altoCm: 1 }).some((f) =>
    f.includes("Falta el carácter"),
  ),
);
comprobar(
  "1000 es muy alto en X",
  faltaParaAltaDeCaracter({ tipoLetra: "BLOCK", caracter: "B", anchoCm: 1000, altoCm: 1 }).some(
    (f) => f.includes("muy alto en X"),
  ),
);
comprobar(
  "1000 es muy alto en Y",
  faltaParaAltaDeCaracter({ tipoLetra: "BLOCK", caracter: "B", anchoCm: 1, altoCm: 1000 }).some(
    (f) => f.includes("muy alto en Y"),
  ),
);
comprobar(
  "un ancho negativo no es un ancho chico (el ERP lo acepta)",
  faltaParaAltaDeCaracter({ tipoLetra: "BLOCK", caracter: "B", anchoCm: -1, altoCm: 1 }).length ===
    1,
);
comprobar(
  "sin tipo de letra no se guarda",
  faltaParaAltaDeCaracter({ tipoLetra: "", caracter: "B", anchoCm: 1, altoCm: 1 }).length === 1,
);
comprobar(
  "la mayuscula se deduce, no se pregunta",
  esMayuscula("A") && !esMayuscula("a") && !esMayuscula("1") && !esMayuscula(""),
);

console.log("\nLos tres veredictos del servidor sobre un texto");
comprobar("el 1 habla de la posicion", motivoTextoRechazado(1, 2).includes("no cabe"));
comprobar(
  "el 2 habla del tipo de letra",
  motivoTextoRechazado(2, 1).includes("primera letra en mayúscula"),
);
comprobar("el 3 habla de los caracteres", motivoTextoRechazado(3, 3).includes("caracteres"));
comprobar("y cada uno nombra su numero de texto", motivoTextoRechazado(1, 2).includes("texto 2"));

console.log("\nEl hilo depende del producto, y un hilo de baja ya no se elige");
const HILOS: ColorDeHilo[] = [
  { clave: "1018", nombre: "Rojo", rgb: "rgb(200, 16, 46)", activo: true },
  { clave: "1254", nombre: "Naranja", rgb: "rgb(255, 121, 0)", activo: true },
  { clave: "0900", nombre: "Verde viejo", rgb: "rgb(0, 100, 0)", activo: false },
];
comprobar("el de baja no aparece", hilosElegibles(HILOS).length === 2);
comprobar(
  "y los que quedan salen por nombre",
  hilosElegibles(HILOS)[0]?.nombre === "Naranja",
  hilosElegibles(HILOS)
    .map((h) => h.nombre)
    .join(","),
);
comprobar(
  "el RGB real sale del catalogo, no se aproxima",
  JSON.stringify(rgbDeHilo("rgb(200, 16, 46)")) === JSON.stringify({ r: 200, g: 16, b: 46 }),
);
comprobar("un RGB mal formado no inventa un color", rgbDeHilo("rojo fuerte") === null);
comprobar("ni uno fuera de rango", rgbDeHilo("rgb(300, 0, 0)") === null);

console.log("\nEl catalogo producto-hilos va por SKU sin talla");
comprobar(`el largo es ${LARGO_SKU_SIN_TALLA}`, LARGO_SKU_SIN_TALLA === 13);
comprobar("un SKU corto se deja igual", skuParaHilos("CACGPULD0301") === "CACGPULD0301");
comprobar(
  "uno de 15 o mas se recorta a 13",
  skuParaHilos("CACGPULD0301CCH") === "CACGPULD0301C",
  skuParaHilos("CACGPULD0301CCH"),
);
{
  const PRODUCTO = [
    { sku: "CACGPULD0301C", claveColor: "1018" },
    { sku: "CACGPULD0301C", claveColor: "0900" },
    { sku: "OTROPRODUCTO1", claveColor: "1254" },
  ];
  const permitidos = hilosDelProducto(PRODUCTO, HILOS, "CACGPULD0301CCH");
  comprobar(
    "solo salen los colores de ESE producto",
    permitidos !== null && permitidos.length === 1 && permitidos[0]?.clave === "1018",
    JSON.stringify(permitidos?.map((h) => h.clave)),
  );
  comprobar(
    "y el de baja de ese producto tampoco cuela",
    (permitidos ?? []).every((h) => h.activo),
  );
  comprobar(
    "con el catalogo vacio devuelve null, no una lista vacia",
    hilosDelProducto([], HILOS, "X") === null,
  );
}
comprobar(
  "un producto no se da de alta sin colores",
  faltaParaAltaDeHilosDeProducto({ sku: "CACGPULD0301C", colores: [] }).length === 1,
);
comprobar(
  "ni sin SKU",
  faltaParaAltaDeHilosDeProducto({ sku: "  ", colores: ["1018"] }).length === 1,
);
comprobar(
  "con SKU y un color, pasa",
  faltaParaAltaDeHilosDeProducto({ sku: "CACGPULD0301C", colores: ["1018"] }).length === 0,
);

console.log("\nLos catalogos reales no los tenemos, y eso se declara");
comprobar(
  "el de posiciones esta vacio",
  CATALOGO_POSICIONES.length === 0 && !hayCatalogoDePosiciones(),
);
comprobar("el de letras esta vacio", CATALOGO_LETRAS.length === 0);
comprobar("el de hilos esta vacio", CATALOGO_HILOS.length === 0);
comprobar("el de producto-hilos esta vacio", CATALOGO_PRODUCTO_HILOS.length === 0);
comprobar(
  "y con el catalogo vacio no hay posicion que ofrecer",
  posicionesDeLaPrenda(CATALOGO_POSICIONES, { idGrupo: "PT_CAMISA", idTipoPrenda: 7 }).length === 0,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
