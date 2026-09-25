/* Leer el SVG canónico y volverlo píxeles o figuras, sin navegador.
 *
 * SE PUEDE PORQUE EL SVG ES APLANADO. `post-proceso.ts` lo garantiza y
 * `esAplanado` lo comprueba: cada `<path>` es relleno puro, en coordenadas
 * absolutas, con `M`, `L`, `C` y `Z` y nada más. No hay transformaciones, ni
 * degradados, ni bitmaps. Eso convierte «interpretar SVG» —que es un trabajo
 * enorme— en «leer contornos», que cabe en este archivo.
 *
 * LAS CÚBICAS SE CONSERVAN. El compilador las emite con `curvas: true` y aquí
 * viajan como cúbicas en `trazos`: el PDF las escribe con el operador `c` y el
 * rasterizador las parte según el tamaño en píxeles, no con un número fijo. A
 * 3000 % de zoom un polígono de 16 lados se ve como polígono; una cúbica, no.
 * `anillos` —la versión muestreada— queda para quien sólo sabe leer rectas.
 *
 * LA MEDIDA ES LA DEL ARCHIVO. El `viewBox` da las coordenadas y `width` /
 * `height` en milímetros dan el tamaño físico; el ajuste del bordado cambia
 * estos dos y deja el `viewBox`. Aquí se hace lo mismo que un visor de SVG:
 * escala uniforme para caber (`xMidYMid meet`) y centrado. Nunca se estira un
 * eje, y si la medida declarada no tiene la proporción del vector se avisa en
 * `avisos` en vez de disimularlo.
 *
 * Lo que no entiende lo devuelve en `noEntendido` y quien llame lo declara.
 * Nunca dibuja de menos en silencio. */

import {
  crearLienzo,
  colorDeHex,
  encima,
  type ImagenRgba,
  type Rgba,
} from "@/lib/paquete-arte/lienzo";

export { encima };

export type Punto = { x: number; y: number };

export type TramoLeido = { tipo: "L"; a: Punto } | { tipo: "C"; c1: Punto; c2: Punto; a: Punto };

/** Un anillo tal como viene en el SVG, con sus cúbicas enteras. */
export type AnilloLeido = { inicio: Punto; tramos: readonly TramoLeido[] };

export type Figura = {
  /** El color de relleno tal como viene del SVG. */
  hex: string;
  /** Los anillos con sus cúbicas, en milímetros físicos desde la esquina
   *  superior izquierda del `viewBox`. El relleno es par-impar. */
  trazos: readonly AnilloLeido[];
  /** Los mismos anillos muestreados en polígono, para quien sólo lee rectas. */
  anillos: readonly (readonly Punto[])[];
};

export type LecturaDeSvg = {
  /** El tamaño físico del archivo, en milímetros (incluye el margen, si trae). */
  anchoMm: number;
  altoMm: number;
  /** Milímetros físicos por unidad del `viewBox`. */
  escala: number;
  figuras: readonly Figura[];
  /** Comandos de trazado que este lector no cubre. Vacío con el SVG que produce
   *  este proyecto; si deja de estarlo, hay que enterarse. */
  noEntendido: readonly string[];
  avisos: readonly string[];
};

const NUMERO = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

/** Puntos por cúbica en `anillos`. Sólo para lectores de rectas a baja
 *  resolución; el rasterizador de este archivo no lo usa. */
export const MUESTRAS_POR_CUBICA = 16;

const enCubica = (p0: Punto, c1: Punto, c2: Punto, a: Punto, t: number): Punto => {
  const u = 1 - t;
  const b0 = u * u * u;
  const b1 = 3 * u * u * t;
  const b2 = 3 * u * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * p0.x + b1 * c1.x + b2 * c2.x + b3 * a.x,
    y: b0 * p0.y + b1 * c1.y + b2 * c2.y + b3 * a.y,
  };
};

/** Cuántos tramos rectos necesita una cúbica para no alejarse de la curva más
 *  de `tolerancia` (en las unidades de los puntos). Es la cota clásica de la
 *  segunda diferencia: el error de la cuerda es ≤ ¾·|Δ²|/n². */
export function tramosParaCubica(
  p0: Punto,
  c1: Punto,
  c2: Punto,
  a: Punto,
  tolerancia: number,
): number {
  const d1 = Math.hypot(p0.x - 2 * c1.x + c2.x, p0.y - 2 * c1.y + c2.y);
  const d2 = Math.hypot(c1.x - 2 * c2.x + a.x, c1.y - 2 * c2.y + a.y);
  const n = Math.ceil(Math.sqrt((0.75 * Math.max(d1, d2)) / Math.max(1e-9, tolerancia)));
  return Math.min(4096, Math.max(1, n));
}

/** Un anillo con cúbicas, en polígono. `muestras` fijo, o `tolerancia` para
 *  partir cada cúbica según su tamaño. */
export function aplanarLeido(
  anillo: AnilloLeido,
  opciones: { muestras?: number; tolerancia?: number } = {},
): Punto[] {
  const salida: Punto[] = [anillo.inicio];
  let punta = anillo.inicio;
  for (const t of anillo.tramos) {
    if (t.tipo === "L") salida.push(t.a);
    else {
      const n =
        opciones.tolerancia !== undefined
          ? tramosParaCubica(punta, t.c1, t.c2, t.a, opciones.tolerancia)
          : (opciones.muestras ?? MUESTRAS_POR_CUBICA);
      for (let i = 1; i <= n; i += 1) salida.push(enCubica(punta, t.c1, t.c2, t.a, i / n));
    }
    punta = t.a;
  }
  return salida;
}

function trazosDeD(d: string, noEntendido: string[]): AnilloLeido[] {
  const anillos: AnilloLeido[] = [];
  let inicio: Punto | null = null;
  let tramos: TramoLeido[] = [];
  let punta: Punto = { x: 0, y: 0 };
  const cerrar = () => {
    if (inicio && tramos.length >= 2) anillos.push({ inicio, tramos });
    inicio = null;
    tramos = [];
  };
  const partes = d.match(/[A-Za-z][^A-Za-z]*/g) ?? [];
  for (const parte of partes) {
    const comando = parte[0] ?? "";
    const n = (parte.slice(1).match(NUMERO) ?? []).map(Number);
    if (comando === "M" || comando === "L") {
      /* Un `M` a media figura abre un anillo nuevo: no se une al anterior. */
      for (let i = 0; i + 1 < n.length; i += 2) {
        const p = { x: n[i] ?? 0, y: n[i + 1] ?? 0 };
        if (comando === "M" && i === 0) {
          cerrar();
          inicio = p;
        } else if (inicio) tramos.push({ tipo: "L", a: p });
        else inicio = p;
        punta = p;
      }
    } else if (comando === "C") {
      for (let i = 0; i + 5 < n.length; i += 6) {
        if (!inicio) inicio = punta;
        const a = { x: n[i + 4] ?? 0, y: n[i + 5] ?? 0 };
        tramos.push({
          tipo: "C",
          c1: { x: n[i] ?? 0, y: n[i + 1] ?? 0 },
          c2: { x: n[i + 2] ?? 0, y: n[i + 3] ?? 0 },
          a,
        });
        punta = a;
      }
    } else if (comando === "Z" || comando === "z") {
      cerrar();
    } else {
      noEntendido.push(comando);
    }
  }
  cerrar();
  return anillos;
}

const atributoMm = (svg: string, nombre: string): number | null => {
  const raiz = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  const m = new RegExp(`\\s${nombre}="(-?[\\d.]+)(mm)?"`).exec(raiz);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) && v > 0 ? v : null;
};

/** El `viewBox` de la raíz: `[x, y, ancho, alto]`, o `null` si no trae. */
export function viewBoxDe(svg: string): [number, number, number, number] | null {
  const vb = /viewBox="([^"]+)"/.exec(svg)?.[1];
  const n = (vb?.match(NUMERO) ?? []).map(Number);
  if (n.length !== 4 || !n.every(Number.isFinite)) return null;
  return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 0];
}

export function leerSvg(svg: string): LecturaDeSvg {
  const noEntendido: string[] = [];
  const avisos: string[] = [];
  const vb = viewBoxDe(svg) ?? [0, 0, 0, 0];
  const [vx, vy, vw, vh] = vb;
  const anchoAttr = atributoMm(svg, "width");
  const altoAttr = atributoMm(svg, "height");

  const sx = anchoAttr !== null && vw > 0 ? anchoAttr / vw : 1;
  const sy = altoAttr !== null && vh > 0 ? altoAttr / vh : sx;
  const escala = Math.min(sx, sy);
  if (vw > 0 && vh > 0 && Math.abs(sx - sy) / Math.max(sx, sy) > 0.005) {
    avisos.push(
      `La medida declarada (${anchoAttr} × ${altoAttr} mm) no tiene la proporción del vector: ` +
        "se dibuja sin deformar, a la escala que cabe, y el arte NO mide lo que dice el archivo en uno de los dos ejes.",
    );
  }
  const anchoMm = anchoAttr ?? vw;
  const altoMm = altoAttr ?? vh;
  /* `xMidYMid meet`: lo que sobra en el eje holgado se reparte a los lados. */
  const dx = (anchoMm - vw * escala) / 2;
  const dy = (altoMm - vh * escala) / 2;
  const f = (p: Punto): Punto => ({ x: (p.x - vx) * escala + dx, y: (p.y - vy) * escala + dy });

  const figuras: Figura[] = [];
  const paths = svg.match(/<path[^>]*\/>/g) ?? [];
  for (const p of paths) {
    const hex = /fill="([^"]*)"/.exec(p)?.[1] ?? "#000000";
    const d = /\sd="([^"]*)"/.exec(p)?.[1] ?? "";
    const trazos = trazosDeD(d, noEntendido).map((a) => ({
      inicio: f(a.inicio),
      tramos: a.tramos.map((t): TramoLeido =>
        t.tipo === "L"
          ? { tipo: "L", a: f(t.a) }
          : { tipo: "C", c1: f(t.c1), c2: f(t.c2), a: f(t.a) },
      ),
    }));
    if (trazos.length > 0) {
      figuras.push({ hex, trazos, anillos: trazos.map((a) => aplanarLeido(a)) });
    }
  }

  return {
    anchoMm,
    altoMm,
    escala,
    figuras,
    noEntendido: [...new Set(noEntendido)],
    avisos,
  };
}

/* ── El rasterizador, por franjas ────────────────────────────────────────────
 *
 * POR FRANJAS PORQUE EL PNG DE DISEÑO ES GRANDE. Un logotipo de 8 cm a 8000 px
 * de lado son 60 megapíxeles: 240 MB sólo el RGBA, más la cobertura. Eso tumba
 * la pestaña de un iPad. Por franjas, lo único que vive en memoria es la franja
 * que se está pintando (unas decenas de renglones), y el PNG se comprime
 * mientras se dibuja. */

const SUBMUESTRAS = 4;
/** Tolerancia de la cuerda al partir una cúbica, en píxeles del destino. */
const TOLERANCIA_PX = 0.1;

type Arista = { x0: number; y0: number; x1: number; y1: number; arriba: number; abajo: number };
type FiguraEnPx = { color: Rgba; aristas: Arista[] };

export type OpcionesDeRaster = {
  /** Cuántos píxeles por milímetro. */
  pxPorMm?: number;
  /** `null` deja el fondo transparente, que es lo correcto para un logotipo. */
  fondo?: Rgba | null;
  margenMm?: number;
};

export type PlanoDeRaster = { ancho: number; alto: number; figuras: readonly FiguraEnPx[] };

/** Las figuras ya en píxeles del destino, con las cúbicas partidas a la
 *  resolución final. Se prepara una vez y se pinta por franjas. */
export function planoDeRaster(
  lectura: LecturaDeSvg,
  o: { pxPorMm: number; margenMm?: number; ancho?: number; alto?: number },
): PlanoDeRaster {
  const margen = (o.margenMm ?? 0) * o.pxPorMm;
  const ancho = o.ancho ?? Math.max(1, Math.round(lectura.anchoMm * o.pxPorMm + margen * 2));
  const alto = o.alto ?? Math.max(1, Math.round(lectura.altoMm * o.pxPorMm + margen * 2));
  const figuras: FiguraEnPx[] = lectura.figuras.map((figura) => {
    const aristas: Arista[] = [];
    for (const anillo of figura.trazos) {
      const pts = aplanarLeido(anillo, { tolerancia: TOLERANCIA_PX / o.pxPorMm });
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (!a || !b) continue;
        const x0 = a.x * o.pxPorMm + margen;
        const y0 = a.y * o.pxPorMm + margen;
        const x1 = b.x * o.pxPorMm + margen;
        const y1 = b.y * o.pxPorMm + margen;
        if (y0 === y1) continue;
        aristas.push({ x0, y0, x1, y1, arriba: Math.min(y0, y1), abajo: Math.max(y0, y1) });
      }
    }
    aristas.sort((p, q) => p.arriba - q.arriba);
    return { color: colorDeHex(figura.hex), aristas };
  });
  return { ancho, alto, figuras };
}

/** Pinta los renglones `[y0, y0 + filas)` del plano en `destino`, que ya trae
 *  el fondo. `cobertura` y `delta` son de trabajo y se reutilizan. */
export function pintarFranja(
  plano: PlanoDeRaster,
  y0: number,
  filas: number,
  destino: Uint8ClampedArray,
  trabajo: { cobertura: Float32Array; delta: Float32Array },
): void {
  const { ancho } = plano;
  const { cobertura, delta } = trabajo;
  const yFin = y0 + filas;
  const cruces: number[] = [];
  const paso = 1 / SUBMUESTRAS;

  for (const figura of plano.figuras) {
    const activas: Arista[] = [];
    for (const e of figura.aristas) {
      if (e.arriba >= yFin) break;
      if (e.abajo > y0) activas.push(e);
    }
    if (activas.length === 0) continue;
    cobertura.fill(0, 0, ancho * filas);

    for (let fy = 0; fy < filas; fy += 1) {
      const py = y0 + fy;
      const renglon = fy * ancho;
      delta.fill(0, 0, ancho + 1);
      let hubo = false;
      for (let s = 0; s < SUBMUESTRAS; s += 1) {
        const y = py + (s + 0.5) * paso;
        cruces.length = 0;
        for (const e of activas) {
          if (y < e.arriba || y >= e.abajo) continue;
          cruces.push(e.x0 + ((y - e.y0) / (e.y1 - e.y0)) * (e.x1 - e.x0));
        }
        if (cruces.length < 2) continue;
        cruces.sort((a, b) => a - b);
        for (let i = 0; i + 1 < cruces.length; i += 2) {
          const xa = Math.max(0, cruces[i] ?? 0);
          const xb = Math.min(ancho, cruces[i + 1] ?? 0);
          if (xb <= xa) continue;
          hubo = true;
          const pa = Math.floor(xa);
          const pb = Math.floor(xb);
          if (pa === pb || pa >= ancho) {
            if (pa < ancho)
              cobertura[renglon + pa] = (cobertura[renglon + pa] ?? 0) + (xb - xa) * paso;
            continue;
          }
          cobertura[renglon + pa] = (cobertura[renglon + pa] ?? 0) + (pa + 1 - xa) * paso;
          if (pb < ancho && xb > pb) {
            cobertura[renglon + pb] = (cobertura[renglon + pb] ?? 0) + (xb - pb) * paso;
          }
          /* Los píxeles de en medio van enteros: una suma acumulada por
           * renglón en vez de recorrer cada tramo píxel por píxel. */
          if (pb > pa + 1) {
            delta[pa + 1] = (delta[pa + 1] ?? 0) + paso;
            delta[pb] = (delta[pb] ?? 0) - paso;
          }
        }
      }
      if (!hubo) continue;
      let acumulado = 0;
      for (let x = 0; x < ancho; x += 1) {
        acumulado += delta[x] ?? 0;
        if (acumulado !== 0) cobertura[renglon + x] = (cobertura[renglon + x] ?? 0) + acumulado;
      }
    }

    const color = figura.color;
    for (let p = 0; p < ancho * filas; p += 1) {
      const c = cobertura[p] ?? 0;
      if (c <= 0.002) continue;
      encima(destino, p * 4, color, Math.min(1, c));
    }
  }
}

/** Un buffer de trabajo para `pintarFranja`, del tamaño de una franja. */
export const trabajoDeFranja = (ancho: number, filas: number) => ({
  cobertura: new Float32Array(ancho * filas),
  delta: new Float32Array(ancho + 1),
});

/** El SVG aplanado, en píxeles, todo de una vez. Para imágenes chicas —la tira,
 *  la previa—; el PNG grande de Diseño va por franjas (`png.ts`). */
export function rasterizarFiguras(
  lectura: LecturaDeSvg,
  opciones: OpcionesDeRaster = {},
): ImagenRgba {
  const pxPorMm = opciones.pxPorMm ?? 8;
  const plano = planoDeRaster(lectura, { pxPorMm, margenMm: opciones.margenMm ?? 0 });
  const img = crearLienzo(plano.ancho, plano.alto, opciones.fondo ?? [0, 0, 0, 0]);
  pintarFranja(plano, 0, plano.alto, img.data, trabajoDeFranja(plano.ancho, plano.alto));
  return img;
}

export const rasterizarSvgPlano = (svg: string, opciones: OpcionesDeRaster = {}): ImagenRgba =>
  rasterizarFiguras(leerSvg(svg), opciones);
