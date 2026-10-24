import {
  comoSegmentos,
  contornoParaElNt,
  recorteParaElNt,
  TOPE_DE_PUNTOS_DEL_NT,
} from "@/lib/erp/contorno-nt";
import { cargarImagen, componer } from "@/lib/estudio-logo";
import type { PreAnalisis } from "@/lib/vector/pre-analisis";
import {
  hayQueComponer,
  leerObservaciones,
  resumenDeEncargos,
  type Encargos,
} from "@/lib/logo-observaciones";
import { altaBloqueada, aroQueLeQueda, faltaParaSolicitar, type FaltaAlta } from "@/lib/logo-alta";
import { claveDeTamano, opcionTamano, type ResolucionClaveTamano } from "@/lib/clave-tamano";
import { paletaDelErp, tamanoParaDetectar } from "@/lib/colorthief";
import {
  aroMaximoDe,
  aroParaLaPosicion,
  describirTope,
  noCabeEnLaPosicion,
  topeDeLaPosicionElegida,
} from "@/lib/aro-posicion";
import { contornoDe, confianzaDelTrazo, mascaraDe, type Mascara } from "@/lib/logo-trazo";
import { encajarEnElAro, type Encaje } from "@/lib/encajar";
import { separarDelFondo } from "@/lib/mascara";
import { texturaDePuntada } from "@/lib/bordado-render";
import { contexto2D, crearLienzo, lienzoADataUrlPng } from "@/lib/vector/lienzo";
import type { Maximo } from "@/lib/ajuste-logo";
import type { Tope } from "@/lib/posicion-talla";
import {
  derivarTamano,
  distanciaRgb,
  hilosDePaleta,
  medidasDe,
  segmentosDe,
  xmlDeContorno,
  type Hilo,
  type Punto,
  type Rgb,
  type Segmento,
  type TipoLogotipo,
} from "@/lib/logo-compilador";

/* El lado del navegador del compilador · píxeles, lienzo y JPEG.
 *
 * Aquí vive todo lo que necesita un canvas. La lógica de negocio está en
 * `logo-compilador.ts` y `logo-trazo.ts`, que son puros y se prueban sin
 * navegador; esto solo saca píxeles y los vuelve a meter.
 */

/* ── 1. La máscara: qué es logotipo y qué es fondo ───────────────────────── */

/** Cuánto se puede parecer un píxel al fondo y seguir siendo fondo.
 *  Es distancia euclidiana en RGB, la misma que usa el ERP para los hilos. */
export const TOLERANCIA_FONDO = 42;

/** El color de las cuatro esquinas, que es la mejor apuesta de cuál es el
 *  fondo cuando la imagen no trae transparencia. */
export function colorDeEsquinas(d: Uint8ClampedArray, ancho: number, alto: number): Rgb {
  const esquinas = [
    0,
    (ancho - 1) * 4,
    (alto - 1) * ancho * 4,
    ((alto - 1) * ancho + ancho - 1) * 4,
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const i of esquinas) {
    r += d[i] ?? 0;
    g += d[i + 1] ?? 0;
    b += d[i + 2] ?? 0;
  }
  return { r: r / 4, g: g / 4, b: b / 4 };
}

/** Separa el logotipo del fondo.
 *
 * Dos caminos, y el orden importa:
 *  1. Si la imagen trae transparencia, el canal alfa YA dice qué es logotipo.
 *     Es la respuesta correcta y no hay que adivinar nada.
 *  2. Si no, se toma el color de las esquinas como fondo y se marca como
 *     logotipo todo lo que se aleje de él. Es lo que hace la vendedora a ojo
 *     cuando recorta en Paint. */
export function mascaraDeImagen(datos: ImageData): { mascara: Mascara; usoAlfa: boolean } {
  const { data: d, width: ancho, height: alto } = datos;

  let conAlfa = false;
  for (let i = 3; i < d.length; i += 4) {
    if ((d[i] ?? 255) < 250) {
      conAlfa = true;
      break;
    }
  }

  const puntos: boolean[] = new Array(ancho * alto);

  if (conAlfa) {
    for (let p = 0; p < ancho * alto; p += 1) puntos[p] = (d[p * 4 + 3] ?? 0) > 128;
    return { mascara: mascaraDe(ancho, alto, puntos), usoAlfa: true };
  }

  const fondo = colorDeEsquinas(d, ancho, alto);
  for (let p = 0; p < ancho * alto; p += 1) {
    const i = p * 4;
    const color = { r: d[i] ?? 0, g: d[i + 1] ?? 0, b: d[i + 2] ?? 0 };
    puntos[p] = distanciaRgb(color, fondo) > TOLERANCIA_FONDO;
  }
  return { mascara: mascaraDe(ancho, alto, puntos), usoAlfa: false };
}

/* ── 2. La paleta ────────────────────────────────────────────────────────── */

/** El reescalado del ERP antes de detectar color: si pasa de 1200 px, se
 *  encoge para caber en 700 × 700 (`ImageColorDetector.GetColorPalette`).
 *  Se replica porque cambia qué colores dominan. */
export const LIMITE_ANTES_DE_ENCOGER = 1200;
export const LADO_AL_ENCOGER = 700;

export function ladoParaPaleta(ancho: number, alto: number): { ancho: number; alto: number } {
  if (ancho <= LIMITE_ANTES_DE_ENCOGER && alto <= LIMITE_ANTES_DE_ENCOGER) return { ancho, alto };
  const factor = Math.min(LADO_AL_ENCOGER / ancho, LADO_AL_ENCOGER / alto);
  // El ERP TRUNCA aqui, no redondea: un pixel de diferencia cambia la paleta.
  return tamanoParaDetectar(ancho, alto);
}

/* LA PALETA APROXIMADA POR CUBOS SE FUE, y conviene saber por qué.
 *
 * Aquí vivía una agrupación por cubos ordenada por frecuencia: daba colores
 * parecidos a los del ERP pero **no los mismos**. Ya no hace falta aproximar:
 * `src/lib/colorthief.ts` es el puerto del algoritmo real —ColorThief con
 * cuantización por corte de mediana, tal como lo llama `ImageColorDetector`—,
 * así que la sugerencia de hilos coincide con la de allá.
 *
 * Dos cosas que el puerto destapó y que NO son defectos nuestros:
 *
 *  1. El ERP propone hilos fantasma. Una imagen de un solo color rojo, pidiendo
 *     cinco hilos, devuelve rojo Y NEGRO: el negro sale de cajas vacías que
 *     promedian casi-negro y se llevan lugares de la lista.
 *  2. El primer color de la paleta NO es el más frecuente. El orden final es
 *     por conteo × volumen, no por población. Con dos tercios rojo y un tercio
 *     azul, el ERP devuelve el azul primero. Rotularlo como "color dominante"
 *     sería mentir igual que allá.
 */

/* ── 3. El PNG que el ERP guarda ─────────────────────────────────────────── */

/** 350 PX ES REAL, Y NO ES UN ERROR NUESTRO. LA HISTORIA, CORREGIDA.
 *
 * Primero se creyó que el tope de 350 px era una confusión: haber tomado el
 * lienzo donde el ERP mide por el formato del arte guardado. La medición de 210
 * logotipos reales del blob de producción desmintió esa explicación, y lo que
 * salió es más interesante — HAY DOS ARCHIVOS POR LOGOTIPO, con dos caminos
 * distintos (`conocimiento/logotipo/02-almacenamiento-y-formato.md` §3.5, §4 y
 * §5.3, y `datos-reales/negocio/arte-logotipo-erp.json`):
 *
 *   · `<sucursal>\<clave>.jpg` — EL ARTE CRUDO que sube mostrador. Ese SÍ pasa
 *     por `UscManualMedidas.cs:202` (`NuevoTamanoImg(350, …)`) y ese SÍ queda
 *     guardado reescalado a ~350 px de lado. Para ese archivo, 350 no es un
 *     lienzo de paso: es el formato final.
 *   · `<clave>.png` — LA MUESTRA YA DIGITALIZADA que deposita diseño/bordados.
 *     El ERP no la genera: solo comprueba que exista. Nunca pasa por ese
 *     reescalado, y por eso viene con canal alfa y a resolución alta.
 *
 * El blob público que consumimos —`urlArteLogo` en `logos-norte-url.ts`, que
 * arma `<CLAVE>.png` sin carpeta de sucursal— sirve EL SEGUNDO. Es el que
 * medimos y el que replicamos, porque es el que se ve como un logotipo
 * terminado y es el que el cliente reconoce como suyo.
 *
 * QUÉ SIGNIFICA ESO PARA ESTE ARCHIVO. Producir PNG con alfa a resolución alta
 * no corrige un incumplimiento: nos pone a generar el entregable de
 * diseño/bordados en lugar del crudo de mostrador. Es una decisión de producto
 * —y la buena, porque es el trabajo que de verdad ahorra tiempo—, pero no se
 * puede contar como "arreglamos un bug del formato".
 *
 * ESTA CONSTANTE SE QUEDA EN 350 y sigue siendo el lienzo de MEDICIÓN: aquí se
 * marcan los puntos del contorno y de aquí sale el centimetraje. Cambiarla
 * cambiaría la medida en centímetros, que es harina de otro costal. La
 * resolución de SALIDA vive en `LADO_MAXIMO_DEL_ARTE`, más abajo. */
export const LADO_DEL_ERP = 350;

/** EL TOPE DE RESOLUCIÓN DEL ARTE ENTREGADO — no el lienzo de medición de
 *  arriba, sino el tamaño real del PNG que sale.
 *
 * Medido sobre 210 logotipos reales del blob de producción
 * (`datos-reales/negocio/arte-logotipo-erp.json`): el lado mayor va de 156 a
 * 8 787 px, con mediana 1 440 y p75 en 2 450.
 *
 * NO SE PONE EN EL MÁXIMO OBSERVADO, y la razón no es económica. Esos 8 787 px
 * son de arte que sale del software de digitalizado de diseño/bordados; lo
 * nuestro entra como una foto de celular o una captura de WhatsApp, y AMPLIAR
 * una imagen no le agrega detalle: le agrega peso y le pone los bordes
 * borrosos. El tope existe para no inflar, no para no recortar.
 *
 * 4 000 px cubre holgadamente el p75 real (2 450) y deja pasar sin tocar
 * cualquier arte que llegue ya grande. Lo que caiga por encima se reduce, y
 * reducir un arte de 8 000 px a 4 000 no le quita nada que un bastidor de 13 cm
 * pueda bordar. */
export const LADO_MAXIMO_DEL_ARTE = 4000;

export type ImagenLista = {
  /** El PNG listo, como data URL. Con canal alfa: el fondo es transparente,
   *  no blanco — igual que el arte real del ERP (ver la tabla del encargo:
   *  las cuatro esquinas de los diez logotipos medidos son `0,0,0,0`). */
  png: string;
  ancho: number;
  alto: number;
};

/** Recorta al contorno, LE QUITA EL FONDO de verdad —transparente, no
 *  pintado— y entrega el PNG con alfa que es el contrato real del arte del
 *  ERP (ver la tabla del encargo: los diez logotipos medidos son PNG con
 *  fondo transparente y margen cero, de 266 a 2407 px de lado).
 *
 * El recorte es al RECTÁNGULO que encierra el contorno, igual que el botón
 * *Recortar* del ERP: el polígono se conserva aparte, con toda su precisión.
 *
 * ESTO VA MÁS ALLÁ DEL ERP, Y ES UNA DECISIÓN NUESTRA. QUE QUEDE DICHO.
 *
 * El ERP NO le quita el fondo a nada al vuelo. Su botón *Recortar*
 * (`ManualMedidasEditor.cs:2495-2522`, citado en
 * `conocimiento/logotipo/00-REPORTE.md:45-53`) recorta el recuadro del polígono
 * y ya: en todo el código del NT no hay un `FillPolygon` ni un
 * `MakeTransparent`. Allá lo que persiste con valor es el POLÍGONO, no la
 * imagen recortada — pero el ARTE que sí queda guardado en el blob (el que se
 * midió pixel a pixel para este encargo) SÍ es PNG con alfa y margen cero, así
 * que hacerlo aquí no inventa un formato: reproduce el que ya usan.
 *
 * Entonces esto no corrige un incumplimiento: agrega, con el formato correcto,
 * una capacidad que el flujo de captura en vivo del ERP no tiene. Se deja
 * escrito aquí porque la regla del proyecto es que se pueda distinguir de un
 * vistazo qué es fidelidad al ERP y qué es decisión propia. El polígono —lo
 * único que allá manda para medir— sale idéntico con fondo o sin él, así que
 * quitarlo no puede romper nada del lado del NT.
 *
 * POR QUÉ RECORTAR NO ERA QUITAR EL FONDO, Y POR QUÉ SE NOTABA.
 *
 * Recortar al recuadro deja fuera el margen vacío, pero NO toca lo que hay
 * dentro del recuadro: el cielo detrás de un logotipo redondo, la sombra de la
 * playera fotografiada, la cuadrícula del papel. La máscara existía desde
 * antes, pero solo se usaba para trazar el contorno. Resultado: el sistema
 * decía "se separó el logotipo del fondo" y entregaba una imagen con su fondo
 * intacto — una promesa escrita que la imagen desmentía a simple vista.
 *
 * Aquí se aplica de verdad: cada píxel del recorte se consulta contra la
 * máscara y lo que es fondo se vuelve TRANSPARENTE (alfa a 0), no se pinta de
 * ningún color. El polígono seguía siendo correcto todo este tiempo; lo que
 * faltaba era que la imagen se pareciera a lo que el polígono ya decía.
 *
 * MARGEN CERO, DE VERDAD: después de poner el fondo transparente, el recorte
 * se vuelve a ajustar a la caja del contenido NO transparente que quedó —no a
 * la caja del contorno, que trae el halo del trazo. Es la diferencia entre
 * "0/0/0/0 en las esquinas" (el contrato real) y un PNG transparente con un
 * marco de aire alrededor, que sigue incumpliendo aunque ya no tenga fondo
 * blanco.
 *
 * LOS BORDES QUEDAN DUROS, y eso es una decisión, no un descuido. La máscara es
 * booleana —cada píxel es logotipo o es fondo—, así que el contorno sale
 * escalonado en las diagonales y el alfa salta de 0 a 255 sin medias tintas.
 * Suavizarlo pediría una máscara con medios tonos, y eso cambia qué colores lee
 * la detección de hilos: un borde difuminado inventa tonos intermedios entre
 * el logotipo y lo que sea que haya detrás en la tela que NINGÚN hilo va a
 * bordar. Vale más un borde duro y honesto. PENDIENTE DE CONFIRMAR con bordado
 * si prefieren el suavizado.
 *
 * SIN FONDO AL APLANAR: la vieja `FONDO_AL_APLANAR` (blanco) existía porque el
 * JPEG no admite alfa y dejaba el sobrante en negro. Con PNG esa razón
 * desaparece: el fondo se queda transparente, punto. Si algún consumidor de
 * este arte necesita un fondo opaco para mostrarlo (por ejemplo pintarlo sobre
 * blanco en una vista previa), es ese consumidor el que aplana al momento de
 * dibujar — el arte que se guarda va con alfa, como el del ERP.
 */
export async function prepararParaElErp(
  src: string,
  caja: { x: number; y: number; ancho: number; alto: number },
  /** EL TOPE DE RESOLUCIÓN DE SALIDA — no el lienzo de medición. Ver
   *  `LADO_MAXIMO_DEL_ARTE` arriba: es a propósito un número distinto de
   *  `LADO_DEL_ERP`, para que nadie vuelva a usar el del lienzo como si fuera
   *  el del arte guardado. */
  ladoMaximo: number = LADO_MAXIMO_DEL_ARTE,
  /** La máscara del lienzo de trabajo y el recuadro EN ESE lienzo. Van juntas
   *  porque una sin la otra no ubica nada: la máscara está en coordenadas del
   *  lienzo de 350 px y el recorte se hace sobre el arte a tamaño real. */
  recorte?: {
    mascara: Mascara;
    cajaTrabajo: { x: number; y: number; ancho: number; alto: number };
  },
): Promise<ImagenLista> {
  const img = await cargarImagen(src);

  /* Solo se reduce si el recorte excede el tope; nunca se agranda. El arte
   * sale a su tamaño natural —el del recorte sobre la imagen ORIGINAL, no
   * sobre el lienzo de 350 px— salvo que ese natural sea mayor al tope. */
  const factor = Math.min(
    ladoMaximo / Math.max(1, caja.ancho),
    ladoMaximo / Math.max(1, caja.alto),
    1,
  );
  const ancho = Math.max(1, Math.round(caja.ancho * factor));
  const alto = Math.max(1, Math.round(caja.alto * factor));

  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  /* Nada de pintar fondo antes: el canvas nace transparente (alfa 0 en todos
   * lados) y así se queda donde el dibujo no lo cubra. */
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, caja.x, caja.y, caja.ancho, caja.alto, 0, 0, ancho, alto);

  if (recorte) {
    const { mascara, cajaTrabajo } = recorte;
    const datos = ctx.getImageData(0, 0, ancho, alto);
    const d = datos.data;

    for (let oy = 0; oy < alto; oy += 1) {
      /* El centro del píxel, no su esquina: con el borde se pierde media
       * columna de logotipo en cada orilla del recorte. */
      const wy = Math.round(cajaTrabajo.y + ((oy + 0.5) * cajaTrabajo.alto) / alto);
      if (wy < 0 || wy >= mascara.alto) continue;
      for (let ox = 0; ox < ancho; ox += 1) {
        const wx = Math.round(cajaTrabajo.x + ((ox + 0.5) * cajaTrabajo.ancho) / ancho);
        if (wx < 0 || wx >= mascara.ancho) continue;
        if (mascara.tinta(wy * mascara.ancho + wx)) continue;
        /* Es fondo: transparente, no pintado. Antes aquí se escribía el color
         * de aplanado; ahora solo se apaga el alfa y se deja el RGB como
         * estaba (no importa: con alfa 0 no se ve ni se guarda con peso). */
        d[(oy * ancho + ox) * 4 + 3] = 0;
      }
    }
    ctx.putImageData(datos, 0, 0);
  }

  /* MARGEN CERO: se recorta otra vez, ahora a la caja real del contenido NO
   * transparente que quedó tras aplicar la máscara — no a la caja del
   * contorno con su halo. Es el mismo criterio que dio 0/0/0/0 en las diez
   * esquinas medidas. */
  const cajaFinal = cajaDelContenido(ctx.getImageData(0, 0, ancho, alto)) ?? {
    x: 0,
    y: 0,
    ancho,
    alto,
  };
  let salida = c;
  const { x, y, ancho: anchoFinal, alto: altoFinal } = cajaFinal;
  if (x !== 0 || y !== 0 || anchoFinal !== ancho || altoFinal !== alto) {
    salida = document.createElement("canvas");
    salida.width = anchoFinal;
    salida.height = altoFinal;
    salida.getContext("2d")!.drawImage(c, x, y, anchoFinal, altoFinal, 0, 0, anchoFinal, altoFinal);
  }

  return { png: salida.toDataURL("image/png"), ancho: salida.width, alto: salida.height };
}

/** La caja que encierra los píxeles con algo de alfa —el contenido real,
 *  después de que el fondo ya se apagó a transparente—. `null` cuando la
 *  imagen quedó enteramente transparente (no debería pasar con un contorno
 *  válido, pero una imagen vacía no puede recortarse a un rectángulo negativo). */
function cajaDelContenido(
  datos: ImageData,
): { x: number; y: number; ancho: number; alto: number } | null {
  const { data: d, width: ancho, height: alto } = datos;
  let minX = ancho;
  let minY = alto;
  let maxX = -1;
  let maxY = -1;
  for (let py = 0; py < alto; py += 1) {
    for (let px = 0; px < ancho; px += 1) {
      if ((d[(py * ancho + px) * 4 + 3] ?? 0) === 0) continue;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, ancho: maxX - minX + 1, alto: maxY - minY + 1 };
}

/** Cuánto se agranda la vista bordada. La textura es para MIRARLA, no para
 *  bordarla: a 1 200 px de lado se ve la puntada con detalle de sobra y el
 *  cálculo baja de segundos a décimas. El arte que viaja al ERP sigue siendo el
 *  de `LADO_MAXIMO_DEL_ARTE`, intacto. */
export const LADO_DE_LA_VISTA_BORDADA = 1200;

/** EL MISMO ARTE, PERO CON PUNTADA.
 *
 * POR QUÉ SE CALCULA AQUÍ Y NO EN LA PANTALLA QUE LO ENSEÑA.
 *
 * Se pidió que al oprimir AJUSTAR LOGOTIPO el resultado ya traiga su efecto de
 * bordado, para que al llegar a los hilos se vea bordado de verdad y no un
 * recorte plano. Si cada pantalla lo calculara por su cuenta, el mismo arte se
 * texturizaría tres veces —en los hilos, en el corte, en la prenda— y, peor,
 * podrían salir distintas entre sí. Se hace una vez, al ajustar, y viaja con el
 * resultado.
 *
 * Y SE ENSEÑA TEXTURIZADO, PERO SE MIDE LIMPIO. Esta imagen NO sustituye a
 * `lista`: la detección de hilos tiene que leer el arte plano, porque la
 * puntada agrega sombras y luces por diseño —ese es su punto— y sobre esos
 * tonos inventados el sistema propondría hilos que nadie pidió. Dos imágenes,
 * dos usos, y ninguna de las dos hace el trabajo de la otra.
 *
 * ES UNA VISTA PARA FIRMAR, NO EL ARCHIVO QUE VIAJA. Ver la cabecera de
 * `bordado-render.ts`. Al ERP se le manda `lista`.
 *
 * Si algo falla —un canvas que no da contexto, una imagen que no decodifica—
 * devuelve `null` y no truena: el resultado sigue siendo válido sin su vista
 * bordada, solo que la pantalla enseñará el recorte plano. */
/** Píxeles en crudo, como los deja el pipeline (`ImagenRgba`): se aceptan
 *  para no codificar a PNG y volver a decodificar sólo para texturizar. */
export type PixelesParaBordar = {
  data: ArrayLike<number>;
  width: number;
  height: number;
};

/** EXPORTADA: es la única vista con puntada del proyecto. `preparar-logotipo.ts`
 *  la usa con los píxeles del logotipo final en vez de tener su propia copia;
 *  dos copias del mismo núcleo acabarían dando dos puntadas distintas. */
export async function conTexturaDeBordado(
  entrada: ImagenLista | PixelesParaBordar,
): Promise<ImagenLista | null> {
  try {
    let img: CanvasImageSource;
    let anchoOrigen: number;
    let altoOrigen: number;
    if ("png" in entrada) {
      img = await cargarImagen(entrada.png);
      anchoOrigen = entrada.ancho;
      altoOrigen = entrada.alto;
    } else {
      /* `lienzo.ts`: también corre dentro del worker del pipeline. */
      const origen = crearLienzo(entrada.width, entrada.height);
      const co = contexto2D(origen);
      if (!co) return null;
      co.putImageData(
        new ImageData(new Uint8ClampedArray(entrada.data), entrada.width, entrada.height),
        0,
        0,
      );
      img = origen;
      anchoOrigen = entrada.width;
      altoOrigen = entrada.height;
    }
    const factor = Math.min(1, LADO_DE_LA_VISTA_BORDADA / Math.max(anchoOrigen, altoOrigen, 1));
    const ancho = Math.max(1, Math.round(anchoOrigen * factor));
    const alto = Math.max(1, Math.round(altoOrigen * factor));

    const c = crearLienzo(ancho, alto);
    const ctx = contexto2D(c, { willReadFrequently: true });
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, ancho, alto);

    const datos = ctx.getImageData(0, 0, ancho, alto);
    /* Se escribe DENTRO del `ImageData` que ya devolvió el canvas: el
     * `Uint8ClampedArray` que exige el DOM no es el mismo tipo que el que
     * produce un módulo puro, y `.set()` copia los bytes sin pelearse con esa
     * diferencia. */
    datos.data.set(texturaDePuntada(datos));
    ctx.putImageData(datos, 0, 0);

    return { png: await lienzoADataUrlPng(c), ancho, alto };
  } catch {
    return null;
  }
}

/* ── 4. El botón: todo el pipeline de un jalón ───────────────────────────── */

export type Encargo = {
  /** Qué técnica se eligió. Cambia los umbrales de tamaño. */
  tipo: TipoLogotipo;
  /** En qué aro se va a montar. De él sale la conversión a centímetros.
   *  "auto" elige el más chico donde quepa, que es lo que hace el ERP
   *  (`this.aro = listArosPosc.Min()`) y la misma idea que la regla del área
   *  más pequeña: trabajar contra lo más restrictivo. */
  aro: number | "auto";
  /** El catálogo de hilos. Vacío mientras no llegue de sistemas: entonces no
   *  se sugiere ninguno y se dice por qué. */
  catalogoHilos: readonly Hilo[];
  cuantosHilos?: number;
  /* Lo que escribio quien atiende en el cuadro de observaciones. Se lee,
   * se clasifica en tareas y se aplica ANTES de medir, para que la medida
   * salga del arte ya ajustado y no del que llego.
   * Ver src/lib/logo-observaciones.ts */
  observaciones?: string;
  /** Como se va a llamar el logotipo. El ERP lo exige: es el unico hilo
   *  para volver a encontrarlo despues (R14). */
  descripcion?: string;
  /** El nombre de la tecnica tal como esta en el catalogo: "Bordado",
   *  "Gorra", "Impreso"... El ERP filtra por su PRIMERA LETRA. */
  tecnica?: string;
  /** Si el logotipo lleva relieve 3D. En el ERP no se teclea: se deduce de
   *  si alguna posicion elegida trae "3D" en su especificacion. Con este
   *  dato, Gorra/Chico deja de ser ambigua y la clave se resuelve sola. */
  tresD?: boolean;
  /** DÓNDE va el bordado, por su clave del catálogo real. Manda sobre el aro:
   *  en un pecho no se puede montar un bastidor de 28 cm por más grande que
   *  sea el arte. Sin esto, la medida sale creíble y falsa. */
  posicionClave?: string;
  /* SOLO EL ARTE: recorta, quita el fondo y traza el contorno, y NO escribe en
   * la bitácora ni el aro ni los centímetros.
   *
   * Existe por una contradicción que se veía en pantalla. El arte se prepara
   * solo en cuanto entra —eso está bien: lo que se borda es el recorte, no el
   * margen—, y esa corrida dejaba en la bitácora «Se monta en el aro de 11 cm»
   * y «Medido: 4.3 × 3.4 cm en el aro 11». Esos dos números salen del tamaño
   * en PIXELES del archivo, que no es una decisión de nadie: la medida de
   * verdad la deciden la posición, la talla y el tamaño que se elige en el
   * estudio, y ahí el mismo logotipo quedaba en 10.2 × 8.0 cm dentro de un aro
   * de 13. El desglose «Qué se le hizo al arte» desmentía, cuatro renglones
   * más abajo, la respuesta que encabeza la pantalla.
   *
   * Con esto la bitácora de la preparación habla solo de lo que la preparación
   * de verdad hizo. La medida tiene un único dueño. */
  soloElArte?: boolean;
};

export type Resultado = {
  /** La original, intacta. R13: nunca se sobrescribe. */
  original: string;
  /** Con qué técnica se ajustó. Va aquí porque el alta del ERP la manda como
   *  TEXTO y hay que poder reconstruir la cadena exacta del catálogo. */
  tipo: TipoLogotipo;
  /** Cómo lo nombró quien atiende. No es el nombre del archivo: es el único
   *  hilo para volver a encontrar el logotipo después (R14). */
  descripcion: string;
  lista: ImagenLista | null;
  vertices: Punto[];
  segmentos: Segmento[];
  anchoCm: number | null;
  altoCm: number | null;
  idTamano: ReturnType<typeof derivarTamano>;
  hilos: Hilo[];
  confianza: number;
  dudas: { id: string; que: string }[];
  /** Cada paso, en orden, para poder contestar qué le hicimos a la imagen. */
  bitacora: string[];
  /** Lo que se pidio por escrito y que se hizo con cada cosa. */
  encargos: Encargos | null;
  /** El arte ya con las observaciones aplicadas, antes de recortar. */
  ajustado: string | null;
  /** El contorno tal como se detecto sobre la foto, antes de encajarlo. Es el
   *  que se dibuja encima de la imagen: los de `vertices` ya vienen a la escala
   *  a la que se va a bordar, que no es la de la foto. */
  verticesTrazados: Punto[];
  /** Cuanto hubo que reducir el arte para que cupiera, y contra que tope.
   *  `null` cuando no se pudo elegir aro. */
  encaje: Encaje | null;
  /** EL MISMO ARTE, CON EFECTO DE BORDADO. Para enseñarlo —en los hilos, en el
   *  corte, en la prenda—, nunca para medirlo ni para mandarlo: al ERP va
   *  `lista`. `null` si la textura no se pudo calcular; la pantalla cae
   *  entonces al recorte plano. Ver `conTexturaDeBordado`. */
  bordado: ImagenLista | null;
  /** El aro en el que se montó, elegido o automático. */
  aro: number | null;
  /** Lo que el ERP rechazaría de este logotipo. Vacío = pasa limpio. */
  reparos: FaltaAlta[];
  /** La clave del renglon de precio tecnica x tamano, resuelta sola cuando
   *  hay una sola candidata. Es el paso que hoy se teclea a mano. */
  claveTamano: ResolucionClaveTamano | null;
  /** El indice de la sub-opcion del Mediano, cuando aplica. */
  opcionTamano: number | null;
  /** Lo que el pre-análisis vio en la foto antes de todo lo demás: veredicto,
   *  lo que corrigió (`hecho`), lo que hay que volver a tomar (`problemas`) y
   *  dónde está el logotipo (`diagnostico.logo.caja`, en píxeles de la foto
   *  ORIGINAL). Con `veredicto === "volver-a-tomar"` no se entrega arte:
   *  `lista` es `null`. `null` sólo si el pre-análisis no corrió. */
  preAnalisis: PreAnalisis | null;
};

/* EL TOPE DE LA POSICION, EN LA FORMA QUE ENTIENDE EL ENCAJE.
 *
 * `posicion-talla.ts` distingue cuatro modos de medida porque el ERP tabula
 * cuatro: diametro, ancho-y-alto, y las dos mixtas donde una dimension la pone
 * un aro y la otra un centimetraje. El encaje solo necesita saber CUANTO cabe,
 * asi que los dos mixtos se traducen al rectangulo que de verdad los limita:
 * el aro manda en su eje y el centimetraje en el otro. No se pierde nada -el
 * lado del aro sigue siendo el lado del aro- y se gana no tener que repetir la
 * tabla de modos en dos archivos. */
function maximoDelTope(tope: Tope | null, talla: string): Maximo | null {
  if (!tope) return null;
  /* El tope ya viene del modo del ERP (C_Diametro/V_Diametro). */
  const base = {
    talla,
    modoConfirmado: true,
    modoDelErp: tope.modo,
    incoherenciaDelErp: null,
  };
  switch (tope.modo) {
    case "diametro":
      return { modo: "diametro", aroCm: tope.aroCm, anchoCm: null, altoCm: null, ...base };
    case "ancho-y-alto":
      return {
        modo: "ancho-y-alto",
        aroCm: null,
        anchoCm: tope.anchoCm,
        altoCm: tope.altoCm,
        ...base,
      };
    case "diametro-en-ancho":
      return {
        modo: "ancho-y-alto",
        aroCm: null,
        anchoCm: tope.aroCm,
        altoCm: tope.altoCm,
        ...base,
      };
    case "diametro-en-alto":
      return {
        modo: "ancho-y-alto",
        aroCm: null,
        anchoCm: tope.anchoCm,
        altoCm: tope.aroCm,
        ...base,
      };
  }
}

/** ¿El arte llego como SVG? Solo se puede saber por el data URL o por la
 *  extension; un blob: sin tipo se trata como raster (avisa de mas, nunca de
 *  menos). */
function esSvg(src: string): boolean {
  return /^data:image\/svg\+xml/i.test(src) || /\.svg(?:[?#]|$)/i.test(src);
}

/** AJUSTAR LOGOTIPO.
 *
 * Todo lo que hoy se hace a mano entre WhatsApp, Paint y el Manual de medidas.
 * Nunca toca la imagen original. */
export async function ajustarLogotipo(src: string, encargo: Encargo): Promise<Resultado> {
  const bitacora: string[] = [];
  const dudas: { id: string; que: string }[] = [];

  const original = await cargarImagen(src);
  bitacora.push(`Imagen recibida, ${original.naturalWidth} × ${original.naturalHeight} px`);

  /* EL PRE-ANÁLISIS VA ANTES QUE TODO: una foto de celular trae mesa, sombra,
   * giro y perspectiva que el lienzo de 350 px mediría como si fueran logotipo.
   * Si la foto no alcanza, NO se sigue: se devuelve el diagnóstico con lo que
   * hay que volver a tomar y ningún arte, en vez de un logotipo alterado.
   * Import dinámico: `pre-analisis.ts` importa `LADO_DEL_ERP` de este archivo,
   * y uno estático cerraría el ciclo antes de que la constante exista. */
  const { prepararFoto } = await import("@/lib/vector/pre-analisis-navegador");
  const prep = await prepararFoto(src);
  const preAnalisis = prep.preAnalisis;
  bitacora.push(preAnalisis.resumen);
  if (preAnalisis.veredicto === "volver-a-tomar") {
    for (const p of preAnalisis.problemas) {
      if (p.volverATomar) dudas.push({ id: `foto-${p.id}`, que: p.volverATomar });
    }
    if (!dudas.length) {
      dudas.push({ id: "foto-no-alcanza", que: "Vuelve a tomar la foto del logotipo." });
    }
    return {
      original: src,
      tipo: encargo.tipo,
      descripcion: (encargo.descripcion ?? "").trim(),
      lista: null,
      vertices: [],
      segmentos: [],
      anchoCm: null,
      altoCm: null,
      idTamano: null,
      hilos: [],
      confianza: 0,
      dudas,
      bitacora,
      encargos: null,
      ajustado: null,
      verticesTrazados: [],
      encaje: null,
      bordado: null,
      aro: null,
      reparos: [],
      claveTamano: null,
      opcionTamano: null,
      preAnalisis,
    };
  }

  /* Las observaciones primero: lo que pidio quien atiende cambia el arte, y
   * todo lo demas —contorno, medida, tamano, hilos— tiene que salir del arte
   * YA ajustado. Medir antes seria medir algo que nadie va a bordar. */
  const encargos = encargo.observaciones?.trim() ? leerObservaciones(encargo.observaciones) : null;

  let trabajo = prep.src;
  if (encargos && hayQueComponer(encargos.ajustes)) {
    trabajo = (await componer(trabajo, encargos.ajustes)).dataUrl;
  }
  if (encargos) bitacora.push(resumenDeEncargos(encargos));

  const img = await cargarImagen(trabajo);

  /* ANTES DE MEDIR, SE LLEVA AL LIENZO DE TRABAJO DEL ERP.
   *
   * Sin esto la medida dependía del tamaño en píxeles del archivo: la misma
   * marca fotografiada con un celular nuevo medía el triple que con uno viejo,
   * y un arte de 3000 px daba un logotipo de noventa centímetros que no cabe en
   * ningún bastidor. El cliente no tiene por qué saber de resoluciones.
   *
   * El ERP hace exactamente esto: reescala a 350 px antes de trabajar
   * (`UscManualMedidas.cs:202`, `NuevoTamanoImg(350, ...)`), y sobre ESE lienzo
   * se marcan los puntos y sale la medida. Así el resultado es el mismo venga
   * de donde venga la foto. */
  const escala = Math.min(1, LADO_DEL_ERP / Math.max(img.naturalWidth, img.naturalHeight));
  const anchoTrabajo = Math.max(1, Math.round(img.naturalWidth * escala));
  const altoTrabajo = Math.max(1, Math.round(img.naturalHeight * escala));
  if (escala < 1) {
    bitacora.push(`Llevada al lienzo de trabajo: ${anchoTrabajo} × ${altoTrabajo} px`);
  }

  const c = document.createElement("canvas");
  c.width = anchoTrabajo;
  c.height = altoTrabajo;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, anchoTrabajo, altoTrabajo);
  const datos = ctx.getImageData(0, 0, c.width, c.height);

  /* SEPARAR EL LOGOTIPO DEL FONDO ES EL OFICIO, NO UN PASO PREVIO.
   *
   * El criterio viejo -"todo pixel que se parezca al color promedio de las
   * cuatro esquinas, con tolerancia 42"- funciona con un PNG limpio sobre
   * blanco y falla con lo que de verdad llega por WhatsApp, de dos maneras que
   * no se ven hasta que ya se prometio una medida:
   *
   *   · Un fondo con degradado o sombra no se quita, porque a la mitad de la
   *     imagen ya se alejo mas de 42 del color de las esquinas. El contorno
   *     entonces rodea la foto entera y la medida en centimetros sale inflada.
   *   · Un logotipo con blanco ADENTRO -una letra hueca, un circulo blanco- se
   *     perfora, porque el criterio es por color global y no distingue el
   *     blanco del fondo del blanco que es parte del arte.
   *
   * La inundacion desde el borde arregla las dos de raiz: es fondo lo que se
   * puede alcanzar caminando desde el marco de la imagen, y cada paso se
   * compara contra el pixel VECINO, no contra un color semilla. Asi un
   * degradado se recorre entero por suave que sea, y un blanco encerrado por
   * el logotipo nunca se alcanza. Ver src/lib/mascara.ts.
   *
   * `mascaraDeImagen` se queda como esta: es el criterio del ERP, y sigue
   * siendo el ultimo recurso dentro del modulo nuevo. */
  const separacion = separarDelFondo(datos);
  const mascara = mascaraDe(datos.width, datos.height, separacion.mascara);
  bitacora.push(
    separacion.metodo === "alfa"
      ? "El arte ya venía recortado del fondo"
      : separacion.metodo === "inundacion-desde-el-borde"
        ? "Se le quitó el fondo siguiéndolo desde las orillas, sin tocar los claros de adentro"
        : "Se separó el logotipo del fondo por color de las esquinas",
  );
  dudas.push(...separacion.dudas);

  /* El recorte que viaja al NT (opción B: hasta 50 puntos precisos; contorno-nt.ts). */
  const trazo = {
    ...contornoDe(mascara, TOPE_DE_PUNTOS_DEL_NT),
    vertices: recorteParaElNt(mascara),
  };
  bitacora.push(
    trazo.figuras > 1
      ? `Se encontraron ${trazo.figuras} piezas sueltas y se rodearon todas con ${trazo.vertices.length} puntos`
      : `Contorno trazado con ${trazo.vertices.length} puntos`,
  );

  const seguridad = confianzaDelTrazo(mascara, trazo.vertices, trazo.tolerancia);
  dudas.push(...seguridad.dudas);

  if (trazo.vertices.length < 3) {
    return {
      original: src,
      tipo: encargo.tipo,
      descripcion: (encargo.descripcion ?? "").trim(),
      lista: null,
      vertices: [],
      segmentos: [],
      anchoCm: null,
      altoCm: null,
      idTamano: null,
      hilos: [],
      confianza: 0,
      dudas,
      bitacora,
      encargos,
      ajustado: trabajo === src ? null : trabajo,
      verticesTrazados: trazo.vertices,
      encaje: null,
      bordado: null,
      aro: null,
      reparos: [],
      claveTamano: null,
      opcionTamano: null,
      preAnalisis,
    };
  }

  const xs = trazo.vertices.map((p) => p.x);
  const ys = trazo.vertices.map((p) => p.y);
  const caja = {
    x: Math.min(...xs),
    y: Math.min(...ys),
    ancho: Math.max(...xs) - Math.min(...xs),
    alto: Math.max(...ys) - Math.min(...ys),
  };
  bitacora.push(`Recortado a ${caja.ancho} × ${caja.alto} px, sin el margen vacío`);

  /* El aro se elige solo cuando se pide: se mide primero con el mas grande
   * —para tener una medida real en centimetros— y de ahi se baja al mas chico
   * donde el logotipo quepa. Es lo que hace el ERP tomando el minimo de los
   * aros de las posiciones elegidas, Y ESA ULTIMA PARTE ES LA QUE FALTABA: sin
   * mirar la posicion, un arte grande terminaba en el aro de 28 cm, que solo
   * se monta en una espalda. En un pecho topa en 13 y en una manga en 11. */
  const tope = encargo.posicionClave ? topeDeLaPosicionElegida(encargo.posicionClave) : null;
  if (encargo.posicionClave && tope && !encargo.soloElArte) {
    bitacora.push(`Posicion elegida: ${describirTope(tope)}`);
  }

  let aro: number | null = encargo.aro === "auto" ? null : encargo.aro;
  let motivoDelAro: string | null = null;
  if (encargo.aro === "auto") {
    const conElGrande = medidasDe(trazo.vertices, 28);
    if (!conElGrande) {
      aro = null;
    } else {
      const elegido = aroParaLaPosicion(tope, Math.hypot(conElGrande.anchoCm, conElGrande.altoCm));
      /* CON POSICION CONOCIDA, EL ARO MAS GRANDE QUE ELLA ADMITE (decision de
       * Diego, 2026-10-02, `conocimiento/negocio/pendientes.md`): no hay tamano
       * fijo, la posicion pone el tope y el logotipo va lo mas grande posible
       * dentro de el. «El mas chico donde cabe» montaba un logo chico de pecho
       * en el aro de 5.5 y el encaje lo llenaba a 5.5, no a 13. Sin posicion no
       * hay tope que llenar y se queda la regla de siempre. */
      aro = tope ? (aroMaximoDe(tope) ?? elegido.aro) : elegido.aro;
      /* EL MOTIVO SE GUARDA, NO SE DICE TODAVIA.
       *
       * `aroParaLaPosicion` mide el arte TAL COMO LLEGO y, si pide mas de lo
       * que la posicion admite, devuelve el motivo de siempre: "hay que bajarle
       * el tamano o cambiar de posicion". Eso era cierto cuando el sistema no
       * sabia bajarle el tamano. Ahora lo sabe -es justo lo que hace el encaje,
       * tres bloques mas abajo-, asi que decirlo aqui dejaba la pantalla con dos
       * renglones que se desmienten: "Se redujo al 86 % para que quepa" arriba,
       * y "hay que bajarle el tamano" abajo. La vendedora no tiene por que
       * arbitrar cual de los dos es verdad.
       *
       * Se guarda, y se dice SOLO si el encaje no pudo. */
      motivoDelAro = elegido.motivo ?? null;
      if (aro && !encargo.soloElArte) {
        bitacora.push(
          tope
            ? `Se monta en el aro de ${aro} cm, el mas grande que admite esta posicion`
            : `Se monta en el aro de ${aro} cm, el mas chico donde cabe`,
        );
      }
    }
  } else if (tope) {
    /* El aro lo eligio una persona: no se le cambia, pero si no se puede montar
     * en esa posicion hay que decirlo antes de prometer la medida. */
    const admitido = aroMaximoDe(tope);
    if (admitido !== null && encargo.aro > admitido) {
      dudas.push({
        id: "aro-no-va-en-la-posicion",
        que: `El aro de ${encargo.aro} cm no se puede montar en esta posicion: el mas grande que entra es el de ${admitido} cm (${describirTope(tope)}).`,
      });
    }
  }

  /* ── EL PASO QUE FALTABA: ENCAJAR ─────────────────────────────────────────
   *
   * Hasta aqui el sistema media y, si no cabia, lo declaraba: "El logotipo no
   * cabe en el aro de 13 cm. Hay que montarlo en uno mas grande o achicarlo."
   * Achicarlo es EXACTAMENTE lo que un taller de bordado hace con el arte, y
   * es lo que este producto existe para hacer solo.
   *
   * Y no era un caso raro. La cuenta: el arte se lleva a un lienzo de 350 px de
   * lado, la medida sale de dividir la caja entre la holgura del aro, y el aro
   * de 13 tiene holgura 32 px/cm. Un arte que llena el lienzo da 10.9 x 10.9 cm
   * -diagonal 15.4 cm- contra un aro de 13. O sea que CUALQUIER arte que llenara
   * el encuadre se rechazaba, viniera de donde viniera. No fallaba con los logos
   * dificiles: fallaba con todos.
   *
   * El contorno encajado es el que manda de aqui en adelante -medida, tamano,
   * clave de precio, XML-, porque es el que describe lo que la maquina va a
   * bordar. La CAJA DEL RECORTE se queda con la del trazo original a proposito:
   * el recorte sirve para quitar el margen vacio del arte, no para cortarle
   * pedazos al logotipo porque se mande bordar mas chico. */
  /* PENDIENTE DECLARADO · IMPRESO Y VINIL TODAVIA SE MIDEN CON ARO.
   *
   * El ERP mide con AREA -un recuadro del catalogo- cuando el logotipo es
   * Impresion (3) o Vinil (8), y con ARO en los otros seis tipos
   * (`UscManualMedidas.cs:66-77`). La regla ya esta implementada y probada en
   * `src/lib/area-de-medida.ts` y `encajarEnElAro` ya sabe encajar en un
   * recuadro -restringiendo ancho y alto por separado, no la diagonal-, con 40
   * aserciones que demuestran que el MISMO arte da 20.0 x 20.0 cm como Impreso
   * y 9.1 x 9.1 cm como Bordado.
   *
   * Lo que falta es conectarla AQUI, y no se hizo a medias a proposito: el
   * camino de area no solo cambia la medida, tambien deja sin sentido al aro en
   * `faltaParaSolicitar` (`logo-alta.ts`), que hoy revisa `cabeEnElAro` y
   * `holguraDeAro` para todos los tipos. Cablear la medida sin cablear esa
   * revision dejaria a un impreso midiendose bien y rechazandose por un
   * bastidor que nunca se le va a montar -dos verdades otra vez-. Se hace
   * completo o no se hace.
   *
   * Mientras tanto, Impreso y Vinil se siguen midiendo con aro, que es lo que
   * hacian antes: no se empeora nada, y queda dicho que no es lo que el ERP
   * hace. */
  const maximoDePosicion = maximoDelTope(tope, "—");
  const encaje: Encaje | null =
    aro !== null
      ? encajarEnElAro({
          vertices: trazo.vertices,
          aro,
          maximo: maximoDePosicion,
          /* Cuantos pixeles del archivo hay en cada pixel del lienzo de 350:
           * con eso el encaje sabe si, al agrandar, el arte se queda corto de
           * resolucion. Un SVG no tiene pixeles que perder: no se manda. */
          ...(esSvg(src) ? {} : { pxDeOrigenPorPxDelLienzo: 1 / escala }),
        })
      : null;

  if (encaje?.nota) bitacora.push(encaje.nota);
  if (encaje?.avisoDeResolucion) bitacora.push(encaje.avisoDeResolucion);
  if (encaje?.imposible) dudas.push({ id: "no-se-pudo-encajar", que: encaje.imposible });

  /* Y ahora si: el aviso de que el arte pedia mas de lo que la posicion admite
   * solo sobrevive si el encaje no lo resolvio. Cuando lo resolvio, lo que hay
   * que contar es lo que se hizo -esa linea ya esta en la bitacora-, no un
   * problema que dejo de existir hace tres lineas. */
  if (motivoDelAro && (!encaje || encaje.imposible)) {
    dudas.push({ id: "aro-no-cabe", que: motivoDelAro });
  }

  /* Encajado si se pudo; el trazo tal cual si el encaje no fue posible -asi la
   * pantalla sigue enseniando el contorno y la medida real, que es lo que
   * permite entender por que no se pudo. */
  const contorno =
    encaje && !encaje.imposible && encaje.vertices.length >= 3 ? encaje.vertices : trazo.vertices;

  const medidas = aro !== null ? medidasDe(contorno, aro) : null;
  if (!medidas) {
    dudas.push({
      id: "aro-desconocido",
      que:
        aro === null
          ? "El logotipo no cabe en ninguno de los aros del área de bordado."
          : `El aro ${aro} no es uno de los que el sistema sabe convertir a centímetros.`,
    });
  } else {
    if (!encargo.soloElArte) {
      bitacora.push(`Medido: ${medidas.anchoCm} × ${medidas.altoCm} cm en el aro ${aro}`);
    }
    const noCabe = noCabeEnLaPosicion(tope, medidas.anchoCm, medidas.altoCm);
    if (noCabe) dudas.push({ id: "no-cabe-en-la-posicion", que: noCabe });
  }

  const idTamano = medidas ? derivarTamano(medidas.anchoCm, medidas.altoCm, encargo.tipo) : null;
  if (medidas && !idTamano) {
    dudas.push({
      id: "sin-tamano",
      que: "Esa medida no cae en ningún tamaño del catálogo para esta técnica.",
    });
  }

  /* La clave del renglon de precio. En el proceso real esto se teclea a mano;
   * aqui se resuelve sola cuando el catalogo deja una sola candidata, y cuando
   * hay varias se devuelven con su precio para preguntar — elegir la primera
   * seria repetir el defecto que ya costo cobrar un bordado mediano al precio
   * del chico. */
  const clave =
    idTamano && encargo.tecnica
      ? claveDeTamano(encargo.tecnica, idTamano, { tresD: encargo.tresD })
      : null;
  if (clave?.estado === "resuelta") bitacora.push(`Clave del tamano: ${clave.clave}`);

  const subOpcion =
    idTamano && encargo.tecnica && medidas
      ? opcionTamano(encargo.tecnica, idTamano, medidas.anchoCm, medidas.altoCm)
      : null;

  /* La paleta sale del MISMO algoritmo que el ERP —ColorThief con corte de
   * mediana, colorCount 255, quality 10, ignoreWhite false— y sobre la imagen
   * COMPLETA, no solo sobre el logotipo: alla se manda el bitmap del control
   * tal cual. Limitarla a la mascara daria mejores colores y dejaria de
   * coincidir, que es justo lo que no queremos. */
  const paleta = paletaDelErp(datos.data, datos.width, datos.height, 12);
  const hilos = hilosDePaleta(paleta, encargo.cuantosHilos ?? 5, encargo.catalogoHilos);
  if (encargo.catalogoHilos.length === 0) {
    dudas.push({
      id: "sin-catalogo-hilos",
      que: "Todavía no tenemos el catálogo de colores de hilo: los colores se eligen a mano.",
    });
  } else {
    bitacora.push(`${hilos.length} colores de hilo propuestos`);
  }

  /* Lo ultimo: pasarlo por lo que el ERP revisaria. Si algo de aqui bloquea,
   * no se presenta como resuelto aunque el trazo haya salido limpio. */
  const reparos =
    aro === null
      ? []
      : faltaParaSolicitar({
          tipo: encargo.tipo,
          aro,
          anchoCm: medidas?.anchoCm ?? null,
          altoCm: medidas?.altoCm ?? null,
          vertices: contorno,
          hilos,
          descripcion: encargo.descripcion?.trim() || "(por nombrar)",
        });
  for (const r of reparos.filter((x) => x.bloquea)) dudas.push({ id: r.id, que: r.que });

  /* La caja está en coordenadas del lienzo de trabajo; el recorte se hace sobre
   * el arte a su tamaño real para no perder definición. */
  const cajaReal = {
    x: caja.x / escala,
    y: caja.y / escala,
    ancho: caja.ancho / escala,
    alto: caja.alto / escala,
  };
  /* Van dos números de 350 en este archivo y NO son el mismo: aquí NO se pasa
   * `LADO_DEL_ERP` — ese es el lienzo de medición de arriba. Aquí se deja el
   * default (`LADO_MAXIMO_DEL_ARTE`), que es el tope del arte guardado. */
  const lista = await prepararParaElErp(trabajo, cajaReal, undefined, {
    mascara,
    cajaTrabajo: caja,
  });
  bitacora.push(
    `Preparado el PNG del sistema: ${lista.ancho} × ${lista.alto} px, con fondo transparente y margen cero`,
  );

  const bordado = await conTexturaDeBordado(lista);
  if (bordado) {
    bitacora.push(
      `Vista con efecto de bordado: ${bordado.ancho} × ${bordado.alto} px, para revisar la puntada`,
    );
  }

  return {
    original: src,
    tipo: encargo.tipo,
    descripcion: (encargo.descripcion ?? "").trim(),
    lista,
    /* EL CONTORNO QUE VIAJA ES EL ENCAJADO. Es el que describe lo que la
     * maquina va a bordar y del que sale la medida en centimetros; mandar el
     * trazo original seria mandar a bordar el tamano que el sistema acaba de
     * decidir que no cabe. */
    vertices: contorno,
    /* LO QUE LLEGA AL NT: los mismos vértices, colocados en su lienzo de 500
     * (contorno-nt.ts). Sin aro conocido, los del lienzo de trabajo. */
    segmentos:
      aro !== null && contornoParaElNt(contorno, aro).length
        ? comoSegmentos(contornoParaElNt(contorno, aro))
        : segmentosDe(contorno),
    /* Y el trazado original se conserva aparte: es el que hay que dibujar
     * encima de la foto para ensenar que se detecto, porque es el unico que
     * esta en las coordenadas de esa foto. */
    verticesTrazados: trazo.vertices,
    encaje,
    bordado,
    anchoCm: medidas?.anchoCm ?? null,
    altoCm: medidas?.altoCm ?? null,
    idTamano,
    hilos,
    /* LA CONFIANZA ES LA DEL ESLABON MAS DEBIL, no un promedio.
     *
     * Un trazo limpisimo sobre una separacion de fondo dudosa sigue siendo un
     * resultado dudoso: se traza con precision el borde equivocado. Promediar
     * las dos dejaria pasar como "seguro" justo el caso que hay que preguntar,
     * asi que manda la menor de las dos, y un alta bloqueada la topa en 0.4
     * pase lo que pase. */
    confianza: Math.min(
      altaBloqueada(reparos) ? Math.min(seguridad.valor, 0.4) : seguridad.valor,
      separacion.confianza,
    ),
    dudas,
    bitacora,
    encargos,
    ajustado: trabajo === src ? null : trabajo,
    aro,
    reparos,
    claveTamano: clave,
    opcionTamano: subOpcion?.indiceErp ?? null,
    preAnalisis,
  };
}

/** El XML del contorno para este resultado, listo para mandarse. */
export const contornoParaElErp = (r: Resultado, logotipo: string, aro: number, usuario: string) =>
  xmlDeContorno(r.segmentos, logotipo, aro, usuario);
