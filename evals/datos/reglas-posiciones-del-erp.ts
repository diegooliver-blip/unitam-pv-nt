import agregadasJson from "../../bridge/fixtures/spu_Posiciones_Grd.json";
import posicionesJson from "../../bridge/fixtures/Spu_RegionesPrendaPosic_Sel.json";
import vistasJson from "../../bridge/fixtures/Spu_VistasClase_Lkp.json";
import { adaptarPosiciones, adaptarVista, type Fila } from "../../bridge/adaptadores";
import {
  claveCompletaDelErp,
  esVistaDeAtras,
  agregadosPorClave,
  filasDelErp,
  porMasUsadas,
  ladoMayorCm,
  medidaDelErp,
  ordenarPosicionesDelErp,
} from "@/lib/erp/posiciones-del-erp";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { POSICIONES_PREVIA } from "@/lib/bordado";
import { clavePosicion } from "@/lib/ajuste-logo";
import { AVISO_SIN_POSICIONES, posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";

/* Las filas de «¿Dónde va?» desde el ERP (v42), contra el RECORTE REAL de
 * Spu_RegionesPrendaPosic_Sel de la camisa tipo 13 (PT_CAMISA): regiones 61
 * «Manga Izquierda» y 62 «Manga Derecha»; posiciones Q6, Q8, P5 (EnListado 1)
 * de la 62; medidas de P5 (diámetro 11) y 0I (9.6 × 6). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const datos = adaptarPosiciones((posicionesJson as { recordsets: Fila[][] }).recordsets);
const vistas = (vistasJson as { recordsets: Fila[][] }).recordsets[0]!.map(adaptarVista);
const frente = vistas.find((v) => v.descripcion === "Vista Frente")!;

comprobar(
  "el fixture trae 2 regiones, 3 posiciones y 5 medidas",
  datos.regiones.length === 2 && datos.posiciones.length === 3 && datos.medidas.length === 5,
);
comprobar(
  "clave completa = línea + sublínea + clave",
  claveCompletaDelErp(datos.posiciones[2]!) === "0803P5",
);
comprobar(
  "la vista de espalda se reconoce por su nombre",
  esVistaDeAtras(vistas.find((v) => v.descripcion === "Vista Espalda")!) && !esVistaDeAtras(frente),
);

/* Orden: EnListado primero (P5), luego el orden del ERP. */
const orden = ordenarPosicionesDelErp(datos.posiciones).map((p) => p.clave);
comprobar("EnListado va primero", orden[0] === "P5", orden.join(","));
comprobar(
  "criterio inyectable: invertir por clave",
  ordenarPosicionesDelErp(datos.posiciones, (a, b) => b.clave.localeCompare(a.clave))[0]!.clave ===
    "Q8",
);
/* «+posiciones» ya no tiene tope de 5 (Diego, 2026-10-08): enseña TODAS las de la región, como el clic derecho del ERP. Ver reglas-punto-de-la-posicion.ts. */

/* Medidas por talla: nunca se estiman. */
comprobar(
  "P5 en talla 30: diámetro 11",
  ladoMayorCm(medidaDelErp(datos.medidas, "0803P5", "30")) === 11,
);
comprobar(
  "P5 en talla 52 (no tabulada): null",
  medidaDelErp(datos.medidas, "0803P5", "52") === null,
);
const m0i = medidaDelErp(datos.medidas, "08030I", "30");
comprobar(
  "0I en talla 30: ancho 9.6 × alto 6, sin diámetro",
  m0i?.ancho === 9.6 && m0i?.alto === 6 && m0i?.diametro === null && ladoMayorCm(m0i) === 9.6,
);
comprobar(
  "sin talla: la mayor de las tabuladas",
  ladoMayorCm(medidaDelErp(datos.medidas, "0803P5")) === 11,
);

/* Las filas: una camisa real del catálogo como copia. */
const camisa = PRENDAS.find((p) => p.clase === "PT_CAMISA") ?? PRENDAS[0]!;
const copia = posicionesDelMapa(camisa.sku);
const { filas, regionesSinFila } = filasDelErp(copia, [{ vista: frente, datos }], "30");
const nombres = filas.map((f) => f.nombre);
comprobar(
  "las regiones del ERP con posiciones se traducen a filas por nombre",
  nombres.includes("Manga derecha"),
  nombres.join(", "),
);
comprobar("ninguna región quedó sin fila", regionesSinFila.length === 0, regionesSinFila.join(","));
comprobar(
  /* Diego, 2026-10-08: sólo posiciones del ERP; las cinco de siempre ya no
   * van si el ERP no las trae para esta prenda y técnica. */
  "las cinco de siempre NO van si el ERP no las trae",
  ["Pecho izquierdo", "Pecho derecho", "Frente centrado", "Espalda"].every(
    (n) => !nombres.includes(n),
  ),
  nombres.join(", "),
);
const sinErp = copia
  .filter(
    (f) =>
      ![
        "Pecho izquierdo",
        "Pecho derecho",
        "Frente centrado",
        "Espalda",
        "Manga derecha",
        "Manga izquierda",
      ].includes(f.nombre),
  )
  .map((f) => f.nombre);
comprobar(
  "las filas que el ERP no trae (y no son de siempre) se van",
  sinErp.every((n) => !nombres.includes(n)),
  sinErp.join(", "),
);
const manga = filas.find((f) => f.nombre === "Manga derecha")!;
comprobar(
  /* Sin el grid de «agregar posiciones»: todas, la principal (EnListado) primero. */
  "+posiciones de la manga derecha (sin grid) = las 3 del ERP, P5 primero",
  manga.especificas.map((e) => e.clave).join(",") === "0803P5,0803Q6,0803Q8",
  manga.especificas.map((e) => e.clave).join(","),
);
comprobar(
  "la manga derecha se enciende con la posición REAL del ERP y conserva su encuadre",
  manga.clave === "0803P5" && manga.xPct === 10,
  `${manga.clave} x=${manga.xPct}`,
);
comprobar(
  "las claves del ERP encienden la fila",
  ["0803P5", "0803Q6", "0803Q8"].every((k) => manga.claves.includes(k)),
);
const mangaIzq = filas.find((f) => f.nombre === "Manga izquierda")!;
comprobar(
  "una región del ERP sin posiciones no se ofrece (no hay posición que viaje al NT)",
  mangaIzq == null,
);
comprobar(
  "las coordenadas no vienen del ERP (left 405 / top 90 no aparecen)",
  filas.every((f) => f.xPct <= 100 && f.yPct <= 100),
);

/* SÓLO POSICIONES DEL ERP EN LA COPIA (Diego, 2026-10-08): ninguna fila del
 * mapa lleva una clave corta de POSICIONES_PREVIA; cada clave es una posición
 * real de ESA prenda; la prenda sin catálogo no ofrece ninguna. */
{
  const conCatalogo = PRENDAS.filter((p) => posicionesDeLaPrenda(p.sku).posiciones.length > 0);
  const cortas = new Set(POSICIONES_PREVIA.map((p) => p.clave));
  const malas: string[] = [];
  for (const p of conCatalogo.slice(0, 120)) {
    const propias = new Set(posicionesDeLaPrenda(p.sku).posiciones.map(clavePosicion));
    for (const f of posicionesDelMapa(p.sku))
      if (cortas.has(f.clave) || !propias.has(f.clave))
        malas.push(`${p.sku}:${f.nombre}=${f.clave}`);
  }
  comprobar(
    "toda fila de la copia se enciende con una posición real de la prenda",
    malas.length === 0,
    malas.slice(0, 5).join(", "),
  );
  const sinCatalogo = PRENDAS.find((p) => posicionesDeLaPrenda(p.sku).posiciones.length === 0);
  comprobar(
    "prenda sin catálogo: lista vacía y aviso «Esta prenda no tiene posiciones dadas de alta en el ERP»",
    sinCatalogo != null &&
      posicionesDelMapa(sinCatalogo.sku).length === 0 &&
      (posicionesDeLaPrenda(sinCatalogo.sku).aviso ?? "").startsWith(AVISO_SIN_POSICIONES),
    sinCatalogo?.sku ?? "(todas tienen)",
  );
  const conImpreso = conCatalogo.find((p) =>
    posicionesDeLaPrenda(p.sku).posiciones.some((x) => x.sublinea === "05"),
  );
  if (conImpreso) {
    const imp = posicionesDelMapa(conImpreso.sku, "Impreso");
    comprobar(
      "con técnica Impreso sólo se ofrecen posiciones de la sublínea 05",
      imp.length > 0 && imp.every((f) => f.clave.slice(2, 4) === "05"),
      imp.map((f) => f.clave).join(","),
    );
  }
}

/* Sin regiones del ERP: la copia intacta. */
const vacio = filasDelErp(copia, [
  { vista: frente, datos: { regiones: [], posiciones: [], medidas: [] } },
]);
comprobar(
  "sin regiones del ERP, la copia tal cual",
  vacio.filas.length === copia.length && vacio.filas.every((f, i) => f === copia[i]),
);

{
  const { sinRepetidas } = await import("@/lib/erp/posiciones-del-erp");
  const p = { lin: "08", subLin: "01", clave: "WJ" } as never;
  comprobar(
    "una clave repetida en el ERP sale una vez (0801WJ, ids 493 y 511)",
    sinRepetidas([p, p]).length === 1,
  );
}
/* «Las 5 más usadas» = `Agregado` del grid de «agregar posiciones» del NT
 * (spu_Posiciones_Grd). Fixture REAL: P5 = 17 prendas, Q6 = 8, Q8 = 8. */
{
  const { adaptarPosicionAgregada } = await import("../../bridge/adaptadores");
  const reales = agregadosPorClave(
    (agregadasJson.recordsets[0] as Fila[]).map(adaptarPosicionAgregada),
  );
  const conGrid = filasDelErp(copia, [{ vista: frente, datos }], "30", porMasUsadas(reales));
  const m = conGrid.filas.find((f) => f.nombre === "Manga derecha")!;
  comprobar(
    "con el grid real: manga derecha por más usadas — P5 (17) antes que Q6/Q8 (8)",
    m.especificas.map((e) => e.clave).join(",") === "0803P5,0803Q6,0803Q8",
    m.especificas.map((e) => e.clave).join(","),
  );
  const inverso = new Map([
    ["0803Q8", 20],
    ["0803Q6", 5],
    ["0803P5", 1],
  ]);
  const inv = filasDelErp(copia, [{ vista: frente, datos }], "30", porMasUsadas(inverso));
  const mi = inv.filas.find((f) => f.nombre === "Manga derecha")!;
  comprobar(
    "el orden lo manda Agregado, no la marca: Q8 (20) > Q6 (5) > P5 (1)",
    mi.especificas.map((e) => e.clave).join(",") === "0803Q8,0803Q6,0803P5",
    mi.especificas.map((e) => e.clave).join(","),
  );
}
console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
if (fallas) process.exit(1);
