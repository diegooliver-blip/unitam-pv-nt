import {
  candidatasDeTamano,
  claveAutomatica,
  claveDeTamano,
  combinacionesDelCatalogo,
  INDICE_ERP_OPCION_MEDIANO,
  letraDeTipo,
  NOMBRE_OPCION_MEDIANO,
  opcionTamano,
  PENDIENTES_DE_CONFIRMAR,
  resumenDeAutomatizacion,
} from "@/lib/clave-tamano";
import { articulosDe } from "@/lib/variantes-logo";

/* La clave del tamaño del logotipo · `Spu_SolLogObtieneTamanoLogo` y
 * `AccionesLogotipos.cs`. Es la clave que decide el precio que se cobra. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nLa letra con la que consulta el ERP es la primera de la descripcion");
comprobar("Bordado va como B", letraDeTipo("Bordado") === "B");
comprobar("Impreso va como I", letraDeTipo("Impreso") === "I");
comprobar("Gorra va como G", letraDeTipo("Gorra") === "G");
comprobar("Parche va como P", letraDeTipo("Parche") === "P");
comprobar("Vinil va como V", letraDeTipo("Vinil") === "V");
comprobar("Pin es el caso especial: va como N, no como P", letraDeTipo("Pin") === "N");
comprobar(
  "las tres tecnicas de bordado comparten letra",
  letraDeTipo("Bordado con Aplicación") === "B" && letraDeTipo("Bordado dry action") === "B",
);
comprobar("un tipo vacio no tiene letra", letraDeTipo("   ") === null);

console.log("\nUna sola candidata: la clave se pone sola, igual que en el ERP");
const gorraMediano = claveDeTamano("Gorra", 3);
comprobar("Gorra Mediano se resuelve", gorraMediano.estado === "resuelta");
comprobar("y la clave es LG007B", gorraMediano.clave === "LG007B", String(gorraMediano.clave));
comprobar("con su precio real", gorraMediano.candidatas[0]?.precio === 54.31);
comprobar("claveAutomatica la entrega", claveAutomatica("Gorra", 3) === "LG007B");

comprobar("Vinil Extra Grande se resuelve en VINIREG", claveAutomatica("Vinil", 1) === "VINIREG");
comprobar("Vinil Chico NO se resuelve solo", claveAutomatica("Vinil", 4) === null);
comprobar("Impreso Extra Grande se resuelve en LG006B", claveAutomatica("Impreso", 1) === "LG006B");
comprobar("Parche Mediano se resuelve en LG004A", claveAutomatica("Parche", 3) === "LG004A");

console.log("\nVarias candidatas: se preguntan, NO se elige la primera ni la mas barata");
const gorraChico = claveDeTamano("Gorra", 4);
comprobar("Gorra Chico pregunta", gorraChico.estado === "preguntar");
comprobar("y no entrega clave", gorraChico.clave === null);
comprobar("son dos: la normal y la 3D", gorraChico.candidatas.length === 2);
comprobar(
  "LG014A a 38.79 y LG020A a 77.59",
  gorraChico.candidatas.map((c) => `${c.clave}:${c.precio}`).join(" ") ===
    "LG014A:38.79 LG020A:77.59",
  gorraChico.candidatas.map((c) => c.clave).join(","),
);
comprobar("y el mensaje pide saber si lleva relieve", gorraChico.mensaje.includes("relieve 3D"));

const bordadoChico = claveDeTamano("Bordado", 4);
comprobar("Bordado Chico pregunta", bordadoChico.estado === "preguntar");
comprobar("son tres claves", bordadoChico.candidatas.length === 3);
comprobar(
  "y van de 38.79 a 861.21: elegir a ciegas no es opcion",
  bordadoChico.mensaje.includes("$38.79") && bordadoChico.mensaje.includes("$861.21"),
  bordadoChico.mensaje,
);
comprobar(
  "la mas barata NO se devuelve sola",
  bordadoChico.clave === null && claveAutomatica("Bordado", 4) === null,
);
comprobar(
  "las tres tecnicas de bordado dan lo mismo, porque comparten la letra B",
  claveDeTamano("Bordado con Aplicación", 4)
    .candidatas.map((c) => c.clave)
    .join() === bordadoChico.candidatas.map((c) => c.clave).join() &&
    claveDeTamano("Bordado dry action", 4)
      .candidatas.map((c) => c.clave)
      .join() === bordadoChico.candidatas.map((c) => c.clave).join(),
);

console.log("\nEl relieve 3D desempata la gorra chica, como @bordado3D en el procedimiento");
comprobar("con 3D queda LG020A", claveAutomatica("Gorra", 4, { tresD: true }) === "LG020A");
comprobar("sin 3D queda LG014A", claveAutomatica("Gorra", 4, { tresD: false }) === "LG014A");
comprobar(
  "y el precio cambia al doble: 38.79 contra 77.59",
  claveDeTamano("Gorra", 4, { tresD: false }).candidatas[0]?.precio === 38.79 &&
    claveDeTamano("Gorra", 4, { tresD: true }).candidatas[0]?.precio === 77.59,
);
comprobar(
  "el filtro 3D NO se aplica fuera de gorra chica",
  candidatasDeTamano("Gorra", 3, { tresD: true }).length === 1 &&
    candidatasDeTamano("Bordado", 4, { tresD: true }).length === 3,
);

console.log("\nLo que el catalogo no tiene no se inventa");
const pin = claveDeTamano("Pin", 3);
comprobar("Pin no tiene renglon", pin.estado === "sin-renglon" && pin.clave === null);
comprobar("Gorra Grande tampoco existe", claveDeTamano("Gorra", 2).estado === "sin-renglon");
comprobar("y se dice en voz alta", pin.mensaje.includes("no está en el catálogo"));

console.log("\nResolver la clave NO resuelve que articulo se cobra: son dos preguntas");
const parcheGrande = claveDeTamano("Parche", 2);
comprobar("Parche Grande tiene una sola clave de tamaño", parcheGrande.estado === "resuelta");
comprobar("y es LG004D", parcheGrande.clave === "LG004D");
/* Estas tres aserciones cambiaron el 2026-09-15 y el cambio es el arreglo.
 * Antes los artículos se buscaban leyendo la DESCRIPCIÓN de la lista de
 * precios, y eso metía en Parche/Grande tres artículos que no son la misma
 * variante (LG002D franquicia, LG005D de 50-75 mil puntadas) y en Bordado/Chico
 * el de DOS logotipos (LG002A) y el de TRES (LG003A). Ahora los artículos salen
 * del catálogo del ERP, que es quien decide qué clave sirve para qué variante:
 * Parche/Grande deja de ser ambigua, y la ambigüedad de Bordado/Chico resulta
 * ser otra —LG018A y LGCBS0— y esa sí es real. */
comprobar(
  "Parche Grande ya no es ambigua: un solo articulo",
  articulosDe("Parche", "Grande").length === 1,
  articulosDe("Parche", "Grande")
    .map((a) => a.sku)
    .join(","),
);
comprobar("y por eso no arrastra aviso de precio", parcheGrande.avisoPrecio === null);
comprobar(
  "Bordado Chico si es ambiguo de verdad, y el aviso los nombra",
  bordadoChico.avisoPrecio !== null &&
    bordadoChico.avisoPrecio.includes("LG018A") &&
    bordadoChico.avisoPrecio.includes("LG001A"),
  String(bordadoChico.avisoPrecio),
);
comprobar("Gorra Mediano no tiene ese aviso", gorraMediano.avisoPrecio === null);

console.log("\nLa sub-opcion del Mediano se deriva de la medida cuando solo una cabe");
const anchoDeBata = opcionTamano("Parche", 3, 22, 3);
comprobar("22 x 3 cm solo cabe en Razon Social (Bata)", anchoDeBata.opcion === "razon-social");
comprobar("el ERP lo guarda como 0", anchoDeBata.indiceErp === 0);
comprobar(
  "y explica por que: 22 no cabe en el tope de 20",
  anchoDeBata.mensaje.includes("20 cm"),
  anchoDeBata.mensaje,
);

const altoDeLogo = opcionTamano("Parche", 3, 15, 10);
comprobar(
  "15 x 10 cm solo cabe en Logo, pecho, espalda",
  altoDeLogo.opcion === "logo-pecho-espalda",
);
comprobar("el ERP lo guarda como 1", altoDeLogo.indiceErp === 1);
comprobar(
  "y explica por que: 10 de alto no cabe en el tope de 4",
  altoDeLogo.mensaje.includes("4 cm"),
  altoDeLogo.mensaje,
);

const lasDos = opcionTamano("Parche", 3, 15, 3);
comprobar("15 x 3 cm cabe en las dos: no se adivina", lasDos.estado === "indeterminada");
comprobar("no se devuelve opcion", lasDos.opcion === null && lasDos.indiceErp === null);
comprobar("y se ofrecen las dos", lasDos.opciones.length === 2);

comprobar("22 x 10 cm no cabe en ninguna", opcionTamano("Parche", 3, 22, 10).estado === "no-cabe");
comprobar(
  "sin medida capturada tampoco se adivina",
  opcionTamano("Parche", 3, 0, 0).estado === "indeterminada",
);

console.log("\nLa sub-opcion solo existe donde el ERP la guarda");
comprobar("en Chico no aplica", opcionTamano("Parche", 4, 10, 3).estado === "no-aplica");
comprobar("en Grande tampoco", opcionTamano("Parche", 2, 22, 3).estado === "no-aplica");
comprobar(
  "en Bordado el ERP la deja en null",
  opcionTamano("Bordado", 3, 22, 3).estado === "no-aplica",
);
comprobar("en Vinil igual", opcionTamano("Vinil", 3, 22, 3).estado === "no-aplica");
comprobar("en Gorra igual", opcionTamano("Gorra", 3, 22, 3).estado === "no-aplica");
comprobar(
  "y en Pin, que el ERP esconde el radio",
  opcionTamano("Pin", 3, 22, 3).estado === "no-aplica",
);
comprobar(
  "los nombres son los de la pantalla del ERP",
  NOMBRE_OPCION_MEDIANO["razon-social"] === "Razón Social (Bata)" &&
    INDICE_ERP_OPCION_MEDIANO["logo-pecho-espalda"] === 1,
);

console.log("\nCuanto se automatiza, con el catalogo real en la mano");
const r = resumenDeAutomatizacion();
comprobar("22 combinaciones de tecnica y tamaño", r.total === 22, String(r.total));
comprobar("8 se ponen solas", r.solas === 8, String(r.solas));
comprobar("14 exigen preguntar", r.preguntan === 14, String(r.preguntan));
comprobar(
  "con el dato del relieve son 9 las que se ponen solas",
  r.solas + (claveAutomatica("Gorra", 4, { tresD: false }) ? 1 : 0) === 9,
);
comprobar(
  "ninguna combinacion del catalogo se queda sin candidatas",
  combinacionesDelCatalogo().every((c) => c.candidatas >= 1),
);
comprobar(
  "y toda combinacion de una sola candidata entrega clave",
  combinacionesDelCatalogo()
    .filter((c) => c.candidatas === 1)
    .every((c) => claveAutomatica(c.tipo, c.idTamano) !== null),
);

console.log("\nLos huecos se declaran, no se rellenan");
comprobar("hay pendientes escritos", PENDIENTES_DE_CONFIRMAR.length >= 5);
comprobar(
  "el desempate es uno de ellos",
  PENDIENTES_DE_CONFIRMAR.some((p) => p.id === "desempate"),
);
comprobar(
  "y las dos copias del procedimiento que no coinciden, tambien",
  PENDIENTES_DE_CONFIRMAR.some((p) => p.id === "dos-copias-del-sp"),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
