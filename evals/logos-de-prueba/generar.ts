/* El conjunto de prueba del compilador de arte, y la evidencia de que corre.
 *
 * Genera un logotipo sintético —tres colores planos, un punto chico y
 * deliberado, una barra fina que NO se puede bordar, y treinta motas de polvo
 * de un píxel—, lo pasa por el compilador entero y escribe en esta carpeta:
 *
 *   01-recorte.png   la entrada, tal como la produce hoy el pipeline
 *   logo.svg         la salida, en milímetros y a la medida final
 *
 * El logotipo es sintético a propósito: un logotipo real de un cliente es un
 * dato de un tercero y no se guarda en el repo.
 *
 *   npx tsx evals/logos-de-prueba/generar.ts
 */

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { compilarVector } from "@/lib/vector/compilar";
import { contarNodos, esAplanado } from "@/lib/vector/post-proceso";

const AQUI = dirname(fileURLToPath(import.meta.url));

type Color = readonly [number, number, number];
const BLANCO: Color = [255, 255, 255];
const AZUL: Color = [20, 60, 140];
const ORO: Color = [235, 180, 40];
const ROJO: Color = [200, 30, 40];

const ANCHO = 480;
const ALTO = 360;
const data = new Uint8ClampedArray(ANCHO * ALTO * 4);

const pintar = (x: number, y: number, c: Color) => {
  if (x < 0 || y < 0 || x >= ANCHO || y >= ALTO) return;
  const i = (y * ANCHO + x) * 4;
  data[i] = c[0];
  data[i + 1] = c[1];
  data[i + 2] = c[2];
  data[i + 3] = 255;
};
const rect = (x0: number, y0: number, w: number, h: number, c: Color) => {
  for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) pintar(x, y, c);
};

for (let y = 0; y < ALTO; y += 1) for (let x = 0; x < ANCHO; x += 1) pintar(x, y, BLANCO);

/* El escudo. */
for (let y = 0; y < ALTO; y += 1) {
  for (let x = 0; x < ANCHO; x += 1) {
    const r = Math.hypot(x - 240, y - 150);
    if (r < 120) pintar(x, y, AZUL);
    if (r < 96) pintar(x, y, ORO);
    if (r < 60) pintar(x, y, AZUL);
  }
}
/* La banda roja. */
rect(90, 300, 300, 34, ROJO);
/* El punto de la «i»: chico y a propósito. Tiene que sobrevivir la limpieza. */
rect(404, 300, 18, 18, ROJO);
/* Una barra de dos píxeles: NO se borra, se advierte con su medida real. */
rect(90, 282, 300, 2, ROJO);
/* Treinta motas de polvo de un píxel: eso sí es ruido, y se quita con acta. */
for (let k = 0; k < 30; k += 1) pintar(8 + k * 4, 10, ROJO);

const compilado = compilarVector(
  { data, width: ANCHO, height: ALTO },
  {
    posicion: null,
    quitarFondo: true,
  },
);

const res = compilado.resultado;
if (!res) throw new Error(compilado.motivo);

writeFileSync(join(AQUI, "logo.svg"), res.svg, "utf8");
await sharp(Buffer.from(data.buffer), { raw: { width: ANCHO, height: ALTO, channels: 4 } })
  .png()
  .toFile(join(AQUI, "01-recorte.png"));

const motas = res.retiradas.filter((p) => p.motivo === "mota").length;
const fragmentos = res.retiradas.filter((p) => p.motivo === "fragmento").length;

console.log(`
Entrada     ${ANCHO} × ${ALTO} px · 01-recorte.png
Salida      logo.svg · ${res.svg.length} bytes
Medida      ${res.anchoMm.toFixed(2)} × ${res.altoMm.toFixed(2)} mm  (lienzo ${compilado.encaje?.lienzo.maxAnchoMm} × ${compilado.encaje?.lienzo.maxAltoMm} mm, validado: ${compilado.encaje?.lienzo.validado})
Colores     ${res.capas.length} · k del codo = ${compilado.trazo.k}
Nodos       ${res.nodosAntes} antes de simplificar → ${res.nodos} después (en el archivo: ${contarNodos(res.svg)})
Aplanado    ${esAplanado(res.svg).ok ? "sí" : esAplanado(res.svg).motivos.join("; ")}
Limpieza    ${res.retiradas.length} piezas retiradas (${motas} motas, ${fragmentos} fragmentos)
Umbrales    ${res.umbrales.origen}

Capas
${res.capas.map((c) => `  ${c.id.padEnd(8)} ${c.hex}  ${c.areaMm2.toFixed(2).padStart(9)} mm²  hilo: ${c.hiloClave ?? "— (el catálogo IRIS no trae color)"}`).join("\n")}

Advertencias
${res.advertencias.map((a) => `  ${a.severidad.padEnd(5)} ${a.codigo.padEnd(24)} ${a.mensaje}`).join("\n")}
`);
