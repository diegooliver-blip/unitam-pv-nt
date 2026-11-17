/* Vista bordada HD · el fondo liso del arte plano (src/lib/bordado/fondo-liso.ts).
 *
 * Caso real 2026-11-16 (e2e v77, ~1 de cada 3 corridas): el pipeline entrega a
 * veces el logotipo de PLACA recortado al ras y OPACO (299×199, esquinas = la
 * placa roja). El worker quitaba «el color de las esquinas» y borraba la placa:
 * la marca del estudio quedaba como un contorno tenue de letras blancas, sin
 * tinta, para siempre (no era una carrera: el HD se pintaba bien, de un arte
 * vaciado).
 *   1. Placa de color opaca al ras: no se quita nada (queda toda la tinta).
 *   2. Logotipo sobre papel blanco opaco: el papel sí se vuelve transparente.
 *   3. Arte que ya trae alfa: `traeAlfa` lo reconoce (no se toca). */
import { quitarFondoLiso, traeAlfa } from "../../src/lib/bordado/fondo-liso";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

type Rgba = [number, number, number, number];
function lienzo(w: number, h: number, f: (x: number, y: number) => Rgba) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(f(x, y), (y * w + x) * 4);
  return { data, width: w, height: h };
}
const ROJO: Rgba = [192, 57, 43, 255];
const BLANCO: Rgba = [255, 255, 255, 255];
const opacos = (d: Uint8ClampedArray) => {
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]! >= 128) n++;
  return n;
};

/* 1. La placa del e2e: rojo al ras con un marco y letras caladas en blanco. */
const placa = lienzo(299, 199, (x, y) =>
  (x > 110 && x < 190 && y > 20 && y < 100 && !(x > 125 && x < 175 && y > 35 && y < 85)) ||
  (y > 130 && y < 170 && x % 30 < 18 && x > 40 && x < 260)
    ? BLANCO
    : ROJO,
);
comprobar("placa opaca: no trae alfa", !traeAlfa(placa.data));
const antes = opacos(placa.data);
const quito = quitarFondoLiso(placa);
comprobar(
  `placa de color al ras: no se quita (quitó=${quito}, opacos ${opacos(placa.data)}/${antes})`,
  !quito && opacos(placa.data) === antes,
);

/* 2. El mismo rojo sobre papel blanco: el papel se va, el logotipo se queda. */
const papel = lienzo(300, 200, (x, y) =>
  x >= 75 && x < 225 && y >= 50 && y < 150 ? ROJO : BLANCO,
);
const q2 = quitarFondoLiso(papel);
const centro = papel.data[(100 * 300 + 150) * 4 + 3]!;
const esquina = papel.data[3]!;
comprobar(
  `papel blanco: se quita (quitó=${q2}, esquina α=${esquina}, centro α=${centro})`,
  q2 && esquina === 0 && centro === 255,
);

/* 3. Arte recortado con alfa. */
const conAlfa = lienzo(100, 100, (x) => (x < 50 ? [0, 0, 0, 0] : ROJO));
comprobar("arte con alfa: traeAlfa", traeAlfa(conAlfa.data));

console.log(
  fallas
    ? `\nvista bordada, fondo liso: ${fallas} FALLA(S)`
    : "\nvista bordada, fondo liso: todo ok",
);
process.exit(fallas ? 1 : 0);
