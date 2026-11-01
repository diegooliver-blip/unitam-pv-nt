/* REGLAS · el reflejo que parte las letras y la raya de la orilla
 * (`src/lib/vector/sin-reflejo.ts`).
 *
 * Lo que se fija: un brillo que CRUZA varias figuras en línea recta se repinta
 * con el color de la tinta; un blanco que vive dentro de UNA sola figura (un
 * detalle del diseño, el anillo del caso de producción de `logotipo.spec.ts`)
 * se respeta; y la raya larga y fina que entra por la orilla se quita sin
 * tocar las letras finas. */

import { sinRayaDeLaOrilla, sinReflejo } from "../../src/lib/vector/sin-reflejo";

let fallas = 0;
let total = 0;
function debe(nombre: string, ok: boolean) {
  total++;
  if (!ok) fallas++;
  console.log(`  ${ok ? "ok  " : "FALLA"}  ${nombre}`);
}

type Img = { data: Uint8ClampedArray; width: number; height: number };
const W = 300;
const H = 120;

function lienzo(): { img: Img; mascara: boolean[] } {
  return {
    img: { data: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H },
    mascara: new Array<boolean>(W * H).fill(false),
  };
}
function pinta(
  l: ReturnType<typeof lienzo>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c: number,
) {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * W + x;
      l.img.data[i * 4] = c;
      l.img.data[i * 4 + 1] = c;
      l.img.data[i * 4 + 2] = c;
      l.mascara[i] = true;
    }
}
const luz = (img: Img, x: number, y: number) => img.data[(y * W + x) * 4 + 1]!;

/* 1 · Tres «letras» negras cruzadas por una franja de brillo horizontal. */
{
  const l = lienzo();
  for (const x of [30, 120, 210]) pinta(l, x, 20, x + 50, 100, 40);
  for (const x of [30, 120, 210]) pinta(l, x, 55, x + 50, 63, 235); // el brillo, dentro del trazo
  const r = sinReflejo(l.img, l.mascara);
  debe("un brillo que cruza tres letras se repinta", r.repintados > 0);
  debe("la letra queda oscura donde estaba el brillo", luz(r.imagen, 55, 59) < 90);
  debe("y la del otro extremo también", luz(r.imagen, 235, 59) < 90);
}

/* 2 · Una sola figura con una franja blanca propia: es diseño, no reflejo. */
{
  const l = lienzo();
  pinta(l, 60, 20, 240, 100, 40);
  pinta(l, 60, 55, 240, 63, 235);
  const r = sinReflejo(l.img, l.mascara);
  debe("un blanco dentro de UNA figura no se toca", r.repintados === 0);
}

/* 3 · El anillo claro del caso de producción: una sola pieza, no se repinta. */
{
  const l = lienzo();
  pinta(l, 20, 10, 280, 110, 54);
  for (let y = 10; y < 110; y++)
    for (let x = 20; x < 280; x++) {
      const d = Math.hypot(x - 150, y - 60);
      if (d > 30 && d < 40) {
        const i = y * W + x;
        l.img.data[i * 4] = l.img.data[i * 4 + 1] = l.img.data[i * 4 + 2] = 255;
      }
    }
  const r = sinReflejo(l.img, l.mascara);
  debe("el anillo claro de adentro no se repinta", r.repintados === 0);
}

/* 4 · La raya de la orilla se va; la letra fina se queda. */
{
  const l = lienzo();
  pinta(l, 40, 40, 200, 100, 40); // el logotipo
  pinta(l, 160, 5, 300, 7, 60); // la raya: 140 px de largo, 2 de grueso, ENTRA por la orilla derecha
  pinta(l, 60, 110, 200, 112, 60); // un filete fino del diseño que NO toca la orilla: se queda (Diego, 2026-10-26)
  pinta(l, 220, 70, 226, 95, 40); // una letra fina: 25 px de alto, 6 de grueso
  const r = sinRayaDeLaOrilla(W, H, l.mascara);
  debe("la raya larga y fina se quita", r.quitadas === 1 && !r.mascara[6 * W + 200]);
  debe(
    "el filete fino que no toca la orilla es del logotipo y se queda",
    r.mascara[111 * W + 100] === true,
  );
  debe("la letra fina se queda", r.mascara[80 * W + 222] === true);
  debe("el logotipo se queda", r.mascara[70 * W + 100] === true);
}

console.log(`\n${total - fallas}/${total} reglas.`);
if (fallas) process.exit(1);
