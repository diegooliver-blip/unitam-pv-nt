import {
  opcionesTamanoDe,
  tamanosDe,
  tamanosNoOfrecidos,
  TAMANOS_REALES,
  TIPOS_LOGO,
  varianteExiste,
} from "@/lib/variantes-logo";

/* R3 · Variante de logotipo = técnica × tamaño.
 *
 * Contra la Lista de Precios OFICIAL, no contra fixtures: si el Excel cambia,
 * estas pruebas cambian con él, que es justo lo que se quiere.
 *
 *   npm run datos:probar:variantes
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nR3 · la matriz real de técnica × tamaño");
comprobar("hay 7 técnicas reales", TIPOS_LOGO.length === 7, TIPOS_LOGO.join(", "));
comprobar("hay 4 tamaños reales", TAMANOS_REALES.length === 4, TAMANOS_REALES.join(", "));
comprobar(
  "y vienen ordenados de chico a extra grande",
  TAMANOS_REALES[0] === "Chico" && TAMANOS_REALES[3] === "Extra Grande",
);

console.log("\nLa matriz es asimétrica, y por eso no se puede escribir a mano");
comprobar("la Gorra NO existe en Grande", !varianteExiste("Gorra", "Grande"));
comprobar(
  "la Gorra sí existe en Chico y Mediano",
  tamanosDe("Gorra").length === 2,
  tamanosDe("Gorra").join(", "),
);
comprobar("el Impreso SÍ tiene Extra Grande", varianteExiste("Impreso", "Extra Grande"));
comprobar("el Vinil también", varianteExiste("Vinil", "Extra Grande"));
comprobar(
  "el Bordado tiene tres tamaños",
  tamanosDe("Bordado").length === 3,
  tamanosDe("Bordado").join(", "),
);
comprobar("una técnica que no existe no ofrece nada", tamanosDe("Sublimado").length === 0);

console.log("\nLo que la pantalla ofrece de verdad");
comprobar(
  "a una gorra ya NO se le ofrece Grande",
  !opcionesTamanoDe("Gorra").some((o) => o.etiqueta === "Grande"),
  opcionesTamanoDe("Gorra")
    .map((o) => o.etiqueta)
    .join(", "),
);
comprobar(
  "al bordado se le ofrecen sus tres",
  opcionesTamanoDe("Bordado").length === 3,
  opcionesTamanoDe("Bordado")
    .map((o) => o.etiqueta)
    .join(", "),
);

console.log("\nLo que el catálogo tiene y el flujo todavía no compone, se declara");
comprobar(
  "Extra Grande del impreso se declara en vez de desaparecer",
  tamanosNoOfrecidos("Impreso").includes("Extra Grande"),
);
comprobar("el bordado no tiene nada por declarar", tamanosNoOfrecidos("Bordado").length === 0);

console.log(fallas === 0 ? "\nVariantes: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
