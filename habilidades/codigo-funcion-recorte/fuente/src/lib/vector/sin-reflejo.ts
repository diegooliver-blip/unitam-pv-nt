/* EL REFLEJO QUE PARTE LAS LETRAS Y LA RAYA QUE ENTRA POR LA ORILLA · puro.
 *
 * Dos limpiezas que corren DESPUÉS de separar el fondo (`pipeline-logotipo.ts`,
 * etapa «quitar-fondo») y solo cuando de verdad se separó un fondo.
 *
 * ── 1 · EL REFLEJO ────────────────────────────────────────────────────────
 * Una foto de un logotipo impreso en cartón o plástico trae casi siempre una
 * franja de brillo: la luz del techo rebotando. Cruza el logotipo en línea
 * recta y deja, DENTRO de las letras, píxeles casi blancos. No son hueco —la
 * máscara los conserva, porque están dentro del trazo—, son tinta mal pintada.
 * Trazados así, la letra sale partida y el bordado la parte.
 *
 * Lo que distingue un reflejo de un blanco del diseño (un filete blanco, un
 * brillo dibujado adrede): el reflejo ATRAVIESA varias figuras distintas en
 * línea recta. Un detalle blanco del diseño vive dentro de una sola. Por eso:
 *   a) candidato = píxel de la máscara, claro y sin color, con tinta oscura
 *      parecida a ambos lados (arriba/abajo o izquierda/derecha) a poca
 *      distancia: está emparedado dentro de un trazo;
 *   b) los candidatos se agrupan en piezas, y solo cuentan las piezas que caen
 *      sobre UNA MISMA RECTA con al menos otras dos (tres letras o más);
 *   c) esas se repintan con el color de sus flancos.
 * Los contraluces de una «o» o una «g» no se tocan: esos son fondo, no están
 * en la máscara.
 *
 * ── 2 · LA RAYA DE LA ORILLA ──────────────────────────────────────────────
 * El borde de otro gráfico de la caja entra por el recorte como una línea de
 * 1-4 px. Se quita toda pieza de la máscara que sea LARGA (≥ 20 % del ancho
 * del recorte) y FINA (grosor medio ≤ 5 px), salvo la pieza principal.
 *
 * Umbrales medidos sobre la foto de la caja Kingston en la mano
 * (`evals/logos-de-prueba/fotos-reales/caja-en-la-mano.jpeg`, solo local) y
 * declarados PENDIENTES de calibrar con más fotos reales. */

type Imagen = { data: Uint8ClampedArray; width: number; height: number };

/** Un píxel «claro sin color»: el reflejo es blanco o gris claro. El umbral
 *  absoluto solo descarta rápido; lo que decide es ser CLARO RESPECTO DE SUS
 *  FLANCOS (`MAS_CLARO_QUE_LA_TINTA`): la orilla tenue del brillo (grises de
 *  104-129 sobre tinta de 52-77 en la foto Kingston) también parte la letra. */
const CLARO_MIN = 100;
const SATURACION_MAX = 50;
/** La tinta que lo empareda tiene que ser oscura de verdad. */
const TINTA_MAX = 90;
const MAS_CLARO_QUE_LA_TINTA = 40;
/** Y parecida de un lado y del otro (distancia RGB). */
const FLANCOS_PARECIDOS = 70;
/** Tolerancia de la recta del reflejo, en fracción del alto del recorte. */
const TOLERANCIA_RECTA = 0.05;
/** Piezas en la misma recta para creer que es un reflejo y no el diseño. */
const PIEZAS_EN_RECTA = 3;

const luz = (d: Uint8ClampedArray, i: number) =>
  0.299 * d[i * 4]! + 0.587 * d[i * 4 + 1]! + 0.114 * d[i * 4 + 2]!;
const saturacion = (d: Uint8ClampedArray, i: number) => {
  const r = d[i * 4]!;
  const g = d[i * 4 + 1]!;
  const b = d[i * 4 + 2]!;
  return Math.max(r, g, b) - Math.min(r, g, b);
};
const distancia = (d: Uint8ClampedArray, a: number, b: number) =>
  Math.hypot(d[a * 4]! - d[b * 4]!, d[a * 4 + 1]! - d[b * 4 + 1]!, d[a * 4 + 2]! - d[b * 4 + 2]!);

/** Piezas conexas (8 vecinos) de un conjunto de píxeles. */
function piezas(ancho: number, alto: number, dentro: (i: number) => boolean): number[][] {
  const visto = new Uint8Array(ancho * alto);
  const salida: number[][] = [];
  for (let i = 0; i < ancho * alto; i++) {
    if (visto[i] || !dentro(i)) continue;
    const pieza: number[] = [];
    const pila = [i];
    visto[i] = 1;
    while (pila.length) {
      const p = pila.pop()!;
      pieza.push(p);
      const x = p % ancho;
      const y = (p / ancho) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= ancho || ny >= alto) continue;
          const q = ny * ancho + nx;
          if (!visto[q] && dentro(q)) {
            visto[q] = 1;
            pila.push(q);
          }
        }
    }
    salida.push(pieza);
  }
  return salida;
}

/** Busca, en una dirección, el primer píxel de tinta oscura de la máscara. */
function flanco(
  img: Imagen,
  mascara: readonly boolean[],
  x: number,
  y: number,
  dx: number,
  dy: number,
  alcance: number,
): number | null {
  const { width: w, height: h, data } = img;
  for (let k = 1; k <= alcance; k++) {
    const nx = x + dx * k;
    const ny = y + dy * k;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return null;
    const q = ny * w + nx;
    if (!mascara[q]) return null; // salió del trazo: no está emparedado
    if (luz(data, q) <= TINTA_MAX) return q;
  }
  return null;
}

export type ResultadoSinReflejo = { imagen: Imagen; repintados: number };

export function sinReflejo(img: Imagen, mascara: readonly boolean[]): ResultadoSinReflejo {
  const { width: w, height: h, data } = img;
  /* El brillo medido llega a ~20 px de ancho en un recorte de 209 de alto. */
  const alcance = Math.max(6, Math.round(h * 0.12));
  const pareja = new Map<number, [number, number]>();
  const candidato = (i: number) => {
    if (!mascara[i] || luz(data, i) < CLARO_MIN || saturacion(data, i) > SATURACION_MAX)
      return false;
    const x = i % w;
    const y = (i / w) | 0;
    for (const [dx, dy] of [
      [0, 1],
      [1, 0],
    ] as const) {
      const a = flanco(img, mascara, x, y, -dx, -dy, alcance);
      const b = a === null ? null : flanco(img, mascara, x, y, dx, dy, alcance);
      if (
        a !== null &&
        b !== null &&
        distancia(data, a, b) <= FLANCOS_PARECIDOS &&
        luz(data, i) >= Math.max(luz(data, a), luz(data, b)) + MAS_CLARO_QUE_LA_TINTA
      ) {
        pareja.set(i, [a, b]);
        return true;
      }
    }
    return false;
  };
  const marcados = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (candidato(i)) marcados[i] = 1;
  const grupos = piezas(w, h, (i) => marcados[i] === 1).filter((p) => p.length >= 3);
  if (grupos.length < PIEZAS_EN_RECTA) return { imagen: img, repintados: 0 };

  const centros = grupos.map((p) => {
    let sx = 0;
    let sy = 0;
    for (const i of p) {
      sx += i % w;
      sy += (i / w) | 0;
    }
    return { x: sx / p.length, y: sy / p.length };
  });

  /* LA RECTA DEL REFLEJO: la que pasa por más piezas. Todas las parejas de
   * centros son candidatas; con decenas de piezas es instantáneo. */
  const tolerancia = Math.max(3, h * TOLERANCIA_RECTA);
  let mejor: number[] = [];
  for (let a = 0; a < centros.length; a++)
    for (let b = a + 1; b < centros.length; b++) {
      const A = centros[a]!;
      const B = centros[b]!;
      const largo = Math.hypot(B.x - A.x, B.y - A.y);
      if (largo < 1) continue;
      const cerca: number[] = [];
      for (let k = 0; k < centros.length; k++) {
        const C = centros[k]!;
        const d = Math.abs((B.x - A.x) * (A.y - C.y) - (A.x - C.x) * (B.y - A.y)) / largo;
        if (d <= tolerancia) cerca.push(k);
      }
      if (cerca.length > mejor.length) mejor = cerca;
    }
  if (mejor.length < PIEZAS_EN_RECTA) return { imagen: img, repintados: 0 };

  const salida = new Uint8ClampedArray(data);
  let repintados = 0;
  for (const k of mejor)
    for (const i of grupos[k]!) {
      const [a, b] = pareja.get(i)!;
      for (let c = 0; c < 3; c++) salida[i * 4 + c] = (data[a * 4 + c]! + data[b * 4 + c]!) / 2;
      repintados++;
    }
  return { imagen: { data: salida, width: w, height: h }, repintados };
}

export type ResultadoSinRaya = { mascara: boolean[]; quitadas: number };

export function sinRayaDeLaOrilla(
  ancho: number,
  alto: number,
  mascara: readonly boolean[],
): ResultadoSinRaya {
  const salida = [...mascara];
  const todas = piezas(ancho, alto, (i) => mascara[i] === true);
  if (todas.length < 2) return { mascara: salida, quitadas: 0 };
  const principal = todas.reduce((m, p) => (p.length > m.length ? p : m), todas[0]!);
  let quitadas = 0;
  for (const p of todas) {
    if (p === principal) continue;
    let x0 = ancho;
    let x1 = 0;
    let y0 = alto;
    let y1 = 0;
    for (const i of p) {
      const x = i % ancho;
      const y = (i / ancho) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    /* Sólo la raya que ENTRA POR LA ORILLA del recorte (Diego, 2026-10-26: lo
     * de adentro del logotipo no se quita). Una línea fina que no toca la
     * orilla —el arco sobre el castillo de Disney— es del diseño. */
    const tocaLaOrilla = x0 === 0 || y0 === 0 || x1 === ancho - 1 || y1 === alto - 1;
    if (!tocaLaOrilla) continue;
    const lado = Math.max(x1 - x0, y1 - y0) + 1;
    /* Y RECTA: la caja de una raya es alargada. Un círculo delgado que toca la
     * orilla (el aro exterior de Converse, con la «O» pegada) tiene caja
     * cuadrada y es del logotipo. */
    const corto = Math.min(x1 - x0, y1 - y0) + 1;
    if (lado < corto * 4) continue;
    const grosor = p.length / lado;
    /* 3.51 px midió la raya real: con 3.5 se salvaba por una centésima. Las
     * letras finas (TECHNOLOGY) miden ~21 px de lado, lejos del 20 % del ancho. */
    /* Y el trozo corto que queda de la misma raya: más fino todavía (≤ 3 px)
     * pero de ≥ 6 % del ancho. Una letra fina de TECHNOLOGY mide ~3 % y más
     * de 3 px de grosor medio. */
    if ((lado >= ancho * 0.2 && grosor <= 5) || (lado >= ancho * 0.06 && grosor <= 3)) {
      for (const i of p) salida[i] = false;
      quitadas++;
    }
  }
  return { mascara: salida, quitadas };
}
