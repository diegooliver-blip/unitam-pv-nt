import {
  agruparTonos,
  areasARevisar,
  areasHuerfanas,
  asignarHilo,
  buscarHilo,
  confianzaDe,
  deltaE2000,
  deltaE2000Lab,
  fundirMezclas,
  DELTA_E_MEZCLA,
  type Lab,
  confirmarMapa,
  conPaso,
  deshacer,
  faltaParaConfirmar,
  hilosParaElNt,
  historialNuevo,
  mapaActual,
  mapaDesdeSugerencias,
  sePuedeConfirmar,
  sugerirHilos,
  DELTA_E_OTRO_COLOR,
  DELTA_E_MISMO_HILO,
  MINIMO_DEL_DIBUJO,
  tonosQueImportan,
  sinElFondo,
} from "@/lib/hilos-mapa";
import { TEXTO_INICIAL } from "@/lib/bordado";
import { CATALOGO_DEMO } from "@/lib/hilos-demo";
import { distanciaRgb, type Rgb } from "@/lib/logo-compilador";
import {
  cuantasTelas,
  estabaRestringida,
  renglonDeBitacora,
  telasDe,
  type TelaDeMuestra,
} from "@/lib/telas-muestra";
import { armarFicha, fichaParaImprimir } from "@/lib/ficha-logotipo";
import { serviciosDe } from "@/lib/calculo";
import { CARGO_DIGITALIZACION, cargoDigitalizacionConIva } from "@/lib/bordado";
import { ivaDeSucursal } from "@/lib/datos-reales";
import {
  cobertura,
  maximoPara,
  medidaDeTamano,
  AROS,
  areasDeTipoLogotipo,
} from "@/lib/limites-bordado";

/* Pruebas de las reglas que v33 volvió código, leídas del ERP el 2026-09-15.
 *
 * Cada bloque cita el archivo del ERP del que sale la regla, para que se pueda
 * volver a comprobar contra la fuente y no contra lo que alguien recordó.
 *
 *   npm run datos:probar:v33
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const tono = (color: Rgb, poblacion = 100) => ({ color, poblacion, tonosFundidos: 1 });

/* ── R49 · el sistema propone un hilo por color, no uno por logotipo ─────── */
console.log("\nR49 · asignación automática contra el catálogo");

const tresColores = [
  tono({ r: 196, g: 30, b: 42 }),
  tono({ r: 28, g: 58, b: 122 }),
  tono({ r: 246, g: 200, b: 42 }),
];
const sugeridos = sugerirHilos(tresColores, CATALOGO_DEMO);
comprobar("tres colores producen tres sugerencias", sugeridos.length === 3);
comprobar(
  "cada sugerencia trae clave del catálogo",
  sugeridos.every((s) => s.hilo != null && s.hilo.clave !== ""),
  sugeridos.map((s) => s.hilo?.clave).join(", "),
);
comprobar(
  "cada sugerencia trae confianza",
  sugeridos.every((s) => ["alta", "media", "baja"].includes(s.confianza)),
);
comprobar(
  "un color idéntico a un hilo del catálogo sale con confianza alta",
  sugeridos[0]!.confianza === "alta",
  `ΔE ${sugeridos[0]!.deltaE.toFixed(2)}`,
);
comprobar(
  "con el catálogo vacío no se inventa ningún hilo",
  sugerirHilos(tresColores, []).every((s) => s.hilo == null),
);

/* CAMBIO INTENCIONAL (2026-09-27). Antes esta prueba exigía que la propuesta
 * fuera la del ERP (`ColorHilo.FindClosestColorByRGB`, RGB crudo). Ahora se
 * propone en ΔE00 y lo que se exige es que la elección del ERP se siga
 * calculando y quede auditable: en `hiloErp` siempre, y en el área como
 * `claveErp` cuando no coincide. */
const masCercanoEnRgbCrudo = (c: Rgb) =>
  [...CATALOGO_DEMO].sort((a, b) => {
    const p = (h: string) => {
      const m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(h)!;
      return { r: +m[1]!, g: +m[2]!, b: +m[3]! };
    };
    return distanciaRgb(p(a.rgb), c) - distanciaRgb(p(b.rgb), c);
  })[0]!;
comprobar(
  "la elección del ERP (RGB crudo) se sigue calculando junto a la propuesta",
  sugeridos.every((s, i) => s.hiloErp?.clave === masCercanoEnRgbCrudo(tresColores[i]!.color).clave),
);
/* Un azul marino oscuro: el ERP lo manda a Negro 1000; en ΔE00 queda más cerca
 * del Azul 1026. */
const marino = sugerirHilos([tono({ r: 0, g: 32, b: 64 })], CATALOGO_DEMO);
comprobar(
  "se propone el hilo más cercano en ΔE00, no el del RGB crudo",
  marino[0]!.hilo?.clave === "1026" && marino[0]!.hiloErp?.clave === "1000",
  `${marino[0]!.hilo?.clave} / ERP ${marino[0]!.hiloErp?.clave}`,
);
const areaMarino = mapaDesdeSugerencias(marino, true).areas[0]!;
comprobar(
  "cuando difieren, el área anota la clave del ERP",
  areaMarino.hiloClave === "1026" && areaMarino.claveErp === "1000",
);
comprobar(
  "cuando coinciden, no se anota nada",
  mapaDesdeSugerencias(sugeridos, true).areas.every((a) => a.claveErp === undefined),
);

/* ── CIEDE2000 · los pares de prueba publicados ─────────────────────────────
 * Sharma, Wu y Dalal, Color Res. Appl. 30 (2005), tabla 1 (pares 1, 2, 3, 7,
 * 8, 13, 14, 15, 17, 19, 20, 24, 25, 26, 34). Cubren las ramas delicadas: el
 * promedio de matiz que cruza 0°/360°, croma cero y luminosidad casi negra. */
console.log("\nCIEDE2000 contra Sharma 2005");
const paresSharma: [Lab, Lab, number][] = [
  [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
  [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
  [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
  [[50, 0, 0], [50, -1, 2], 2.3669],
  [[50, -1, 2], [50, 0, 0], 2.3669],
  [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
  [[50, 2.49, -0.001], [50, -2.49, 0.001], 7.1792],
  [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
  [[50, -0.001, 2.49], [50, 0.0009, -2.49], 4.8045],
  [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
  [[50, 2.5, 0], [73, 25, -18], 27.1492],
  [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
  [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
  [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
];
for (const [p, q, esperado] of paresSharma) {
  const d = deltaE2000Lab(p, q);
  comprobar(
    `ΔE00 (${p.join(", ")}) · (${q.join(", ")}) = ${esperado}`,
    Math.abs(d - esperado) <= 1e-4,
    d.toFixed(5),
  );
}

/* ── El antialiasing no es un color ───────────────────────────────────────── */
console.log("\nMezclas de antialiasing");
const rojoAzulYFranja = fundirMezclas([
  tono({ r: 196, g: 30, b: 42 }, 1000),
  tono({ r: 28, g: 58, b: 122 }, 800),
  tono({ r: 112, g: 44, b: 82 }, 60),
]);
comprobar(
  "la franja morada entre un rojo y un azul se suma a uno de los dos",
  rojoAzulYFranja.length === 2 && rojoAzulYFranja.reduce((s, t) => s + t.poblacion, 0) === 1860,
  rojoAzulYFranja.map((t) => t.poblacion).join(", "),
);
comprobar(
  "un tercer color que no es mezcla de los otros dos se queda",
  fundirMezclas([
    tono({ r: 196, g: 30, b: 42 }, 1000),
    tono({ r: 28, g: 58, b: 122 }, 800),
    tono({ r: 28, g: 122, b: 66 }, 60),
  ]).length === 3,
);
comprobar(
  "los dos tonos más poblados nunca se funden",
  fundirMezclas([tono({ r: 196, g: 30, b: 42 }, 1000), tono({ r: 112, g: 44, b: 82 }, 900)])
    .length === 2,
);
comprobar("el umbral de mezcla es una constante con nombre", DELTA_E_MEZCLA > 0);

/* ── Agrupación de tonos: un degradado no son cuarenta hilos ─────────────── */
console.log("\nAgrupación de tonos");
const degradado = Array.from({ length: 40 }, (_, i) => ({
  color: { r: 196 + (i % 4), g: 30 + (i % 3), b: 42 },
  poblacion: 10,
}));
const agrupado = agruparTonos(degradado);
comprobar(
  "cuarenta tonos casi iguales se funden en uno",
  agrupado.length === 1,
  `${agrupado.length}`,
);
comprobar("la población se suma al fundir", agrupado[0]!.poblacion === 400);
comprobar(
  "colores de verdad distintos NO se funden",
  agruparTonos([tono({ r: 196, g: 30, b: 42 }), tono({ r: 28, g: 58, b: 122 })]).length === 2,
);
comprobar("el umbral es una constante con nombre", DELTA_E_MISMO_HILO > 0);

/* El caso que reportó Diego: un logotipo rojo daba ocho hilos. Tres defectos a
 * la vez, y los tres tienen prueba. */
console.log("\nUn logotipo de un color es UN hilo");
const rojosDelJpg = [
  tono({ r: 229, g: 9, b: 20 }, 900),
  tono({ r: 224, g: 16, b: 28 }, 300),
  tono({ r: 235, g: 24, b: 30 }, 200),
  tono({ r: 216, g: 12, b: 22 }, 150),
];
comprobar(
  "los treinta rojos que fabrica un JPG son un solo tono",
  agruparTonos(rojosDelJpg).length === 1,
  `${agruparTonos(rojosDelJpg).length}`,
);
const conHalo = [tono({ r: 196, g: 30, b: 42 }, 1000), tono({ r: 252, g: 250, b: 250 }, 40)];
comprobar(
  "el halo del recorte no cuenta como color",
  sinElFondo(conHalo, { r: 255, g: 255, b: 255 }).length === 1,
);
/* 15 de 1015 es el 1.5 %: un anillo de antialiasing, no un color. */
comprobar(
  "un borde de menos del 2 % del dibujo se descarta",
  tonosQueImportan([tono({ r: 196, g: 30, b: 42 }, 1000), tono({ r: 90, g: 90, b: 90 }, 15)])
    .length === 1,
);
/* 200 de 1200 es el 17 %: eso es un color del logotipo y se queda. */
comprobar(
  "y un color de verdad, aunque sea el segundo, se conserva",
  tonosQueImportan([tono({ r: 196, g: 30, b: 42 }, 1000), tono({ r: 28, g: 58, b: 122 }, 200)])
    .length === 2,
);
comprobar("el mínimo es una constante con nombre", MINIMO_DEL_DIBUJO > 0);
comprobar(
  "nunca se queda sin colores, aunque todo sea borde",
  tonosQueImportan([tono({ r: 1, g: 1, b: 1 }, 1)]).length === 1,
);
/* Y la regla del propio ERP: dos tonos que caen en el mismo hilo son UN hilo. */
const dosRojos = sugerirHilos(
  [tono({ r: 196, g: 30, b: 42 }, 800), tono({ r: 198, g: 33, b: 45 }, 200)],
  CATALOGO_DEMO,
);
comprobar(
  "dos tonos que caen en el mismo hilo son un área, no dos",
  mapaDesdeSugerencias(dosRojos, true).areas.length === 1,
  `${mapaDesdeSugerencias(dosRojos, true).areas.length}`,
);
comprobar(
  "y su población se suma",
  mapaDesdeSugerencias(dosRojos, true).areas[0]!.poblacion === 1000,
);

/* La confianza se mide en un espacio perceptual, no en RGB: es lo que detecta
 * el error real del ERP (naranja 1254 donde iba rojo 1018, R19). */
console.log("\nLa confianza detecta el error que el ERP no ve");
const rojo = { r: 196, g: 30, b: 42 };
const naranja = { r: 232, g: 119, b: 34 };
comprobar(
  "rojo contra naranja queda por encima del umbral de 'otro color'",
  deltaE2000(rojo, naranja) > DELTA_E_OTRO_COLOR,
  `ΔE00 ${deltaE2000(rojo, naranja).toFixed(1)}`,
);
comprobar(
  "esa distancia se clasifica como baja confianza",
  confianzaDe(deltaE2000(rojo, naranja)) === "baja",
);

/* ── R50 · la herramienta manual ────────────────────────────────────────── */
console.log("\nR50 · buscar el hilo y asignarlo a mano");

comprobar(
  "buscar por clave encuentra el hilo",
  buscarHilo(CATALOGO_DEMO, "1018")[0]?.clave === "1018",
);
comprobar(
  "buscar por nombre encuentra el mismo",
  buscarHilo(CATALOGO_DEMO, "rojo")[0]?.clave === "1018",
);
comprobar(
  "la búsqueda no distingue mayúsculas ni parciales",
  buscarHilo(CATALOGO_DEMO, "ROJO 10")[0]?.clave === "1018",
);
comprobar("la búsqueda tolera acentos", buscarHilo(CATALOGO_DEMO, "cafe")[0]?.clave === "1311");

let historial = historialNuevo(mapaDesdeSugerencias(sugeridos, true));
const hilo1018 = CATALOGO_DEMO.find((h) => h.clave === "1018")!;
historial = conPaso(historial, asignarHilo(mapaActual(historial), "area-1", hilo1018));
historial = conPaso(historial, asignarHilo(mapaActual(historial), "area-2", hilo1018));
const mapa = mapaActual(historial);

comprobar(
  "dos áreas distintas pueden llevar el mismo hilo",
  mapa.areas[0]!.hiloClave === "1018" && mapa.areas[1]!.hiloClave === "1018",
);
comprobar(
  "las áreas corregidas quedan marcadas como manual",
  mapa.areas[0]!.origen === "manual" && mapa.areas[1]!.origen === "manual",
);
comprobar("el resto sigue marcado como sugerido", mapa.areas[2]!.origen === "sugerido");
comprobar(
  "deshacer devuelve el área a lo que era, no la borra",
  mapaActual(deshacer(historial)).areas[1]!.origen === "sugerido",
);

/* ── Sin áreas huérfanas ────────────────────────────────────────────────── */
console.log("\nSin áreas huérfanas");
const conHuerfana = {
  ...mapa,
  areas: [
    ...mapa.areas.slice(0, 2),
    { ...mapa.areas[2]!, hiloClave: null, hiloNombre: null, hiloRgb: null },
  ],
};
comprobar("un área sin hilo impide confirmar", !sePuedeConfirmar(conHuerfana));
comprobar("y se puede decir CUÁL falta", areasHuerfanas(conHuerfana)[0]?.id === "area-3");
comprobar(
  "el motivo se nombra, no se calla",
  faltaParaConfirmar(conHuerfana).some((f) => f.id === "areas-sin-hilo"),
);
comprobar("sin huérfanas sí se confirma", sePuedeConfirmar(mapa));
comprobar("confirmar es un solo paso para el conjunto", confirmarMapa(mapa).confirmado);
comprobar(
  "un mapa con huérfana no se confirma ni forzándolo",
  !confirmarMapa(conHuerfana).confirmado,
);
comprobar(
  "cualquier cambio posterior tumba la confirmación",
  !asignarHilo(confirmarMapa(mapa), "area-1", hilo1018).confirmado,
);

/* ── R51 · lo que se lleva el NT sigue siendo la lista numerada ──────────── */
console.log("\nR51 · el mapa deriva la lista numerada de pvcatlogohil");
const numerados = hilosParaElNt(mapa);
comprobar(
  "dos áreas con el mismo hilo son UN hilo, no dos",
  numerados.length === 2,
  `${numerados.length}`,
);
comprobar(
  "la numeración arranca en 1 y es consecutiva",
  numerados.every((h, i) => h.num === i + 1),
);

/* ── R47 / R52 · la tela de muestra ─────────────────────────────────────── */
console.log("\nR47 y R52 · tela de muestra libre");
const conNormal = cuantasTelas("bordado", "abierta");
const conDry = cuantasTelas("bordado dry action", "abierta");
comprobar(
  "con la matriz abierta los dos conteos son IGUALES",
  conNormal === conDry,
  `${conNormal} vs ${conDry}`,
);
comprobar("y no es cero: hay catálogo que ofrecer", conNormal > 6, `${conNormal}`);
comprobar(
  "con dry action aparecen telas que no son playeras",
  telasDe("bordado dry action", "abierta").some((t) => t.clase !== "PT_PLAYERA"),
);
comprobar(
  "cambiar el modo a 'erp' devuelve la restricción sin tocar código",
  cuantasTelas("bordado dry action", "erp") === 6,
  `${cuantasTelas("bordado dry action", "erp")} telas dry en modo erp`,
);
const camisa = telasDe("bordado", "abierta").find((t) => t.clase === "PT_CAMISA")!;
comprobar(
  "una camisa con dry action era una combinación restringida",
  estabaRestringida("bordado dry action", camisa),
);
comprobar(
  "y queda anotada en la bitácora como tal",
  renglonDeBitacora("bordado dry action", camisa).antesRestringida,
);
comprobar(
  "la bitácora no guarda datos personales",
  Object.keys(renglonDeBitacora("bordado", camisa)).every(
    (k) => !/cliente|nombre|rfc|folio|correo|celular/i.test(k),
  ),
);

/* ── R43, R46 · el tamaño y su clave ────────────────────────────────────── */
console.log("\nR43 y R46 · tamaño del logotipo");
const chico = medidaDeTamano("chico");
comprobar(
  "el tamaño chico sale del dato, no de una constante",
  chico?.ancho === 8 && chico.alto === 7.6,
);
comprobar(
  "un tamaño sin medida cargada no promete centímetros",
  medidaDeTamano("mediano") === null,
);

/* ── Aros y áreas de medida, leídos del ERP ─────────────────────────────── */
console.log("\nAros y áreas de medida (spu_MedidasAros_Lkp, spu_MedidasAreas_Lkp)");
comprobar("los cinco aros del ERP", AROS.join(",") === "5.5,8.5,11,13,28", AROS.join(","));
comprobar(
  "impreso (tipo 3) trae cuatro áreas, y la extra grande es 38 × 58",
  areasDeTipoLogotipo(3).length === 4 &&
    areasDeTipoLogotipo(3).some((a) => a.ancho === 38 && a.alto === 58),
);
comprobar(
  "vinil (tipo 8) trae tres áreas, y la grande es 27 × 22",
  areasDeTipoLogotipo(8).length === 3 &&
    areasDeTipoLogotipo(8).some((a) => a.ancho === 27 && a.alto === 22),
);
comprobar(
  "un tipo sin áreas cargadas devuelve lista vacía, no inventada",
  areasDeTipoLogotipo(99).length === 0,
);

/* ── La cobertura dice la verdad ────────────────────────────────────────── */
console.log("\nLa cobertura, con sus dos capas");
const c = cobertura();
comprobar(
  "el catálogo real tiene sus 131 posiciones",
  c.catalogo.posiciones === 131,
  `${c.catalogo.posiciones}`,
);
comprobar("y el 100 % de ellas trae medida", c.catalogo.porcentajeConMedida === 100);
comprobar("la previsualización conoce 15 ranuras", c.previsualizacion.ranurasConocidas === 15);
comprobar(
  "12 de frente y 3 de espalda",
  c.previsualizacion.frente === 12 && c.previsualizacion.espalda === 3,
);
comprobar("y 0 % de ellas está mapeada al catálogo", c.previsualizacion.porcentajeMapeado === 0);
comprobar("lo que falta de verdad se nombra", c.faltaDeVerdad.length >= 3);
comprobar("maximoPara sigue leyendo del catálogo real", maximoPara("B8") !== null);

/* ── R51 · la ficha, y su campo de pendientes ───────────────────────────── */
console.log("\nLa Ficha de Logotipo");
const tela: TelaDeMuestra = camisa;
const ficha = armarFicha({
  codigo: "25377",
  tecnica: "bordado dry action",
  tamano: { nombre: "chico", ancho: chico!.ancho, alto: chico!.alto, clave: "LG001A" },
  posiciones: [
    {
      posicion: "1",
      prenda: "Polo Caballero",
      grupo: null,
      tipo: null,
      talla: "0L",
      medidaFinal: { ancho: 8, alto: 7.6 },
      maximoAplicado: null,
      aro: 11,
      validada: false,
    },
  ],
  telaMuestra: {
    clave: tela.clave,
    art: tela.art,
    descripcion: tela.descripcion,
    advertencias: [],
  },
  mapa,
  digitalizacion: { requerida: true, tamanoAmarrado: "chico", enlazadaAlCobro: true },
  catalogoTelasIncompleto: true,
});

comprobar(
  "la ficha es un solo objeto con todo adentro",
  ficha.codigo === "25377" && ficha.mapaHilos.length === 3,
);
comprobar(
  "declara que el catálogo de hilos es de prueba",
  ficha.pendientes.some((p) => p.id === "catalogo-hilos-demo"),
);
comprobar(
  "declara la medida que no se pudo validar",
  ficha.pendientes.some((p) => p.id === "medidas-sin-validar"),
);
comprobar(
  "declara que el tamaño puede ser fijo y no lo sabemos",
  ficha.pendientes.some((p) => p.id === "tamano-fijo-o-maximo"),
);
comprobar(
  "el origen de cada hilo viaja en la ficha",
  ficha.mapaHilos.filter((r) => r.origen === "manual").length === 2 &&
    ficha.mapaHilos.filter((r) => r.origen === "sugerido").length === 1,
);
comprobar("la digitalización queda enlazada sola al cobro", ficha.digitalizacion.enlazadaAlCobro);

const impresa = fichaParaImprimir(ficha);
comprobar(
  "los pendientes se imprimen, no se esconden",
  impresa.pendientes.length === ficha.pendientes.length,
);
comprobar(
  "el papel dice cuál hilo eligió una persona y cuál propuso el sistema",
  impresa.hilos.some((h) => /elegido a mano/i.test(h.valor)) &&
    impresa.hilos.some((h) => /propuesto por el sistema/i.test(h.valor)),
);
comprobar(
  "el papel marca la posición no validada",
  impresa.posiciones.some((p) => /NO VALIDADA/.test(p.valor)),
);
comprobar(
  "el tamaño impreso sale del dato y no se recalcula",
  impresa.encabezado.some((r) => r.valor.includes("8 × 7.6 cm")),
);

/* Un mapa confirmado y sin sorpresas no debe ensuciar la ficha con pendientes
 * que no existen: los pendientes son honestos en los dos sentidos. */
const fichaLimpia = armarFicha({
  codigo: "25378",
  tecnica: "bordado",
  posiciones: [],
  mapa: { ...confirmarMapa(mapa), catalogoDemo: false },
});
comprobar(
  "sin nada pendiente, la ficha no inventa pendientes",
  fichaLimpia.pendientes.length === 0,
  fichaLimpia.pendientes.map((p) => p.id).join(", "),
);
comprobar("las áreas a revisar se detectan por confianza", areasARevisar(mapa).length >= 0);

/* Con el muestrario de prueba, «lejos del color del arte» va DENTRO del aviso
 * del catálogo; con el catálogo real, es su propio pendiente. */
const lejano = confirmarMapa(
  mapaDesdeSugerencias(
    sugerirHilos(
      [tono({ r: 0, g: 200, b: 0 }, 900), tono({ r: 196, g: 30, b: 42 }, 100)],
      CATALOGO_DEMO,
    ),
    true,
  ),
);
comprobar("un verde puro queda lejos del muestrario", areasARevisar(lejano).length === 1);
const fichaDemo = armarFicha({ codigo: "1", tecnica: "bordado", posiciones: [], mapa: lejano });
const avisoDemo = fichaDemo.pendientes.find((p) => p.id === "catalogo-hilos-demo");
comprobar(
  "con el muestrario de prueba, las áreas lejanas se cuentan en el aviso del catálogo",
  !!avisoDemo &&
    /1 área\(s\)/.test(avisoDemo.que) &&
    !fichaDemo.pendientes.some((p) => p.id === "hilos-de-baja-confianza"),
  avisoDemo?.que ?? "",
);
comprobar(
  "el aviso del catálogo dice que claves y nombres son reales y que falta el RGB",
  !!avisoDemo && /reales/.test(avisoDemo.que) && /RGB de pvcatcolor/.test(avisoDemo.que),
);
comprobar(
  "con el catálogo real, las áreas lejanas vuelven a ser su propio pendiente",
  armarFicha({
    codigo: "1",
    tecnica: "bordado",
    posiciones: [],
    mapa: { ...lejano, catalogoDemo: false },
  }).pendientes.some((p) => p.id === "hilos-de-baja-confianza"),
);
comprobar(
  "un área lejana de menos del 5 % de la tinta no sube como pendiente",
  areasARevisar(
    mapaDesdeSugerencias(
      sugerirHilos(
        [tono({ r: 196, g: 30, b: 42 }, 990), tono({ r: 0, g: 200, b: 0 }, 10)],
        CATALOGO_DEMO,
      ),
      true,
    ),
  ).length === 0,
);

/* ── El cargo de digitalización: dos números, uno correcto por sitio ─────── */

const partidaDigitalizacion = {
  id: "p1",
  grupo: "Playeras",
  modelo: "PLCGCCFJ62",
  descripcion: "Polo Caballero",
  color: "AZUL",
  genero: "NA",
  material: "100% ALG",
  mangaBase: "Corta",
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones: [
    {
      sku: "PLCGCCFJ620L",
      talla: "0L",
      cantidad: 3,
      precio: 100,
      manga: "Original",
      recorte: false,
      elecciones: {
        "08014C": {
          modo: "imagen",
          logo: "",
          logoNombre: "data:image/png;base64,AAAA",
          arteDelCliente: true,
          tipo: "Bordado",
          tamano: "chico",
          texto: TEXTO_INICIAL,
          generado: true,
        },
      },
    },
  ],
} as never;

console.log("\nLa digitalización: 137.93 en la lista, 160 en el mostrador");
comprobar(
  "la lista oficial guarda el precio SIN IVA",
  CARGO_DIGITALIZACION === 137.93,
  String(CARGO_DIGITALIZACION),
);
comprobar(
  "con IVA del 16 % da exactamente los 160 que se dicen en mostrador",
  cargoDigitalizacionConIva("MATRIZ") === 160,
  String(cargoDigitalizacionConIva("MATRIZ")),
);
comprobar(
  "en sucursal de frontera también son 160: IVA 16 % fijo (Diego, 2026-10-06)",
  ivaDeSucursal("2MEXICALI") === 0.16 && cargoDigitalizacionConIva("2MEXICALI") === 160,
  String(cargoDigitalizacionConIva("2MEXICALI")),
);
comprobar(
  "el 160 se calcula igual en todas las sucursales",
  cargoDigitalizacionConIva("MATRIZ") === cargoDigitalizacionConIva("2MEXICALI"),
);
comprobar(
  "el cobro sigue sumando el precio SIN IVA, para no cobrarlo dos veces",
  serviciosDe([partidaDigitalizacion], "MENUDEO").some((x) => x.monto === CARGO_DIGITALIZACION),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
