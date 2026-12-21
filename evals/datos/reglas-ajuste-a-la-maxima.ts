/* Ajuste solo a la medida máxima de la posición (Diego, 2026-10-23).
 * Regla: src/lib/ajuste-a-la-maxima.ts. */
import { ajustarALaMaxima } from "../../src/lib/ajuste-a-la-maxima";
import { excedeLaMedida, type MedidaDeTalla } from "../../src/lib/erp/medida-de-la-posicion";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

const rect = (ancho: number, alto: number): MedidaDeTalla => ({
  cDiametro: "N",
  vDiametro: "",
  ancho,
  alto,
  diametro: null,
});
const circ = (d: number): MedidaDeTalla => ({
  cDiametro: "S",
  vDiametro: "",
  ancho: null,
  alto: null,
  diametro: d,
});

comprobar(
  "ya cabe: no ajusta",
  ajustarALaMaxima({ anchoCm: 8, altoCm: 4 }, [rect(10, 10)]) === null,
);
comprobar(
  "sin medida del ERP: no ajusta",
  ajustarALaMaxima({ anchoCm: 30, altoCm: 9 }, [null]) === null,
);

const a = ajustarALaMaxima({ anchoCm: 20, altoCm: 10 }, [rect(10, 10)])!;
comprobar("rebasa: ajusta", a !== null);
comprobar("ancho al máximo (10)", a.anchoCm === 10);
comprobar("conserva proporción (alto 5)", a.altoCm === 5);
comprobar("aviso en una línea", a.aviso === "Ajustado a 10.0 × 5.0 cm, la máxima de esta posición." /* C45: ancho primero (antes salía alto × ancho) */);

const b = ajustarALaMaxima({ anchoCm: 20, altoCm: 10 }, [rect(15, 12), rect(9, 9), null])!;
comprobar("la talla más chica manda", b.anchoCm <= 9 && b.anchoCm >= 8.9);
comprobar("ya no excede en ninguna", ![rect(15, 12), rect(9, 9)].some((m) => excedeLaMedida(b, m)));

const c = ajustarALaMaxima({ anchoCm: 12, altoCm: 6 }, [circ(8)])!;
comprobar("diámetro: lado mayor al diámetro", c.anchoCm <= 8 && c.anchoCm >= 7.9);

if (fallas) {
  console.log(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
