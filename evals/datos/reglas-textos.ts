import {
  ANCHO_POR_OMISION_CM,
  anchoDelErpCm,
  convertirTexto,
  initCapRechaza,
} from "@/lib/erp/textos-bordados";

/* TEXTOS BORDADOS: reglas del ERP que se cerraron el 2026-10-28.
 * Fuente: conocimiento/negocio/textos-bordados.md.
 *  · W3 · sin ancho ni diámetro en la talla, el SP mide contra 13 cm
 *    (Usp_ObtieneCaracteresTextosPrendas:37) — el Editor ya no usa el tope
 *    del logotipo (`pos.maxCm`) cuando hay posición del ERP.
 *  · M3 · MAYÚSCULAS / minúsculas / Capitalizar / Oración sobre toda la
 *    lista (UscNombresDeptos.cs:165-190).
 *  · M1 · cursivas sólo con inicial mayúscula (dbo.InitCap), ya existente:
 *    las herramientas de M3 dejan el texto en una forma que la pasa.
 * Lo que sigue pendiente está declarado en el reporte de la pista. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

comprobar("W3 · ancho por omisión = 13 cm", ANCHO_POR_OMISION_CM === 13);
const ancho = anchoDelErpCm("UNITAM", "14");
comprobar(
  "W3 · UNITAM en letra 14 se mide con la tabla del ERP",
  ancho != null && ancho > 0,
  String(ancho),
);

comprobar("M3 · MAYÚSCULAS", convertirTexto("juan pérez", "mayusculas") === "JUAN PÉREZ");
comprobar("M3 · minúsculas", convertirTexto("JUAN PÉREZ", "minusculas") === "juan pérez");
comprobar(
  "M3 · Capitalizar",
  convertirTexto("jUAN pérez-lópez", "capitalizar") === "Juan Pérez-López",
  convertirTexto("jUAN pérez-lópez", "capitalizar"),
);
comprobar("M3 · Oración", convertirTexto("DEPTO DE VENTAS", "oracion") === "Depto de ventas");
comprobar("M3 · Ñ y acentos se respetan", convertirTexto("ñandú", "mayusculas") === "ÑANDÚ");
comprobar(
  "M1 · Capitalizar deja pasar la cursiva (InitCap)",
  !initCapRechaza(convertirTexto("MARÍA DEL CARMEN", "capitalizar")),
);
comprobar("M1 · MAYÚSCULAS en cursiva se rechaza", initCapRechaza("MARIA"));

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
