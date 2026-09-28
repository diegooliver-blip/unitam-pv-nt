import { CLIENTES } from "@/server/clientes/indice.server";
import {
  claveExiste,
  claveValida,
  motivoClave,
  revisarClave,
  sugerirClave,
} from "@/lib/clave-cliente";

/* La clave del cliente, contra los 4 329 clientes REALES del indice.
 * Reglas leidas de UscClientesEdit del ERP el 2026-09-11. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const CLAVES = CLIENTES.map((c) => c[1]).filter(Boolean);
console.log(`\nIndice real: ${CLIENTES.length} clientes, ${CLAVES.length} con clave`);

console.log("\nFormato · el ERP acepta letras, numeros, guion y guion bajo, max 15");
comprobar("una clave normal pasa", claveValida("ABASTECEDORA-1"));
comprobar("con guion bajo pasa", claveValida("A_MARINE"));
comprobar("de 15 pasa", claveValida("123456789012345"));
comprobar("de 16 no pasa", !claveValida("1234567890123456"));
comprobar("con espacio no pasa", !claveValida("AARON MARIN"));
comprobar("con acento no pasa", !claveValida("MUÑIZ"));
comprobar("vacia no pasa", !claveValida(""));

console.log("\nDuplicados · contra el indice real");
const unaReal = CLAVES[0]!;
/* Una clave real que ADEMAS cumple el formato nuevo. Hace falta distinguirlas:
 * varias de las viejas traen espacios ("AARON MARIN", "1-QQ 2"), o sea que
 * entraron antes de que existiera la regla de formato. */
const realYValida = CLAVES.find((c) => claveValida(c))!;
comprobar(`la clave real ${unaReal} se detecta como repetida`, claveExiste(unaReal, CLAVES));
comprobar("y sin importar mayusculas", claveExiste(unaReal.toLowerCase(), CLAVES));
comprobar("una inventada no choca", !claveExiste("ZZQXW-9911", CLAVES));

console.log("\nSugerencia · nunca choca con las 4 329 reales");
for (const n of [
  "MANTENIMIENTO Y MONTAJES INDUSTRIALES",
  "AARON MARIN",
  "ABASTECEDORA ULTRA",
  "DIEGO",
]) {
  const s = sugerirClave(n, CLAVES);
  comprobar(
    `"${n}" -> ${s}`,
    s.length > 0 && claveValida(s) && !claveExiste(s, CLAVES),
    `${s.length} caracteres`,
  );
}
comprobar("un nombre vacio no sugiere nada", sugerirClave("", CLAVES) === "");

console.log("\nEl estado que ve la vendedora");
comprobar("vacia", revisarClave("", CLAVES) === "vacia");
comprobar("mal formato", revisarClave("AARON MARIN", CLAVES) === "formato");
comprobar(
  `repetida (${realYValida})`,
  revisarClave(realYValida, CLAVES) === "repetida",
  revisarClave(realYValida, CLAVES),
);
comprobar(
  "una clave vieja con espacio falla por formato antes que por duplicada",
  revisarClave("AARON MARIN", CLAVES) === "formato",
);
comprobar("buena", revisarClave("ZZQXW-9911", CLAVES) === "ok");
comprobar(
  "y el motivo nombra la clave que choca",
  motivoClave("repetida", realYValida).includes(realYValida.toUpperCase()),
);

console.log(fallas === 0 ? "\nClave de cliente: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
