import {
  acentuar,
  acentuarLaAnterior,
  aceptaDecimal,
  borrar,
  debeAparecer,
  distribucionDelCampo,
  escribir,
  escribirEnNumero,
  leerModo,
  mayusculasTrasEscribir,
  siguienteMayusculas,
  tipoSeEscribe,
  traeTecladoNativo,
  valorParaNumero,
} from "@/components/teclado/teclado-logica";

/* EL TECLADO EN PANTALLA (Diego, 2026-12-16): cuándo aparece, qué distribución
 * le toca al campo y qué texto queda al escribir o borrar con selección. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* Cuándo aparece */
comprobar("auto + dedo en equipo sin teclado: aparece", debeAparecer("auto", "touch", false));
comprobar("auto + pluma: aparece", debeAparecer("auto", "pen", false));
comprobar("auto + mouse: no aparece", !debeAparecer("auto", "mouse", false));
comprobar("auto + teclado físico: no aparece", !debeAparecer("auto", "teclado", false));
comprobar("touch (interruptor del pie) + mouse: aparece", debeAparecer("touch", "mouse", false));
comprobar("nunca (PC) + dedo: no aparece", !debeAparecer("nunca", "touch", false));
comprobar("leerModo acepta «touch»", leerModo("touch") === "touch");
comprobar("auto sin haber tocado nada: no aparece", !debeAparecer("auto", null, false));
comprobar("auto + dedo en iPad/Android: no aparece", !debeAparecer("auto", "touch", true));
comprobar("siempre: aparece hasta con mouse", debeAparecer("siempre", "mouse", false));
comprobar("siempre: aparece también en iPad", debeAparecer("siempre", "touch", true));
comprobar("nunca: no aparece ni con dedo", !debeAparecer("nunca", "touch", false));
comprobar(
  "el interruptor desconocido o vacío es auto",
  leerModo(null) === "auto" && leerModo("x") === "auto" && leerModo("siempre") === "siempre",
);

const IPAD = "Mozilla/5.0 (iPad; CPU OS 13_3 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const IPADOS = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131 Safari";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari";
comprobar("iPad trae su teclado", traeTecladoNativo(IPAD, "iPad", 5));
comprobar("iPadOS anunciado como Mac trae su teclado", traeTecladoNativo(IPADOS, "MacIntel", 5));
comprobar("Mac de escritorio (sin toque) no", !traeTecladoNativo(IPADOS, "MacIntel", 0));
comprobar("Android trae su teclado", traeTecladoNativo(ANDROID, "Linux armv81", 5));
comprobar("monitor touch con Windows no trae", !traeTecladoNativo(WINDOWS, "Win32", 10));

/* Qué campos y qué distribución */
comprobar(
  "se escriben: texto, búsqueda, número, tel, correo, contraseña y sin type",
  ["text", "search", "number", "tel", "email", "password", "", null].every((t) => tipoSeEscribe(t)),
);
comprobar(
  "no se escriben: casilla, archivo, fecha, rango, botón",
  ["checkbox", "file", "date", "range", "button", "radio"].every((t) => !tipoSeEscribe(t)),
);
comprobar("type=number → numérico", distribucionDelCampo("number", null) === "numerico");
comprobar("type=tel → numérico", distribucionDelCampo("tel", null) === "numerico");
comprobar("inputMode numeric → numérico", distribucionDelCampo("text", "numeric") === "numerico");
comprobar("inputMode decimal → numérico", distribucionDelCampo(null, "decimal") === "numerico");
comprobar("texto y búsqueda → completo", distribucionDelCampo("search", null) === "texto");
comprobar("correo → completo", distribucionDelCampo("email", "email") === "texto");
comprobar(
  "punto decimal sólo en number o inputMode decimal",
  aceptaDecimal("number", null) && aceptaDecimal("text", "decimal") && !aceptaDecimal("tel", null),
);

/* Escribir */
const a = escribir({ valor: "POLO", inicio: 4, fin: 4 }, "S");
comprobar("escribe al final", igual(a, { valor: "POLOS", inicio: 5, fin: 5 }), JSON.stringify(a));
const b = escribir({ valor: "POLO", inicio: 2, fin: 2 }, "x");
comprobar("escribe a media palabra", igual(b, { valor: "POxLO", inicio: 3, fin: 3 }));
const c = escribir({ valor: "PLAYERA AZUL", inicio: 8, fin: 12 }, "R");
comprobar("sustituye lo seleccionado", igual(c, { valor: "PLAYERA R", inicio: 9, fin: 9 }));
const d = escribir({ valor: "83312345", inicio: 8, fin: 8 }, "678", 10);
comprobar("maxLength: sólo entra lo que cabe", d.valor === "8331234567", d.valor);
const e = escribir({ valor: "8331234567", inicio: 10, fin: 10 }, "9", 10);
comprobar("maxLength lleno: no entra nada", igual(e, { valor: "8331234567", inicio: 10, fin: 10 }));
const f = escribir({ valor: "8331234567", inicio: 0, fin: 3 }, "81", 10);
comprobar("maxLength con selección: cabe lo que se sustituye", f.valor === "811234567", f.valor);
const g = escribir({ valor: "abc", inicio: 9, fin: -4 }, "x");
comprobar("selección fuera de rango se acota", g.valor === "x", JSON.stringify(g));

/* Borrar */
const h = borrar({ valor: "POLO", inicio: 4, fin: 4 });
comprobar("borra el anterior al cursor", igual(h, { valor: "POL", inicio: 3, fin: 3 }));
const i = borrar({ valor: "POLO", inicio: 2, fin: 2 });
comprobar("borra a media palabra", igual(i, { valor: "PLO", inicio: 1, fin: 1 }));
const j = borrar({ valor: "POLO", inicio: 1, fin: 3 });
comprobar("borra lo seleccionado", igual(j, { valor: "PO", inicio: 1, fin: 1 }));
const k = borrar({ valor: "POLO", inicio: 0, fin: 0 });
comprobar("al inicio no borra nada", igual(k, { valor: "POLO", inicio: 0, fin: 0 }));
const l = borrar({ valor: "ok😀", inicio: 4, fin: 4 });
comprobar("un carácter de dos unidades se va entero", l.valor === "ok", JSON.stringify(l));

/* Acentos y mayúsculas */
comprobar(
  "acentúa vocales, en minúscula y mayúscula",
  acentuar("a") === "á" && acentuar("U") === "Ú",
);
comprobar("lo que no es vocal queda igual", acentuar("n") === "n" && acentuar("1") === "1");
const m = acentuarLaAnterior({ valor: "cami", inicio: 4, fin: 4 }, "i");
comprobar("mantener la vocal: se cambia por la acentuada", m?.valor === "camí", JSON.stringify(m));
const n = acentuarLaAnterior({ valor: "CAMI", inicio: 4, fin: 4 }, "i");
comprobar("…también si el campo la pasó a mayúscula", n?.valor === "CAMÍ", JSON.stringify(n));
comprobar(
  "si el campo rechazó la vocal, no se lleva otro carácter",
  acentuarLaAnterior({ valor: "833", inicio: 3, fin: 3 }, "a") === null,
);
comprobar(
  "mayúsculas: apagadas → una vez → fijas → apagadas",
  siguienteMayusculas("no") === "una" &&
    siguienteMayusculas("una") === "fija" &&
    siguienteMayusculas("fija") === "no",
);
comprobar(
  "«una vez» se apaga al escribir; «fija» se queda",
  mayusculasTrasEscribir("una") === "no" && mayusculasTrasEscribir("fija") === "fija",
);

/* Campo type=number */
comprobar("número: dígitos se agregan", escribirEnNumero("12", "5") === "125");
comprobar("número: un solo punto", escribirEnNumero("1.5", ".") === "1.5");
comprobar("número: punto al inicio lleva su cero", escribirEnNumero("", ".") === "0.");
comprobar("número: una letra no entra", escribirEnNumero("12", "a") === "12");
comprobar(
  "número a medias («1.») no se le asienta al campo",
  valorParaNumero("1.") === null && valorParaNumero("1.5") === "1.5" && valorParaNumero("") === "",
);

console.log(fallas ? `\n${fallas} falla(s)` : "\ntodo bien");
process.exit(fallas ? 1 : 0);
