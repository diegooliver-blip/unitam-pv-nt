/* La tira de la transformación: original → recorte → fondo elegido → vector.
 *
 * ES LO QUE CUENTA LA HISTORIA. Sin ella, Diseño recibe un vector limpio y no
 * tiene manera de saber de dónde salió: si el fondo se quitó a propósito o se
 * perdió, si el logotipo venía torcido, si lo que parece una mancha en el
 * vector ya venía en la foto. Con ella, la conversación deja de ser «esto no se
 * parece» y pasa a ser «en el paso 3 se fue tal cosa».
 *
 * UN PANEL QUE FALTA SE DIBUJA VACÍO Y CON SU MOTIVO. Saltárselo dejaría una
 * tira de tres pasos que parece completa. */

import type { ArteVectorial } from "@/lib/arte-vectorial";
import {
  BLANCO,
  GRIS,
  NEGRO,
  ajedrez,
  tieneTransparencia,
  altoDeRotulo,
  anchoDeRotulo,
  colorDeHex,
  crearLienzo,
  dibujarDentro,
  marco,
  rellenar,
  rotular,
  type ImagenRgba,
  type Rgba,
} from "@/lib/paquete-arte/lienzo";
import { bytesDeDataUrl, codificarPng, comoDataUrl, decodificarPng } from "@/lib/paquete-arte/png";
import { leerSvg, rasterizarFiguras } from "@/lib/paquete-arte/raster";

export type FuenteDeImagen = string | ImagenRgba | null | undefined;

export type ImagenesDeLaTira = {
  /** La foto tal como la mandó el cliente. */
  original?: FuenteDeImagen;
  /** `01-recorte.png`: el logotipo encuadrado, la referencia de fidelidad. */
  recorte?: FuenteDeImagen;
  /** `02a-con-fondo.png` o `02b-sin-fondo.png`, el que la persona eligió. */
  fondo?: FuenteDeImagen;
};

export type PanelDeLaTira = {
  numero: number;
  titulo: string;
  nota: string;
  /** `null` cuando esa parada no llegó: el panel se dibuja vacío con el motivo
   *  escrito adentro. */
  imagen: ImagenRgba | null;
  motivoSinImagen: string | null;
};

const PANEL = 360;
const ALTO_IMAGEN = 300;
const MARGEN = 16;
const FLECHA = 44;

const ROJO_UNITAM = "#c0392b";

async function aImagen(fuente: FuenteDeImagen): Promise<ImagenRgba | null> {
  if (!fuente) return null;
  if (typeof fuente !== "string") return fuente;
  const bytes = bytesDeDataUrl(fuente);
  if (!bytes) return null;
  try {
    return await decodificarPng(bytes);
  } catch {
    return null;
  }
}

const unaLinea = (n: number) => `${Math.round(n * 10) / 10}`;

/** Los cuatro paneles y sus rótulos, ya decididos. Es pura: se puede probar
 *  qué dice la tira sin dibujar un solo píxel. */
export async function panelesDeLaTira(
  arte: ArteVectorial,
  imagenes: ImagenesDeLaTira = {},
): Promise<PanelDeLaTira[]> {
  const lectura = leerSvg(arte.vector.svg);
  const vector =
    lectura.figuras.length > 0
      ? rasterizarFiguras(lectura, {
          pxPorMm: Math.max(2, PANEL / Math.max(1, lectura.anchoMm)),
          fondo: BLANCO,
          margenMm: Math.max(0.5, lectura.anchoMm * 0.03),
        })
      : null;

  const original = await aImagen(imagenes.original);
  const recorte = await aImagen(imagenes.recorte);
  const fondo = await aImagen(imagenes.fondo);

  const quitado = arte.fondo.decision === "quitado";
  const capas = arte.vector.capas.length;

  return [
    {
      numero: 1,
      titulo: "ORIGINAL",
      nota: arte.deteccion.etiqueta || "Como lo mandó el cliente",
      imagen: original,
      motivoSinImagen: original ? null : "No se guardó el original en el paquete.",
    },
    {
      numero: 2,
      titulo: "RECORTE",
      nota: `Caja confirmada por ${arte.deteccion.confirmadaPorPersona ? "una persona" : "el detector, SIN confirmar"}`,
      imagen: recorte,
      motivoSinImagen: recorte ? null : "No se guardó el recorte en el paquete.",
    },
    {
      numero: 3,
      titulo: quitado ? "FONDO QUITADO" : "FONDO CONSERVADO",
      nota: `${arte.fondo.razon} ${arte.fondo.siguioPropuesta ? "(propuesta del sistema)" : "(decision de la persona, distinta a la propuesta)"}`,
      imagen: fondo,
      motivoSinImagen: fondo ? null : "No se guardó el paso del fondo en el paquete.",
    },
    {
      numero: 4,
      titulo: `VECTOR ${unaLinea(arte.vector.anchoMm)} X ${unaLinea(arte.vector.altoMm)} MM`,
      nota: `${capas} color(es), ${arte.vector.nodos} nodos - fidelidad: ${arte.fidelidad.veredicto}`,
      imagen: vector,
      motivoSinImagen: vector ? null : "El compilador no entregó vector.",
    },
  ];
}

function flecha(img: ImagenRgba, x: number, y: number, color: Rgba): void {
  rellenar(img, x, y - 2, FLECHA - 14, 5, color);
  for (let i = 0; i < 12; i += 1) {
    rellenar(img, x + FLECHA - 14 + i, y - 12 + i, 2, 24 - i * 2, color);
  }
}

function envolver(texto: string, anchoPx: number, escala: number): string[] {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of palabras) {
    const intento = actual ? `${actual} ${palabra}` : palabra;
    if (anchoDeRotulo(intento, escala) > anchoPx && actual) {
      lineas.push(actual);
      actual = palabra;
    } else actual = intento;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/** La tira dibujada. Devuelve el PNG listo para escribir en la carpeta. */
export async function tiraDeLaTransformacion(
  arte: ArteVectorial,
  imagenes: ImagenesDeLaTira = {},
): Promise<{ png: string; imagen: ImagenRgba; paneles: PanelDeLaTira[] }> {
  const paneles = await panelesDeLaTira(arte, imagenes);

  const ancho = MARGEN * 2 + PANEL * 4 + FLECHA * 3;
  const yTitulo = MARGEN;
  const yPanel = yTitulo + altoDeRotulo(3) + MARGEN;
  const yRotulo = yPanel + ALTO_IMAGEN + 10;
  const yNota = yRotulo + altoDeRotulo(2) + 6;
  const alto = yNota + altoDeRotulo(1) * 3 + 6 + MARGEN + 14;

  const img = crearLienzo(ancho, alto, BLANCO);
  rotular(
    img,
    `TRANSFORMACION DEL ARTE - ${arte.codigoLogotipo ?? "SIN CODIGO"}`,
    MARGEN,
    yTitulo,
    NEGRO,
    3,
  );

  for (const [i, panel] of paneles.entries()) {
    const x = MARGEN + i * (PANEL + FLECHA);
    marco(img, x, yPanel, PANEL, ALTO_IMAGEN, GRIS, 1);
    if (panel.imagen) {
      if (tieneTransparencia(panel.imagen)) {
        ajedrez(img, x + 1, yPanel + 1, PANEL - 2, ALTO_IMAGEN - 2);
      }
      dibujarDentro(img, panel.imagen, x + 2, yPanel + 2, PANEL - 4, ALTO_IMAGEN - 4);
    } else {
      const lineas = envolver(panel.motivoSinImagen ?? "Sin imagen", PANEL - 24, 1);
      rotular(img, "SIN IMAGEN", x + 12, yPanel + ALTO_IMAGEN / 2 - 20, colorDeHex(ROJO_UNITAM), 2);
      for (const [j, linea] of lineas.entries()) {
        rotular(img, linea, x + 12, yPanel + ALTO_IMAGEN / 2 + 4 + j * 10, GRIS, 1);
      }
    }
    rotular(img, `${panel.numero}. ${panel.titulo}`, x, yRotulo, NEGRO, 2);
    for (const [j, linea] of envolver(panel.nota, PANEL, 1).slice(0, 3).entries()) {
      rotular(img, linea, x, yNota + j * (altoDeRotulo(1) + 3), GRIS, 1);
    }
    if (i < paneles.length - 1) {
      flecha(img, x + PANEL + 8, yPanel + ALTO_IMAGEN / 2, GRIS);
    }
  }

  rotular(
    img,
    "PANELES 1 A 3: ARCHIVO DEL CLIENTE. PANEL 4: VECTOR CANONICO (LOGO.SVG), LA MEDIDA QUE MANDA.",
    MARGEN,
    alto - MARGEN - 7,
    GRIS,
    1,
  );

  return { png: comoDataUrl(await codificarPng(img), "image/png"), imagen: img, paneles };
}
