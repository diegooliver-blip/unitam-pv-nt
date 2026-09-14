import type { Punto } from "@/lib/logo-compilador";

/* Trazar el contorno del logotipo · el paso que reemplaza el marcado a mano.
 *
 * QUÉ SUSTITUYE. Hoy la vendedora entra al Manual de medidas, ajusta el logo
 * dentro del círculo y **marca puntos a mano siguiendo el contorno**, lo más
 * cerca posible, hasta cerrar el área. Eso es lo que hace este módulo solo.
 *
 * POR QUÉ NO ES UN RECORTE RECTANGULAR. El polígono del ERP no es decorativo:
 * es el área sobre la que trabaja diseño, y de su caja salen el ancho y el alto
 * en centímetros. Un rectángulo alrededor de la imagen completa mide el margen
 * vacío, no el logotipo, y esa medida de más se cobra y se borda.
 *
 * ESTE MÓDULO ES PURO. Recibe una máscara ya calculada —qué píxel es logotipo y
 * cuál es fondo— y devuelve vértices. Sin canvas, sin imagen, sin navegador:
 * así se puede probar con máscaras dibujadas a mano.
 */

/** Qué píxeles son logotipo. `ancho` y `alto` en píxeles; `tinta(i)` dice si el
 *  píxel en el índice `y * ancho + x` forma parte del logotipo. */
export type Mascara = {
  ancho: number;
  alto: number;
  tinta: (indice: number) => boolean;
};

/** Arma una máscara desde un arreglo plano de booleanos. Comodidad para probar
 *  y para el lado del navegador, que ya trae los píxeles leídos. */
export function mascaraDe(ancho: number, alto: number, puntos: readonly boolean[]): Mascara {
  return { ancho, alto, tinta: (i) => puntos[i] === true };
}

const dentro = (m: Mascara, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < m.ancho && y < m.alto && m.tinta(y * m.ancho + x);

/* Los ocho vecinos en orden horario, empezando arriba. Moore: se recorre el
 * borde girando siempre en el mismo sentido. */
const VECINOS: readonly [number, number][] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

/** El primer píxel de logotipo, barriendo de arriba a abajo y de izquierda a
 *  derecha. Es por donde empieza el recorrido. */
export function primerPixel(m: Mascara): Punto | null {
  for (let y = 0; y < m.alto; y += 1) {
    for (let x = 0; x < m.ancho; x += 1) {
      if (dentro(m, x, y)) return { x, y };
    }
  }
  return null;
}

/** Recorre el borde exterior del logotipo y devuelve todos sus píxeles, en
 *  orden, cerrando la vuelta (trazado de Moore).
 *
 * Devuelve lista vacía si la máscara no tiene logotipo. El tope de pasos evita
 * que una máscara rara deje el recorrido dando vueltas para siempre. */
export function recorrerBorde(m: Mascara): Punto[] {
  const inicio = primerPixel(m);
  if (!inicio) return [];

  const borde: Punto[] = [inicio];
  const tope = m.ancho * m.alto * 4;

  let actual = inicio;
  // De dónde veníamos: al empezar por arriba-izquierda, el fondo queda al oeste.
  let direccion = 6;
  let pasos = 0;

  while (pasos < tope) {
    pasos += 1;
    let siguiente: Punto | null = null;
    let dirSiguiente = direccion;

    // Se busca el próximo vecino con tinta, girando desde donde veníamos.
    for (let k = 1; k <= 8; k += 1) {
      const d = (direccion + k) % 8;
      const [dx, dy] = VECINOS[d]!;
      const nx = actual.x + dx;
      const ny = actual.y + dy;
      if (dentro(m, nx, ny)) {
        siguiente = { x: nx, y: ny };
        // Se regresa la mirada hacia el píxel del que venimos.
        dirSiguiente = (d + 5) % 8;
        break;
      }
    }

    // Un píxel suelto: no hay borde que recorrer.
    if (!siguiente) break;
    if (siguiente.x === inicio.x && siguiente.y === inicio.y) break;

    borde.push(siguiente);
    actual = siguiente;
    direccion = dirSiguiente;
  }

  return borde;
}

/* ── Simplificar: de miles de píxeles a unos cuantos vértices ────────────── */

/** Distancia de un punto al segmento a-b. */
function distanciaAlSegmento(p: Punto, a: Punto, b: Punto): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Douglas-Peucker: quita los puntos que no cambian la forma.
 *
 * `tolerancia` en píxeles: cuánto se permite que el contorno simplificado se
 * despegue del real. Más tolerancia, menos vértices. */
export function simplificar(puntos: readonly Punto[], tolerancia: number): Punto[] {
  if (puntos.length < 3) return [...puntos];

  const primero = puntos[0]!;
  const ultimo = puntos[puntos.length - 1]!;
  let peor = 0;
  let indice = 0;

  for (let i = 1; i < puntos.length - 1; i += 1) {
    const d = distanciaAlSegmento(puntos[i]!, primero, ultimo);
    if (d > peor) {
      peor = d;
      indice = i;
    }
  }

  if (peor <= tolerancia) return [primero, ultimo];

  const izq = simplificar(puntos.slice(0, indice + 1), tolerancia);
  const der = simplificar(puntos.slice(indice), tolerancia);
  return [...izq.slice(0, -1), ...der];
}

/** Cuántos vértices como máximo tiene sentido mandarle al ERP.
 *
 * PENDIENTE DE CONFIRMAR: el procedimiento almacenado no pone tope y ninguna
 * validación del ERP cuenta los puntos. Treinta es una decisión nuestra, no un
 * límite de ellos: una persona marcando a mano rara vez pasa de ahí, y de más
 * arriba el polígono deja de ser revisable de un vistazo. Si se confirma un
 * tope real, este número se cambia por el suyo. */
export const MAX_VERTICES = 30;

/** El contorno listo para mandar: recorrido, simplificado y acotado.
 *
 * Sube la tolerancia hasta que el polígono quepa en `maxVertices`. Así la forma
 * se conserva todo lo que se pueda, en vez de cortar vértices a la mala. */
export function contornoDe(
  m: Mascara,
  maxVertices: number = MAX_VERTICES,
): { vertices: Punto[]; tolerancia: number; pixelesDelBorde: number } {
  const borde = recorrerBorde(m);
  if (borde.length < 3) return { vertices: [], tolerancia: 0, pixelesDelBorde: borde.length };

  let tolerancia = 1;
  let vertices = simplificar(borde, tolerancia);
  // Doblar la tolerancia es suficiente: converge en pocos pasos y no se queda
  // dando vueltas con contornos muy dentados.
  while (vertices.length > maxVertices && tolerancia < m.ancho) {
    tolerancia *= 2;
    vertices = simplificar(borde, tolerancia);
  }

  /* El recorrido vuelve al principio, así que el último vértice repite el
   * primero. Se quita: `segmentosDe()` cierra el polígono por su cuenta. */
  if (
    vertices.length > 1 &&
    vertices[0]!.x === vertices[vertices.length - 1]!.x &&
    vertices[0]!.y === vertices[vertices.length - 1]!.y
  ) {
    vertices = vertices.slice(0, -1);
  }

  return { vertices, tolerancia, pixelesDelBorde: borde.length };
}

/* ── Qué tan seguros estamos del trazo ───────────────────────────────────── */

export type Confianza = { valor: number; dudas: { id: string; que: string }[] };

/** Cuánta confianza merece este contorno, y por qué no más.
 *
 * Lo que la baja, en las palabras de quien atiende:
 *  - casi no hay logotipo (una foto oscura, un arte casi vacío);
 *  - el logotipo toca la orilla, así que probablemente viene cortado;
 *  - el contorno quedó con dos o tres vértices: no se encontró forma;
 *  - hizo falta tanta tolerancia que el polígono ya no sigue el contorno. */
export function confianzaDelTrazo(
  m: Mascara,
  vertices: readonly Punto[],
  tolerancia: number,
): Confianza {
  const dudas: { id: string; que: string }[] = [];
  let valor = 1;

  const total = m.ancho * m.alto;
  let conTinta = 0;
  let tocaOrilla = false;
  for (let y = 0; y < m.alto; y += 1) {
    for (let x = 0; x < m.ancho; x += 1) {
      if (!m.tinta(y * m.ancho + x)) continue;
      conTinta += 1;
      if (x === 0 || y === 0 || x === m.ancho - 1 || y === m.alto - 1) tocaOrilla = true;
    }
  }

  const proporcion = total > 0 ? conTinta / total : 0;

  if (vertices.length < 3) {
    dudas.push({ id: "sin-forma", que: "No se encontró la silueta del logotipo en la imagen." });
    return { valor: 0, dudas };
  }
  if (proporcion < 0.01) {
    valor -= 0.5;
    dudas.push({
      id: "casi-vacio",
      que: "Casi toda la imagen es fondo. Puede venir muy chico o muy claro.",
    });
  }
  if (proporcion > 0.95) {
    valor -= 0.5;
    dudas.push({
      id: "sin-fondo",
      que: "No se distingue el fondo del logotipo. Puede ser una fotografía.",
    });
  }
  if (tocaOrilla) {
    valor -= 0.25;
    dudas.push({
      id: "toca-orilla",
      que: "El logotipo llega hasta la orilla: puede venir cortado.",
    });
  }
  if (tolerancia > 8) {
    valor -= 0.2;
    dudas.push({
      id: "contorno-dentado",
      que: "El borde salió muy irregular y hubo que suavizarlo bastante.",
    });
  }

  return { valor: Math.max(0, Math.min(1, valor)), dudas };
}
