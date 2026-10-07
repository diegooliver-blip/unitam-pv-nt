/* La caja corta crece hacia el renglón vecino (`crecer-la-caja.ts`), y no
 * junta dos marcas separadas.   npx tsx evals/datos/reglas-vector-crecer-la-caja.ts */
import { cajaCrecida, CRECER_LA_CAJA } from "@/lib/vector/crecer-la-caja";
import type { Caja, ImagenRgba } from "@/lib/vector/pre-analisis";

function lienzo(w: number, h: number, fondo: number[]): ImagenRgba {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) data.set([fondo[0]!, fondo[1]!, fondo[2]!, 255], i * 4);
  return { data, width: w, height: h };
}
function pinta(f: ImagenRgba, x0: number, y0: number, x1: number, y1: number, rgb: number[]) {
  for (let y = y0; y < y1; y += 1)
    for (let x = x0; x < x1; x += 1)
      f.data.set([rgb[0]!, rgb[1]!, rgb[2]!, 255], (y * f.width + x) * 4);
}
let fallas = 0;
const ok = (c: boolean, que: string) => {
  console.log(`${c ? "  ok  " : " FALLA"} ${que}`);
  if (!c) fallas += 1;
};
const dentro = (a: Caja | null, x0: number, y0: number, x1: number, y1: number) =>
  !!a && a.x <= x0 && a.y <= y0 && a.x + a.ancho >= x1 && a.y + a.alto >= y1;

// 1. Símbolo + renglón de letras abajo, tela oscura: la caja del símbolo incluye el renglón.
{
  const f = lienzo(800, 600, [30, 30, 34]);
  pinta(f, 340, 200, 460, 320, [40, 110, 210]);
  for (let i = 0; i < 6; i += 1) pinta(f, 330 + i * 24, 345, 346 + i * 24, 370, [230, 80, 80]);
  const c = cajaCrecida(f, { x: 340, y: 200, ancho: 120, alto: 120 });
  ok(
    dentro(c, 330, 200, 466, 370),
    `símbolo + renglón abajo → incluye el renglón (${JSON.stringify(c)})`,
  );
}
// 2. Dos marcas separadas (más de un renglón de distancia): no las junta.
{
  const f = lienzo(800, 600, [240, 240, 240]);
  pinta(f, 100, 200, 220, 320, [20, 20, 120]);
  pinta(f, 420, 200, 540, 320, [160, 20, 20]);
  const c = cajaCrecida(f, { x: 100, y: 200, ancho: 120, alto: 120 });
  ok(
    c === null || c.x + c.ancho < 420,
    `dos marcas separadas → no las junta (${JSON.stringify(c)})`,
  );
}
// 3. Costura que cruza la ventana: no se toma (toca la orilla de la ventana).
{
  const f = lienzo(800, 600, [240, 240, 240]);
  pinta(f, 340, 200, 460, 320, [20, 20, 120]);
  pinta(f, 0, 360, 800, 366, [90, 90, 90]);
  ok(
    cajaCrecida(f, { x: 340, y: 200, ancho: 120, alto: 120 }) === null,
    "costura a lo ancho → no crece",
  );
}
// 4. Conmutador apagado: no hace nada.
{
  CRECER_LA_CAJA.activo = false;
  const f = lienzo(400, 300, [30, 30, 34]);
  pinta(f, 150, 100, 230, 180, [40, 110, 210]);
  pinta(f, 150, 195, 230, 210, [230, 80, 80]);
  ok(cajaCrecida(f, { x: 150, y: 100, ancho: 80, alto: 80 }) === null, "conmutador apagado → null");
  CRECER_LA_CAJA.activo = true;
}
console.log(fallas ? `ROJO: ${fallas} fallas` : "VERDE");
process.exit(fallas ? 1 : 0);
