import {
  canalAutorizacion,
  celularValido,
  correoSirve,
  modoAutorizacion,
  puedeForzar,
  puedeReenviar,
  situacion,
} from "@/lib/autorizacion-logo";

/* R6 y R21 · autorizacion del logotipo. Reglas de las colaboradoras
 * (proceso-01 y 02) y del modulo AutorizarLogos del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const SIN = { celular: "", correo: "" };
const CON_CEL = { celular: "8331234567", correo: "" };
const CON_MAIL = { celular: "", correo: "cliente@empresa.com" };
const INTERNO = { celular: "", correo: "ventas@unitam.com" };

console.log("\nEl modo NO se captura: se deduce del contacto");
comprobar("sin celular ni correo es fisica", modoAutorizacion(SIN) === "fisica");
comprobar("con celular es remota", modoAutorizacion(CON_CEL) === "remota");
comprobar("con correo del cliente es remota", modoAutorizacion(CON_MAIL) === "remota");
comprobar("con correo INTERNO sigue siendo fisica", modoAutorizacion(INTERNO) === "fisica");

console.log("\nR21 · el telefono es el canal");
comprobar("el canal nombra el WhatsApp", canalAutorizacion(CON_CEL).includes("8331234567"));
comprobar(
  "con solo correo, el canal es el correo",
  canalAutorizacion(CON_MAIL).includes("cliente@empresa.com"),
);
comprobar("sin contacto, en mostrador", canalAutorizacion(SIN) === "en mostrador");

console.log("\nCelular: 10 digitos, o 15 si es extranjero");
comprobar("10 digitos pasa", celularValido("8331234567"));
comprobar("9 no pasa", !celularValido("833123456"));
comprobar("11 no pasa si no es extranjero", !celularValido("83312345678"));
comprobar("13 pasa si es extranjero", celularValido("1234567890123", true));
comprobar("16 no pasa ni siendo extranjero", !celularValido("1234567890123456", true));

console.log("\nCorreo: tiene que ser del cliente");
comprobar("uno normal sirve", correoSirve("diego@gmail.com"));
comprobar("uno de unitam no", !correoSirve("x@unitam.com"));
comprobar("vacio no", !correoSirve(""));

console.log("\nReenviar: solo a quien no contesto o rechazo");
comprobar("sin respuesta se reenvia", puedeReenviar("sin-respuesta"));
comprobar("rechazado se reenvia", puedeReenviar("rechazado"));
comprobar("a quien ya autorizo NO se le vuelve a mandar", !puedeReenviar("autorizado"));

console.log("\nForzar: solo lo que se mando y no contestaron");
comprobar("sin respuesta y con contacto, si", puedeForzar("sin-respuesta", CON_CEL));
comprobar("sin contacto, no hay nada que forzar", !puedeForzar("sin-respuesta", SIN));
comprobar("ya autorizado, no", !puedeForzar("autorizado", CON_CEL));
comprobar("rechazado, no", !puedeForzar("rechazado", CON_CEL));

console.log("\nR6 · lo ya bordado y aprobado se salta la muestra");
const surtido = situacion(SIN, "sin-respuesta", true);
comprobar("queda autorizado sin preguntar", surtido.estado === "autorizado");
comprobar(
  "y se dice con las palabras del mostrador",
  surtido.siguiente.includes("Surtido logotipo autorizado"),
);

console.log("\nQue sigue, dicho para quien atiende");
comprobar(
  "remota dice por donde",
  situacion(CON_CEL, "sin-respuesta").siguiente.includes("WhatsApp"),
);
comprobar(
  "fisica dice que es aqui",
  situacion(SIN, "sin-respuesta").siguiente.includes("mostrador"),
);
comprobar(
  "rechazado pide corregir y reenviar",
  situacion(CON_CEL, "rechazado").siguiente.includes("Corrígelo"),
);

console.log(fallas === 0 ? "\nAutorizacion: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
