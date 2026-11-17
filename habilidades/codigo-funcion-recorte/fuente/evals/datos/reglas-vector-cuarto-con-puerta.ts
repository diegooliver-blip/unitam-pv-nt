/* C36 · Un cuarto con puerta: el relleno del escudo se queda, la boca de la «S» no.
 *
 *   npx tsx evals/datos/reglas-vector-cuarto-con-puerta.ts
 *
 * Caso real (2026-11-16): logotipo en JPG sobre fondo blanco —escudo con
 * contorno negro y relleno blanco que una flama rompe por arriba, rótulo
 * grueso en rojo—. Fixture: evals/logos-de-prueba/escudo-flama-rociador.jpeg.
 * Corre la misma cadena del pipeline (separar → sinHalo → sinRaya →
 * conInteriorLleno) y exige:
 *   · el relleno blanco del escudo es logotipo: ≥ 97 % de sus blancos en la
 *     máscara (el blanco que toca el fondo sólo por la rendija de la flama no
 *     es fondo);
 *   · las dos bocas de la «S» son fondo: < 3 % de sus blancos en la máscara.
 *     Antes del arreglo la «puerta angosta» (medida contra el lienzo) las
 *     llenaba de blanco: manchas que no están en el original. */
import sharp from "sharp";
import { separarDelFondoRobusto } from "@/lib/vector/contraformas";
import { sinHalo } from "@/lib/vector/compilar";
import { sinRayaDeLaOrilla } from "@/lib/vector/sin-reflejo";
import {
  conContraformasDeLetrasAbiertas,
  conInteriorLleno,
  fondoEsLiso,
} from "@/lib/vector/interior-lleno";

const { data, info } = await sharp("evals/logos-de-prueba/escudo-flama-rociador.jpeg")
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const img = { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
const sep = separarDelFondoRobusto(img);
const borde = sinRayaDeLaOrilla(img.width, img.height, sinHalo(img, sep.mascara)).mascara;
const { mascara } = conContraformasDeLetrasAbiertas(
  borde,
  conInteriorLleno(borde, img.width, img.height, () => true, undefined, fondoEsLiso(img, borde)),
  img,
);

/** Fracción de los píxeles BLANCOS de la caja que quedaron en la máscara. */
function blancosEnLaMascara(x0: number, y0: number, x1: number, y1: number): number {
  let blancos = 0;
  let dentro = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * img.width + x;
      if (data[i * 4]! > 235 && data[i * 4 + 1]! > 235 && data[i * 4 + 2]! > 235) {
        blancos++;
        if (mascara[i]) dentro++;
      }
    }
  return blancos ? dentro / blancos : 0;
}

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle: string) => {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que} — ${detalle}`);
  if (!ok) fallas++;
};
/* Dos franjas del relleno del escudo, a los lados de la flama. */
const izq = blancosEnLaMascara(305, 140, 355, 170);
const der = blancosEnLaMascara(625, 140, 665, 210);
comprobar("relleno del escudo, lado izquierdo", izq >= 0.97, `${(izq * 100).toFixed(1)} %`);
comprobar("relleno del escudo, lado derecho", der >= 0.97, `${(der * 100).toFixed(1)} %`);
const s = blancosEnLaMascara(585, 548, 715, 708);
comprobar("bocas de la «S» como fondo", s < 0.03, `${(s * 100).toFixed(1)} %`);
/* Diego, 2026-11-16: el hueco de una letra es fondo (sustituye la parte de
 * contraformas del 2026-10-26); el blanco del diseño se queda. */
const huecoR = blancosEnLaMascara(330, 572, 372, 598);
const huecoA = blancosEnLaMascara(798, 595, 822, 635);
comprobar("hueco de la «R» transparente", huecoR <= 0.05, `${(huecoR * 100).toFixed(1)} % opaco`);
comprobar("hueco de la «A» transparente", huecoA <= 0.05, `${(huecoA * 100).toFixed(1)} % opaco`);
const rociador = blancosEnLaMascara(400, 200, 530, 370);
comprobar("blanco del rociador opaco", rociador >= 0.95, `${(rociador * 100).toFixed(1)} %`);
if (fallas) {
  console.log(`\n${fallas} falla(s).`);
  process.exit(1);
}
console.log("\nC36: el escudo se queda lleno y la «S» sin manchas.");
