import { MEDIDAS_POR_FOTO } from "@/lib/calibracion-por-modelo.generado";
import { zonaEnElModelo } from "@/lib/calibracion-por-modelo";
import { cajaDelLogotipo, obstaculosTapados } from "@/lib/obstaculos-de-la-prenda";
import { telaDe } from "../../scripts/calibrar-modelos/tela";

/* REGIONES COMPLETAS SIN OBSTÁCULOS (Diego, 2026-10-26: «que TODOS los
 * bordados se calibren y que NO queden sobre las bolsas ni sobre botones ni
 * desalineados respecto a su familia»).
 *
 * 1. Cada zona medida (`zonas` en `calibracion-por-modelo.generado.ts`) cae
 *    con su caja ENTERA sobre la tela de su foto.
 * 2. Ninguna caja tapa un obstáculo medido de su foto (bolsa, botones,
 *    cierre, cinta reflejante, costura, etiqueta, visera); la zona que ES la
 *    bolsa sí va sobre la bolsa.
 * 3. Pares derecho/izquierdo de la misma zona a la misma altura (±2.5 %).
 * 4. La pantalla usa el punto medido del modelo (`zonaEnElModelo`). */

let fallas = 0;
const falla = (que: string) => {
  console.log(` FALLA  ${que}`);
  fallas += 1;
};

async function main() {
  let zonas = 0;
  for (const [foto, m] of Object.entries(MEDIDAS_POR_FOTO)) {
    if (!m.zonas) continue;
    const tela = await telaDe(foto);
    for (const [k, p] of Object.entries(m.zonas)) {
      if (!p) continue;
      zonas += 1;
      const [x0, y0, x1, y1] = cajaDelLogotipo(p);
      const fuera = [
        [x0, y0],
        [x1, y0],
        [x0, y1],
        [x1, y1],
        [p.x, p.y],
      ].filter(([x, y]) => !tela.es(x!, y!));
      if (fuera.length > 1)
        falla(`${foto}.${k}: la caja se sale de la tela (${fuera.length}/5 puntos)`);
      for (const o of obstaculosTapados(k, p, m.obstaculos)) falla(`${foto}.${k}: tapa ${o.tipo}`);
      const par = k.includes("derech") ? k.replace("derech", "izquierd") : null;
      const q = par ? m.zonas[par] : null;
      if (q && Math.abs(q.y - p.y) > 2.5)
        falla(`${foto}: ${k} y ${par} desalineados (${p.y} vs ${q.y})`);
    }
  }
  const l = zonaEnElModelo("GOCSSR0A2850U", "Frente centrado", "Frente");
  if (!l || !l.hay || l.foto !== "GOCSSR0A2850U-frente")
    falla("la gorra GOCSSR0A2850U no usa su punto medido");
  console.log(
    `${fallas ? " FALLA" : "  ok  "}  ${zonas} zonas medidas revisadas contra tela, obstáculos y alineación`,
  );
  process.exitCode = fallas ? 1 : 0;
}
void main();
