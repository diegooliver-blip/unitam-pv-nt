import {
  CATALOGO_PARA_BUSCAR,
  CATALOGO_PARA_EMPAREJAR,
  CUANTOS_DISPONIBLES,
  CUANTOS_HILOS_REALES,
  HILOS_DISPONIBLES,
  SE_PUEDE_EMPAREJAR,
  AVISO_SUGERENCIA,
} from "@/lib/catalogo-hilos";
import { buscarHilo } from "@/lib/hilos-mapa";
import archivo from "@/../datos-reales/negocio/colores-hilo.json";

/* El catálogo real de hilos de UNITAM: la carta IRIS.
 *
 * 301 colores transcritos de la carta física. Lo que estas pruebas cuidan es la
 * frontera: la clave y el nombre son REALES y ya sirven para buscar y asignar a
 * mano; el VALOR DE COLOR no está, y sin él el emparejamiento automático no
 * puede correr sobre este catálogo. Confundir las dos cosas haría creer que el
 * sistema propone hilos IRIS cuando todavía no puede.
 *
 *   npm run datos:probar:catalogohilos
 */

let fallas = 0;
function comprobar(que: string, cierto: boolean, detalle = "") {
  console.log(`${cierto ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!cierto) fallas += 1;
}

const filas = archivo.colores as { clave: string; nombre: string; pantone: string | null }[];

console.log("\nLa carta está completa y cuadra con lo que declaró Diego");
comprobar("301 colores transcritos", filas.length === 301, String(filas.length));
comprobar(
  "289 con Pantone impreso",
  filas.filter((f) => f.pantone).length === 289,
  String(filas.filter((f) => f.pantone).length),
);
comprobar(
  "12 (HI) ORIGINAL sin Pantone",
  filas.filter((f) => !f.pantone).length === 12,
  String(filas.filter((f) => !f.pantone).length),
);
comprobar(
  "los totales del archivo coinciden con las filas",
  archivo.totales.colores === filas.length,
);

console.log("\nEs el mismo catálogo que usa el ERP");
/* El caso real de proceso-02: el ERP propuso el 1254 donde iba el 1018. Si las
 * dos claves están en la carta, el catálogo del ERP ES este. */
const porClave = new Map(CATALOGO_PARA_BUSCAR.map((h) => [h.clave, h]));
comprobar("1018 existe y es FOXY RED", porClave.get("1018")?.nombre === "FOXY RED");
comprobar("1254 existe y es INTENSE WARM RED", porClave.get("1254")?.nombre === "INTENSE WARM RED");
comprobar(
  "y son colores distintos, que es justo lo que el ERP confundió",
  porClave.get("1018")?.pantone !== porClave.get("1254")?.pantone,
);

console.log("\nBuscar y asignar a mano: corre sobre el catálogo REAL");
comprobar("hay 298 hilos buscables", CUANTOS_HILOS_REALES === 298, String(CUANTOS_HILOS_REALES));
comprobar("y 294 disponibles", CUANTOS_DISPONIBLES === 294, String(CUANTOS_DISPONIBLES));
comprobar(
  "los 4 tachados a mano en la carta siguen listados, pero marcados",
  CUANTOS_HILOS_REALES - CUANTOS_DISPONIBLES === 4,
);
comprobar(
  "ninguna clave dudosa se puede pedir",
  CATALOGO_PARA_BUSCAR.every((h) => !h.clave.includes("?")),
);
comprobar(
  "el 1082 dudoso de la carta quedó fuera y el confirmado dentro",
  porClave.get("1082")?.nombre === "PEPPERMINT" && !porClave.has("1082?"),
);

console.log("\nLa búsqueda encuentra como habla la sucursal");
comprobar("por clave: 1018", buscarHilo(CATALOGO_PARA_BUSCAR, "1018")[0]?.clave === "1018");
comprobar(
  "por nombre de la carta: foxy",
  buscarHilo(CATALOGO_PARA_BUSCAR, "foxy")[0]?.clave === "1018",
);
/* La carta está en inglés y la sucursal dice el color en español. Sin el puente
 * de idioma, "rojo" no encontraba un solo hilo de los 298. */
const enRojo = buscarHilo(CATALOGO_PARA_BUSCAR, "rojo");
comprobar("en español: rojo encuentra los RED", enRojo.length > 5, `${enRojo.length} hilos`);
comprobar(
  "y todos los que devuelve son rojos en la carta o en el nombre del ERP",
  enRojo.every((h) => /RED/.test(h.nombre) || /ROJO/i.test(h.erp?.nombre ?? "")),
);
comprobar(
  "naranja encuentra los ORANGE",
  buscarHilo(CATALOGO_PARA_BUSCAR, "naranja").some((h) => /ORANGE/.test(h.nombre)),
);
comprobar(
  "cafe encuentra los BROWN, con y sin acento",
  buscarHilo(CATALOGO_PARA_BUSCAR, "café").length ===
    buscarHilo(CATALOGO_PARA_BUSCAR, "cafe").length &&
    buscarHilo(CATALOGO_PARA_BUSCAR, "cafe").some((h) => /BROWN/.test(h.nombre)),
);
comprobar(
  "un término que no existe devuelve vacío",
  buscarHilo(CATALOGO_PARA_BUSCAR, "zzzz").length === 0,
);

console.log("\nEl automático NO finge que puede");
/* Desde el volcado del ERP (2026-10-02) el rgb sale de pvcatcolor, cruzado
 * por la clave IRIS del nombre. Cobertura parcial: lo que no casa queda vacío. */
const conColor = CATALOGO_PARA_BUSCAR.filter((h) => h.rgb !== "");
comprobar("el emparejamiento real corre con el rgb del ERP", SE_PUEDE_EMPAREJAR);
comprobar(
  "ningún hilo trae un rgb sin procedencia del ERP",
  (archivo.colores as { valorColor: string | null; valorColorOrigen?: string }[]).every(
    (c) => c.valorColor == null || c.valorColorOrigen === "ERP pvcatcolor 2026-10-02",
  ),
);
comprobar("y la cobertura es parcial, no rellenada", conColor.length < CATALOGO_PARA_BUSCAR.length);
comprobar(
  "ningún rgb sospechoso entra al automático",
  CATALOGO_PARA_EMPAREJAR.every(
    (h) => !CATALOGO_PARA_BUSCAR.find((x) => x.clave === h.clave)?.rgbSospechoso,
  ),
);
comprobar("y la pantalla está obligada a decir que es parcial", AVISO_SUGERENCIA.length > 0);
comprobar("el aviso dice POR QUÉ", /valor de color/i.test(AVISO_SUGERENCIA));

console.log("\nLo que queda pendiente está dicho en el dato");
comprobar("el archivo declara que falta el RGB", /valor de color/i.test(archivo.pregunta));
comprobar(
  "y explica por qué no se deriva del Pantone",
  archivo.porQueNoSeDerivaElColor.length > 80,
);
comprobar("y cómo se completa", archivo.comoSeCompleta.length >= 3);
comprobar("las incidencias de la carta viajan con el dato", archivo.incidencias.length === 4);
comprobar(
  "el archivo sigue marcado PARCIAL, no REAL",
  archivo.estado === "PARCIAL",
  archivo.estado,
);
comprobar(
  "todos los disponibles traen nombre legible o lo declaran",
  HILOS_DISPONIBLES.every((h) => h.nombre.trim() !== ""),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
