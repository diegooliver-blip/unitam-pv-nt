import {
  autorizacionProcede,
  avisoDeSucursal,
  botonesAutorizacion,
  faltaContrasena,
  leerRespuestaForzar,
  prepararForzar,
  preguntaDeConfirmacion,
  sucursalParaAutorizar,
  MAX_CONTRASENA_AUTORIZADOR,
  RESPUESTA_CONTRASENA_INCORRECTA,
} from "@/lib/autorizacion-ciclo";
import type { LogotipoEnLista, Sesion } from "@/lib/autorizacion-ciclo";

/* Ciclo de autorizacion del logotipo · modulo AutorizarLogos del ERP:
 * pestanas, confirmacion nombrada, sucursal del logotipo y contrasena de forzar. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const SESION: Sesion = { sucursal: "TAM01", usuario: "TAM01AG3" };

/** Remoto sin respuesta: se le mando y el cliente no contesta. */
const ESPERANDO: LogotipoEnLista = {
  clave: "LOGO-4471",
  sucursal: "TAM01",
  contacto: { celular: "8331234567", correo: "" },
  estado: "sin-respuesta",
};
/** El cliente ya dijo que si. */
const DIJO_QUE_SI: LogotipoEnLista = { ...ESPERANDO, estado: "autorizado" };
/** El cliente lo rechazo. */
const RECHAZADO: LogotipoEnLista = { ...ESPERANDO, estado: "rechazado" };
/** Sin celular ni correo: autorizacion fisica, en mostrador. */
const FISICO: LogotipoEnLista = {
  ...ESPERANDO,
  contacto: { celular: "", correo: "" },
};

console.log("\nLa pestana de autorizados es de consulta: ahi no se autoriza nada");
const CASOS: [string, LogotipoEnLista][] = [
  ["esperando respuesta", ESPERANDO],
  ["ya dijo que si", DIJO_QUE_SI],
  ["rechazado", RECHAZADO],
  ["fisico (sin contacto)", FISICO],
];
for (const [nombre, logo] of CASOS) {
  const b = botonesAutorizacion("autorizados", logo);
  comprobar(`${nombre}: Autorizar apagado`, !b.autorizar);
  comprobar(`${nombre}: Forzar apagado`, !b.forzar);
}
comprobar(
  "y dice a donde ir",
  botonesAutorizacion("autorizados", DIJO_QUE_SI).motivo.includes("Pendientes"),
);

console.log("\nSin renglon elegido no se habilita nada");
comprobar("Autorizar apagado", !botonesAutorizacion("pendientes", null).autorizar);
comprobar("Forzar apagado", !botonesAutorizacion("pendientes", null).forzar);
comprobar(
  "y lo dice",
  botonesAutorizacion("pendientes", null).motivo.includes("Elige primero un logotipo"),
);
comprobar("en autorizados tambien", !botonesAutorizacion("autorizados", null).autorizar);

console.log("\nEn pendientes, renglon por renglon");
comprobar(
  "el cliente ya dijo que si: se autoriza",
  botonesAutorizacion("pendientes", DIJO_QUE_SI).autorizar,
);
comprobar(
  "el cliente ya dijo que si: no hay que forzar",
  !botonesAutorizacion("pendientes", DIJO_QUE_SI).forzar,
);
comprobar(
  "fisico (sin contacto): se autoriza aqui",
  botonesAutorizacion("pendientes", FISICO).autorizar,
);
comprobar(
  "fisico: no se fuerza, no hay nada que esperar",
  !botonesAutorizacion("pendientes", FISICO).forzar,
);
comprobar(
  "esperando respuesta: no se autoriza",
  !botonesAutorizacion("pendientes", ESPERANDO).autorizar,
);
comprobar(
  "esperando respuesta: si se puede forzar",
  botonesAutorizacion("pendientes", ESPERANDO).forzar,
);
comprobar("rechazado: no se autoriza", !botonesAutorizacion("pendientes", RECHAZADO).autorizar);
comprobar("rechazado: tampoco se fuerza", !botonesAutorizacion("pendientes", RECHAZADO).forzar);

console.log("\nEl motivo se lee, no se descifra");
comprobar(
  "rechazado dice que se corrige, no que se autorice",
  botonesAutorizacion("pendientes", RECHAZADO).motivo.includes("corregir el diseño"),
);
comprobar(
  "esperando nombra el logotipo",
  botonesAutorizacion("pendientes", ESPERANDO).motivo.includes("LOGO-4471"),
);
comprobar(
  "cuando si se puede, no hay motivo",
  botonesAutorizacion("pendientes", FISICO).motivo === "",
);

console.log("\nAntes de autorizar se pregunta NOMBRANDO el logotipo");
comprobar("la pregunta trae la clave", preguntaDeConfirmacion("LOGO-4471").includes("LOGO-4471"));
comprobar(
  "otra clave, otra pregunta",
  preguntaDeConfirmacion("LOGO-9002").includes("LOGO-9002") &&
    !preguntaDeConfirmacion("LOGO-9002").includes("LOGO-4471"),
);
comprobar(
  "y dice por que importa",
  preguntaDeConfirmacion("LOGO-4471").includes("bordado no se deshace"),
);

console.log("\nSi la persona dice que no, no pasa nada");
comprobar("confirmado: procede", autorizacionProcede("pendientes", DIJO_QUE_SI, true).procede);
comprobar(
  "sin confirmar: no procede",
  !autorizacionProcede("pendientes", DIJO_QUE_SI, false).procede,
);
comprobar(
  "sin confirmar: sin regano, no fue un error",
  autorizacionProcede("pendientes", DIJO_QUE_SI, false).motivo === "",
);
comprobar(
  "confirmar no salta la pestana de autorizados",
  !autorizacionProcede("autorizados", DIJO_QUE_SI, true).procede,
);
comprobar(
  "confirmar no autoriza lo que el cliente rechazo",
  !autorizacionProcede("pendientes", RECHAZADO, true).procede,
);
comprobar("sin logotipo no procede", !autorizacionProcede("pendientes", null, true).procede);

console.log("\nLa sucursal sale del logotipo, no de la sesion ni del filtro");
comprobar(
  "la del logotipo",
  sucursalParaAutorizar({ ...ESPERANDO, sucursal: "TAM07" }) === "TAM07",
);
const envioOtraSuc = prepararForzar(
  "pendientes",
  { ...ESPERANDO, sucursal: "TAM07" },
  SESION,
  "clave123",
);
comprobar(
  "forzar manda TAM07, no TAM01 de la sesion",
  envioOtraSuc.listo && envioOtraSuc.sucursal === "TAM07",
  envioOtraSuc.listo ? envioOtraSuc.sucursal : envioOtraSuc.motivo,
);
comprobar(
  "y el usuario si es el de la sesion: es quien firma",
  envioOtraSuc.listo && envioOtraSuc.usuario === "TAM01AG3",
);
comprobar(
  "se limpian los espacios",
  sucursalParaAutorizar({ ...ESPERANDO, sucursal: " TAM03 " }) === "TAM03",
);

console.log("\nY se avisa cuando el logotipo es de otra sucursal");
comprobar("misma sucursal: sin aviso", avisoDeSucursal(ESPERANDO, SESION) === "");
comprobar(
  "distinta mayuscula/minuscula sigue siendo la misma",
  avisoDeSucursal({ ...ESPERANDO, sucursal: "tam01" }, SESION) === "",
);
const aviso = avisoDeSucursal({ ...ESPERANDO, sucursal: "TAM07" }, SESION);
comprobar("otra sucursal: nombra las dos", aviso.includes("TAM07") && aviso.includes("TAM01"));
comprobar("y nombra el logotipo", aviso.includes("LOGO-4471"));
comprobar(
  "sin sucursal capturada no inventa aviso",
  avisoDeSucursal({ ...ESPERANDO, sucursal: "" }, SESION) === "",
);

console.log("\nForzar pide contrasena: vacia no pasa, larga tampoco");
comprobar("el tope del ERP son 8", MAX_CONTRASENA_AUTORIZADOR === 8);
comprobar("vacia no pasa", faltaContrasena("") !== "");
comprobar("solo espacios no pasa", faltaContrasena("   ") !== "");
comprobar("de 1 pasa", faltaContrasena("x") === "");
comprobar("de 8 pasa (el borde exacto)", faltaContrasena("12345678") === "");
comprobar("de 9 no pasa", faltaContrasena("123456789") !== "");
comprobar(
  "y el aviso dice el tope",
  faltaContrasena("123456789").includes(String(MAX_CONTRASENA_AUTORIZADOR)),
);
comprobar("vacia explica por que lleva firma", faltaContrasena("").includes("firma"));

console.log("\nForzar solo se manda si hay que forzar y hay contrasena");
comprobar(
  "esperando + contrasena: listo",
  prepararForzar("pendientes", ESPERANDO, SESION, "clave123").listo,
);
comprobar(
  "esperando sin contrasena: no sale",
  !prepararForzar("pendientes", ESPERANDO, SESION, "").listo,
);
comprobar(
  "ya autorizado: no hay nada que forzar",
  !prepararForzar("pendientes", DIJO_QUE_SI, SESION, "clave123").listo,
);
comprobar(
  "rechazado: no se fuerza",
  !prepararForzar("pendientes", RECHAZADO, SESION, "clave123").listo,
);
comprobar(
  "fisico: no se fuerza lo que nunca se mando",
  !prepararForzar("pendientes", FISICO, SESION, "clave123").listo,
);
comprobar(
  "desde la pestana de autorizados: no sale",
  !prepararForzar("autorizados", ESPERANDO, SESION, "clave123").listo,
);
comprobar("sin logotipo: no sale", !prepararForzar("pendientes", null, SESION, "clave123").listo);

const envio = prepararForzar("pendientes", ESPERANDO, SESION, "clave123");
comprobar("el envio lleva el logotipo", envio.listo && envio.logotipo === "LOGO-4471");
comprobar(
  "la contrasena NO viaja en el objeto",
  !JSON.stringify(envio).includes("clave123"),
  JSON.stringify(envio),
);

console.log("\nLa contrasena la valida el servidor, no nosotros");
comprobar(
  `respuesta "${RESPUESTA_CONTRASENA_INCORRECTA}": no autoriza`,
  !leerRespuestaForzar(RESPUESTA_CONTRASENA_INCORRECTA).autorizado,
);
comprobar(
  "y lo dice con esas palabras",
  leerRespuestaForzar("X").aviso.includes("Contraseña incorrecta"),
);
comprobar("minuscula tambien es la X del servidor", !leerRespuestaForzar("x").autorizado);
comprobar("con espacios tambien", !leerRespuestaForzar(" X ").autorizado);
comprobar(
  "otro mensaje del servidor si autoriza",
  leerRespuestaForzar("Logotipo autorizado").autorizado,
);
comprobar(
  "y se muestra tal cual lo mando el servidor",
  leerRespuestaForzar("Logotipo autorizado").aviso === "Logotipo autorizado",
);

console.log("\nBRECHA DECLARADA: sin servicio que valide, no se autoriza nada");
comprobar("sin respuesta (null): no autorizado", !leerRespuestaForzar(null).autorizado);
comprobar("respuesta vacia: no autorizado", !leerRespuestaForzar("").autorizado);
comprobar("solo espacios: no autorizado", !leerRespuestaForzar("   ").autorizado);
comprobar(
  "y se dice en voz alta que falta quien valide",
  leerRespuestaForzar(null).aviso.includes("valide la contraseña"),
);
comprobar(
  "el logotipo queda pendiente, no autorizado",
  leerRespuestaForzar(null).aviso.includes("sigue pendiente"),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
