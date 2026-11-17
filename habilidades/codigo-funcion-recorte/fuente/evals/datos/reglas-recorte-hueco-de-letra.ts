/* C36 · El hueco de una letra delgada es fondo, aunque la separación lo haya
 * tragado como tinta.
 *
 *   npx tsx evals/datos/reglas-recorte-hueco-de-letra.ts
 *
 * Barrido de los 50 logotipos de la carpeta de entrenamiento (2026-11-16):
 * en «your text here» (letra delgada) el hueco de la «o» salía blanco y opaco
 * sobre la tela, y en «BACARDÍ» los huecos de las «A» que la inundación
 * desde la orilla había marcado como tinta nunca llegaban a la regla de
 * contraformas. Dos modos, un renglón sintético de cuatro «o» de trazo fino
 * sobre blanco:
 *   · hueco que `conInteriorLleno` llenó, de ~0.59 de la caja de su letra
 *     (antes el tope era 0.5 y se quedaba opaco);
 *   · el mismo hueco ya dentro de la máscara de entrada (tragado por la
 *     separación): también se abre.
 * Y lo que no cambia: el disco blanco de un sello (un solo componente, sin
 * renglón) sigue opaco aunque llegue tragado. */
import { conContraformasDeLetrasAbiertas, conInteriorLleno } from "@/lib/vector/interior-lleno";

const W = 220;
const H = 80;
const data = new Uint8ClampedArray(W * H * 4).fill(255);
const tinta = new Array<boolean>(W * H).fill(false);
const centros = [30, 75, 120, 165].map((cx) => ({ cx, cy: 40 }));
const R = 15;
const GRUESO = 2;
const huecos: number[][] = centros.map(() => []);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    centros.forEach(({ cx, cy }, k) => {
      const d = Math.hypot(x - cx + 0.5, y - cy + 0.5);
      if (d <= R && d > R - GRUESO) {
        tinta[i] = true;
        data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 30;
      } else if (d <= R - GRUESO - 1) huecos[k]!.push(i);
    });
  }

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle: string) => {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que} — ${detalle}`);
  if (!ok) fallas++;
};
const img = { data, width: W, height: H };
const opaco = (m: boolean[], k: number) =>
  huecos[k]!.filter((i) => m[i]).length / huecos[k]!.length;

/* 1 · El hueco llega como «llenado» por conInteriorLleno. */
const lleno = conInteriorLleno(tinta, W, H, () => true, undefined, true);
const a = conContraformasDeLetrasAbiertas(tinta, lleno, img).mascara;
const pa = opaco(a, 1);
comprobar(
  "hueco de «o» delgada (llenado) transparente",
  pa <= 0.05,
  `${(pa * 100).toFixed(1)} % opaco`,
);

/* 2 · El hueco de la tercera «o» llega ya como tinta (tragado). */
const tragada = tinta.slice();
for (let i = 0; i < W * H; i++) {
  const x = i % W;
  const y = (i - x) / W;
  if (Math.hypot(x - centros[2]!.cx + 0.5, y - centros[2]!.cy + 0.5) <= R) tragada[i] = true;
}
const lleno2 = conInteriorLleno(tragada, W, H, () => true, undefined, true);
const b = conContraformasDeLetrasAbiertas(tragada, lleno2, img).mascara;
const pb = opaco(b, 2);
comprobar(
  "hueco tragado por la separación transparente",
  pb <= 0.05,
  `${(pb * 100).toFixed(1)} % opaco`,
);

/* 3 · Un sello: disco oscuro con un disco blanco adentro, solo (sin renglón). */
const SW = 120;
const sd = new Uint8ClampedArray(SW * SW * 4).fill(255);
const st = new Array<boolean>(SW * SW).fill(false);
const blanco: number[] = [];
for (let y = 0; y < SW; y++)
  for (let x = 0; x < SW; x++) {
    const i = y * SW + x;
    const d = Math.hypot(x - 60, y - 60);
    if (d <= 50) st[i] = true;
    if (d <= 50 && d > 30) sd[i * 4] = sd[i * 4 + 1] = sd[i * 4 + 2] = 30;
    else if (d <= 29) blanco.push(i);
  }
const c = conContraformasDeLetrasAbiertas(
  st,
  conInteriorLleno(st, SW, SW, () => true, undefined, true),
  { data: sd, width: SW, height: SW },
).mascara;
const pc = blanco.filter((i) => c[i]).length / blanco.length;
comprobar("blanco del sello (tragado) opaco", pc >= 0.99, `${(pc * 100).toFixed(1)} % opaco`);

if (fallas) {
  console.log(`\n${fallas} falla(s).`);
  process.exit(1);
}
console.log("\nC36: el hueco de la letra delgada es fondo; el blanco del sello se queda.");
