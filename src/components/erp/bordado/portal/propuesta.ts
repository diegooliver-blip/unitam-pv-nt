/* LO QUE EL SISTEMA PROPONE, ANTES DE QUE NADIE LO ACEPTE.
 *
 * ── POR QUÉ EXISTE ESTE ARCHIVO ────────────────────────────────────────────
 *
 * El compilador (`src/lib/vector/`) sabe trazar, medir y post-procesar. Lo que
 * NO sabe —a propósito— es decidir dos cosas que no le tocan: dónde está el
 * logotipo dentro de la foto y si el fondo estorba o es parte del emblema.
 * `compilarVector` recibe `quitarFondo` como parámetro justamente porque esa
 * decisión es de la persona, no del código.
 *
 * Aquí se calcula LA PROPUESTA de esas dos cosas: una caja con su confianza y
 * una recomendación de fondo CON SU RAZÓN ESCRITA EN PALABRAS. Nada de esto se
 * aplica solo. Sale a pantalla como propuesta, junto al original, y entra con
 * un toque.
 *
 * ── LO QUE ESTE ARCHIVO NO HACE ────────────────────────────────────────────
 *
 * No traza, no mide, no toca `src/lib/`. Consume `separarDelFondo` tal como
 * está. Es módulo puro sobre píxeles: lo único que necesita del navegador son
 * los ayudantes de canvas del final, que están marcados como tales.
 */

import { separarDelFondo, type Mascara, type Separacion } from "@/lib/mascara";
import { PERIMETRO_PARA_PROPONER_QUITAR } from "@/lib/arte-vectorial";

export type Pixeles = { data: Uint8ClampedArray; width: number; height: number };

export type CajaPx = { x: number; y: number; w: number; h: number };

/* ── 1. Dónde está el logotipo ───────────────────────────────────────────── */

/** Un respiro alrededor del arte, en proporción del lado más largo de la caja.
 *  Sin él, el recorte muerde el borde de las letras cuando la máscara se queda
 *  corta por un píxel; con más, el recorte deja de ser recorte. */
export const MARGEN_DEL_RECORTE = 0.04;

/** La caja de lo que la máscara marcó como logotipo, con su respiro y ya
 *  recostada dentro de la imagen. `null` cuando la máscara salió vacía: sin un
 *  solo píxel de arte no hay caja que proponer, y se dice en vez de devolver
 *  la imagen entera fingiendo que se detectó algo. */
export function cajaDeLaMascara(
  mascara: Mascara,
  ancho: number,
  alto: number,
  margen = MARGEN_DEL_RECORTE,
): CajaPx | null {
  let minX = ancho;
  let minY = alto;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < alto; y += 1) {
    const fila = y * ancho;
    for (let x = 0; x < ancho; x += 1) {
      if (!mascara[fila + x]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const respiro = Math.round(Math.max(w, h) * margen);

  const x = Math.max(0, minX - respiro);
  const y = Math.max(0, minY - respiro);
  return {
    x,
    y,
    w: Math.min(ancho - x, w + respiro * 2),
    h: Math.min(alto - y, h + respiro * 2),
  };
}

/** Qué parte del marco de la imagen resultó ser fondo. Es la señal de "el
 *  fondo rodea al logotipo", que es la condición con la que
 *  `PERIMETRO_PARA_PROPONER_QUITAR` decide qué proponer. */
export function fraccionDePerimetroQueEsFondo(
  mascara: Mascara,
  ancho: number,
  alto: number,
): number {
  if (ancho < 1 || alto < 1) return 0;
  let borde = 0;
  let fondo = 0;
  const mirar = (i: number) => {
    borde += 1;
    if (!mascara[i]) fondo += 1;
  };
  for (let x = 0; x < ancho; x += 1) {
    mirar(x);
    if (alto > 1) mirar((alto - 1) * ancho + x);
  }
  for (let y = 1; y < alto - 1; y += 1) {
    mirar(y * ancho);
    if (ancho > 1) mirar(y * ancho + ancho - 1);
  }
  return borde === 0 ? 0 : fondo / borde;
}

export type Deteccion = {
  caja: CajaPx;
  confianza: number;
  etiqueta: string;
  /** Lo que no cuadró, tal como lo dijo `separarDelFondo`. Se enseña; no se
   *  traduce ni se suaviza. */
  dudas: readonly { id: string; que: string }[];
  /** Qué parte de la foto ocupa el recorte propuesto. Sirve para decir "sobra
   *  mucha foto alrededor" sin que nadie tenga que medirlo a ojo. */
  fraccionDeLaFoto: number;
};

export type PropuestaDeFondo = {
  propuesta: "quitar" | "dejar";
  /** En palabras de mostrador. Se enseña junto al botón, nunca escondida. */
  razon: string;
  perimetro: number;
  metodo: Separacion["metodo"];
  confianza: number;
};

export type Propuestas = {
  separacion: Separacion;
  deteccion: Deteccion | null;
  fondo: PropuestaDeFondo;
};

/** Las dos propuestas de una imagen, de un jalón. Una sola pasada de
 *  `separarDelFondo` sirve a las dos: la caja sale de la máscara y la
 *  recomendación de fondo sale del marco de esa misma máscara. */
export function proponer(imagen: Pixeles): Propuestas {
  const separacion = separarDelFondo(imagen);
  const { mascara, metodo, confianza, dudas } = separacion;
  const caja = cajaDeLaMascara(mascara, imagen.width, imagen.height);
  const perimetro = fraccionDePerimetroQueEsFondo(mascara, imagen.width, imagen.height);

  const total = imagen.width * imagen.height;
  const deteccion: Deteccion | null = caja
    ? {
        caja,
        confianza,
        etiqueta: etiquetaDeLaCaja(caja, imagen),
        dudas,
        fraccionDeLaFoto: total === 0 ? 0 : (caja.w * caja.h) / total,
      }
    : null;

  return { separacion, deteccion, fondo: proponerFondo(metodo, perimetro, confianza) };
}

function etiquetaDeLaCaja(caja: CajaPx, imagen: Pixeles): string {
  const parte = (caja.w * caja.h) / Math.max(1, imagen.width * imagen.height);
  if (parte > 0.92) return "El logotipo ocupa casi toda la foto.";
  if (parte < 0.12) return "El logotipo es una parte chica de la foto: revise bien el encuadre.";
  return "El logotipo quedó encuadrado con un poco de aire alrededor.";
}

/** LA RAZÓN SE ESCRIBE AQUÍ, EN PALABRAS, Y ES LA QUE SE IMPRIME. No es un
 *  adorno de la pantalla: `DecisionDeFondo.razon` viaja a la ficha, así que
 *  tiene que poder leerse en voz alta frente al cliente. */
export function proponerFondo(
  metodo: Separacion["metodo"],
  perimetro: number,
  confianza: number,
): PropuestaDeFondo {
  const pct = Math.round(perimetro * 100);

  if (metodo === "alfa") {
    return {
      propuesta: "quitar",
      razon: `El archivo ya venía sin fondo: trae transparencia propia. Lo que se ve a cuadros es el vacío, no un color.`,
      perimetro,
      metodo,
      confianza,
    };
  }

  if (perimetro >= PERIMETRO_PARA_PROPONER_QUITAR) {
    return {
      propuesta: "quitar",
      razon: `El fondo rodea al logotipo por el ${pct} % del borde de la foto y es parejo: parece el papel o la tela sobre la que estaba, no parte del emblema.`,
      perimetro,
      metodo,
      confianza,
    };
  }

  return {
    propuesta: "dejar",
    razon: `El fondo sólo llega al ${pct} % del borde —se exige ${Math.round(PERIMETRO_PARA_PROPONER_QUITAR * 100)} % para proponer quitarlo—: puede ser parte del emblema. Mejor conservarlo y que lo decida quien lo ve.`,
    perimetro,
    metodo,
    confianza,
  };
}

/* ── 2. El recorte ───────────────────────────────────────────────────────── */

/** Corta la caja de la imagen. Módulo puro: no toca canvas, así que se puede
 *  medir sin navegador. */
export function recortar(imagen: Pixeles, caja: CajaPx): Pixeles {
  const x0 = Math.max(0, Math.min(imagen.width - 1, Math.round(caja.x)));
  const y0 = Math.max(0, Math.min(imagen.height - 1, Math.round(caja.y)));
  const w = Math.max(1, Math.min(imagen.width - x0, Math.round(caja.w)));
  const h = Math.max(1, Math.min(imagen.height - y0, Math.round(caja.h)));

  const salida = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const origen = ((y0 + y) * imagen.width + x0) * 4;
    salida.set(imagen.data.subarray(origen, origen + w * 4), y * w * 4);
  }
  return { data: salida, width: w, height: h };
}

/** El mismo recorte con el fondo en transparente. Se genera SIEMPRE, aunque la
 *  propuesta sea dejarlo: la pantalla enseña las dos versiones lado a lado y no
 *  puede pedirle a nadie que imagine la que falta. */
export function sinFondo(imagen: Pixeles): Pixeles {
  const { mascara } = separarDelFondo(imagen);
  const data = new Uint8ClampedArray(imagen.data);
  for (let i = 0; i < mascara.length; i += 1) {
    if (!mascara[i]) data[i * 4 + 3] = 0;
  }
  return { data, width: imagen.width, height: imagen.height };
}

/* ── 3. Los dos ayudantes que sí necesitan navegador ─────────────────────── */

export async function cargarPixeles(src: string): Promise<Pixeles> {
  const img = await new Promise<HTMLImageElement>((resolver, rechazar) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolver(el);
    el.onerror = () => rechazar(new Error("No se pudo abrir la imagen del logotipo."));
    el.src = src;
  });

  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, img.naturalWidth || img.width);
  lienzo.height = Math.max(1, img.naturalHeight || img.height);
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Este aparato no permite leer la imagen.");
  ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  const d = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
  return { data: d.data, width: d.width, height: d.height };
}

export function aPng(imagen: Pixeles): string {
  const lienzo = document.createElement("canvas");
  lienzo.width = imagen.width;
  lienzo.height = imagen.height;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return "";
  /* `createImageData` + `set` en vez de `new ImageData(datos, …)`: el búfer de
   * un `Uint8ClampedArray` puede ser compartido y el constructor no lo acepta.
   * Copiar aquí también evita que el PNG y el recorte queden atados al mismo
   * búfer, que es de donde salen los efectos a distancia raros. */
  const destino = ctx.createImageData(imagen.width, imagen.height);
  destino.data.set(imagen.data);
  ctx.putImageData(destino, 0, 0);
  return lienzo.toDataURL("image/png");
}
