import {
  avisoNoCabe,
  cabeEnLaPosicion,
  excedeLaMedida,
  logoMedido,
  medidaDelCatalogo,
  queCaben,
} from "@/lib/erp/medida-de-la-posicion";

/* «+posiciones» FILTRADO POR MEDIDA, como el ERP (Diego, 2026-10-08).
 * Regla: `ValidaMedidaPosicionTalla` (ManualMedidasEditor.cs:2797-2869) +
 * `ValidaMedida` (:599-683), llamada desde UscImagenPrendaPosicion.cs:312-321.
 *
 * Casos REALES, cada medida verificada por SQL el 2026-10-08 contra
 * pvuPosicionPrenda + pvuPosicionPrendaDetalle (base viva):
 *   Polo PLCSTPCJ63 (Id_TipoPrenda 7)
 *     Id 283  0803A0  C_Diametro S, V nulo   CH: ⌀ 13      (sin fila para XS)
 *     Id 226  0803B6  C_Diametro S, V «W»    CH: 13 × 2.5 (era 13 × 2; Bordados la cambió
 *                                             el 2026-10-19, leído del ERP vivo el 2026-12-14)
 *     Id 236  0803B8  C_Diametro N           CH/XS/0S: 28 × 27
 *   Blusa BLCG00DA27 (Id_TipoPrenda 1)
 *     Id 30   08012O  S, V nulo              4L y 5L: ⌀ 13
 *     Id 21   08011V  S, V nulo              4L: ⌀ 13      (sin fila para 5L)
 *     Id 4406 0801RC  N                      CH: 20 × 6.5 · 2L: 20 × 6
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const POLO = "PLCSTPCJ63";
const BLUSA = "BLCG00DA27";
const med = (modelo: string) => (clave: string, talla: string) =>
  medidaDelCatalogo(clave, talla, modelo);

/* 0 · El catálogo local trae lo mismo que la base viva. */
const a0 = medidaDelCatalogo("0803A0", "CH", POLO);
comprobar(
  "polo 0803A0 CH es aro de 13 (S, sin V)",
  a0?.cDiametro === "S" && a0.diametro === 13 && !a0.vDiametro,
);
const b6 = medidaDelCatalogo("0803B6", "CH", POLO);
comprobar(
  "polo 0803B6 CH es 13 × 2.5 con aro en el ancho (S, W)",
  b6?.vDiametro === "W" && b6.ancho === 13 && b6.alto === 2.5,
);
const rc = medidaDelCatalogo("0801RC", "2L", BLUSA);
comprobar(
  "blusa 0801RC 2L es 20 × 6 (N)",
  rc?.cDiametro === "N" && rc.ancho === 20 && rc.alto === 6,
);
comprobar("polo 0803A0 no tiene medida en XS", medidaDelCatalogo("0803A0", "XS", POLO) === null);
comprobar("blusa 08011V no tiene medida en 5L", medidaDelCatalogo("08011V", "5L", BLUSA) === null);

const ROMBO = [
  { x: 0.5, y: 0 },
  { x: 1, y: 0.5 },
  { x: 0.5, y: 1 },
  { x: 0, y: 0.5 },
];
/* 2026-12-14 · Con aro el NT prueba CADA PUNTO del contorno contra el círculo
 * (MME:530-538), no sólo el lado mayor. Aquí se fijaba la caja sola («13 × 6.5
 * cabe en aro 13») y el cierre rechazaba lo que el estudio ofrecía. Sin
 * contorno se supone la caja llena: en aro 13, 2:1 da 11.6 × 5.8 y 1:1 da 9.1. */
/* 1 · ValidaMedida por modo (:599-683). */
comprobar("aro 13: logo 10 × 8 cabe", excedeLaMedida({ anchoCm: 10, altoCm: 8 }, a0!) === false);
comprobar(
  "aro 13: 12 × 8 con la caja llena NO cabe (las esquinas salen del círculo)",
  excedeLaMedida({ anchoCm: 12, altoCm: 8 }, a0!) === true,
);
comprobar(
  "aro 13: logo 13 × 8 cabe si su contorno es un rombo (la comparación es estricta > y los puntos quedan dentro)",
  excedeLaMedida({ anchoCm: 13, altoCm: 8, forma: ROMBO }, a0!) === false,
);
comprobar("aro 13: logo 14 × 8 excede", excedeLaMedida({ anchoCm: 14, altoCm: 8 }, a0!) === true);
comprobar(
  "aro 13: logo 8 × 14 excede (lado mayor)",
  excedeLaMedida({ anchoCm: 8, altoCm: 14 }, a0!) === true,
);
comprobar(
  "S+W 13 × 2: logo 12 × 1.5 cabe",
  excedeLaMedida({ anchoCm: 12, altoCm: 1.5 }, b6!) === false,
);
comprobar(
  "S+W 13 × 2: logo 10 × 5 excede por el alto",
  excedeLaMedida({ anchoCm: 10, altoCm: 5 }, b6!) === true,
);
comprobar(
  "S+W 13 × 2: logo 1.9 × 14 excede por el lado mayor",
  excedeLaMedida({ anchoCm: 1.9, altoCm: 14 }, b6!) === true,
);
const b8 = medidaDelCatalogo("0803B8", "CH", POLO)!;
comprobar(
  "N 28 × 27: logo 25 × 20 cabe",
  excedeLaMedida({ anchoCm: 25, altoCm: 20 }, b8) === false,
);
comprobar(
  "N 28 × 27: logo 30 × 10 excede por el ancho",
  excedeLaMedida({ anchoCm: 30, altoCm: 10 }, b8) === true,
);
comprobar(
  "N 28 × 27: logo 20 × 27.5 excede por el alto",
  excedeLaMedida({ anchoCm: 20, altoCm: 27.5 }, b8) === true,
);
comprobar(
  "S+H (ancho 10, alto 5): logo 4 × 6 excede (lado mayor 6 > alto 5)",
  excedeLaMedida(
    { anchoCm: 4, altoCm: 6 },
    { cDiametro: "S", vDiametro: "H", ancho: 10, alto: 5, diametro: null },
  ) === true,
);

/* 2 · Talla por talla (:2805-2854). */
const logo14 = { anchoCm: 14, altoCm: 10 };
const enBlusa5L = cabeEnLaPosicion(logo14, ["5L"], (t) => med(BLUSA)("08012O", t));
comprobar(
  "blusa 5L, logo 14 × 10: 08012O (⌀13) NO cabe",
  !enBlusa5L.cabe && enBlusa5L.tallasQueExceden.join() === "5L",
);
const sinMed = cabeEnLaPosicion(logo14, ["5L"], (t) => med(BLUSA)("08011V", t));
comprobar(
  "blusa 5L, logo 14 × 10: 08011V SIN medida en 5L se sigue ofreciendo (Diego 2026-10-07)",
  sinMed.cabe && sinMed.tallasSinMedida.join() === "5L",
);
const varias = cabeEnLaPosicion({ anchoCm: 15, altoCm: 6.3 }, ["CH", "2L"], (t) =>
  med(BLUSA)("0801RC", t),
);
comprobar(
  "blusa CH+2L, logo 15 × 6.3: 0801RC cabe en CH (6.5) pero no en 2L (6) → se quita",
  !varias.cabe && varias.tallasQueExceden.join() === "2L",
);
const soloCh = cabeEnLaPosicion({ anchoCm: 15, altoCm: 6.3 }, ["CH"], (t) =>
  med(BLUSA)("0801RC", t),
);
comprobar("blusa sólo CH, mismo logo: 0801RC sí cabe", soloCh.cabe);
const poloXs = cabeEnLaPosicion({ anchoCm: 20, altoCm: 20 }, ["XS"], (t) => med(POLO)("0803A0", t));
comprobar("polo XS, logo 20 × 20: 0803A0 sin medida en XS se ofrece", poloXs.cabe);

/* 3 · La lista de «+posiciones» (UscImagenPrendaPosicion.cs:314-321). */
const pecho = [{ clave: "0803A0" }, { clave: "0803B6" }, { clave: "0803B8" }];
const quedan = queCaben(pecho, logoMedido(12, 5), ["CH"], med(POLO)).map((x) => x.clave);
comprobar(
  "polo CH, logo 12 × 5: quedan 0803A0 y 0803B8, se va 0803B6",
  quedan.join() === "0803A0,0803B8",
  quedan.join(),
);
comprobar(
  "sin logo medido no se filtra nada",
  queCaben(pecho, logoMedido(null, 5), ["CH"], med(POLO)).length === 3,
);
const vacia = queCaben([{ clave: "08012O" }], logoMedido(14, 10), ["5L"], med(BLUSA));
comprobar(
  "región que se queda sin posiciones: lista vacía (no se ofrece, :355)",
  vacia.length === 0,
);

/* 4 · El aviso en palabras de mostrador. */
const aviso = avisoNoCabe("Pecho izquierdo", varias);
comprobar(
  "el aviso nombra la talla y qué hacer",
  /no cabe en pecho izquierdo \(talla 2L\)/.test(aviso) && /más chico/.test(aviso),
  aviso,
);

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
if (fallas) process.exit(1);
