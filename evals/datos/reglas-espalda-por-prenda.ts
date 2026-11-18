import datos from "@/../datos-reales/derivados/erp-posiciones-por-prenda.json";
import {
  espaldaDeLaPrenda,
  nombreDeMostrador,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";
import {
  filaDeRegionDelErp,
  nombreDePosicion,
  posicionDeClave,
  posicionesDelMapa,
  vistaDeLaPosicion,
} from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { clavePosicion } from "@/lib/ajuste-logo";

/* La espalda de cada prenda, por modelo y talla · `src/lib/erp/posiciones-por-prenda.ts`.
 * Casos reales de `datos-reales/derivados/erp-posiciones-por-prenda.json`
 * (base viva, 2026-10-07). Regla de talla de Diego (2026-10-07, como el NT,
 * ManualMedidasEditor.cs:2851-2861): sin medida en la talla NO bloquea; se
 * ofrece con nota. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const D = datos as unknown as PosicionesPorPrenda;
const conMedida = (sku: string, talla: string) =>
  espaldaDeLaPrenda(D, sku, talla).regiones.filter((r) => r.conMedidaEnTalla).length;
const nombres = (sku: string, talla?: string) =>
  espaldaDeLaPrenda(D, sku, talla)
    .regiones.map((r) => r.nombre)
    .join(", ");

const POLO = "PLCGCB0J6316C"; // Polo Caballero, Id_TipoPrenda 7
const GUAYABERA = "CAEJGMCE1216C"; // Id 81
const CAMISA = "CACG02BA2916C"; // Camisa Casual, Id 13
const BLUSA = "BLCG00DA2716C"; // Blusa Casual, Id 1: sin región «espalda»

comprobar("polo → tipo 7", espaldaDeLaPrenda(D, POLO).idTipoPrenda === 7);
comprobar(
  "polo: tres regiones, en orden de arriba a abajo, con su nombre de mostrador",
  nombres(POLO) === "Cuello espalda, Espalda alta, Espalda baja",
  nombres(POLO),
);
/* 2026-11-18 · el ERP vivo dio de alta en la 226 (0803B6, «Cuello Espalda» del
 * polo) las tallas 0S, XS y 3L; sólo 4L sigue sin medida en el cuello. Consulta:
 *   SELECT p.Id_PosicionPrenda, p.Lin+p.SubLin+p.ClavePosic, d.Talla
 *   FROM pvuPosicionPrenda p JOIN pvuPosicionPrendaDetalle d ON d.Id_PosicionPrenda = p.Id_PosicionPrenda
 *   JOIN pvuRegionPrenda r ON r.Id_Region = p.Id_Region
 *   WHERE p.Id_TipoPrenda = 7 AND p.Estatus = 1 AND r.NombreRegion LIKE 'Cuello Espalda%'
 * → 226: 0L 0M 0S 2L 3L CH XL XS (antes CH–2L). */
for (const t of ["CH", "0M", "0L", "XL", "2L", "XS", "0S", "3L"])
  comprobar(
    `polo ${t}: 3 regiones con medida`,
    conMedida(POLO, t) === 3,
    String(conMedida(POLO, t)),
  );
for (const t of ["4L"])
  comprobar(
    `polo ${t}: 2 regiones con medida`,
    conMedida(POLO, t) === 2,
    String(conMedida(POLO, t)),
  );
comprobar(
  "polo 4L: las 3 regiones se ofrecen igual (sin medida no bloquea, como el NT)",
  espaldaDeLaPrenda(D, POLO, "4L").regiones.length === 3,
);
const cuelloXs = espaldaDeLaPrenda(D, POLO, "4L").regiones[0]!;
comprobar(
  "polo 4L: el cuello espalda va con nota honesta y elegible",
  cuelloXs.posiciones.every((p) => p.nota === "sin medida del ERP en talla 4L" && p.maxCm == null),
  JSON.stringify(cuelloXs.posiciones.map((p) => p.nota)),
);
comprobar(
  "polo CH: todas las sub-posiciones, sin tope de 5",
  espaldaDeLaPrenda(D, POLO, "CH").regiones.reduce((n, r) => n + r.posiciones.length, 0) >= 15,
);
comprobar(
  "polo: claves completas de 6 caracteres que viajan al NT",
  espaldaDeLaPrenda(D, POLO, "CH").regiones.every((r) =>
    r.posiciones.every((p) => /^\d{4}[0-9A-Z]{2}$/.test(p.clave)),
  ),
);
comprobar(
  "polo: sin talla, rango de tallas en cada sub-posición",
  espaldaDeLaPrenda(D, POLO).regiones[0]!.posiciones[0]!.rango === "0S–3L",
  espaldaDeLaPrenda(D, POLO).regiones[0]!.posiciones[0]!.rango,
);

comprobar("guayabera XS: 1 región con medida", conMedida(GUAYABERA, "XS") === 1);
comprobar(
  "guayabera CH: 3 regiones con medida (cuello, alta y baja de la vista de atrás)",
  conMedida(GUAYABERA, "CH") === 3,
);
comprobar(
  "camisa casual 13 talla 56: 2 regiones con medida (el cuello no llega a 56)",
  conMedida(CAMISA, "56") === 2,
);
comprobar("camisa casual 13 talla 40: 3 regiones con medida", conMedida(CAMISA, "40") === 3);

const blusa = espaldaDeLaPrenda(D, BLUSA, "CH");
comprobar(
  "blusa casual (tipo 1): su vista de atrás cuenta como espalda (Cuello atrás, Bata, Debajo de la bata)",
  blusa.idTipoPrenda === 1 &&
    blusa.regiones.map((r) => r.nombre).join(",") === "Cuello espalda,Espalda alta,Espalda baja",
  blusa.regiones.map((r) => r.nombre).join(", "),
);
comprobar(
  "SKU que el ERP no tiene: null honesto",
  espaldaDeLaPrenda(D, "ZZZZZZZZZZ").idTipoPrenda === null,
);

const r0 = (talla: string) =>
  espaldaDeLaPrenda(D, GUAYABERA, talla)
    .regiones.find((r) => r.nombre === "Cuello espalda")!
    .posiciones.find((p) => p.clave === "0803R0")!;
comprobar(
  "guayabera 0803R0: la misma sub-posición mide distinto en CH y 0L (alto 22 vs 2)",
  JSON.stringify(r0("CH").medidas.find((f) => f[0] === "CH")) === '["CH",13,22,null]' &&
    JSON.stringify(r0("0L").medidas.find((f) => f[0] === "0L")) === '["0L",13,2,null]',
);
const filipina = (talla: string) =>
  espaldaDeLaPrenda(D, "FICSTP0B5516C", talla)
    .regiones.flatMap((r) => r.posiciones)
    .find((p) => p.clave === "08010Y")!.maxCm;
comprobar(
  "filipina 08010Y: diámetro 11 en CH, 13 en 0L",
  filipina("CH") === 11 && filipina("0L") === 13,
);

comprobar(
  "nombre de mostrador: «Bajo de la Bata Espalda» → «Espalda baja»",
  nombreDeMostrador("Bajo de la Bata Espalda") === "Espalda baja",
);
comprobar(
  "nombre sin tabla: se enseña el del ERP",
  nombreDeMostrador("Bolsa Derecha Espalda") === "Bolsa derecha espalda",
);

/* «ESPALDA» ES UNA SOLA FILA (Diego, 2026-10-07): cuello, alta, baja e
 * inferior de atrás viven en su «+posiciones»; no hay filas sueltas. */
const SIN_FILAS_DE_ATRAS = ["Cuello espalda", "Espalda baja", "Espalda alta", "Inferior espalda"];
for (const sku of ["PLCSTPCJ6316C", "BAISTCBA6830U"]) {
  const filas = posicionesDelMapa(sku).map((f) => f.nombre);
  comprobar(
    `${sku}: ninguna fila de atrás aparte de «Espalda»`,
    filas.every((n) => !SIN_FILAS_DE_ATRAS.includes(n)),
    filas.join("|"),
  );
}
for (const [region, atras] of [
  ["Cuello Espalda", false],
  ["Cuello", true],
  ["Bajo de la Bata Espalda", false],
  ["Bajo de la Bata", true],
  ["Inferior Espalda", false],
  ["Espalda Arriba", false],
] as const) {
  comprobar(
    `región «${region}»${atras ? " (vista de atrás)" : ""} → fila «Espalda»`,
    filaDeRegionDelErp(region, atras) === "Espalda",
    String(filaDeRegionDelErp(region, atras)),
  );
}
/* Una clave ya guardada de cuello/espalda baja sigue resolviendo: fila
 * «Espalda», vista de atrás y la descripción exacta del ERP. */
const POLO_C = "PLCSTPCJ6316C";
const espaldaPolo = posicionesDelMapa(POLO_C).find((f) => f.nombre === "Espalda")!;
const deAtras = posicionesDeLaPrenda(POLO_C).posiciones.filter(
  (x) =>
    /ESPALDA EN LA PARTE DE ABAJO|DEL CUELLO/.test(x.descripcion) && !/PICO/.test(x.descripcion),
);
comprobar("el polo tiene posiciones de cuello y espalda baja", deAtras.length > 0);
for (const p of deAtras) {
  const k = clavePosicion(p);
  const r = posicionDeClave(k, POLO_C);
  comprobar(
    `clave guardada ${k} → «Espalda» con su descripción exacta`,
    r?.nombre === "Espalda" &&
      r.descripcion === p.descripcion &&
      nombreDePosicion(k, POLO_C) === "Espalda" &&
      vistaDeLaPosicion(r) === "Espalda" &&
      espaldaPolo.claves.includes(k),
    `${r?.nombre} · ${r?.descripcion}`,
  );
}

console.log(fallas ? `\n${fallas} fallas` : "\ntodo en verde");
process.exit(fallas ? 1 : 0);
