import { fechaEntregaInvalida } from "@/lib/entrega-plazo";
import { correoInterno, correoValido, esMostrador, RFC_MOSTRADOR, rfcValido } from "@/lib/sat";

/* Reglas leidas del codigo del ERP el 2026-09-11 y traducidas.
 * Cada una trae en el comentario el archivo del NT de donde salio. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nFecha de entrega · UscFechaEntregaEdit del ERP");
comprobar("sábado se rechaza", fechaEntregaInvalida("2026-09-12").includes("sábado"));
comprobar("domingo se rechaza", fechaEntregaInvalida("2026-09-13").includes("domingo"));
/* Fecha relativa (28-dic): la fija «2026-12-24» se volvió pasada y la prueba caducó. */
const habilFuturo = (() => {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
})();
comprobar("un día hábil futuro pasa", fechaEntregaInvalida(habilFuturo) === "");
comprobar("una fecha pasada se rechaza", fechaEntregaInvalida("2020-01-02").includes("pasó"));
comprobar("sin fecha no se acusa", fechaEntregaInvalida("") === "");

console.log("\nVenta de mostrador · UscClientesEdit del ERP");
comprobar("el RFC generico es el del SAT", RFC_MOSTRADOR === "XAXX010101000");
comprobar("se reconoce como mostrador", esMostrador("xaxx010101000"));
comprobar("y sigue siendo un RFC valido de 13", rfcValido(RFC_MOSTRADOR));
comprobar("otro RFC no es mostrador", !esMostrador("OIMD900101AB1"));

console.log("\nCorreo interno prohibido · UscClientesEdit del ERP");
comprobar("un correo de unitam se rechaza", correoInterno("ventas@unitam.com"));
comprobar("uniformesdetampico tambien", correoInterno("x@uniformesdetampico.com.mx"));
comprobar("y no pasa la validacion general", !correoValido("sistemas@unitam.com"));
comprobar("el correo de un cliente si pasa", correoValido("diego@gmail.com"));
comprobar("vacio sigue siendo valido: el correo es opcional", correoValido(""));

console.log(fallas === 0 ? "\nReglas del ERP: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
