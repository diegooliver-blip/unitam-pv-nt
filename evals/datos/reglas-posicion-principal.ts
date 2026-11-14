import datosPorPrenda from "../../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import { logoMedido, medidaDelCatalogo, queCaben } from "@/lib/erp/medida-de-la-posicion";
import {
  marcasPrincipalesDeLaPrenda,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import {
  candidataDe,
  esEspaldaCentrado,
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
  "camisa casual pecho derecho → 0803O2 «LOGOTIPO LADO DERECHO» (marcada en el ERP)",
  principal.clave === "0803O2" && principal.criterio === "marcada-en-el-erp",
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
comprobar(
  "la marca del ERP gana al uso de una sin marca",
  posicionPrincipal([c("0803ZZ", { usos: 999 }), c("0803O2", { enListado: 1, usos: 5 })]).clave ===
    "0803O2",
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
  posicionPrincipal([c("0801WJ"), c("0801WJ", { enListado: 1 }), c("0801YZ", { usos: 50 })])
    .clave === "0801WJ",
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
  "espalda sin «LOGOTIPO ESPALDA CENTRADO» → la regla de siempre",
  posicionPrincipal([
    c("0803AA", { descripcion: "LOGOTIPO ESPALDA PARTE SUPERIOR", enListado: 1 }),
    c("0803B9", { descripcion: "LOGOTIPO ESPALDA INFERIOR", usos: 90 }),
  ]).clave === "0803AA",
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

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
