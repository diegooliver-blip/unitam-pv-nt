/* El vector del cliente, incrustado como VECTOR. No como una imagen del vector.
 *
 * POR QUÉ NO SE RASTERIZA. Todo el trabajo del compilador —trazar el contorno,
 * limpiar el ruido, aplanar a colores planos, escalar a milímetros— existe para
 * que Diseño no tenga que volver a dibujar el logotipo. Si el PDF metiera un
 * PNG de ese vector, el documento que se lleva el cliente volvería a ser
 * píxeles: se abre a 800 % y se ve el mismo escalón que se veía antes. Aquí las
 * curvas entran como operadores de trazado del PDF, y a 800 % siguen siendo
 * curvas.
 *
 * POR QUÉ NO SE USA `drawSvgPath` DE LA LIBRERÍA. Porque rellena con la regla
 * NONZERO y nuestro SVG se escribe con `fill-rule="evenodd"`. Un logotipo con
 * huecos —cualquier letra con contra, una «o», una «a», un anillo— saldría
 * relleno de sólido. Así que el trazado se emite a mano y se cierra con el
 * operador `f*`, que es el que respeta los huecos.
 *
 * LO QUE ESTE MÓDULO SE NIEGA A HACER. Si el SVG trae un `transform`, un
 * degradado, un bitmap o texto vivo, NO lo dibuja: devuelve el motivo. Dibujar
 * geometría transformada a medias sería enseñarle al cliente un logotipo que no
 * es el suyo, que es la única cosa que este proyecto no puede hacer.
 */
import {
  PDFOperator,
  PDFOperatorNames,
  appendBezierCurve,
  closePath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setFillingRgbColor,
  type PDFPage,
} from "pdf-lib";

export type Segmento =
  | { t: "M"; x: number; y: number }
  | { t: "L"; x: number; y: number }
  | { t: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { t: "Z" };

export type Forma = {
  segmentos: readonly Segmento[];
  /** `null` cuando el relleno es `none`: la forma existe pero no se pinta. */
  relleno: { r: number; g: number; b: number } | null;
  evenodd: boolean;
};

export type SvgLeido = {
  /** Caja del SVG en sus propias unidades (para nuestro vector, milímetros). */
  ancho: number;
  alto: number;
  minX: number;
  minY: number;
  formas: readonly Forma[];
  /** Lo que no se entendió. Vacío es que se entendió todo. */
  avisos: readonly string[];
};

/** Lo que obliga a NO incrustar: geometría que no podríamos reproducir fiel. */
const NO_SE_PUEDE_INCRUSTAR: readonly { patron: RegExp; que: string }[] = [
  { patron: /\stransform\s*=/, que: "una transformación sin aplicar" },
  { patron: /<linearGradient\b|<radialGradient\b|url\(#/, que: "un degradado" },
  { patron: /<image\b|data:image\//, que: "un bitmap embebido" },
  { patron: /<text\b/, que: "texto vivo en vez de contornos" },
  { patron: /<use\b|<symbol\b|<clipPath\b|<mask\b/, que: "una referencia a otro elemento" },
];

export class SvgNoIncrustable extends Error {}

/* ── Color ───────────────────────────────────────────────────────────────── */

function color(valor: string | null, avisos: string[]): { r: number; g: number; b: number } | null {
  const v = (valor ?? "#000000").trim().toLowerCase();
  if (v === "none" || v === "transparent") return null;
  const corto = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  if (corto) {
    const a = corto[1] ?? "0";
    const b = corto[2] ?? "0";
    const c = corto[3] ?? "0";
    return {
      r: parseInt(a + a, 16) / 255,
      g: parseInt(b + b, 16) / 255,
      b: parseInt(c + c, 16) / 255,
    };
  }
  const largo = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(v);
  if (largo) {
    return {
      r: parseInt(largo[1] ?? "0", 16) / 255,
      g: parseInt(largo[2] ?? "0", 16) / 255,
      b: parseInt(largo[3] ?? "0", 16) / 255,
    };
  }
  const rgb = /^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/.exec(v);
  if (rgb) {
    return {
      r: Number(rgb[1] ?? 0) / 255,
      g: Number(rgb[2] ?? 0) / 255,
      b: Number(rgb[3] ?? 0) / 255,
    };
  }
  avisos.push(`Color no reconocido «${v}»: la forma se dibujó en negro.`);
  return { r: 0, g: 0, b: 0 };
}

/* ── El atributo `d` ─────────────────────────────────────────────────────── */

const COMANDOS = /([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g;

/** Cuántos números consume cada comando. Sirve para parar en seco ante un `d`
 *  truncado en vez de inventar coordenadas. */
const ARGUMENTOS: Readonly<Record<string, number>> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
};

function numeros(s: string): number[] {
  return (s.match(/-?\d*\.?\d+(?:[eE][-+]?\d+)?/g) ?? []).map(Number);
}

/** El arco elíptico del SVG, en cúbicas. Parametrización por centro del propio
 *  estándar (SVG 1.1, apéndice F.6). No hay nada inventado aquí: es la fórmula. */
function arcoACubicas(
  x0: number,
  y0: number,
  rxIn: number,
  ryIn: number,
  gradosPhi: number,
  arcoGrande: boolean,
  barrido: boolean,
  x1: number,
  y1: number,
): Segmento[] {
  if (rxIn === 0 || ryIn === 0) return [{ t: "L", x: x1, y: y1 }];
  const phi = (gradosPhi * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sen = Math.sin(phi);
  const dx = (x0 - x1) / 2;
  const dy = (y0 - y1) / 2;
  const x0p = cos * dx + sen * dy;
  const y0p = -sen * dx + cos * dy;
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  const lambda = (x0p * x0p) / (rx * rx) + (y0p * y0p) / (ry * ry);
  if (lambda > 1) {
    const k = Math.sqrt(lambda);
    rx *= k;
    ry *= k;
  }
  const num = rx * rx * ry * ry - rx * rx * y0p * y0p - ry * ry * x0p * x0p;
  const den = rx * rx * y0p * y0p + ry * ry * x0p * x0p;
  const factor = (arcoGrande === barrido ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (factor * (rx * y0p)) / ry;
  const cyp = (factor * -(ry * x0p)) / rx;
  const cx = cos * cxp - sen * cyp + (x0 + x1) / 2;
  const cy = sen * cxp + cos * cyp + (y0 + y1) / 2;

  const angulo = (ux: number, uy: number, vx: number, vy: number) => {
    const punto = ux * vx + uy * vy;
    const largo = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
    const a = Math.acos(Math.min(1, Math.max(-1, punto / largo)));
    return ux * vy - uy * vx < 0 ? -a : a;
  };

  const theta = angulo(1, 0, (x0p - cxp) / rx, (y0p - cyp) / ry);
  let delta = angulo((x0p - cxp) / rx, (y0p - cyp) / ry, (-x0p - cxp) / rx, (-y0p - cyp) / ry);
  if (!barrido && delta > 0) delta -= 2 * Math.PI;
  if (barrido && delta < 0) delta += 2 * Math.PI;

  const tramos = Math.ceil(Math.abs(delta / (Math.PI / 2)));
  const paso = delta / tramos;
  const k = (4 / 3) * Math.tan(paso / 4);
  const salida: Segmento[] = [];
  let t1 = theta;
  let px = x0;
  let py = y0;
  for (let i = 0; i < tramos; i += 1) {
    const t2 = t1 + paso;
    const punto = (t: number) => {
      const ct = Math.cos(t);
      const st = Math.sin(t);
      return { x: cx + rx * cos * ct - ry * sen * st, y: cy + rx * sen * ct + ry * cos * st };
    };
    const derivada = (t: number) => {
      const ct = Math.cos(t);
      const st = Math.sin(t);
      return { x: -rx * cos * st - ry * sen * ct, y: -rx * sen * st + ry * cos * ct };
    };
    const p2 = punto(t2);
    const d1 = derivada(t1);
    const d2 = derivada(t2);
    salida.push({
      t: "C",
      x1: px + k * d1.x,
      y1: py + k * d1.y,
      x2: p2.x - k * d2.x,
      y2: p2.y - k * d2.y,
      x: p2.x,
      y: p2.y,
    });
    px = p2.x;
    py = p2.y;
    t1 = t2;
  }
  return salida;
}

/** Convierte un `d` a segmentos absolutos con solo M, L, C y Z. */
export function segmentosDe(d: string): Segmento[] {
  const salida: Segmento[] = [];
  let x = 0;
  let y = 0;
  let inicioX = 0;
  let inicioY = 0;
  let ultimoControlX = 0;
  let ultimoControlY = 0;
  let previo = "";
  let m: RegExpExecArray | null;
  COMANDOS.lastIndex = 0;

  const cubica = (x1: number, y1: number, x2: number, y2: number, xf: number, yf: number) => {
    salida.push({ t: "C", x1, y1, x2, y2, x: xf, y: yf });
    ultimoControlX = x2;
    ultimoControlY = y2;
    x = xf;
    y = yf;
  };

  while ((m = COMANDOS.exec(d)) !== null) {
    const cmd = m[1] ?? "";
    const n = numeros(m[2] ?? "");
    /* Un `d` truncado no debe producir coordenadas cero fantasma: se lee lo
     * que hay y se para. `v` solo protege contra el índice suelto. */
    const v = (k: number): number => n[k] ?? 0;
    const rel = cmd === cmd.toLowerCase();
    const may = cmd.toUpperCase();
    let i = 0;

    if (may === "Z") {
      salida.push({ t: "Z" });
      x = inicioX;
      y = inicioY;
      previo = may;
      continue;
    }

    while (i < n.length) {
      if (i + (ARGUMENTOS[may] ?? 0) > n.length) break;
      if (may === "M") {
        x = rel ? x + v(i) : v(i);
        y = rel ? y + v(i + 1) : v(i + 1);
        i += 2;
        salida.push({ t: "M", x, y });
        inicioX = x;
        inicioY = y;
        /* Coordenadas de más tras una M son líneas, según el estándar. */
        while (i + 1 < n.length) {
          x = rel ? x + v(i) : v(i);
          y = rel ? y + v(i + 1) : v(i + 1);
          i += 2;
          salida.push({ t: "L", x, y });
        }
      } else if (may === "L") {
        x = rel ? x + v(i) : v(i);
        y = rel ? y + v(i + 1) : v(i + 1);
        i += 2;
        salida.push({ t: "L", x, y });
      } else if (may === "H") {
        x = rel ? x + v(i) : v(i);
        i += 1;
        salida.push({ t: "L", x, y });
      } else if (may === "V") {
        y = rel ? y + v(i) : v(i);
        i += 1;
        salida.push({ t: "L", x, y });
      } else if (may === "C") {
        const x1 = rel ? x + v(i) : v(i);
        const y1 = rel ? y + v(i + 1) : v(i + 1);
        const x2 = rel ? x + v(i + 2) : v(i + 2);
        const y2 = rel ? y + v(i + 3) : v(i + 3);
        const xf = rel ? x + v(i + 4) : v(i + 4);
        const yf = rel ? y + v(i + 5) : v(i + 5);
        i += 6;
        cubica(x1, y1, x2, y2, xf, yf);
      } else if (may === "S") {
        const suave = previo === "C" || previo === "S";
        const x1 = suave ? 2 * x - ultimoControlX : x;
        const y1 = suave ? 2 * y - ultimoControlY : y;
        const x2 = rel ? x + v(i) : v(i);
        const y2 = rel ? y + v(i + 1) : v(i + 1);
        const xf = rel ? x + v(i + 2) : v(i + 2);
        const yf = rel ? y + v(i + 3) : v(i + 3);
        i += 4;
        cubica(x1, y1, x2, y2, xf, yf);
      } else if (may === "Q" || may === "T") {
        let qx: number;
        let qy: number;
        let xf: number;
        let yf: number;
        if (may === "Q") {
          qx = rel ? x + v(i) : v(i);
          qy = rel ? y + v(i + 1) : v(i + 1);
          xf = rel ? x + v(i + 2) : v(i + 2);
          yf = rel ? y + v(i + 3) : v(i + 3);
          i += 4;
        } else {
          const suave = previo === "Q" || previo === "T";
          qx = suave ? 2 * x - ultimoControlX : x;
          qy = suave ? 2 * y - ultimoControlY : y;
          xf = rel ? x + v(i) : v(i);
          yf = rel ? y + v(i + 1) : v(i + 1);
          i += 2;
        }
        const x1 = x + (2 / 3) * (qx - x);
        const y1 = y + (2 / 3) * (qy - y);
        const x2 = xf + (2 / 3) * (qx - xf);
        const y2 = yf + (2 / 3) * (qy - yf);
        salida.push({ t: "C", x1, y1, x2, y2, x: xf, y: yf });
        ultimoControlX = qx;
        ultimoControlY = qy;
        x = xf;
        y = yf;
      } else if (may === "A") {
        const rx = v(i);
        const ry = v(i + 1);
        const phi = v(i + 2);
        const grande = v(i + 3) !== 0;
        const barrido = v(i + 4) !== 0;
        const xf = rel ? x + v(i + 5) : v(i + 5);
        const yf = rel ? y + v(i + 6) : v(i + 6);
        i += 7;
        salida.push(...arcoACubicas(x, y, rx, ry, phi, grande, barrido, xf, yf));
        x = xf;
        y = yf;
      } else {
        break;
      }
      previo = may;
    }
    previo = may;
  }
  return salida;
}

/* ── El SVG completo ─────────────────────────────────────────────────────── */

const atributo = (etiqueta: string, nombre: string): string | null => {
  const m = new RegExp(`\\s${nombre}\\s*=\\s*"([^"]*)"`).exec(etiqueta);
  return m?.[1] ?? null;
};

const sinUnidad = (v: string | null): number | null => {
  if (!v) return null;
  const m = /-?\d*\.?\d+/.exec(v);
  return m ? Number(m[0]) : null;
};

/** Lee el SVG. Lanza `SvgNoIncrustable` cuando trae algo que no podríamos
 *  reproducir fiel: es preferible imprimir el motivo a imprimir un logotipo
 *  que no es el del cliente. */
export function leerSvg(svg: string): SvgLeido {
  const estorbo = NO_SE_PUEDE_INCRUSTAR.find((r) => r.patron.test(svg));
  if (estorbo) {
    throw new SvgNoIncrustable(
      `El SVG trae ${estorbo.que}: no se incrusta a medias. Se imprime el motivo.`,
    );
  }

  const avisos: string[] = [];
  const raiz = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  const caja = atributo(raiz, "viewBox");
  let minX = 0;
  let minY = 0;
  let ancho = sinUnidad(atributo(raiz, "width")) ?? 0;
  let alto = sinUnidad(atributo(raiz, "height")) ?? 0;
  if (caja) {
    const v = caja
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (v.length === 4 && v.every(Number.isFinite)) {
      minX = v[0] as number;
      minY = v[1] as number;
      ancho = v[2] as number;
      alto = v[3] as number;
    }
  }
  if (!(ancho > 0) || !(alto > 0)) {
    throw new SvgNoIncrustable("El SVG no declara una caja de dibujo utilizable.");
  }

  const formas: Forma[] = [];
  const paths = svg.match(/<path\b[^>]*\/?>/g) ?? [];
  for (const p of paths) {
    const d = atributo(p, "d");
    if (!d) continue;
    formas.push({
      segmentos: segmentosDe(d),
      relleno: color(atributo(p, "fill"), avisos),
      evenodd: (atributo(p, "fill-rule") ?? "").trim() === "evenodd",
    });
  }
  if (formas.length === 0) avisos.push("El SVG no trae ninguna forma dibujable.");

  return { ancho, alto, minX, minY, formas, avisos };
}

/* ── El dibujo ───────────────────────────────────────────────────────────── */

export type CajaEnLaPagina = {
  /** Borde izquierdo, en puntos PDF. */
  x: number;
  /** Borde SUPERIOR, en puntos PDF (el eje del PDF va hacia arriba). */
  yArriba: number;
  ancho: number;
  alto: number;
};

/** Emite el trazado como operadores del PDF. Cada forma se cierra con `f*`
 *  (even-odd) o `f` (nonzero) según lo que diga el propio SVG, para que los
 *  huecos del logotipo sigan siendo huecos. */
export function dibujarSvg(page: PDFPage, leido: SvgLeido, caja: CajaEnLaPagina): void {
  const sx = caja.ancho / leido.ancho;
  const sy = caja.alto / leido.alto;
  const px = (ux: number) => caja.x + (ux - leido.minX) * sx;
  const py = (uy: number) => caja.yArriba - (uy - leido.minY) * sy;

  for (const forma of leido.formas) {
    if (!forma.relleno) continue;
    const ops: PDFOperator[] = [
      pushGraphicsState(),
      setFillingRgbColor(forma.relleno.r, forma.relleno.g, forma.relleno.b),
    ];
    for (const s of forma.segmentos) {
      if (s.t === "M") ops.push(moveTo(px(s.x), py(s.y)));
      else if (s.t === "L") ops.push(lineTo(px(s.x), py(s.y)));
      else if (s.t === "C")
        ops.push(appendBezierCurve(px(s.x1), py(s.y1), px(s.x2), py(s.y2), px(s.x), py(s.y)));
      else ops.push(closePath());
    }
    ops.push(
      PDFOperator.of(forma.evenodd ? PDFOperatorNames.FillEvenOdd : PDFOperatorNames.FillNonZero),
    );
    ops.push(popGraphicsState());
    page.pushOperators(...ops);
  }
}
