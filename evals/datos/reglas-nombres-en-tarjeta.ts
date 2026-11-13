import { nombresParaTarjetas } from "@/lib/descripcion-breve";

/* La tarjeta del catálogo corta el nombre a 2 renglones: lo que distingue a
 * una prenda de sus vecinas de página (CAB, DAMA, ML, color) va primero. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nPolos de la misma familia en una página");
const polos = nombresParaTarjetas([
  "PLAYERA TIPO POLO UNITAM 50P/50A CAB NEGRO 0L",
  "PLAYERA TIPO POLO UNITAM 50P/50A DAMA AZUL MARINO 0L",
  "PLAYERA TIPO POLO UNITAM 50P/50A ML NEGRO 0L",
]);
comprobar("CAB va primero", polos[0]!.startsWith("CAB NEGRO 0L · PLAYERA"), polos[0]);
comprobar("DAMA va primero", polos[1]!.startsWith("DAMA AZUL MARINO 0L ·"), polos[1]);
comprobar("ML va primero", polos[2]!.startsWith("ML NEGRO 0L ·"), polos[2]);
comprobar(
  "no se pierde ninguna palabra",
  polos[0]!.split(/\s+|·/).filter(Boolean).sort().join(" ") ===
    "PLAYERA TIPO POLO UNITAM 50P/50A CAB NEGRO 0L".split(" ").sort().join(" "),
);

console.log("\nLo que no comparte arranque queda igual");
const mezcla = nombresParaTarjetas([
  "BLUSA ML BAMBÚ STRETCH",
  "PLAYERA TIPO POLO UNITAM 50P/50A CAB NEGRO 0L",
  "PLAYERA CUELLO V",
]);
comprobar("la blusa, tal cual", mezcla[0] === "BLUSA ML BAMBÚ STRETCH");
comprobar(
  "una sola palabra en común no basta",
  mezcla[1] === "PLAYERA TIPO POLO UNITAM 50P/50A CAB NEGRO 0L" && mezcla[2] === "PLAYERA CUELLO V",
);

console.log("\nCasos de borde");
comprobar("una sola tarjeta, tal cual", nombresParaTarjetas(["POLO CAB"])[0] === "POLO CAB");
comprobar(
  "nombres repetidos no se vacían",
  nombresParaTarjetas(["POLO TIPO A", "POLO TIPO A"])[0] === "POLO TIPO A",
);
comprobar(
  "si uno es el arranque del otro, el corto queda igual",
  nombresParaTarjetas(["CAMISA CASUAL ML", "CAMISA CASUAL ML GAB"])[0] === "CAMISA CASUAL ML",
);
comprobar("página vacía", nombresParaTarjetas([]).length === 0);

console.log(fallas === 0 ? "\nNombres en tarjeta: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
