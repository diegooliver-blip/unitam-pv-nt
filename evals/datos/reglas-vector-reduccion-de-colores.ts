import {
  elegirK,
  DELTA_E00_MISMO_COLOR_DEL_VECTOR,
  PESO_MINIMO_DEL_NUCLEO,
} from "@/lib/vector/trazar";
import { deltaE2000, DELTA_E_OTRO_COLOR } from "@/lib/hilos-mapa";
import type { Rgb } from "@/lib/logo-compilador";

/* I6 · Reducción de colores del vector (lógica v19).
 *
 * Tras las reglas RGB de `elegirK`, los colores que el ojo no separa (ΔE00 ≤
 * DELTA_E00_MISMO_COLOR_DEL_VECTOR, enlace completo) son UN color, con el
 * color del de más núcleo; y un color sin cuerpo (núcleo < PESO_MINIMO_DEL_NUCLEO
 * del total, casi todo orilla) se va. Lo que el ojo sí separa —azul marino
 * sobre negro, rojo junto a naranja— se queda: fundirlo borraría una forma.
 *
 *   npx tsx evals/datos/reglas-vector-reduccion-de-colores.ts */

let fallas = 0;
const ok = (cond: boolean, que: string) => {
  console.log(`${cond ? "  ok  " : "  MAL "} ${que}`);
  if (!cond) fallas += 1;
};

/** Lienzo de franjas verticales de colores planos, sin máscara. */
function franjas(colores: readonly Rgb[], anchoFranja = 40, alto = 60) {
  const ancho = colores.length * anchoFranja;
  const d = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y += 1)
    for (let x = 0; x < ancho; x += 1) {
      const c = colores[Math.floor(x / anchoFranja)]!;
      const i = (y * ancho + x) * 4;
      d[i] = c.r;
      d[i + 1] = c.g;
      d[i + 2] = c.b;
      d[i + 3] = 255;
    }
  return { d, ancho, alto };
}

const ROJO: Rgb = { r: 200, g: 30, b: 30 };
/* Lejos en RGB (45.8) y en CIE76 (15.8 > 10, `agruparTonos` no lo junta), y a
 * ΔE00 7.9 del rojo: la misma tinta con otra luz. Justo el desacuerdo
 * CIE76/ΔE00 de la nota de I3. */
const ROJO_CON_OTRA_LUZ: Rgb = { r: 240, g: 10, b: 40 };
const MARINO: Rgb = { r: 24, g: 36, b: 63 };
const NEGRO: Rgb = { r: 5, g: 5, b: 5 };
const NARANJA: Rgb = { r: 235, g: 120, b: 20 };
const BLANCO: Rgb = { r: 245, g: 245, b: 245 };

console.log("Constantes");
ok(
  DELTA_E00_MISMO_COLOR_DEL_VECTOR === DELTA_E_OTRO_COLOR,
  "el umbral del vector es «otro color» del mapa de hilos (ΔE00 10)",
);
ok(
  DELTA_E00_MISMO_COLOR_DEL_VECTOR < 20,
  "no se usa el 20 de los hilos: en el vector fundir borra fronteras",
);
ok(
  PESO_MINIMO_DEL_NUCLEO > 0 && PESO_MINIMO_DEL_NUCLEO <= 0.02,
  "el peso mínimo de núcleo es chico (≤ 2 %)",
);

console.log("Dos tonos del mismo color, un color");
{
  const dE = deltaE2000(ROJO, ROJO_CON_OTRA_LUZ);
  ok(
    dE < DELTA_E00_MISMO_COLOR_DEL_VECTOR,
    `rojo y rojo con otra luz a ΔE00 ${dE.toFixed(1)} (< 10)`,
  );
  const { d, ancho, alto } = franjas([ROJO, ROJO_CON_OTRA_LUZ, MARINO, ROJO]);
  const sin = elegirK(d, ancho, alto, { reduccion: { deltaE00: 0, pesoMinimo: 0 } });
  const con = elegirK(d, ancho, alto);
  ok(sin.k === 3, `sin la reducción perceptual salen 3 colores (salió ${sin.k})`);
  ok(con.k === 2, `con ella salen 2: rojo y marino (salió ${con.k})`);
  ok(
    con.descartes.some((x) => x.motivo === "repetido"),
    "el tono fundido queda en los descartes como «repetido» (nada se quita en silencio)",
  );
  ok(
    con.paleta.some((c) => deltaE2000(c, ROJO) < 2),
    "el rojo que queda es el de más núcleo (dos franjas), no el de otra luz",
  );
}

console.log("Lo que el ojo separa no se funde");
{
  const pares: [string, Rgb, Rgb][] = [
    ["marino sobre negro", MARINO, NEGRO],
    ["rojo junto a naranja", ROJO, NARANJA],
    ["blanco junto a marino", BLANCO, MARINO],
  ];
  for (const [que, a, b] of pares) {
    const { d, ancho, alto } = franjas([a, b, a]);
    const e = elegirK(d, ancho, alto);
    ok(e.k === 2, `${que} (ΔE00 ${deltaE2000(a, b).toFixed(1)}): 2 colores (salió ${e.k})`);
  }
}

console.log("Determinista");
{
  const { d, ancho, alto } = franjas([ROJO, ROJO_CON_OTRA_LUZ, MARINO, NARANJA]);
  const a = elegirK(d, ancho, alto);
  const b = elegirK(d, ancho, alto);
  ok(JSON.stringify(a) === JSON.stringify(b), "misma entrada, misma elección");
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
