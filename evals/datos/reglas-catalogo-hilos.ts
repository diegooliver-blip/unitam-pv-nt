import {
  CATALOGO_PARA_BUSCAR,
  CATALOGO_PARA_EMPAREJAR,
  CUANTOS_DISPONIBLES,
  CUANTOS_HILOS_REALES,
  HILOS_DISPONIBLES,
  SE_PUEDE_EMPAREJAR,
  AVISO_SUGERENCIA,
  AVISO_COLOR_ESTIMADO,
} from "@/lib/catalogo-hilos";
import {
  agregarHilo,
  areaBajoElPunto,
  asignarHilo,
  areasHuerfanas,
  buscarHilo,
  DELTA_E_ES_FONDO,
  deltaE2000,
  hilosParaElNt,
  quitarHilo,
  type MapaDeHilos,
} from "@/lib/hilos-mapa";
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
/* Desde el 2026-11-04 (orden de Diego) sólo los dados de alta en pvcatcolor: 111 activos. */
comprobar(
  "hay 111 hilos buscables (los de pvcatcolor)",
  CUANTOS_HILOS_REALES === 111,
  String(CUANTOS_HILOS_REALES),
);
comprobar("y 110 disponibles", CUANTOS_DISPONIBLES === 110, String(CUANTOS_DISPONIBLES));
comprobar(
  "el tachado a mano en la carta sigue listado, pero marcado",
  CUANTOS_HILOS_REALES - CUANTOS_DISPONIBLES === 1,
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
type FilaColor = {
  clave: string;
  valorColor: string | null;
  valorColorOrigen?: string;
  colorEstimado?: boolean;
  colorEstimadoDe?: string;
  colorEstimadoMotivo?: string;
};
const filasColor = archivo.colores as FilaColor[];
comprobar(
  "ningún rgb sin procedencia: del ERP o ESTIMADO marcado",
  filasColor.every(
    (c) =>
      c.valorColor == null ||
      (c.colorEstimado
        ? c.valorColorOrigen === "ESTIMADO 2026-10-07 (orden de Diego)"
        : c.valorColorOrigen === "ERP pvcatcolor 2026-10-02"),
  ),
);
/* Orden de Diego 2026-10-07: los hilos que el ERP no trae llevan un color
 * ESTIMADO, marcado y con aviso; se confirma en el NT. */
comprobar(
  "todo hilo con clave pedible muestra un color",
  conColor.length === CATALOGO_PARA_BUSCAR.length,
  `${conColor.length} de ${CATALOGO_PARA_BUSCAR.length}`,
);
const estimados = CATALOGO_PARA_BUSCAR.filter((h) => h.colorEstimado);
comprobar(
  "ninguno con color estimado: todos traen el de pvcatcolor",
  estimados.length === 0,
  String(estimados.length),
);
comprobar(
  "113 conservan el rgb real del ERP (ninguno se pisó)",
  filasColor.filter((c) => c.valorColor && !c.colorEstimado).length === 113,
);
comprobar(
  "cada estimado dice de dónde salió y por qué",
  filasColor
    .filter((c) => c.colorEstimado)
    .every(
      (c) =>
        (c.colorEstimadoDe === "pantone" || c.colorEstimadoDe === "nombre") &&
        (c.colorEstimadoMotivo ?? "").length > 0 &&
        /^rgb\(\d{1,3},\d{1,3},\d{1,3}\)$/.test(c.valorColor ?? ""),
    ),
);
comprobar(
  "ningún estimado entra al emparejamiento automático",
  CATALOGO_PARA_EMPAREJAR.every(
    (h) => !CATALOGO_PARA_BUSCAR.find((x) => x.clave === h.clave)?.colorEstimado,
  ),
);
comprobar("el aviso del estimado existe", /variar un poco/.test(AVISO_COLOR_ESTIMADO));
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

console.log("\nAgregar, quitar y el gotero sobre el mapa");
{
  const rojo = { r: 200, g: 20, b: 20 };
  const blanco = { r: 250, g: 250, b: 250 };
  const base: MapaDeHilos = {
    confirmado: true,
    catalogoDemo: false,
    areas: [
      {
        id: "area-1",
        color: rojo,
        poblacion: 0.6,
        hiloClave: "1018",
        hiloNombre: "Rojo",
        hiloRgb: "rgb(200, 20, 20)",
        origen: "sugerido",
        confianza: "alta",
        deltaE: 1,
      },
      {
        id: "area-2",
        color: blanco,
        poblacion: 0.4,
        hiloClave: "1002",
        hiloNombre: "Blanco",
        hiloRgb: "rgb(250, 250, 250)",
        origen: "sugerido",
        confianza: "alta",
        deltaE: 1,
      },
    ],
  };
  const real = CATALOGO_PARA_BUSCAR.find(
    (h) => h.rgb !== "" && h.clave !== "1018" && h.clave !== "1002",
  )!;
  /* Desde el 2026-10-07 todo hilo de la carta trae color (real o estimado);
   * el caso sin RGB se sigue probando con uno armado a mano. */
  const sinRgb = { clave: "9999", nombre: "HILO SIN COLOR (prueba)", rgb: "" };
  const conUno = agregarHilo(base, real);
  const extra = conUno.areas.at(-1)!;
  comprobar(
    "agregarHilo crea un área sin zona: extra-<clave>, población 0, origen agregado",
    extra.id === `extra-${real.clave}` &&
      extra.poblacion === 0 &&
      extra.origen === "agregado" &&
      extra.hiloClave === real.clave &&
      extra.hiloRgb === real.rgb,
  );
  comprobar("y no toca el mapa de entrada (inmutable)", base.areas.length === 2 && base.confirmado);
  comprobar("y tumba la confirmación", !conUno.confirmado);
  comprobar("si el hilo ya está, devuelve el mismo mapa", agregarHilo(conUno, real) === conUno);
  comprobar(
    "un hilo ya asignado a una zona tampoco se duplica",
    agregarHilo(base, { clave: "1018", nombre: "Rojo", rgb: "" }) === base,
  );
  const conSinRgb = agregarHilo(conUno, sinRgb);
  comprobar(
    "un hilo de la carta sin RGB se agrega igual y su hiloRgb queda vacío (no se inventa)",
    conSinRgb.areas.at(-1)!.hiloClave === sinRgb.clave && conSinRgb.areas.at(-1)!.hiloRgb === "",
  );
  comprobar(
    "el agregado viaja al NT detrás de los del arte",
    hilosParaElNt(conSinRgb)
      .map((h) => h.clave)
      .join() === ["1018", "1002", real.clave, sinRgb.clave].join(),
  );
  const sinRojo = quitarHilo(conUno, "1018");
  comprobar(
    "quitarHilo deja la zona real sin hilo, no la borra",
    sinRojo.areas.some((a) => a.id === "area-1" && a.hiloClave === null) &&
      areasHuerfanas(sinRojo).length === 1,
  );
  comprobar("y tumba la confirmación", !sinRojo.confirmado);
  const sinExtra = quitarHilo(conUno, real.clave);
  comprobar(
    "quitar un agregado lo elimina del mapa",
    sinExtra.areas.length === 2 && !sinExtra.areas.some((a) => a.id.startsWith("extra-")),
  );
  const reasignado = asignarHilo(conUno, extra.id, sinRgb);
  comprobar(
    "un agregado reasignado a mano sigue sin zona: quitarlo lo elimina",
    quitarHilo(reasignado, sinRgb.clave).areas.length === 2,
  );
  comprobar("quitar un hilo que no está devuelve el mismo mapa", quitarHilo(base, "9999") === base);
  comprobar(
    "el gotero sobre un rojo casi igual cae en el área roja",
    areaBajoElPunto(conUno, { r: 205, g: 25, b: 18 })?.id === "area-1",
  );
  comprobar(
    "sobre un blanco cae en la blanca",
    areaBajoElPunto(conUno, { r: 245, g: 245, b: 245 })?.id === "area-2",
  );
  const lejos = { r: 20, g: 40, b: 200 };
  comprobar(
    "un color lejos de toda zona (ΔE00 > DELTA_E_ES_FONDO) no es área",
    deltaE2000(lejos, rojo) > DELTA_E_ES_FONDO &&
      deltaE2000(lejos, blanco) > DELTA_E_ES_FONDO &&
      areaBajoElPunto(conUno, lejos) === null,
  );
  const soloAgregado = agregarHilo({ ...base, areas: [] }, real);
  comprobar(
    "un área agregada no tiene zona: el gotero no la elige ni con su propio color",
    areaBajoElPunto(soloAgregado, extra.color) === null,
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
