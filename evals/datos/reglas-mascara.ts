import { separarDelFondo, TOLERANCIA_FONDO } from "@/lib/mascara";

/* Separar el logotipo del fondo · el oficio central del producto.
 *
 * `mascaraDeImagen` (en `logo-imagen.ts`) separaba por color GLOBAL de las
 * cuatro esquinas, y eso fallaba de dos maneras: un fondo con degradado no
 * se quitaba entero (la caja salía inflada) y un logotipo con blanco
 * adentro se perforaba (ese blanco se parecía al fondo blanco de afuera).
 *
 * `separarDelFondo` (en `mascara.ts`) resuelve las dos con una inundación
 * desde el marco: todo lo que se alcanza CAMINANDO, paso a paso, desde la
 * orilla es fondo; lo demás es logotipo, esté del color que esté. Estas son
 * las cinco pruebas mínimas del encargo, más una que comprueba que el
 * último recurso —el color de esquinas de siempre— se usa cuando de verdad
 * hace falta y no antes.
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

const contarLogo = (mascara: readonly boolean[]): number => mascara.filter(Boolean).length;

const BLANCO: ColorRgba = [255, 255, 255, 255];
const NEGRO: ColorRgba = [0, 0, 0, 255];

console.log("\n— Un logo sólido sobre fondo blanco: la inundación lo recorta limpio —");
{
  const img = crearImagen(21, 21, (x, y) =>
    x >= 7 && x <= 13 && y >= 7 && y <= 13 ? NEGRO : BLANCO,
  );
  const sep = separarDelFondo(img);

  comprobar("se resolvió por inundación", sep.metodo === "inundacion-desde-el-borde");
  /* EL CUADRO ENTERO, SIN HALO. `estaEnUnBorde` sigue deteniendo la inundación
   * un píxel antes del filo —esa guarda no se toca—, pero lo que queda
   * marcado como logotipo por esa parada se limpia después
   * (`limpiarHaloDeBorde`): si ese píxel es, de verdad, del color del fondo
   * vecino, se le devuelve al fondo. Por eso ahora sí se puede pedir el
   * cuadro EXACTO, no "el cuadro más un margen tolerado". */
  comprobar(
    "las cuatro esquinas del cuadro son logotipo: no se comió ni una",
    sep.mascara[7 * 21 + 7] === true &&
      sep.mascara[7 * 21 + 13] === true &&
      sep.mascara[13 * 21 + 7] === true &&
      sep.mascara[13 * 21 + 13] === true,
  );
  comprobar("el centro del cuadro es logotipo", sep.mascara[10 * 21 + 10] === true);
  comprobar(
    "no queda ni un píxel de halo: justo AFUERA del cuadro ya es fondo",
    sep.mascara[10 * 21 + 6] === false &&
      sep.mascara[10 * 21 + 14] === false &&
      sep.mascara[6 * 21 + 10] === false &&
      sep.mascara[14 * 21 + 10] === false,
  );
  comprobar(
    "el cuadro mide exactamente 7×7, ni un píxel de más",
    contarLogo(sep.mascara) === 49,
    String(contarLogo(sep.mascara)),
  );
  comprobar("una esquina de la imagen es fondo", sep.mascara[0] === false);
  comprobar("el caso es limpio: no hay dudas", sep.dudas.length === 0, JSON.stringify(sep.dudas));
  comprobar("la confianza es alta", sep.confianza >= 0.85, String(sep.confianza));
}

console.log("\n— Un logo azul sobre fondo verde: no queda una aureola del verde —");
{
  /* EL RECLAMO DE MOSTRADOR, EN MINIATURA. Un color sólido contra OTRO color
   * sólido —no blanco sobre blanco, no una variación del mismo tono— es
   * exactamente el caso que delataba el halo: cada píxel que sobraba se veía
   * como un anillo verde alrededor de un logotipo azul. Aquí se comprueba lo
   * que de verdad importa: que no quede NI UN píxel del color exacto del
   * fondo pegado al logotipo, no nada más que el conteo cuadre. */
  const AZUL: ColorRgba = [20, 20, 150, 255];
  const VERDE: ColorRgba = [10, 170, 60, 255];
  const img = crearImagen(30, 30, (x, y) =>
    x >= 9 && x <= 20 && y >= 9 && y <= 20 ? AZUL : VERDE,
  );
  const sep = separarDelFondo(img);

  comprobar("se resolvió por inundación", sep.metodo === "inundacion-desde-el-borde");
  comprobar(
    "el logotipo mide exactamente 12×12, sin halo de más",
    contarLogo(sep.mascara) === 144,
    String(contarLogo(sep.mascara)),
  );
  comprobar(
    "las cuatro esquinas del logotipo siguen completas",
    sep.mascara[9 * 30 + 9] === true &&
      sep.mascara[9 * 30 + 20] === true &&
      sep.mascara[20 * 30 + 9] === true &&
      sep.mascara[20 * 30 + 20] === true,
  );
  let pixelesDeAureola = 0;
  for (let p = 0; p < sep.mascara.length; p += 1) {
    if (!sep.mascara[p]) continue;
    const i = p * 4;
    const color: [number, number, number] = [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!];
    const dv = Math.hypot(color[0] - VERDE[0], color[1] - VERDE[1], color[2] - VERDE[2]);
    if (dv < 1) pixelesDeAureola += 1;
  }
  comprobar(
    "ni un píxel marcado como logotipo tiene el color exacto del fondo",
    pixelesDeAureola === 0,
    String(pixelesDeAureola),
  );
}

console.log("\n— Un hueco blanco ADENTRO del logotipo no se perfora —");
{
  const img = crearImagen(21, 21, (x, y) => {
    const enElCuadro = x >= 7 && x <= 13 && y >= 7 && y <= 13;
    const enElHueco = x >= 10 && x <= 12 && y >= 10 && y <= 12;
    // El fondo de afuera Y el hueco de adentro son el MISMO blanco: si el
    // criterio fuera por color global, los dos se irían juntos.
    if (enElCuadro && !enElHueco) return NEGRO;
    return BLANCO;
  });
  const sep = separarDelFondo(img);

  comprobar("se resolvió por inundación", sep.metodo === "inundacion-desde-el-borde");
  comprobar(
    "el hueco de adentro sigue siendo logotipo: no se perforó",
    sep.mascara[11 * 21 + 11] === true,
  );
  comprobar(
    "el cuadro cuenta completo, hueco incluido, sin halo: 49 px exactos",
    contarLogo(sep.mascara) === 49,
    String(contarLogo(sep.mascara)),
  );
  comprobar("el fondo de afuera sigue siendo fondo", sep.mascara[0] === false);
}

console.log("\n— Un fondo con degradado se quita ENTERO, no a medias —");
{
  const VERDE: ColorRgba = [0, 200, 0, 255];
  const img = crearImagen(20, 20, (x, y) => {
    if (x >= 5 && x <= 14 && y >= 5 && y <= 14) return VERDE;
    const gris = 100 + x * 5; // de 100 a 195: 95 de diferencia entre punta y punta
    return [gris, gris, gris, 255];
  });
  const sep = separarDelFondo(img);

  comprobar("se resolvió por inundación", sep.metodo === "inundacion-desde-el-borde");
  comprobar(
    "el bloque verde queda completo y sin halo: 100 px exactos (10×10)",
    sep.mascara[5 * 20 + 5] === true &&
      sep.mascara[14 * 20 + 14] === true &&
      contarLogo(sep.mascara) === 100,
    String(contarLogo(sep.mascara)),
  );
  comprobar("la punta oscura del degradado (gris 100) es fondo", sep.mascara[0] === false);
  comprobar("la punta clara del degradado (gris 195) TAMBIÉN es fondo", sep.mascara[19] === false);
  comprobar(
    "y eso que las dos puntas difieren más que la tolerancia de un salto solo",
    95 > TOLERANCIA_FONDO,
  );
}

console.log("\n— Un arte con transparencia: se usa el alfa y se acabó —");
{
  const ROJO_OPACO: ColorRgba = [200, 30, 30, 255];
  const TRANSPARENTE: ColorRgba = [0, 0, 0, 0];
  const img = crearImagen(10, 10, (x, y) =>
    x >= 3 && x <= 6 && y >= 3 && y <= 6 ? ROJO_OPACO : TRANSPARENTE,
  );
  const sep = separarDelFondo(img);

  comprobar("se resolvió por alfa", sep.metodo === "alfa");
  comprobar(
    "el bloque opaco completo es logotipo (16 px)",
    contarLogo(sep.mascara) === 16,
    String(contarLogo(sep.mascara)),
  );
  comprobar("un píxel transparente es fondo", sep.mascara[0] === false);
  comprobar("la confianza es alta", sep.confianza >= 0.85, String(sep.confianza));
}

console.log("\n— Un lienzo de un solo color: ahí de verdad no hay logotipo —");
{
  /* SE MIDE LO QUE SOBRÓ, NO LO QUE SE COMIÓ. Y esa distinción costó un
   * intento fallido, así que queda escrita aquí.
   *
   * La primera versión de esta regla preguntaba "¿se inundó más del 92 %?", y
   * con eso rompió el caso bueno: una PALABRA en medio de una hoja blanca
   * también inunda más del 92 % —el blanco es casi toda la imagen— y sin
   * embargo dejó letras. Ahí hay logotipo y hay fondo, que es el caso normal
   * del mostrador, y se estaba declarando ilegible.
   *
   * Lo que de verdad dice que no hay nada que separar es que no SOBRE nada.
   * Este lienzo de un solo tono es ese caso: no queda un píxel al que no se
   * llegue caminando desde el marco. Se declara y alguien lo mira; no se
   * inventa un logotipo donde no hay ninguno. */
  const img = crearImagen(15, 15, () => [128, 128, 128, 255]);
  const sep = separarDelFondo(img);

  comprobar("no se inventa un logotipo donde no hay nada", contarLogo(sep.mascara) === 0);
  comprobar("la confianza es baja", sep.confianza <= 0.3, String(sep.confianza));
  comprobar(
    "y se dice que no se distingue del fondo",
    sep.dudas.some((d) => d.id === "fondo-no-se-distingue"),
    JSON.stringify(sep.dudas),
  );
}

console.log("\n— Una fotografía no se automatiza: lo que queda está regado, no agrupado —");
{
  /* EL CASO QUE EL BANCO DE PRUEBAS EXISTE PARA VIGILAR.
   *
   * Una foto no tiene fondo que quitar. La inundación avanza a tropezones entre
   * píxeles que se parecen y deja manchones sueltos de esquina a esquina: el
   * recuadro abarca la imagen entera, pero por dentro está lleno de agujeros.
   * Un logotipo hace lo contrario —llena su propia caja—, y esa es justo la
   * diferencia que se mide aquí.
   *
   * Sin este criterio, el sistema entregaba la foto como ajuste AUTOMÁTICO con
   * la medida del lienzo. No se equivocaba midiendo: se equivocaba creyendo que
   * había un logotipo. */
  const img = crearImagen(500, 400, (px, py) => {
    /* En bloques de 8 px, igual que la condición del banco: una foto real no
     * cambia de color en cada píxel —eso sería ruido de sal y pimienta y la
     * inundación ni se movería—, cambia por manchas. */
    const x = Math.floor(px / 8) * 8;
    const y = Math.floor(py / 8) * 8;
    const t = ((x * 7 + y * 13) % 97) / 97;
    return [Math.round(90 + t * 120), Math.round(70 + t * 90), Math.round(60 + t * 140), 255];
  });
  const sep = separarDelFondo(img);

  /* SE COMPRUEBA QUE SE DECLARE, NO CÓMO SE LLEGÓ A DECLARARLO.
   *
   * Hay dos maneras de que una foto delate que no tiene fondo separable, y cuál
   * de las dos salta depende de qué tan pareja sea la foto: si la inundación
   * apenas avanza desde el marco, lo que se quitó fue una orilla y no un fondo
   * (`no-se-separo-nada`); si avanza a tropezones y deja manchones regados, el
   * recuadro abarca todo pero por dentro está hueco
   * (`logotipo-repartido-por-toda-la-imagen`). Las dos dicen lo mismo y las dos
   * mandan el caso a mano, que es lo único que esta prueba tiene que defender.
   * Amarrarla a un id concreto seria amarrarla al camino y no al resultado. */
  comprobar(
    "se declara que no hay un logotipo que separar",
    sep.dudas.some(
      (d) => d.id === "no-se-separo-nada" || d.id === "logotipo-repartido-por-toda-la-imagen",
    ),
    JSON.stringify(sep.dudas.map((d) => d.id)),
  );
  comprobar(
    "y la confianza queda por debajo del automático",
    sep.confianza < 0.6,
    String(sep.confianza),
  );
}

console.log("\n— Si la inundación no aporta nada, se cae al color de esquinas —");
{
  // Un tablero de ajedrez a todo lo ancho: cada vecino difiere al máximo
  // posible, así que la inundación no avanza del marco hacia adentro por
  // ningún lado. Con 300 px de lado el marco es menos del 2 % del total:
  // exactamente el caso en el que el último recurso tiene que entrar.
  const LADO = 300;
  const img = crearImagen(LADO, LADO, (x, y) =>
    (x + y) % 2 === 0 ? [0, 0, 0, 255] : [255, 255, 255, 255],
  );
  const sep = separarDelFondo(img);

  comprobar("se cayó al color de esquinas", sep.metodo === "color-de-esquinas");
  comprobar(
    "y lo dice en la duda, no en silencio",
    sep.dudas.some((d) => d.id === "separado-por-color-de-esquinas"),
    JSON.stringify(sep.dudas),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} comprobacion(es) fallaron.\n`);
process.exit(fallas === 0 ? 0 : 1);
