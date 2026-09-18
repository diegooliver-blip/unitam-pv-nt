import { texturaDePuntada, MARGEN_RELIEVE_MAXIMO } from "@/lib/bordado-render";

/* Textura de puntada · que el cliente vea bordado, no una foto recortada.
 *
 * `texturaDePuntada` (en `bordado-render.ts`) pinta una VISTA de bordado
 * sobre un arte ya recortado, para que el cliente firme sobre algo que se
 * parece a lo que va a quedar. No es el archivo que viaja al ERP.
 *
 * Estas son las cuatro pruebas mínimas del encargo:
 *  1. lo transparente sigue transparente (el fondo del arte del ERP no se
 *     dibuja),
 *  2. el color base se conserva dentro del margen declarado
 *     (`MARGEN_RELIEVE_MAXIMO`),
 *  3. la salida es determinista (dos corridas idénticas, byte a byte),
 *  4. una zona plana deja de ser plana (aparece textura).
 *
 * Las imágenes se arman a mano, en memoria: no hace falta ningún archivo
 * para probar un módulo puro. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type ColorRgba = readonly [number, number, number, number];

/** Arma una imagen en memoria, píxel por píxel, con la misma forma que
 *  `ImageData` — así se prueba el módulo sin canvas y sin navegador. */
function crearImagen(
  ancho: number,
  alto: number,
  color: (x: number, y: number) => ColorRgba,
): { data: Uint8ClampedArray; width: number; height: number } {
  const data = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) {
      const [r, g, b, a] = color(x, y);
      const i = (y * ancho + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return { data, width: ancho, height: alto };
}

const AZUL: ColorRgba = [40, 70, 180, 255];
const TRANSPARENTE: ColorRgba = [0, 0, 0, 0];

console.log("\n— Donde el arte es transparente, no se dibuja nada —");
{
  // Un cuadro sólido de 30×30 sobre fondo transparente: el caso real de un
  // logo del ERP ya recortado, con margen 0/0/0/0.
  const img = crearImagen(30, 30, (x, y) =>
    x >= 8 && x <= 21 && y >= 8 && y <= 21 ? AZUL : TRANSPARENTE,
  );
  const salida = texturaDePuntada(img);

  comprobar("un píxel del fondo transparente sigue en alfa 0", salida[3] === 0, String(salida[3]));
  comprobar(
    "TODOS los píxeles fuera del cuadro quedan en alfa 0, ninguno se pintó",
    (() => {
      for (let y = 0; y < 30; y += 1) {
        for (let x = 0; x < 30; x += 1) {
          const dentroDelCuadro = x >= 8 && x <= 21 && y >= 8 && y <= 21;
          if (dentroDelCuadro) continue;
          const i = (y * 30 + x) * 4;
          if (salida[i + 3] !== 0) return false;
        }
      }
      return true;
    })(),
  );
  comprobar(
    "un píxel del cuadro sí quedó opaco",
    salida[(10 * 30 + 10) * 4 + 3] === 255,
    String(salida[(10 * 30 + 10) * 4 + 3]),
  );
}

console.log("\n— El color base se conserva dentro del margen declarado —");
{
  const img = crearImagen(40, 40, () => AZUL);

  // Con relieve al máximo (1), es la peor condición para el margen.
  const salida = texturaDePuntada(img, { relieve: 1 });

  comprobar(
    "ningún canal se movió más que MARGEN_RELIEVE_MAXIMO en toda la imagen",
    (() => {
      const total = 40 * 40;
      for (let p = 0; p < total; p += 1) {
        const i = p * 4;
        const dr = Math.abs(salida[i]! - AZUL[0]);
        const dg = Math.abs(salida[i + 1]! - AZUL[1]);
        const db = Math.abs(salida[i + 2]! - AZUL[2]);
        if (
          dr > MARGEN_RELIEVE_MAXIMO ||
          dg > MARGEN_RELIEVE_MAXIMO ||
          db > MARGEN_RELIEVE_MAXIMO
        ) {
          return false;
        }
      }
      return true;
    })(),
  );
  comprobar(
    "el alfa no se tocó: sigue en 255 en todo el cuadro",
    (() => {
      const total = 40 * 40;
      for (let p = 0; p < total; p += 1) {
        if (salida[p * 4 + 3] !== 255) return false;
      }
      return true;
    })(),
  );
}

console.log("\n— La salida es determinista: la misma entrada da la misma salida —");
{
  const img = crearImagen(50, 37, (x, y) =>
    x + y < 40 ? AZUL : ([200, 30, 30, 255] as ColorRgba),
  );

  const primera = texturaDePuntada(img, { puntada: 6, relieve: 0.7 });
  const segunda = texturaDePuntada(img, { puntada: 6, relieve: 0.7 });

  comprobar(
    "dos corridas sobre la misma entrada son idénticas byte a byte",
    primera.length === segunda.length && primera.every((v, i) => v === segunda[i]),
  );
  comprobar(
    "y la entrada original no se tocó (el módulo no muta lo que recibe)",
    img.data[0] === AZUL[0] && img.data[1] === AZUL[1] && img.data[2] === AZUL[2],
  );
}

console.log("\n— Una zona plana deja de ser plana: aparece textura —");
{
  // Un cuadro grande de un solo color, sin ningún borde ni degradado: si
  // esto sale idéntico píxel a píxel, no hay textura y el logo se ve como
  // recorte plano, no como bordado.
  const img = crearImagen(60, 60, () => AZUL);
  const salida = texturaDePuntada(img);

  comprobar(
    "no todos los píxeles de la zona plana salieron con el mismo tono",
    (() => {
      const total = 60 * 60;
      const primerR = salida[0];
      for (let p = 1; p < total; p += 1) {
        if (salida[p * 4] !== primerR) return true;
      }
      return false;
    })(),
  );
  comprobar(
    "con relieve en 0 la zona SÍ queda plana (el relieve es lo que la mueve)",
    (() => {
      const plano = texturaDePuntada(img, { relieve: 0 });
      const total = 60 * 60;
      for (let p = 0; p < total; p += 1) {
        const i = p * 4;
        if (plano[i] !== AZUL[0] || plano[i + 1] !== AZUL[1] || plano[i + 2] !== AZUL[2]) {
          return false;
        }
      }
      return true;
    })(),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} comprobacion(es) fallaron.\n`);
process.exit(fallas === 0 ? 0 : 1);
