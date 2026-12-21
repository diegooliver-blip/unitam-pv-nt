import { clasificarMedida } from "@/lib/clasificacion-de-medida";
import { derivarTamano } from "@/lib/logo-compilador";
import { claveLogotipo } from "@/lib/bordado";
import { revisarMedidaLibre } from "@/lib/medida-libre";

/* Cajas inteligentes de medida (Diego, 2026-10-13): el tamaño que dice la
 * pantalla es el de `derivarTamano` (ManualMedidasEditor.cs:1828-1899). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const c = (a: number, b: number, t: 1 | 3 | 4 | 6 | 8) => clasificarMedida(a, b, t);

comprobar("bordado 10×6 → Chico", c(10, 6, 1).nombre === "Chico");
comprobar("bordado 13×13 → Chico (13 entra)", c(13, 13, 1).nombre === "Chico");
comprobar("bordado 13.1×5 → Mediano", c(13.1, 5, 1).nombre === "Mediano");
comprobar("bordado 5×20 → Mediano (manda el lado mayor)", c(5, 20, 1).nombre === "Mediano");
comprobar("bordado 28×28 → Grande", c(28, 28, 1).nombre === "Grande");
comprobar("impreso 30×10 → Grande", c(30, 10, 3).nombre === "Grande");
comprobar("impreso 37×50 → Extra Grande", c(37, 50, 3).nombre === "Extra Grande");
comprobar(
  "impreso 40×60 → ninguno, con aviso",
  c(40, 60, 3).idTamano === null && !!c(40, 60, 3).aviso,
);
comprobar("vinil 25×20 → Grande", c(25, 20, 8).nombre === "Grande");
comprobar("vinil 50×2 → Extra Grande (tira de 1 pulgada)", c(50, 2, 8).nombre === "Extra Grande");
comprobar("parche: se elige, no se deriva", c(10, 10, 4).seElige && c(10, 10, 4).idTamano === null);
comprobar("pin: se elige", c(3, 3, 6).seElige);
comprobar("sin medida: aviso", clasificarMedida(null, 5, 1).aviso !== null);
comprobar("cero no clasifica", clasificarMedida(0, 5, 1).idTamano === null);

/* Mismo resultado que la función del alta en una rejilla de medidas. */
let distintas = 0;
for (const t of [1, 3, 8] as const)
  for (let a = 0.5; a <= 62; a += 1.5)
    for (let b = 0.5; b <= 62; b += 2.5)
      if (clasificarMedida(a, b, t).idTamano !== derivarTamano(a, b, t)) distintas++;
comprobar("idéntico a derivarTamano en toda la rejilla", distintas === 0, String(distintas));

/* 2026-12-21 · sucursal, comentario 9: cada corte con SU clave de catálogo.
 * Cortes: `CalculaTamanoLogotipo`, ManualMedidasEditor.cs:1828-1899 (lado
 * mayor ≤13 Chico · ≤20 Mediano · >20 Grande). La clave es la del renglón de
 * precio (`claveLogotipo`); las tres deben existir y ser distintas. */
const corte = (a: number, b: number) => {
  const t = revisarMedidaLibre(a, b, "Bordado", [], () => null).tamano;
  return { t, clave: t ? claveLogotipo("Bordado", t) : "" };
};
comprobar("13 × 5 → chico (el 13 entra)", corte(13, 5).t === "chico");
comprobar("13.1 × 5 → mediano", corte(13.1, 5).t === "mediano");
comprobar("5 × 20 → mediano (el 20 entra)", corte(5, 20).t === "mediano");
comprobar("20.1 × 5 → grande", corte(20.1, 5).t === "grande");
const claves = [corte(13, 5).clave, corte(20, 5).clave, corte(20.1, 5).clave];
comprobar(
  "cada corte tiene su clave de catálogo, las tres distintas",
  claves.every((k) => /^LG\d{3}[A-Z]$/.test(k)) && new Set(claves).size === 3,
  claves.join(" · "),
);
comprobar("Chico de bordado = LG001A", claves[0] === "LG001A", claves[0]);
comprobar(
  "sin renglón en el catálogo no hay clave (pantalla: «clave pendiente»)",
  claveLogotipo("Técnica que no existe", "chico") === "",
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
if (fallas) process.exit(1);
