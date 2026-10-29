/* ── Editor en vivo · el motor del chat que retoca el logotipo del cliente ──
 *
 * El cliente sube su logotipo, la app le quita el fondo y a veces queda mal:
 * blanco dentro de la O, una franja de la foto pegada a la orilla, motas
 * sueltas, todo muy oscuro. Aquí el cliente lo pide con sus palabras («la o
 * todavía tiene blanco», «dale más luz») y el motor lo hace.
 *
 * NUNCA inventa dibujo ni deforma el logotipo: sólo quita fondo, limpia,
 * ajusta luz y color, recorta, gira y refleja. Si hace falta arte nuevo eso es
 * «reconstruir» (otro camino, otro módulo) o un diseñador, no esto.
 *
 * GARANTÍAS, medidas por `evals/datos/reglas-editor-en-vivo.ts`:
 *  - las habilidades de color tocan sólo píxeles con alfa ≥ 128 y no cambian
 *    el alfa de ninguno;
 *  - sólo cambian el alfa las que quitan fondo o manchas o recortan; en esas,
 *    el trazo del dibujo conserva su máscara (IoU = 1 en el anillo de prueba);
 *  - «quitar fondo entre secciones» no borra lo blanco con sombreado (el oso
 *    blanco con sombras grises se queda): exige zona uniforme y una orilla
 *    con salto de color, no una transición suave;
 *  - determinista y < 300 ms por habilidad a 1024² en node.
 *
 * Módulo puro: bytes RGBA (`ImageData` o equivalente), sin DOM; corre igual
 * en el navegador y en node. Nada de Map por píxel: arreglos tipados.
 */

export type Imagen = { data: Uint8ClampedArray; width: number; height: number };
export type ColorRgb = { r: number; g: number; b: number };
export type Habilidad =
  | "quitar-fondo-entre-secciones"
  | "reescanear-limite"
  | "mejorar-luz"
  | "mas-contraste"
  | "mas-nitidez"
  | "colores-vivos"
  | "quitar-manchas"
  | "recortar-orillas"
  | "girar-derecha"
  | "girar-izquierda"
  | "espejo";
export type Contexto = {
  /** Color del fondo de la foto original, si se conoce (p. ej. esquinas de la
   * foto). Si no viene se estima: sin transparencia, de las esquinas; con
   * transparencia, del color opaco más frecuente en la orilla del alfa que sea
   * claro y casi neutro. Sin candidato claro, la habilidad no cambia nada y lo
   * dice. */
  colorFondo?: ColorRgb | undefined;
};
export type ResultadoDeHabilidad = { imagen: Imagen; cambio: boolean; nota: string };
export type Especial = "deshacer" | "original" | "reconstruir" | "imagen-del-cliente";
export type Interpretacion = {
  habilidades: Habilidad[];
  especiales: Especial[];
  respuesta: string;
};

/* Títulos para chips y verbos para la respuesta del chat. */
const TABLA: Record<Habilidad, { titulo: string; descripcion: string; verbo: string }> = {
  "quitar-fondo-entre-secciones": {
    titulo: "Quitar fondo entre secciones",
    descripcion:
      "Vuelve transparente el fondo que quedó encerrado: el hueco de la O, entre letras.",
    verbo: "quito el fondo que quedó adentro",
  },
  "reescanear-limite": {
    titulo: "Volver a escanear el límite",
    descripcion:
      "Detecta otra vez la orilla: quita fondo pegado al borde y motas lejos, y recorta.",
    verbo: "vuelvo a escanear el límite",
  },
  "mejorar-luz": {
    titulo: "Mejorar luz",
    descripcion: "Niveles automáticos sobre el logotipo; levanta lo oscuro sin cambiar el tono.",
    verbo: "mejoro la luz",
  },
  "mas-contraste": {
    titulo: "Más contraste",
    descripcion: "Separa más claros y oscuros.",
    verbo: "subo el contraste",
  },
  "mas-nitidez": {
    titulo: "Más nitidez",
    descripcion: "Enfoque suave dentro del logotipo, sin halos en la orilla.",
    verbo: "le doy nitidez",
  },
  "colores-vivos": {
    titulo: "Colores más vivos",
    descripcion: "Sube la saturación un poco (≈20 %).",
    verbo: "avivo los colores",
  },
  "quitar-manchas": {
    titulo: "Quitar manchas",
    descripcion: "Quita puntitos sueltos y tapa agujeritos dentro del logotipo.",
    verbo: "quito las manchitas",
  },
  "recortar-orillas": {
    titulo: "Recortar orillas",
    descripcion: "Recorta lo que sobra alrededor, con un margen chico.",
    verbo: "recorto lo que sobra",
  },
  "girar-derecha": {
    titulo: "Girar",
    descripcion: "Gira 90° a la derecha.",
    verbo: "lo giro a la derecha",
  },
  "girar-izquierda": {
    titulo: "Girar a la izquierda",
    descripcion: "Gira 90° a la izquierda.",
    verbo: "lo giro a la izquierda",
  },
  espejo: {
    titulo: "Espejo",
    descripcion: "Lo refleja de izquierda a derecha.",
    verbo: "lo reflejo como espejo",
  },
};

/** Chips del chat. «Girar a la izquierda» no lleva chip: se pide con palabras. */
export const HABILIDADES: ReadonlyArray<{ id: Habilidad; titulo: string; descripcion: string }> = (
  Object.keys(TABLA) as Habilidad[]
)
  .filter((id) => id !== "girar-izquierda")
  .map((id) => ({ id, titulo: TABLA[id].titulo, descripcion: TABLA[id].descripcion }));

/* ── Umbrales ─────────────────────────────────────────────────────────── */

const OPACO = 128; // las habilidades de color tocan de aquí para arriba
const VISIBLE = 32; // para contornos, motas y recortes
const TOL_FONDO = 32; // distancia RGB al fondo para «es fondo»
const TOL_FONDO_ORILLA = 40; // en la orilla de la imagen se tolera un poco más
const CERCA_SOMBREADO = 75; // vecino «casi fondo» = transición suave, no orilla
const DESVIO_MAX_ZONA = 9; // desviación de la distancia dentro de una zona de fondo
const AREA_MIN_ZONA = 0.0002; // fracción de la imagen
const MAX_TRANSPARENTE_EN_ORILLA = 0.25;
const MAX_SOMBREADO_EN_ORILLA = 0.3;
const SUAVE_ORILLA = 90; // hasta aquí un píxel de la orilla nueva lleva mezcla de fondo

/* ── Utilidades ───────────────────────────────────────────────────────── */

function clonar(img: Imagen): Imagen {
  return { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
}

const lumDe = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function dist(d: Uint8ClampedArray, i: number, f: ColorRgb) {
  const dr = d[i]! - f.r;
  const dg = d[i + 1]! - f.g;
  const db = d[i + 2]! - f.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function tieneTransparencia(img: Imagen) {
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) if (d[i]! < 255) return true;
  return false;
}

/** Componentes conexas de `mascara` (≠ 0). Etiquetas desde 1; 0 = fuera. */
function etiquetar(mascara: Uint8Array, w: number, h: number, ocho: boolean) {
  const etiqueta = new Int32Array(w * h);
  const cola = new Int32Array(w * h);
  const area: number[] = [0];
  let n = 0;
  for (let p0 = 0; p0 < w * h; p0++) {
    if (!mascara[p0] || etiqueta[p0]) continue;
    n++;
    let ini = 0;
    let fin = 0;
    cola[fin++] = p0;
    etiqueta[p0] = n;
    while (ini < fin) {
      const p = cola[ini++]!;
      const x = p % w;
      const y = (p - x) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (!ocho && dx && dy) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const q = yy * w + xx;
          if (mascara[q] && !etiqueta[q]) {
            etiqueta[q] = n;
            cola[fin++] = q;
          }
        }
      }
    }
    area.push(fin);
  }
  return { etiqueta, n, area };
}

function recortarA(img: Imagen, x0: number, y0: number, x1: number, y1: number): Imagen {
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    out.set(
      img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x1 + 1) * 4),
      y * w * 4,
    );
  return { data: out, width: w, height: h };
}

/** Rectángulo del contenido visible con margen (fracción del lado mayor). */
function cajaConMargen(img: Imagen, margen: number) {
  const { width: w, height: h, data: d } = img;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3]! >= VISIBLE) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const m = Math.round(Math.max(x1 - x0 + 1, y1 - y0 + 1) * margen);
  return {
    x0: Math.max(0, x0 - m),
    y0: Math.max(0, y0 - m),
    x1: Math.min(w - 1, x1 + m),
    y1: Math.min(h - 1, y1 + m),
  };
}

function recortarAlContenido(img: Imagen, margen: number) {
  const c = cajaConMargen(img, margen);
  if (!c) return { imagen: img, cambio: false };
  if (c.x0 === 0 && c.y0 === 0 && c.x1 === img.width - 1 && c.y1 === img.height - 1)
    return { imagen: img, cambio: false };
  return { imagen: recortarA(img, c.x0, c.y0, c.x1, c.y1), cambio: true };
}

/** Mediana por canal de los parches 5×5 de las cuatro esquinas. */
function fondoDeEsquinas(img: Imagen): ColorRgb {
  const { width: w, height: h, data: d } = img;
  const r: number[] = [];
  const g: number[] = [];
  const b: number[] = [];
  const t = Math.min(5, w, h);
  for (const [cx, cy] of [
    [0, 0],
    [w - t, 0],
    [0, h - t],
    [w - t, h - t],
  ] as const)
    for (let y = cy; y < cy + t; y++)
      for (let x = cx; x < cx + t; x++) {
        const i = (y * w + x) * 4;
        r.push(d[i]!);
        g.push(d[i + 1]!);
        b.push(d[i + 2]!);
      }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1]!;
  return { r: med(r), g: med(g), b: med(b) };
}

/** Con transparencia: el color opaco más frecuente en la orilla del alfa que
 * sea claro y casi neutro (los restos del fondo de la foto). Null si no hay
 * un candidato claro. */
function fondoDeLaOrillaDelAlfa(img: Imagen): ColorRgb | null {
  const { width: w, height: h, data: d } = img;
  const cuenta = new Uint32Array(4096);
  const suma = new Float64Array(4096 * 3);
  let total = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (d[p * 4 + 3]! < OPACO) continue;
      const orilla =
        (x > 0 && d[(p - 1) * 4 + 3]! < OPACO) ||
        (x < w - 1 && d[(p + 1) * 4 + 3]! < OPACO) ||
        (y > 0 && d[(p - w) * 4 + 3]! < OPACO) ||
        (y < h - 1 && d[(p + w) * 4 + 3]! < OPACO);
      if (!orilla) continue;
      const i = p * 4;
      const k = ((d[i]! >> 4) << 8) | ((d[i + 1]! >> 4) << 4) | (d[i + 2]! >> 4);
      cuenta[k] = cuenta[k]! + 1;
      suma[k * 3] = suma[k * 3]! + d[i]!;
      suma[k * 3 + 1] = suma[k * 3 + 1]! + d[i + 1]!;
      suma[k * 3 + 2] = suma[k * 3 + 2]! + d[i + 2]!;
      total++;
    }
  let mejor = -1;
  for (let k = 0; k < 4096; k++) {
    if (!cuenta[k]) continue;
    const r = suma[k * 3]! / cuenta[k]!;
    const g = suma[k * 3 + 1]! / cuenta[k]!;
    const b = suma[k * 3 + 2]! / cuenta[k]!;
    const neutro = Math.max(r, g, b) - Math.min(r, g, b) <= 40;
    if (!neutro || lumDe(r, g, b) < 160) continue;
    if (mejor < 0 || cuenta[k]! > cuenta[mejor]!) mejor = k;
  }
  if (mejor < 0 || cuenta[mejor]! < Math.max(12, total * 0.03)) return null;
  const c = cuenta[mejor]!;
  return {
    r: Math.round(suma[mejor * 3]! / c),
    g: Math.round(suma[mejor * 3 + 1]! / c),
    b: Math.round(suma[mejor * 3 + 2]! / c),
  };
}

function colorDeFondo(img: Imagen, ctx?: Contexto): ColorRgb | null {
  if (ctx?.colorFondo) return ctx.colorFondo;
  return tieneTransparencia(img) ? fondoDeLaOrillaDelAlfa(img) : fondoDeEsquinas(img);
}

/** Suaviza 1 px la orilla nueva: los vecinos que quedan y todavía traen mezcla
 * del fondo (antialias) bajan su alfa en proporción y se les saca el fondo del
 * color. Un trazo de color limpio queda intacto. */
function suavizarOrillaNueva(img: Imagen, quitado: Uint8Array, fondo: ColorRgb) {
  const { width: w, height: h, data: d } = img;
  const tocado = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (!quitado[p]) continue;
    const x = p % w;
    const y = (p - x) / w;
    const vecinos = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];
    for (const q of vecinos) {
      if (q < 0 || quitado[q] || tocado[q] || d[q * 4 + 3]! === 0) continue;
      tocado[q] = 1;
      const i = q * 4;
      const t = Math.min(1, dist(d, i, fondo) / SUAVE_ORILLA);
      if (t >= 1) continue;
      const tt = Math.max(t, 0.05);
      d[i] = (d[i]! - (1 - tt) * fondo.r) / tt;
      d[i + 1] = (d[i + 1]! - (1 - tt) * fondo.g) / tt;
      d[i + 2] = (d[i + 2]! - (1 - tt) * fondo.b) / tt;
      d[i + 3] = Math.round(d[i + 3]! * t);
    }
  }
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/* ── Habilidades que quitan fondo, limpian o recortan ─────────────────── */

function quitarFondoEntreSecciones(img: Imagen, ctx?: Contexto): ResultadoDeHabilidad {
  const fondo = colorDeFondo(img, ctx);
  if (!fondo)
    return {
      imagen: img,
      cambio: false,
      nota: "No sé de qué color era el fondo de la foto, así que no toqué nada.",
    };
  const { width: w, height: h } = img;
  const d = img.data;
  const N = w * h;
  const distancia = new Float32Array(N);
  const mascara = new Uint8Array(N);
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    distancia[p] = dist(d, i, fondo);
    if (d[i + 3]! >= OPACO && distancia[p]! < TOL_FONDO) mascara[p] = 1;
  }
  const { etiqueta, n, area } = etiquetar(mascara, w, h, false);
  if (!n) return { imagen: img, cambio: false, nota: "No encontré fondo encerrado." };
  const borde = new Uint8Array(n + 1);
  const suma = new Float64Array(n + 1);
  const suma2 = new Float64Array(n + 1);
  const orilla = new Uint32Array(n + 1);
  const orillaTransp = new Uint32Array(n + 1);
  const orillaSuave = new Uint32Array(n + 1);
  for (let p = 0; p < N; p++) {
    const e = etiqueta[p]!;
    if (!e) continue;
    const x = p % w;
    const y = (p - x) / w;
    suma[e] = suma[e]! + distancia[p]!;
    suma2[e] = suma2[e]! + distancia[p]! * distancia[p]!;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) borde[e] = 1;
    const vecinos = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];
    for (const q of vecinos) {
      if (q < 0 || etiqueta[q] === e) continue;
      orilla[e] = orilla[e]! + 1;
      if (d[q * 4 + 3]! < OPACO) orillaTransp[e] = orillaTransp[e]! + 1;
      else if (distancia[q]! < CERCA_SOMBREADO) orillaSuave[e] = orillaSuave[e]! + 1;
    }
  }
  const areaMin = Math.max(4, N * AREA_MIN_ZONA);
  const quitar = new Uint8Array(n + 1);
  let quitadas = 0;
  let sombreadas = 0;
  for (let e = 1; e <= n; e++) {
    const a = area[e]!;
    if (borde[e] || a < areaMin) continue;
    if (orilla[e]! && orillaTransp[e]! / orilla[e]! > MAX_TRANSPARENTE_EN_ORILLA) continue;
    const media = suma[e]! / a;
    const desvio = Math.sqrt(Math.max(0, suma2[e]! / a - media * media));
    const suave = orilla[e]! ? orillaSuave[e]! / orilla[e]! : 0;
    if (desvio > DESVIO_MAX_ZONA || suave > MAX_SOMBREADO_EN_ORILLA) {
      sombreadas++;
      continue;
    }
    quitar[e] = 1;
    quitadas++;
  }
  const extra = sombreadas
    ? ` Dejé ${plural(sombreadas, "zona clara con sombreado", "zonas claras con sombreado")} porque parece parte del dibujo.`
    : "";
  if (!quitadas)
    return { imagen: img, cambio: false, nota: "No encontré fondo encerrado." + extra };
  const out = clonar(img);
  const quitado = new Uint8Array(N);
  for (let p = 0; p < N; p++)
    if (quitar[etiqueta[p]!] && etiqueta[p]) {
      quitado[p] = 1;
      out.data[p * 4 + 3] = 0;
    }
  suavizarOrillaNueva(out, quitado, fondo);
  return {
    imagen: out,
    cambio: true,
    nota:
      `Quité ${plural(quitadas, "zona de fondo encerrada", "zonas de fondo encerradas")}.` + extra,
  };
}

/** Quita componentes chicos lejos del cuerpo. Devuelve cuántos quitó. */
function quitarMotasLejanas(img: Imagen) {
  const { width: w, height: h, data: d } = img;
  const N = w * h;
  const mascara = new Uint8Array(N);
  let opacos = 0;
  for (let p = 0; p < N; p++)
    if (d[p * 4 + 3]! >= VISIBLE) {
      mascara[p] = 1;
      opacos++;
    }
  const { etiqueta, n, area } = etiquetar(mascara, w, h, true);
  if (n < 2) return 0;
  let mayor = 0;
  for (let e = 1; e <= n; e++) mayor = Math.max(mayor, area[e]!);
  const x0 = new Int32Array(n + 1).fill(w);
  const y0 = new Int32Array(n + 1).fill(h);
  const x1 = new Int32Array(n + 1).fill(-1);
  const y1 = new Int32Array(n + 1).fill(-1);
  for (let p = 0; p < N; p++) {
    const e = etiqueta[p]!;
    if (!e) continue;
    const x = p % w;
    const y = (p - x) / w;
    if (x < x0[e]!) x0[e] = x;
    if (x > x1[e]!) x1[e] = x;
    if (y < y0[e]!) y0[e] = y;
    if (y > y1[e]!) y1[e] = y;
  }
  let cx0 = w;
  let cy0 = h;
  let cx1 = -1;
  let cy1 = -1;
  for (let e = 1; e <= n; e++)
    if (area[e]! >= mayor * 0.02) {
      cx0 = Math.min(cx0, x0[e]!);
      cy0 = Math.min(cy0, y0[e]!);
      cx1 = Math.max(cx1, x1[e]!);
      cy1 = Math.max(cy1, y1[e]!);
    }
  const m = Math.round(Math.max(w, h) * 0.05);
  cx0 -= m;
  cy0 -= m;
  cx1 += m;
  cy1 += m;
  const quitar = new Uint8Array(n + 1);
  let quitadas = 0;
  for (let e = 1; e <= n; e++) {
    if (area[e]! >= opacos * 0.01) continue;
    const lejos = x1[e]! < cx0 || x0[e]! > cx1 || y1[e]! < cy0 || y0[e]! > cy1;
    if (lejos) {
      quitar[e] = 1;
      quitadas++;
    }
  }
  if (quitadas)
    for (let p = 0; p < N; p++) if (quitar[etiqueta[p]!] && etiqueta[p]) d[p * 4 + 3] = 0;
  return quitadas;
}

/** El filo de fondo que quedó entre lo transparente y el dibujo (el halo del
 * recorte). Sólo cuenta una franja ANGOSTA de color fondo que toca a la vez lo
 * transparente y el dibujo: unas letras blancas sobre transparente no tocan
 * dibujo de otro color, y una zona ancha no es filo. Marca en `quitado` y
 * devuelve cuántas franjas quitó. */
function quitarHalo(img: Imagen, fondo: ColorRgb, quitado: Uint8Array) {
  const { width: w, height: h, data: d } = img;
  const N = w * h;
  const mascara = new Uint8Array(N);
  for (let p = 0; p < N; p++)
    if (d[p * 4 + 3]! >= VISIBLE && dist(d, p * 4, fondo) < TOL_FONDO_ORILLA) mascara[p] = 1;
  const { etiqueta, n, area } = etiquetar(mascara, w, h, false);
  if (!n) return 0;
  const conTransp = new Uint32Array(n + 1);
  const conDibujo = new Uint32Array(n + 1);
  for (let p = 0; p < N; p++) {
    const e = etiqueta[p]!;
    if (!e) continue;
    const x = p % w;
    const y = (p - x) / w;
    const vecinos = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];
    for (const q of vecinos) {
      if (q < 0 || etiqueta[q] === e) continue;
      if (d[q * 4 + 3]! < VISIBLE) conTransp[e] = conTransp[e]! + 1;
      else if (!mascara[q]) conDibujo[e] = conDibujo[e]! + 1;
    }
  }
  const quitar = new Uint8Array(n + 1);
  let quitadas = 0;
  for (let e = 1; e <= n; e++) {
    const t = conTransp[e]!;
    const g = conDibujo[e]!;
    if (!t || g < t * 0.5) continue;
    if (area[e]! / Math.max(t, g) > 4) continue; // más de ~4 px de grueso: no es filo
    quitar[e] = 1;
    quitadas++;
  }
  if (quitadas)
    for (let p = 0; p < N; p++) {
      const e = etiqueta[p]!;
      if (e && quitar[e]) {
        quitado[p] = 1;
        d[p * 4 + 3] = 0;
      }
    }
  return quitadas;
}

function reescanearLimite(img: Imagen, ctx?: Contexto): ResultadoDeHabilidad {
  const out = clonar(img);
  const { width: w, height: h, data: d } = out;
  const N = w * h;
  const partes: string[] = [];
  const fondo = colorDeFondo(img, ctx);
  if (fondo) {
    /* Inundación desde la orilla de la imagen por píxeles opacos casi fondo. */
    const quitado = new Uint8Array(N);
    const cola = new Int32Array(N);
    let fin = 0;
    const esFondo = (p: number) =>
      d[p * 4 + 3]! >= VISIBLE && dist(d, p * 4, fondo) < TOL_FONDO_ORILLA;
    for (let x = 0; x < w; x++)
      for (const p of [x, (h - 1) * w + x])
        if (!quitado[p] && esFondo(p)) {
          quitado[p] = 1;
          cola[fin++] = p;
        }
    for (let y = 0; y < h; y++)
      for (const p of [y * w, y * w + w - 1])
        if (!quitado[p] && esFondo(p)) {
          quitado[p] = 1;
          cola[fin++] = p;
        }
    let ini = 0;
    while (ini < fin) {
      const p = cola[ini++]!;
      const x = p % w;
      const y = (p - x) / w;
      const vecinos = [
        x > 0 ? p - 1 : -1,
        x < w - 1 ? p + 1 : -1,
        y > 0 ? p - w : -1,
        y < h - 1 ? p + w : -1,
      ];
      for (const q of vecinos)
        if (q >= 0 && !quitado[q] && esFondo(q)) {
          quitado[q] = 1;
          cola[fin++] = q;
        }
    }
    if (fin) {
      for (let p = 0; p < N; p++) if (quitado[p]) d[p * 4 + 3] = 0;
      partes.push("quité el fondo pegado a la orilla");
    }
    const halos = quitarHalo(out, fondo, quitado);
    if (halos) partes.push("quité el filo de fondo alrededor del logotipo");
    if (fin || halos) suavizarOrillaNueva(out, quitado, fondo);
  }
  const motas = quitarMotasLejanas(out);
  if (motas) partes.push(`quité ${plural(motas, "mota suelta", "motas sueltas")}`);
  const r = recortarAlContenido(out, 0.02);
  if (r.cambio) partes.push("recorté al contorno");
  if (!partes.length)
    return {
      imagen: img,
      cambio: false,
      nota: fondo
        ? "Volví a escanear y el límite ya estaba bien."
        : "Volví a escanear: no hay motas ni orillas que recortar, y no sé de qué color era el fondo.",
    };
  const texto = partes.join(", ");
  return { imagen: r.imagen, cambio: true, nota: texto[0]!.toUpperCase() + texto.slice(1) + "." };
}

function quitarManchas(img: Imagen): ResultadoDeHabilidad {
  const { width: w, height: h } = img;
  const N = w * h;
  const out = clonar(img);
  const d = out.data;
  const mascara = new Uint8Array(N);
  let opacos = 0;
  for (let p = 0; p < N; p++)
    if (d[p * 4 + 3]! >= VISIBLE) {
      mascara[p] = 1;
      opacos++;
    }
  if (!opacos) return { imagen: img, cambio: false, nota: "No hay logotipo que limpiar." };
  const diminuto = Math.max(6, Math.min(N * 0.00005, opacos * 0.002));
  /* 1) Motas opacas diminutas sueltas → transparentes. */
  const op = etiquetar(mascara, w, h, true);
  let mayor = 0;
  for (let e = 1; e <= op.n; e++) mayor = Math.max(mayor, op.area[e]!);
  let motas = 0;
  const quitar = new Uint8Array(op.n + 1);
  for (let e = 1; e <= op.n; e++)
    if (op.area[e]! <= diminuto && op.area[e]! < mayor) {
      quitar[e] = 1;
      motas++;
    }
  if (motas)
    for (let p = 0; p < N; p++) {
      const e = op.etiqueta[p]!;
      if (e && quitar[e]) d[p * 4 + 3] = 0;
    }
  /* 2) Agujeritos de alfa diminutos dentro → color medio de su orilla. */
  const hueco = new Uint8Array(N);
  for (let p = 0; p < N; p++) hueco[p] = d[p * 4 + 3]! < VISIBLE ? 1 : 0;
  const hu = etiquetar(hueco, w, h, false);
  const borde = new Uint8Array(hu.n + 1);
  const sr = new Float64Array(hu.n + 1);
  const sg = new Float64Array(hu.n + 1);
  const sb = new Float64Array(hu.n + 1);
  const sc = new Uint32Array(hu.n + 1);
  for (let p = 0; p < N; p++) {
    const e = hu.etiqueta[p]!;
    if (!e || hu.area[e]! > diminuto) continue;
    const x = p % w;
    const y = (p - x) / w;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) borde[e] = 1;
    const vecinos = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];
    for (const q of vecinos)
      if (q >= 0 && !hu.etiqueta[q] && d[q * 4 + 3]! >= OPACO) {
        sr[e] = sr[e]! + d[q * 4]!;
        sg[e] = sg[e]! + d[q * 4 + 1]!;
        sb[e] = sb[e]! + d[q * 4 + 2]!;
        sc[e] = sc[e]! + 1;
      }
  }
  let tapados = 0;
  const tapar = new Uint8Array(hu.n + 1);
  for (let e = 1; e <= hu.n; e++)
    if (hu.area[e]! <= diminuto && !borde[e] && sc[e]) {
      tapar[e] = 1;
      tapados++;
    }
  if (tapados)
    for (let p = 0; p < N; p++) {
      const e = hu.etiqueta[p]!;
      if (!e || !tapar[e]) continue;
      d[p * 4] = sr[e]! / sc[e]!;
      d[p * 4 + 1] = sg[e]! / sc[e]!;
      d[p * 4 + 2] = sb[e]! / sc[e]!;
      d[p * 4 + 3] = 255;
    }
  if (!motas && !tapados)
    return { imagen: img, cambio: false, nota: "No encontré manchas sueltas ni agujeritos." };
  const partes: string[] = [];
  if (motas) partes.push(`quité ${plural(motas, "manchita suelta", "manchitas sueltas")}`);
  if (tapados) partes.push(`tapé ${plural(tapados, "agujerito", "agujeritos")}`);
  const texto = partes.join(" y ");
  return { imagen: out, cambio: true, nota: texto[0]!.toUpperCase() + texto.slice(1) + "." };
}

/* ── Habilidades de color: sólo alfa ≥ 128, el alfa no se toca ────────── */

/** Aplica una curva de luminancia (tabla 0–255) escalando RGB para no mover el
 * tono; si un canal se pasa de 255, se comprime hacia el gris de esa luz. */
function aplicarCurvaDeLuz(img: Imagen, tabla: Float32Array) {
  const out = clonar(img);
  const d = out.data;
  const s = img.data;
  let cambiados = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (s[i + 3]! < OPACO) continue;
    const r = s[i]!;
    const g = s[i + 1]!;
    const b = s[i + 2]!;
    const y = lumDe(r, g, b);
    const yn = tabla[Math.round(y)]!;
    let nr: number;
    let ng: number;
    let nb: number;
    if (y < 0.5) {
      nr = ng = nb = yn;
    } else {
      const k = yn / y;
      nr = r * k;
      ng = g * k;
      nb = b * k;
      const mx = Math.max(nr, ng, nb);
      if (mx > 255) {
        const t = (255 - yn) / Math.max(1e-6, mx - yn);
        nr = yn + (nr - yn) * t;
        ng = yn + (ng - yn) * t;
        nb = yn + (nb - yn) * t;
      }
    }
    d[i] = nr;
    d[i + 1] = ng;
    d[i + 2] = nb;
    if (d[i] !== r || d[i + 1] !== g || d[i + 2] !== b) cambiados++;
  }
  return { out, cambiados };
}

function histogramaDeLuz(img: Imagen) {
  const hist = new Uint32Array(256);
  const d = img.data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3]! >= OPACO) {
      {
        const v = Math.round(lumDe(d[i]!, d[i + 1]!, d[i + 2]!));
        hist[v] = hist[v]! + 1;
      }
      n++;
    }
  return { hist, n };
}

function percentil(hist: Uint32Array, n: number, q: number) {
  const meta = n * q;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!;
    if (acc >= meta) return v;
  }
  return 255;
}

/* MEJORAR LUZ SÓLO ACLARA (Diego, 2026-10-29: «siempre, MEJORÁNDOLA»). La
 * primera versión estiraba los niveles desde el punto negro, como unos niveles
 * automáticos: en un logotipo con delineado oscuro eso hundía todos los tonos
 * medios (BIMBO salía guinda). Aquí ningún píxel baja: se lleva el blanco al
 * tope y, si aun así queda oscuro, se levantan las sombras con una gamma. */
function mejorarLuz(img: Imagen): ResultadoDeHabilidad {
  const { hist, n } = histogramaDeLuz(img);
  if (!n) return { imagen: img, cambio: false, nota: "No hay logotipo al que darle luz." };
  const alto = percentil(hist, n, 0.99);
  const tabla = new Float32Array(256);
  const blanco = alto < 248 && alto > 24 ? 255 / alto : 1;
  for (let v = 0; v < 256; v++) tabla[v] = Math.min(255, v * blanco);
  let media = 0;
  for (let v = 0; v < 256; v++) media += hist[v]! * tabla[v]!;
  media /= n * 255;
  let gamma = 1;
  if (media > 0.01 && media < 0.45)
    gamma = Math.min(1, Math.max(0.55, Math.log(0.5) / Math.log(media)));
  if (gamma < 1) for (let v = 0; v < 256; v++) tabla[v] = 255 * Math.pow(tabla[v]! / 255, gamma);
  for (let v = 0; v < 256; v++) tabla[v] = Math.max(v, tabla[v]!);
  if (blanco === 1 && gamma === 1)
    return { imagen: img, cambio: false, nota: "La luz ya estaba bien; no la moví." };
  const { out, cambiados } = aplicarCurvaDeLuz(img, tabla);
  if (!cambiados) return { imagen: img, cambio: false, nota: "La luz ya estaba bien; no la moví." };
  return {
    imagen: out,
    cambio: true,
    nota: gamma < 1 ? "Le di más luz y levanté las sombras." : "Le di más luz.",
  };
}

function masContraste(img: Imagen): ResultadoDeHabilidad {
  const { hist, n } = histogramaDeLuz(img);
  if (!n) return { imagen: img, cambio: false, nota: "No hay logotipo al que subirle contraste." };
  let m = 0;
  for (let v = 0; v < 256; v++) m += hist[v]! * v;
  m /= n;
  const tabla = new Float32Array(256);
  for (let v = 0; v < 256; v++) tabla[v] = Math.min(255, Math.max(0, (v - m) * 1.25 + m));
  const { out, cambiados } = aplicarCurvaDeLuz(img, tabla);
  if (!cambiados) return { imagen: img, cambio: false, nota: "El contraste ya está al tope." };
  return { imagen: out, cambio: true, nota: "Subí el contraste." };
}

function coloresVivos(img: Imagen): ResultadoDeHabilidad {
  const out = clonar(img);
  const d = out.data;
  let cambiados = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < OPACO) continue;
    const r = d[i]!;
    const g = d[i + 1]!;
    const b = d[i + 2]!;
    const y = lumDe(r, g, b);
    d[i] = y + (r - y) * 1.2;
    d[i + 1] = y + (g - y) * 1.2;
    d[i + 2] = y + (b - y) * 1.2;
    if (d[i] !== r || d[i + 1] !== g || d[i + 2] !== b) cambiados++;
  }
  if (!cambiados)
    return {
      imagen: img,
      cambio: false,
      nota: "El logotipo es blanco, negro o gris; no hay color que avivar.",
    };
  return { imagen: out, cambio: true, nota: "Avivé los colores." };
}

/** Máscara de enfoque 3×3 (cantidad 0.6) sólo donde el píxel y sus 8 vecinos
 * son opacos: la orilla del alfa no recibe halo. */
function masNitidez(img: Imagen): ResultadoDeHabilidad {
  const { width: w, height: h } = img;
  const s = img.data;
  const out = clonar(img);
  const d = out.data;
  const CANTIDAD = 0.6;
  let cambiados = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      let todos = true;
      for (let dy = -1; dy <= 1 && todos; dy++)
        for (let dx = -1; dx <= 1; dx++)
          if (s[(p + dy * w + dx) * 4 + 3]! < OPACO) {
            todos = false;
            break;
          }
      if (!todos) continue;
      const i = p * 4;
      for (let c = 0; c < 3; c++) {
        let suma = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) suma += s[(p + dy * w + dx) * 4 + c]!;
        const v = s[i + c]!;
        d[i + c] = v + (v - suma / 9) * CANTIDAD;
      }
      if (d[i] !== s[i] || d[i + 1] !== s[i + 1] || d[i + 2] !== s[i + 2]) cambiados++;
    }
  if (!cambiados)
    return {
      imagen: img,
      cambio: false,
      nota: "No hay detalle que enfocar: el logotipo es de color plano.",
    };
  return { imagen: out, cambio: true, nota: "Le di nitidez." };
}

/* ── Geometría ────────────────────────────────────────────────────────── */

function girar(img: Imagen, derecha: boolean): Imagen {
  const { width: w, height: h, data: s } = img;
  const d = new Uint8ClampedArray(s.length);
  const s32 = new Uint32Array(s.buffer, s.byteOffset, w * h);
  const d32 = new Uint32Array(d.buffer, 0, w * h);
  /* Destino de h×w: (x, y) → derecha: (h−1−y, x); izquierda: (y, w−1−x). */
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      d32[derecha ? x * h + (h - 1 - y) : (w - 1 - x) * h + y] = s32[y * w + x]!;
  return { data: d, width: h, height: w };
}

function espejo(img: Imagen): Imagen {
  const { width: w, height: h, data: s } = img;
  const d = new Uint8ClampedArray(s.length);
  const s32 = new Uint32Array(s.buffer, s.byteOffset, w * h);
  const d32 = new Uint32Array(d.buffer, 0, w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) d32[y * w + (w - 1 - x)] = s32[y * w + x]!;
  return { data: d, width: w, height: h };
}

/* ── Entrada pública ──────────────────────────────────────────────────── */

export function aplicarHabilidad(img: Imagen, id: Habilidad, ctx?: Contexto): ResultadoDeHabilidad {
  /* Uint32Array necesita el buffer alineado: se copia si no lo está. */
  if (img.data.byteOffset % 4) img = clonar(img);
  switch (id) {
    case "quitar-fondo-entre-secciones":
      return quitarFondoEntreSecciones(img, ctx);
    case "reescanear-limite":
      return reescanearLimite(img, ctx);
    case "mejorar-luz":
      return mejorarLuz(img);
    case "mas-contraste":
      return masContraste(img);
    case "mas-nitidez":
      return masNitidez(img);
    case "colores-vivos":
      return coloresVivos(img);
    case "quitar-manchas":
      return quitarManchas(img);
    case "recortar-orillas": {
      const r = recortarAlContenido(img, 0.03);
      return {
        imagen: r.imagen,
        cambio: r.cambio,
        nota: r.cambio ? "Recorté lo que sobraba alrededor." : "No sobraba nada alrededor.",
      };
    }
    case "girar-derecha":
      return { imagen: girar(img, true), cambio: true, nota: "Lo giré a la derecha." };
    case "girar-izquierda":
      return { imagen: girar(img, false), cambio: true, nota: "Lo giré a la izquierda." };
    case "espejo":
      return { imagen: espejo(img), cambio: true, nota: "Lo reflejé como espejo." };
  }
}

/* ── Interpretar lo que escribe el cliente ────────────────────────────── */

/** Minúsculas, sin acentos, sin signos y con las faltas comunes corregidas. */
function normalizar(texto: string) {
  return (
    " " +
    texto
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/ctrl\s*\+\s*z/g, "ctrl z")
      .replace(/[^a-z0-9ñ ]+/g, " ")
      .replace(/([a-z])\1{2,}/g, "$1")
      .replace(/\bk(?=[ie])/g, "qu")
      .replace(/\bq\b/g, "que")
      .replace(/\bxq\b|\bporq\b/g, "porque")
      .replace(/obscur/g, "oscur")
      .replace(/\bmaz\b|\bmass\b/g, "mas")
      .replace(/\s+/g, " ")
      .trim() +
    " "
  );
}

type Regla = { r: RegExp; h?: Habilidad[]; e?: Especial; excluyeSi?: RegExp };

/* El orden importa sólo para desempatar en la misma posición; la cadena final
 * sigue el orden en que el cliente lo escribió. */
const REGLAS: Regla[] = [
  {
    r: /\b(original|empez\w* de nuevo|empez\w* otra vez|desde cero|de cero|reinici\w*|resetea\w*)\b/,
    e: "original",
    excluyeSi: /\b(usa|deja|quiero|continu\w*)\b.{0,25}\boriginal\b/,
  },
  {
    r: /\b(deshaz\w*|deshac\w*|desas\w*|deshas\w*|ctrl z|control z|undo|revierte\w*|reversa|regres\w*|vuelve como estaba|como estaba)\b/,
    e: "deshacer",
    excluyeSi: /\bregres\w* (al|a la|a lo) original\b/,
  },
  {
    r: /\b(haz\w* (una |otra )?nuev[ao]|hazla de nuevo|hazlo de nuevo|conviert\w*|convert\w*|redibuj\w*|reconstru\w*|re ?vectoriz\w*|vectoriz\w*|rehaz\w*|vuelve a hacerl[ao]|vuelve a dibujarl[ao]|dibujal[ao] de nuevo)\b/,
    e: "reconstruir",
  },
  {
    r: /\b(tal cual|como (la|lo) (subi|mande|traje|envie|di)|como (la|lo) (subio|mando|trajo) el cliente|como viene|sin cambios|sin mover nada|imagen del cliente|foto del cliente|logo del cliente|dejal[ao] (asi|como esta)|asi esta bien|asi dejal[ao]|usa (la|el|mi) (foto|imagen|logo) original)\b/,
    e: "imagen-del-cliente",
  },
  {
    r: /\b(fondo|blanco|relleno|cuadrito|color)\b.{0,30}\b(adentro|dentro|interior|entre|en medio|hueco|huecos|secciones)\b|\b(adentro|dentro|entre|en medio|hueco|huecos|interior)\b.{0,30}\b(fondo|blanco|blancos)\b|\b(la|las|el) (o|a|e|d|b|p|q|r|g|letra|letras|ocho|cero)\b.{0,25}\b(blanco|fondo|relleno|tapad\w*|rellen\w*)|\b(huecos?|agujeros?)\b.{0,20}\b(tapad\w*|rellen\w*|blanc\w*)/,
    h: ["quitar-fondo-entre-secciones"],
  },
  {
    r: /\b(escane\w*|reescane\w*|re escane\w*|detect\w*|limite|contorno|mal recortad\w*|mal cortad\w*|sobra fondo|queda fondo|tiene fondo|todavia (tiene|trae) fondo|fondo (alrededor|en la orilla|en las orillas|pegado)|borde blanco|orilla blanca|halo|quit\w* (el |todo el )?fondo|borra\w* (el )?fondo)\b/,
    h: ["reescanear-limite"],
    excluyeSi: /\b(fondo|blanco)\b.{0,30}\b(adentro|dentro|interior|entre|en medio|hueco)\b/,
  },
  {
    r: /\b(oscur\w*|luz|ilumin\w*|brillo|brillant\w*|aclar\w*|mas clar[ao]|muy negr[ao]|sombrio|apagad[ao] de luz|no se ve bien)\b/,
    h: ["mejorar-luz"],
  },
  { r: /\b(contrast\w*)\b/, h: ["mas-contraste"] },
  {
    r: /\b(nitid\w*|nitidez|enfoc\w*|desenfoc\w*|borros\w*|defini\w*|pixelead\w*|filos?)\b/,
    h: ["mas-nitidez"],
  },
  {
    r: /\b(colou?res? (mas )?viv\w*|mas viv\w*|vivos?|vivas?|satur\w*|mas color|colores? (mas )?fuertes?|intens\w*|deslavad\w*|palid\w*|colores? apagad\w*|descolorid\w*)\b/,
    h: ["colores-vivos"],
  },
  {
    r: /\b(manch\w*|puntit\w*|puntos|motas?|motitas?|basur\w*|suciedad|suci[ao]s?|cochin\w*|polvo|limpi\w*|agujerit\w*)\b/,
    h: ["quitar-manchas"],
  },
  {
    r: /\b(recort(a|ale|alo|ala|ar|en|e)|recortal[ao]|lo que sobra|sobra espacio|espacio (de )?sobra|mucho espacio|quit\w* (el )?espacio|orillas sobrantes|cortal[ao])\b/,
    h: ["recortar-orillas"],
  },
  { r: /\b(de cabeza|180|al reves de arriba)\b/, h: ["girar-derecha", "girar-derecha"] },
  {
    r: /\b(gir\w*|rot\w*|de lado|chueco|enderez\w*)\b/,
    h: ["girar-derecha"],
    excluyeSi: /\b(izquierd\w*|contra las manecillas)\b/,
  },
  {
    r: /\b(gir\w*|rot\w*|voltea\w*)\b.{0,20}\b(izquierd\w*|contra las manecillas)\b/,
    h: ["girar-izquierda"],
  },
  {
    r: /\b(espejo|reflej\w*|invert\w*|al reves|voltea\w*( horizontal\w*)?|del otro lado)\b/,
    h: ["espejo"],
    excluyeSi: /\b(voltea\w*|gir\w*) .{0,20}izquierd\w*|de cabeza|al reves de arriba/,
  },
];

const OPCIONES =
  "quitar el fondo que quedó adentro (la O, entre letras), volver a escanear el límite, mejorar la luz, más contraste, más nitidez, colores más vivos, quitar manchas, recortar orillas, girar o espejo. También puedo deshacer, regresar al original, hacer la imagen nueva o dejarla como la subiste";

const ESPECIAL_TEXTO: Record<Especial, string> = {
  deshacer: "deshago el último cambio",
  original: "regreso al original",
  reconstruir: "hago la imagen nueva a partir de tu logotipo",
  "imagen-del-cliente": "uso la imagen tal como la subiste",
};

/** Texto libre del cliente (español de México, con o sin acentos, con faltas
 * comunes) → qué hacer. Varias peticiones en un mensaje se encadenan en el
 * orden en que las escribió. Si no entiende nada, todo vacío y una respuesta
 * que ofrece las opciones. */
export function interpretar(texto: string): Interpretacion {
  const t = normalizar(texto);
  const hallazgos: {
    pos: number;
    orden: number;
    h?: Habilidad[] | undefined;
    e?: Especial | undefined;
  }[] = [];
  REGLAS.forEach((regla, orden) => {
    if (regla.excluyeSi?.test(t)) return;
    const m = regla.r.exec(t);
    if (m) hallazgos.push({ pos: m.index, orden, h: regla.h, e: regla.e });
  });
  hallazgos.sort((a, b) => a.pos - b.pos || a.orden - b.orden);
  const habilidades: Habilidad[] = [];
  const especiales: Especial[] = [];
  for (const x of hallazgos) {
    if (x.e && !especiales.includes(x.e)) especiales.push(x.e);
    if (x.h && !x.h.every((h) => habilidades.includes(h))) habilidades.push(...x.h);
  }
  /* «Regrésalo al original» es original, no deshacer; «usa la original» es la
   * imagen del cliente. */
  if (especiales.includes("imagen-del-cliente")) {
    const i = especiales.indexOf("original");
    if (i >= 0) especiales.splice(i, 1);
  }
  if (!habilidades.length && !especiales.length)
    return {
      habilidades,
      especiales,
      respuesta: `No te entendí bien. Puedo ${OPCIONES}. ¿Qué le hago?`,
    };
  const pasos = [
    ...especiales.map((e) => ESPECIAL_TEXTO[e]),
    ...habilidades.map((h) => TABLA[h].verbo),
  ];
  const lista =
    pasos.length > 1 ? pasos.slice(0, -1).join(", ") + " y luego " + pasos.at(-1)! : pasos[0]!;
  return { habilidades, especiales, respuesta: `Va: ${lista}.` };
}
