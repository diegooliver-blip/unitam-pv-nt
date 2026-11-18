import datosPorPrenda from "../../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import { logoMedido, medidaDelCatalogo, queCaben } from "@/lib/erp/medida-de-la-posicion";
import {
  marcasPrincipalesDeLaPrenda,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { PRINCIPALES_POR_TIPO, type ZonaPrincipal } from "@/lib/erp/principales-por-tipo.generado";
import {
  candidataDe,
  clavesPrincipalesDelTipo,
  esEspaldaCentrado,
  principalesDelTipoDeSku,
  posicionPrincipal,
  posicionesDeLaZona,
  varianteDe,
  type CandidataPrincipal,
} from "@/lib/posicion-principal";

/* v44 · C35 / R2: ARRASTRAR ESCOGE UNA ZONA; LA POSICIÓN LA DECIDE UNA SOLA
 * REGLA (`posicionPrincipal`). Correr: `tsx evals/datos/reglas-posicion-principal.ts`.
 *
 * (a) REGRESIÓN del error de Diego (2026-11-09): soltar un logotipo grande en
 *     el pecho derecho de la camisa lo dejaba en una subposición. La regla
 *     vieja (`claveDeOmision`, 2026-10-30) se reproduce aquí tal cual para que
 *     se vea el rojo; la nueva tiene que dar la principal.
 * (b) Unitarias de la función pura. */

let fallas = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "ok " : "FALLA"}  ${nombre}${detalle ? ` · ${detalle}` : ""}`);
  if (!ok) fallas++;
};
const datos = datosPorPrenda as unknown as PosicionesPorPrenda;

/* ── (a) REGRESIÓN, reproducida con datos reales ───────────────────────────
 * Polo PLCSCR0A3745U, «Pecho izquierdo», logotipo de 14 × 10 cm, talla 0M:
 * la regla vieja lo mandaba a 0801RP «parte inferior izquierda» (otra zona
 * de la prenda) porque la principal no pasaba su filtro «que quepa». */
function claveDeOmisionVieja(sku: string, filaNombre: string, w: number, h: number): string {
  const fila = posicionesDelMapa(sku).find((f) => f.nombre === filaNombre)!;
  const pop = usosDePosicionEnLaPrenda(sku, "0M");
  const logo = logoMedido(w, h);
  const medida = (c: string, t: string) => medidaDelCatalogo(c, t, genericoDeSku(sku));
  /* Copia de `claveDeOmision` (Editor.tsx, 2026-10-30). */
  const grupoPropio =
    fila.grupos?.[0] && !/^Pu.o/i.test(fila.grupos[0].nombre) ? fila.grupos[0] : null;
  const propias = new Set(grupoPropio?.especificas.map((x) => x.clave) ?? []);
  const todas = (fila.grupos?.flatMap((g) => g.especificas) ?? fila.especificas).filter(
    (x) => !/TEXTO/i.test(x.descripcion),
  );
  const deLaRegion = todas.filter((x) => propias.has(x.clave));
  let cand = deLaRegion.length > 0 ? deLaRegion : todas;
  const caben = cand.filter((x) => queCaben([x], logo, ["0M"], medida).length > 0);
  if (caben.length > 0) cand = caben;
  const uso = (c: string) => pop.usos(c) ?? 0;
  const mejor = cand
    .map((x, i) => ({ x, i }))
    .sort(
      (a, b) => uso(b.x.clave) - uso(a.x.clave) || (b.x.usos ?? -1) - (a.x.usos ?? -1) || a.i - b.i,
    )[0]?.x;
  return mejor && (uso(mejor.clave) > 0 || (mejor.usos ?? 0) > 0) ? mejor.clave : fila.clave;
}
const principalDe = (sku: string, filaNombre: string, orden?: <T>(xs: T[]) => T[]) => {
  const fila = posicionesDelMapa(sku).find((f) => f.nombre === filaNombre)!;
  const pop = usosDePosicionEnLaPrenda(sku, "0M");
  const marcas = marcasPrincipalesDeLaPrenda(datos, sku);
  const zona = posicionesDeLaZona(fila, sku);
  return posicionPrincipal(
    (orden ? orden(zona) : zona).map((x) => candidataDe(x, sku, marcas, pop.usos)),
    { modo: "imagen" },
  );
};
const POLO = "PLCSCR0A3745U";
const vieja = claveDeOmisionVieja(POLO, "Pecho izquierdo", 14, 10);
const conLogoChico = claveDeOmisionVieja(POLO, "Pecho izquierdo", 6, 4);
const nueva = principalDe(POLO, "Pecho izquierdo");
console.log(
  `     polo pecho izq · regla vieja: logo 6×4 → ${conLogoChico}, logo 14×10 → ${vieja} · regla nueva → ${nueva.clave}`,
);
/* Rojo del 2026-11-09 (antes del arreglo): la regla vieja daba 0803U4 con el
 * logotipo chico y 0801RP con el grande. Se deja impreso como evidencia. */
comprobar(
  "la regla vieja sí reproduce el error (evidencia del rojo)",
  conLogoChico === "0803U4" && vieja === "0801RP",
  `vieja ${conLogoChico} → ${vieja}`,
);
comprobar(
  "REGRESIÓN: soltar el logotipo grande en pecho izquierdo deja la principal, no 0801RP",
  nueva.clave === conLogoChico && nueva.clave !== vieja,
);
comprobar(
  "regla nueva: polo pecho izquierdo → 0803U4 «Logotipo bordado lado izquierdo»",
  nueva.clave === "0803U4",
  JSON.stringify(nueva),
);
const CAMISA = "CACSML0B5501C";
const principal = principalDe(CAMISA, "Pecho derecho");
comprobar(
  "camisa casual pecho derecho → 0803O2 «LOGOTIPO LADO DERECHO» (principal del tipo)",
  principal.clave === "0803O2" && principal.criterio === "principal-del-tipo",
  JSON.stringify(principal),
);

/* (3) Datos del SP en orden revuelto → el mismo resultado. */
let igual = true;
let semilla = 7;
const revolver = <T>(xs: T[]): T[] =>
  [...xs].sort(() => (semilla = (semilla * 9301 + 49297) % 233280) / 233280 - 0.5);
for (let i = 0; i < 25; i++)
  if (principalDe(CAMISA, "Pecho derecho", revolver).clave !== principal.clave) igual = false;
comprobar("datos revueltos 25 veces → misma principal", igual);

/* ── (b) Unitarias ───────────────────────────────────────────────────────── */
const c = (clave: string, extra: Partial<CandidataPrincipal> = {}): CandidataPrincipal => ({
  clave,
  descripcion: `LOGOTIPO ${clave}`,
  ...extra,
});

comprobar("una sola posición → ésa", posicionPrincipal([c("0803AA")]).clave === "0803AA");
comprobar(
  "varias marcadas → la de más uso en la prenda",
  posicionPrincipal([
    c("0801MF", { enListado: 1, usos: 3 }),
    c("0803O2", { enListado: 1, usos: 360 }),
    c("08039D", { enListado: 1, usos: 0 }),
  ]).clave === "0803O2",
);
/* D2 (Diego, 2026-11-18): `EnListado` ya NO filtra (admite hasta 5 por
 * lista y el NT no decide nada con ella); sólo desempata. */
comprobar(
  "D2: la más usada gana a la marcada EnListado",
  posicionPrincipal([c("0803ZZ", { usos: 999 }), c("08034F", { enListado: 1, usos: 5 })]).clave ===
    "0803ZZ",
);
const empate = posicionPrincipal([
  c("0803AA", { usos: 7, usosGenerales: 7 }),
  c("0803ZZ", { usos: 7, usosGenerales: 7, enListado: 1 }),
]);
comprobar(
  "D2: con el uso empatado, EnListado desempata antes que la clave más baja",
  empate.clave === "0803ZZ" && "desempate" in empate && empate.desempate === "en-listado",
  JSON.stringify(empate),
);
const delTipo = posicionPrincipal([
  c("08034F", { enListado: 1, usos: 900 }),
  c("0803O2", { usos: 3, principalDelTipo: true }),
]);
comprobar(
  "D2: la principal del tipo de prenda gana a la más usada en el modelo y a la marcada",
  delTipo.clave === "0803O2" && "criterio" in delTipo && delTipo.criterio === "principal-del-tipo",
  JSON.stringify(delTipo),
);
comprobar(
  "D2: un TEXTO no usa la tabla de principales (es de logotipo)",
  posicionPrincipal(
    [
      c("0803O2", { principalDelTipo: true }),
      c("080702", { descripcion: "TEXTO LADO DERECHO", usos: 4 }),
    ],
    { modo: "texto" },
  ).clave === "080702",
);
const variantes = [
  c("0801AA", { descripcion: "BORDAR TEXTO LADO DERECHO", enListado: 1, usos: 900 }),
  c("0801BB", { descripcion: "LOGO 3D LADO DERECHO", enListado: 1, usos: 800 }),
  c("0801CC", { descripcion: "LOGOTIPO LADO DERECHO", girado: true, enListado: 1, usos: 700 }),
  c("0801DD", { descripcion: "LOGOTIPO LADO DERECHO", especificacion: "BORDADO 3D", usos: 600 }),
  c("0801EE", { descripcion: "LOGOTIPO LADO DERECHO", enListado: 1, usos: 1 }),
];
comprobar(
  "variantes texto / 3D / girada nunca son la principal de un logotipo",
  posicionPrincipal(variantes).clave === "0801EE",
);
comprobar(
  "un texto sí cae en la de texto",
  posicionPrincipal(variantes, { modo: "texto" }).clave === "0801AA",
);
comprobar(
  "varianteDe lee descripción, obs y Girado",
  varianteDe(variantes[0]!) === "texto" &&
    varianteDe(variantes[1]!) === "3D" &&
    varianteDe(variantes[2]!) === "girada" &&
    varianteDe(variantes[3]!) === "3D" &&
    varianteDe(variantes[4]!) === null,
);
comprobar(
  "sin marca: la no variante de más uso; empate total → la clave más baja",
  posicionPrincipal([c("0803Q2"), c("08032W"), c("0801CG", { descripcion: "TEXTO" })]).clave ===
    "08032W",
);
const ausente = posicionPrincipal([c("0803O2", { enListado: 1 }), c("0803O3")], {
  noDisponible: (k) => (k === "0803O2" ? "se recorta en esta talla" : null),
});
comprobar(
  "principal no disponible → NO cae en otra por descarte (R4)",
  ausente.clave === null && "principal" in ausente && ausente.principal === "0803O2",
  JSON.stringify(ausente),
);
comprobar(
  "zona sin posición de logotipo → clave null con motivo",
  posicionPrincipal([c("0801CG", { descripcion: "BORDAR TEXTO" })]).clave === null,
);
comprobar(
  "clave repetida (dos Id_PosicionPrenda) cuenta una vez y junta su marca",
  posicionPrincipal([
    c("0801WJ", { usos: 50 }),
    c("0801WJ", { enListado: 1 }),
    c("0801YZ", { usos: 50 }),
  ]).clave === "0801WJ",
);

/* Diego, 2026-11-13: soltar en ESPALDA → «LOGOTIPO ESPALDA CENTRADO», no la 1. */
const espaldaCentrado = posicionPrincipal([
  c("0803AA", { descripcion: "LOGOTIPO ESPALDA PARTE SUPERIOR", enListado: 1, usos: 400 }),
  c("0803B8", { descripcion: "LOGOTIPO ESPALDA CENTRADO", usos: 3 }),
  c("0803ZZ", { descripcion: "LOGOTIPO ESPALDA CENTRADO 3D" }),
]);
comprobar(
  "espalda: «LOGOTIPO ESPALDA CENTRADO» gana a la marcada y a la más usada",
  espaldaCentrado.clave === "0803B8" &&
    "criterio" in espaldaCentrado &&
    espaldaCentrado.criterio === "espalda-centrado",
  JSON.stringify(espaldaCentrado),
);
comprobar(
  "espalda sin «LOGOTIPO ESPALDA CENTRADO» → la regla de siempre (la más usada)",
  posicionPrincipal([
    c("0803AA", { descripcion: "LOGOTIPO ESPALDA PARTE SUPERIOR", enListado: 1 }),
    c("0803B9", { descripcion: "LOGOTIPO ESPALDA INFERIOR", usos: 90 }),
  ]).clave === "0803B9",
);
comprobar(
  "un TEXTO en espalda no cae en «LOGOTIPO ESPALDA CENTRADO»",
  posicionPrincipal(
    [
      c("0803B8", { descripcion: "LOGOTIPO ESPALDA CENTRADO" }),
      c("0803TX", { descripcion: "TEXTO ESPALDA" }),
    ],
    { modo: "texto" },
  ).clave === "0803TX",
);
/* Diego, 2026-11-14: si varias casan, gana la descripción EXACTA (0803R2 vs
 * 0803WI «SM: LOGOTIPO ESPALDA CENTRADO A 8.5CM…»), aunque la otra se use más. */
comprobar(
  "espalda: la EXACTA «LOGOTIPO ESPALDA CENTRADO» gana a «SM: … CENTRADO A 8.5CM»",
  posicionPrincipal([
    c("0803WI", { descripcion: "SM: LOGOTIPO ESPALDA CENTRADO A 8.5CM DEL CUELLO", usos: 90 }),
    c("0803R2", { descripcion: "LOGOTIPO ESPALDA CENTRADO", usos: 1 }),
  ]).clave === "0803R2",
);
for (const sku of [POLO, CAMISA]) {
  /* Con los datos reales: si la zona Espalda trae CENTRADO, es la principal. */
  const fila = posicionesDelMapa(sku).find((f) => f.nombre === "Espalda");
  const zona = fila ? posicionesDeLaZona(fila, sku) : [];
  const hay = zona.some((x) => esEspaldaCentrado(x.descripcion));
  const r = fila ? principalDe(sku, "Espalda") : null;
  const d = zona.find((x) => x.clave === r?.clave)?.descripcion;
  console.log(`     ${sku} espalda → ${r?.clave ?? "—"} «${d ?? "—"}» (centrado: ${hay})`);
  comprobar(`datos reales ${sku}: espalda con CENTRADO cae en él`, !hay || esEspaldaCentrado(d));
}

/* 2026-11-18: el «centrado» de un PECHO no es la espalda centrada (0801I2 de
 * la polo manga larga: soltar en pecho izquierdo caía en él). */
comprobar(
  "«LOGOTIPO LADO IZQUIERDO CENTRADO … ABARCANDO LA ESPALDA» no es la espalda centrada",
  !esEspaldaCentrado(
    "Bordar logotípo lado izquierdo centrado enla costura del costado abarcando la espalda",
  ) && esEspaldaCentrado("Bordar logotipo centrado en espalda a 4 cm. del cuello"),
);

/* ── (c) CAUSA 8 del plan de calibración v2: la tabla por tipo con el ERP vivo
 * (`principales-por-tipo.generado.ts`) da la MÁS USADA, no la marcada
 * EnListado. [tipo, zona, principal, la que daba EnListado]. Pechos y mangas
 * coinciden con `principales-por-tipo.json` del plan; en espalda la centrada
 * gana (DEFINIDO 13/14-nov) sobre todo el cuerpo de atrás. */
const CAUSA_8: [number, ZonaPrincipal, string, string][] = [
  [1, "pechoDer", "0803O2", "08034F"],
  [1, "mangaDer", "0803P5", "0801WP"],
  [1, "espalda", "0801K4", "0803R1"],
  [2, "pechoDer", "0803O2", "08034F"],
  [2, "mangaDer", "0803P5", "0801WP"],
  [3, "pechoDer", "0803O2", "08034F"],
  [3, "mangaDer", "0803P5", "0801WP"],
  [5, "espalda", "0803B8", "0801G9"],
  [8, "espalda", "08017T", "0801JJ"],
  [13, "espalda", "0803R2", "0803R1"],
  [14, "espalda", "0803R2", "0803Q9"],
  [16, "espalda", "0803R2", "0803BP"],
  [19, "pechoIzq", "08013R", "08013Q"],
  [19, "espalda", "0801XQ", "08013U"],
  [34, "espalda", "0801BJ", "0801QY"],
  [36, "pechoIzq", "0803X4", "0803XI"],
  [93, "espalda", "0803R2", "0803R1"],
  [97, "espalda", "0801VS", "0803B7"],
];
for (const [tipo, zona, esperada, vieja] of CAUSA_8) {
  const z = PRINCIPALES_POR_TIPO[tipo]?.zonas[zona];
  comprobar(
    `causa 8 · tipo ${tipo} ${PRINCIPALES_POR_TIPO[tipo]?.descripcion} ${zona} → ${esperada} (no ${vieja})`,
    z?.clave === esperada && z.clave !== vieja,
    JSON.stringify(z),
  );
}
const blusa = PRENDAS.find((p) => principalesDelTipoDeSku(p.sku) === PRINCIPALES_POR_TIPO[1]);
if (blusa) {
  const r = principalDe(blusa.sku, "Pecho derecho");
  comprobar(
    `blusa casual ${blusa.sku}: soltar en pecho derecho → 0803O2, no 08034F`,
    r.clave === "0803O2",
    JSON.stringify(r),
  );
} else comprobar("hay una blusa casual en el catálogo para probar", false);

/* ── (d) I10: en TODO el catálogo, soltar en cada zona principal (pechos y
 * mangas, filas del mapa) da la clave de la tabla del tipo de prenda. La
 * espalda pasa por `posicionesDelCuerpoDeAtras` del Editor (centrada). */
const FILA_DE_ZONA: [ZonaPrincipal, string][] = [
  ["pechoIzq", "Pecho izquierdo"],
  ["pechoDer", "Pecho derecho"],
  ["mangaDer", "Manga derecha"],
  ["mangaIzq", "Manga izquierda"],
];
let soltadas = 0;
const distintas: string[] = [];
for (const p of PRENDAS) {
  const t = principalesDelTipoDeSku(p.sku);
  if (!t) continue;
  const filas = posicionesDelMapa(p.sku);
  for (const [zona, nombre] of FILA_DE_ZONA) {
    const esperada = t.zonas[zona].clave;
    if (!esperada || !filas.some((f) => f.nombre === nombre)) continue;
    soltadas++;
    const r = principalDe(p.sku, nombre);
    if (r.clave !== esperada) distintas.push(`${p.sku} ${nombre}: ${r.clave} != ${esperada}`);
  }
}
comprobar(
  `I10: ${soltadas} soltadas en pecho/manga del catálogo → la clave de la tabla del tipo`,
  soltadas > 1000 && distintas.length === 0,
  distintas.slice(0, 5).join("; "),
);
comprobar(
  "las claves principales del tipo se leen por SKU (camisa casual)",
  clavesPrincipalesDelTipo(CAMISA).has("0803O2") && clavesPrincipalesDelTipo(CAMISA).has("0803O0"),
);

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
