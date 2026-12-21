/* PROPUESTA DE MEDIDA (Diego, 2026-11-24, vuelta 3) · `lib/propuesta-de-medida.ts`.
 * Lo que no cabe se baja a lo más cercano que SÍ cabe con las reglas del ERP;
 * lo que cabe y lo que no tiene máximo no se toca. Casos reales del catálogo
 * local: polo PLCSTPCJ63, 0803A0 (pecho izquierdo) CH = aro 13 cm. */
import { medidaDelCatalogo, type MedidaDeTalla } from "@/lib/erp/medida-de-la-posicion";
import { cabeEnLaPosicion } from "@/lib/erp/medida-de-la-posicion";
import {
  anchoDelTexto,
  familiaDeLetra,
  letrasMasChicas,
  partirEnDos,
  proponerMedidaDeLogo,
  proponerMedidaDeTexto,
} from "@/lib/propuesta-de-medida";
import { TEXTO_INICIAL, type TextoBordado } from "@/lib/bordado";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const POLO = "PLCSTPCJ63";
const aro13 = (t: string) => medidaDelCatalogo("0803A0", t, POLO);
const pecho = { tallas: ["CH"], medidaEnTalla: aro13, donde: "Pecho izquierdo" };

console.log("\nLogotipo · lo que cabe o no tiene máximo no se toca");
comprobar("aro 13 real en el catálogo (0803A0 CH)", aro13("CH")?.diametro === 13);
comprobar(
  "10 × 6 en aro 13: sin propuesta",
  proponerMedidaDeLogo({ ...pecho, pedido: { anchoCm: 10, altoCm: 6 }, proporcion: 10 / 6 }) ===
    null,
);
comprobar(
  "11 × 6.8 (justo el máximo que cabe en el aro): sin propuesta",
  proponerMedidaDeLogo({ ...pecho, pedido: { anchoCm: 11, altoCm: 6.8 }, proporcion: 13 / 8 }) ===
    null,
);
comprobar(
  "talla sin medida del ERP (XS): no se inventa tope",
  proponerMedidaDeLogo({
    ...pecho,
    tallas: ["XS"],
    medidaEnTalla: () => null,
    pedido: { anchoCm: 40, altoCm: 20 },
    proporcion: 2,
  }) === null,
);
comprobar(
  "medida vacía o cero: sin propuesta",
  proponerMedidaDeLogo({ ...pecho, pedido: { anchoCm: 0, altoCm: 5 }, proporcion: 1 }) === null,
);

/* 2026-12-14 · Con aro el NT prueba CADA PUNTO del contorno contra el círculo
 * (MME:530-538), no sólo el lado mayor. Aquí se fijaba la caja sola («13 × 6.5
 * cabe en aro 13») y el cierre rechazaba lo que el estudio ofrecía. Sin
 * contorno se supone la caja llena: en aro 13, 2:1 da 11.6 × 5.8 y 1:1 da 9.1. */
console.log("\nLogotipo ancho (proporción 2:1) en aro 13");
const ancho = proponerMedidaDeLogo({
  ...pecho,
  pedido: { anchoCm: 20, altoCm: 10 },
  proporcion: 2,
});
comprobar(
  "propone 11.6 × 5.8",
  ancho?.propuesta.anchoCm === 11.6 && ancho.propuesta.altoCm === 5.8,
  JSON.stringify(ancho?.propuesta),
);
comprobar(
  "lo propuesto cabe en el ERP",
  ancho != null && cabeEnLaPosicion(ancho.propuesta, ["CH"], aro13).cabe,
);
comprobar(
  "conserva la proporción",
  ancho != null && Math.abs(ancho.propuesta.anchoCm / ancho.propuesta.altoCm - 2) < 0.02,
);
comprobar(
  "razón en lenguaje claro",
  ancho?.razon ===
    "En pecho izquierdo, talla CH, el ERP permite hasta 13.0 cm de diámetro; se puede ajustar a 11.6 × 5.8 cm (ancho × largo) para conservar la proporción del logotipo.",
  ancho?.razon,
);
comprobar("guarda lo pedido", ancho?.pedido.anchoCm === 20 && ancho.pedido.altoCm === 10);

console.log("\nLogotipo alto (1:2) y el más cercano posible");
const alto = proponerMedidaDeLogo({
  ...pecho,
  pedido: { anchoCm: 7, altoCm: 14 },
  proporcion: 0.5,
});
comprobar(
  "propone 5.8 × 11.6",
  alto?.propuesta.anchoCm === 5.8 && alto.propuesta.altoCm === 11.6,
  JSON.stringify(alto?.propuesta),
);
const apenas = proponerMedidaDeLogo({
  ...pecho,
  pedido: { anchoCm: 13.4, altoCm: 6.7 },
  proporcion: 2,
});
comprobar(
  "13.4 × 6.7 → 11.6 × 5.8 (lo más grande que cabe, no un escalón abajo)",
  apenas?.propuesta.anchoCm === 11.6,
  JSON.stringify(apenas?.propuesta),
);

console.log("\nLogotipo circular (aro) y rectángulo «N»");
const circ = proponerMedidaDeLogo({ ...pecho, pedido: { anchoCm: 18, altoCm: 18 }, proporcion: 1 });
comprobar(
  "cuadro lleno 18 → 9.1 × 9.1 (13 ÷ √2)",
  circ?.propuesta.anchoCm === 9.1 && circ.propuesta.altoCm === 9.1,
);
const rect = (): MedidaDeTalla => ({
  cDiametro: "N",
  vDiametro: "",
  ancho: 10,
  alto: 4,
  diametro: null,
});
const r = proponerMedidaDeLogo({
  tallas: ["M"],
  medidaEnTalla: rect,
  donde: "Espalda",
  pedido: { anchoCm: 12, altoCm: 6 },
  proporcion: 2,
});
comprobar(
  "rect 10 × 4 con logo 2:1 → 8 × 4 (manda el alto)",
  r?.propuesta.anchoCm === 8 && r.propuesta.altoCm === 4,
  JSON.stringify(r?.propuesta),
);
comprobar(
  "razón con el máximo de rectángulo",
  Boolean(r?.razon.includes("10.0 × 4.0 cm (ancho × largo)")),
  r?.razon,
);
const porTalla = (t: string): MedidaDeTalla => ({
  cDiametro: "S",
  vDiametro: "",
  ancho: null,
  alto: null,
  diametro: t === "XL" ? 15 : 11,
});
const mixto = proponerMedidaDeLogo({
  tallas: ["XL", "CH"],
  medidaEnTalla: porTalla,
  donde: "Pecho izquierdo",
  pedido: { anchoCm: 14, altoCm: 14 },
  proporcion: 1,
});
comprobar(
  "manda la talla más chica del pedido (CH, aro 11)",
  mixto?.talla === "CH" && mixto.propuesta.anchoCm === 7.7,
);

console.log("\nTexto · familias de letra del ERP");
comprobar(
  "familia «Normal Grande 8.5mm» = normal",
  familiaDeLetra("Normal Grande 8.5mm") === "normal",
);
comprobar(
  "familia «Sm cooper extra grande 22mm» = sm cooper",
  familiaDeLetra("Sm cooper extra grande 22mm") === "sm cooper",
);
comprobar(
  "más chicas que Normal Grande (17): Normal Chica (14)",
  letrasMasChicas("17")
    .map((f) => f.cve)
    .join(",") === "14",
);
comprobar(
  "más chicas que Sager extra grande (30): 29, 28",
  letrasMasChicas("30")
    .map((f) => f.cve)
    .join(",") === "29,28",
);
comprobar(
  "partir «JUAN PEREZ LOPEZ» por el espacio del centro",
  JSON.stringify(partirEnDos("JUAN PEREZ LOPEZ")) === JSON.stringify(["JUAN PEREZ", "LOPEZ"]) ||
    JSON.stringify(partirEnDos("JUAN PEREZ LOPEZ")) === JSON.stringify(["JUAN", "PEREZ LOPEZ"]),
);
comprobar("sin espacio no se parte", partirEnDos("SUPERCALIFRAGILISTICO") === null);

const texto = (s: string, cve: string): TextoBordado => ({
  ...TEXTO_INICIAL,
  texto: s,
  tipoLetra: cve,
});

console.log("\nTexto · cabe o sin máximo: no se toca");
comprobar(
  "«ANA» en 13 cm: sin propuesta",
  proponerMedidaDeTexto({
    texto: texto("ANA", "17"),
    maximosCm: [13],
    textosPermitidos: 1,
    donde: "x",
  }) === null,
);
comprobar(
  "sin máximo del ERP: sin propuesta",
  proponerMedidaDeTexto({
    texto: texto("TEXTO MUY LARGO DE PRUEBA PARA MEDIR", "17"),
    maximosCm: [null],
    textosPermitidos: 1,
    donde: "x",
  }) === null,
);
comprobar(
  "texto vacío: sin propuesta",
  proponerMedidaDeTexto({
    texto: texto("", "17"),
    maximosCm: [13],
    textosPermitidos: 1,
    donde: "x",
  }) === null,
);

console.log("\nTexto largo · baja la letra de la misma familia");
/* Buscar un texto real que no quepa en Normal Grande pero sí en Normal Chica. */
const frase = "UNIFORMES DE TAMPICO";
const enGrande = anchoDelTexto(texto(frase, "17"));
const enChica = anchoDelTexto(texto(frase, "14"));
comprobar("la chica mide menos que la grande", enChica < enGrande, `${enChica} < ${enGrande}`);
const maxMedio = Math.round(((enGrande + enChica) / 2) * 10) / 10;
const letra = proponerMedidaDeTexto({
  texto: texto(frase, "17"),
  maximosCm: [maxMedio],
  textosPermitidos: 1,
  donde: "Pecho izquierdo",
});
comprobar("propone bajar la letra", letra?.tipo === "letra", letra?.tipo);
if (letra?.tipo === "letra") {
  comprobar(
    "a Normal Chica 7mm (cve 14)",
    letra.texto.tipoLetra === "14" && letra.a === "Normal Chica 7mm",
  );
  comprobar("ya cabe", letra.quedaCm <= maxMedio + 0.05, `${letra.quedaCm} ≤ ${maxMedio}`);
  comprobar("no cambia lo escrito", letra.texto.texto === frase);
  comprobar(
    "razón clara",
    letra.razon.startsWith(`En pecho izquierdo caben hasta ${maxMedio} cm de ancho`) &&
      letra.razon.includes("Normal Chica 7mm"),
    letra.razon,
  );
}

console.log("\nTexto largo · si la letra no basta: 2 renglones sólo si la clave lo permite");
const largo = "UNIFORMES DE TAMPICO SA";
const tope = Math.round(anchoDelTexto(texto(largo, "14")) * 0.7 * 10) / 10;
const uno = proponerMedidaDeTexto({
  texto: texto(largo, "17"),
  maximosCm: [tope],
  textosPermitidos: 1,
  donde: "Pecho izquierdo",
});
comprobar(
  "clave de 1 texto: no parte, dice por qué",
  uno?.tipo === "sin-ajuste" && uno.razon.includes("acórtalo"),
  uno?.tipo,
);
const dos = proponerMedidaDeTexto({
  texto: texto(largo, "17"),
  maximosCm: [tope],
  textosPermitidos: 2,
  donde: "Pecho izquierdo",
});
comprobar("clave de 2 textos: sugiere 2 renglones", dos?.tipo === "renglones", dos?.tipo);
if (dos?.tipo === "renglones") {
  comprobar("partido en 2", dos.texto.texto.split("\n").length === 2, dos.texto.texto);
  comprobar("cabe partido", dos.quedaCm <= tope + 0.05, `${dos.quedaCm} ≤ ${tope}`);
}

console.log("\nTexto · 28 cm en pecho izquierdo (la orden 11) nunca pasa callado");
const t28 = proponerMedidaDeTexto({
  texto: texto("X".repeat(1) + " UNIFORMES DE TAMPICO SA DE CV", "14"),
  maximosCm: [13],
  textosPermitidos: 1,
  donde: "Pecho izquierdo",
});
comprobar(
  "da una propuesta o la razón de por qué no",
  t28 != null && t28.razon.length > 0,
  t28?.tipo,
);

console.log(`\n${fallas === 0 ? "TODO OK" : `${fallas} FALLA(S)`}`);
process.exit(fallas === 0 ? 0 : 1);
