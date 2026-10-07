import {
  bordabilidadDelTrazo,
  HILOS_BLOQUEAN,
  TRAZO_ROJO_MM,
  ESTADO_DE_LOS_UMBRALES,
  type ResultadoDeBordabilidad,
} from "@/lib/vector/bordabilidad";
import { compilarVector } from "@/lib/vector/compilar";
import { MAX_HILOS } from "@/lib/limites-logo";
import {
  agruparTonos,
  distanciaPerceptual,
  deltaE2000,
  DELTA_E_MISMO_HILO,
} from "@/lib/hilos-mapa";

/* Chequeo de bordabilidad (I3) · sintéticos de medida conocida.
 * Coordenadas de entrada: 1 px = 0.1 mm (10 px/mm). */

let fallas = 0;
const ok = (cond: boolean, que: string, extra = "") => {
  console.log(`${cond ? "OK  " : "FALLA"} ${que}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fallas++;
};

type P = { x: number; y: number };
const rect = (x0: number, y0: number, x1: number, y1: number, hueco = false) => ({
  puntos: [
    { x: x0 * 10, y: y0 * 10 },
    { x: x1 * 10, y: y0 * 10 },
    { x: x1 * 10, y: y1 * 10 },
    { x: x0 * 10, y: y1 * 10 },
  ] as P[],
  hueco,
});
const capa = (contornos: ReturnType<typeof rect>[], rgb = { r: 20, g: 20, b: 120 }) => ({
  rgb,
  hex: `#${[rgb.r, rgb.g, rgb.b].map((v) => v.toString(16).padStart(2, "0")).join("")}`,
  contornos,
  pixeles: 1000,
});
type Capa = ReturnType<typeof capa>;

function revisar(
  capas: Capa[],
  opc: { tope?: [number, number]; anchoMm?: number; hilo?: 40 | 60 } = {},
) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const c of capas)
    for (const k of c.contornos)
      for (const p of k.puntos) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
  const cajaPx = { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 };
  const [ta, tb] = opc.tope ?? [100, 100];
  return bordabilidadDelTrazo(
    { capas },
    {
      escalaMmPorPx: 0.1,
      cajaPx,
      anchoMm: cajaPx.ancho * 0.1,
      lienzo: { posicion: "prueba", maxAnchoMm: ta, maxAltoMm: tb, validado: true },
    },
    { ...(opc.anchoMm ? { anchoMm: opc.anchoMm } : {}), ...(opc.hilo ? { hilo: opc.hilo } : {}) },
  );
}
const regla = (r: ResultadoDeBordabilidad, id: string) => r.reglas.find((x) => x.regla === id)!;

/* 1. Línea de 0.5 mm pegada a un bloque de 10 mm → B1 rojo, ancho ≈ 0.5. */
const lineaYBloque = [capa([rect(0, 0, 10, 10), rect(10, 4.75, 20, 5.25)])];
const r1 = revisar(lineaYBloque, { tope: [60, 60] });
const b1 = regla(r1, "B1-trazo");
ok(b1.semaforo === "rojo", "línea de 0.5 mm pegada a bloque grueso → B1 rojo", b1.frase);
ok(Math.abs((b1.medida ?? 0) - 0.5) <= 0.1, "ancho local medido ≈ 0.5 mm (±0.1)", `${b1.medida}`);
ok(!r1.bloquea, "B1 rojo NO bloquea");

/* 2. El mismo bloque solo: las esquinas no son «línea fina». */
const r2 = revisar([capa([rect(0, 0, 10, 10)])]);
ok(regla(r2, "B1-trazo").semaforo === "verde", "bloque de 10 mm: sus esquinas no disparan B1");
ok(regla(r2, "B4-letra").semaforo === "verde", "bloque solo: no se detecta texto");

/* 3. Barras de 1.2 mm → ámbar (zona gris 1.0–1.5). */
const r3 = revisar([capa([rect(0, 0, 10, 10), rect(10, 4.4, 20, 5.6)])]);
ok(
  regla(r3, "B1-trazo").semaforo === "ambar",
  "línea de 1.2 mm → B1 ámbar",
  `${regla(r3, "B1-trazo").medida}`,
);

/* 4. Tamaño mínimo: la línea de 0.5 mm pide factor 2 (1.0 / 0.5) para salir
 *    de rojo y 3 (1.5 / 0.5) para verde; al re-medir a esa medida, cero rojos. */
const t = r1.tamanoMinimo;
ok(Math.abs(t.factorSinRojo - 2) <= 0.25, "factor sin rojo ≈ 2", `${t.factorSinRojo}`);
ok(Math.abs(t.factorTodoVerde - 3) <= 0.35, "factor todo verde ≈ 3", `${t.factorTodoVerde}`);
ok(
  Math.abs(t.anchoSinRojoMm - Math.ceil(20 * t.factorSinRojo)) <= 1,
  "ancho sin rojo = ancho actual × factor",
  `${t.anchoSinRojoMm} mm`,
);
const reMedido = revisar(lineaYBloque, { tope: [60, 60], anchoMm: t.anchoSinRojoMm });
ok(
  regla(reMedido, "B1-trazo").semaforo !== "rojo",
  "re-medido al tamaño mínimo: B1 ya no es rojo",
  `${regla(reMedido, "B1-trazo").medida} mm ≥ ${TRAZO_ROJO_MM}`,
);
const reVerde = revisar(lineaYBloque, { tope: [100, 100], anchoMm: t.anchoTodoVerdeMm });
ok(
  regla(reVerde, "B1-trazo").semaforo === "verde",
  "re-medido al tamaño verde: B1 verde",
  `${regla(reVerde, "B1-trazo").medida}`,
);
ok(t.cabeSinRojo === true && t.cabeTodoVerde === true, "a 4 y 6 cm cabe en un tope de 6 × 6 cm");
ok(
  /Agrándalo a 6\.\d cm/.test(b1.sugerencia ?? ""),
  "sugerencia «Agrándalo a X cm»",
  b1.sugerencia ?? "",
);
const chico = revisar(lineaYBloque, { tope: [30, 30] });
ok(
  chico.tamanoMinimo.cabeSinRojo === false,
  "con tope de 3 cm no cabe y lo dice",
  regla(chico, "B1-trazo").sugerencia ?? "",
);

/* 5. Texto de 4 mm (5 «letras») → B4 ámbar con hilo 40; verde con hilo 60. */
const letras = [capa([0, 1, 2, 3, 4].map((i) => rect(i * 3.5, 0, i * 3.5 + 2.5, 4)))];
const r5 = revisar(letras);
const b4 = regla(r5, "B4-letra");
ok(b4.semaforo === "ambar", "texto de 4 mm con hilo 40 → B4 ámbar", b4.frase);
ok(Math.abs((b4.medida ?? 0) - 4) <= 0.15, "altura de renglón ≈ 4 mm", `${b4.medida}`);
ok(
  regla(revisar(letras, { hilo: 60 }), "B4-letra").semaforo === "verde",
  "el mismo texto con hilo 60 → verde",
);
const r5b = revisar([capa([0, 1, 2, 3].map((i) => rect(i * 2.5, 0, i * 2.5 + 1.6, 3)))]);
ok(
  regla(r5b, "B4-letra").semaforo === "rojo",
  "texto de 3 mm con hilo 40 → rojo",
  `${regla(r5b, "B4-letra").medida}`,
);
ok(
  Math.abs(r5.tamanoMinimo.factorTodoVerde - 7 / 4) <= 0.06,
  "texto 4 mm: factor verde = 7/4",
  `${r5.tamanoMinimo.factorTodoVerde}`,
);

/* 6. Ojos: anillo con hueco de 0.6 mm → B2 rojo; con hueco de 2 mm → verde. */
const ojoChico = revisar([capa([rect(0, 0, 6, 6), rect(2.7, 2.7, 3.3, 3.3, true)])]);
ok(
  regla(ojoChico, "B2-hueco").semaforo === "rojo",
  "ojo de 0.6 mm → B2 rojo",
  `${ojoChico.medidas.ojoMinimoMm}`,
);
const ojoGrande = revisar([capa([rect(0, 0, 6, 6), rect(2, 2, 4, 4, true)])]);
ok(regla(ojoGrande, "B2-hueco").semaforo === "verde", "ojo de 2 mm → B2 verde");
const pegadas = revisar([capa([rect(0, 0, 5, 5), rect(5.3, 0, 10, 5)])]);
ok(
  regla(pegadas, "B2-hueco").semaforo === "rojo",
  "dos bloques a 0.3 mm → B2 rojo (se leen como uno)",
  `${pegadas.medidas.separacionMinimaMm}`,
);

/* 7. Hilos: 13 bloquea (regla del ERP), 9 avisa, 3 verde. */
const nColores = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    capa([rect(i * 4, 0, i * 4 + 3, 3)], {
      r: (i * 19) % 256,
      g: (i * 53) % 256,
      b: (i * 97) % 256,
    }),
  );
const r13 = revisar(nColores(13));
ok(
  HILOS_BLOQUEAN === MAX_HILOS && MAX_HILOS === 12,
  "el tope que bloquea es MAX_HILOS del ERP (12)",
);
ok(
  r13.bloquea && regla(r13, "B5-hilos").semaforo === "rojo",
  "13 hilos → bloquea",
  regla(r13, "B5-hilos").frase,
);
const r9 = revisar(nColores(9));
ok(
  !r9.bloquea && regla(r9, "B5-hilos").semaforo === "ambar" && !!regla(r9, "B5-hilos").sugerencia,
  "9 hilos → ámbar con sugerencia de juntar, no bloquea",
  regla(r9, "B5-hilos").sugerencia ?? "",
);
ok(regla(revisar(nColores(3)), "B5-hilos").semaforo === "verde", "3 hilos → verde");

/* 8. Resolución: 10 px/mm de entrada → ámbar (bajo 11.8 de 300 dpi). */
ok(
  regla(r1, "B7-resolucion").semaforo === "ambar",
  "10 px/mm → B7 ámbar",
  regla(r1, "B7-resolucion").frase,
);
ok(
  r1.estadoDeUmbrales === ESTADO_DE_LOS_UMBRALES,
  "el resultado declara umbrales externos por confirmar",
);

/* 9. Integración: compilarVector trae la bordabilidad como dato. Logo plano
 *    de 400 px con un subrayado de 2 px → rojo a 8 cm (2 px ≈ 0.4 mm). */
{
  const w = 400,
    h = 200;
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const pinta = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4;
        data[i] = 200;
        data[i + 1] = 20;
        data[i + 2] = 30;
      }
  };
  pinta(20, 20, 380, 140);
  pinta(20, 160, 380, 162);
  const t0 = Date.now();
  const c = compilarVector({ data, width: w, height: h }, { posicion: null, quitarFondo: true });
  const ms = Date.now() - t0;
  const b = c.bordabilidad;
  ok(!!b, "compilarVector entrega `bordabilidad`", c.motivoSinBordabilidad ?? "");
  if (b) {
    console.log(
      `     medida ${b.medidas.anchoMm}×${b.medidas.altoMm} mm, ${b.ms} ms de chequeo, ${ms} ms total; ${b.reglas.map((r) => `${r.regla}:${r.semaforo}`).join(" ")}`,
    );
    ok(
      regla(b, "B1-trazo").semaforo === "rojo",
      "subrayado de 2 px a 8 cm → B1 rojo",
      `${regla(b, "B1-trazo").medida} mm`,
    );
    ok(b.ms < 1500, "el chequeo cuesta < 1.5 s", `${b.ms} ms`);
  }
}

/* 10. Pendiente de hilos-mapa (I3·4): el agrupado de tonos va en CIE76 y la
 *     elección en ΔE00. Este par mide < 10 en CIE76 y ≈ 4 en ΔE00: se funde. */
{
  const a = { r: 200, g: 30, b: 40 };
  const b = { r: 214, g: 36, b: 52 };
  const c76 = distanciaPerceptual(a, b);
  const d00 = deltaE2000(a, b);
  const g = agruparTonos([
    { color: a, poblacion: 10 },
    { color: b, poblacion: 5 },
  ] as never);
  ok(
    c76 <= DELTA_E_MISMO_HILO && g.length === 1,
    "agruparTonos usa CIE76 (DELTA_E_MISMO_HILO = 10)",
    `CIE76 ${c76.toFixed(1)} · ΔE00 ${d00.toFixed(1)}`,
  );
}

console.log(fallas === 0 ? "\nbordabilidad: todo en verde" : `\nbordabilidad: ${fallas} falla(s)`);
process.exit(fallas === 0 ? 0 : 1);
