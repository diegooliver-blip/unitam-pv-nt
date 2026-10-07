/* I14a · recuadroCortaLaTinta: avisa sólo si la tinta cruza una orilla, y amplía hasta el fondo.
 *   npx tsx evals/datos/reglas-vector-recuadro-corta-tinta.ts */
import { recuadroCortaLaTinta } from "@/lib/vector/recuadro-corta-tinta";

const W = 100, H = 60;
const mascara = (rects: [number, number, number, number][]) => {
  const data = new Uint8Array(W * H);
  for (const [x0, y0, x1, y1] of rects) for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) data[y * W + x] = 1;
  return { data, ancho: W, alto: H };
};
let fallas = 0;
const ok = (c: boolean, que: string) => { console.log(`${c ? "OK   " : "FALLA"} ${que}`); if (!c) fallas += 1; };
const logo = mascara([[30, 20, 70, 40]]);
const r1 = recuadroCortaLaTinta(logo, { x: 25, y: 15, ancho: 50, alto: 30 });
ok(!r1.corta, "recuadro con margen: no avisa");
const r2 = recuadroCortaLaTinta(logo, { x: 25, y: 15, ancho: 35, alto: 30 });
ok(r2.corta && r2.orillas.join() === "der", "recuadro que corta por la derecha: avisa por la derecha");
ok(r2.recuadroAmpliado.x + r2.recuadroAmpliado.ancho === 70 && r2.recuadroAmpliado.x === 25, "amplía justo hasta el fondo (x = 70) y no mueve la izquierda");
const mota = mascara([[30, 20, 70, 40], [60, 10, 61, 11]]);
ok(!recuadroCortaLaTinta(mota, { x: 25, y: 11, ancho: 50, alto: 34 }).corta, "una mota de 1 px en la orilla no es corte");
const vecino = mascara([[30, 20, 70, 40], [80, 20, 95, 40]]);
const r3 = recuadroCortaLaTinta(vecino, { x: 25, y: 15, ancho: 50, alto: 30 });
ok(!r3.corta, "otra forma separada por fondo fuera del recuadro: no avisa");
process.exit(fallas ? 1 : 0);
