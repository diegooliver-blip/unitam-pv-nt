/* SILUETA DE LA PRENDA Y SUS PUNTOS DE REFERENCIA (landmarks) · código puro, sin I/O.
 *
 * Para qué: traducir un punto del dibujo del NT (nt-dibujo.ts) a nuestras
 * fotos no se puede hacer con una regla de tres sobre la caja de la imagen,
 * porque el dibujo y la foto encuadran distinto (márgenes, mangas abiertas o
 * caídas, largo de la prenda). Se traduce por REFERENCIAS de la propia prenda
 * medidas igual en los dos: cuello, hombros, axilas, eje del torso, bastilla y
 * mangas. Este módulo las saca de una imagen RGBA.
 *
 * Máscara:
 *  - foto (public/prendas): fondo = transparente o casi blanco (>245 en los tres
 *    canales, como medir-torso.mjs), pero SOLO el conectado al borde. Así una
 *    prenda blanca con brillos no se agujerea por dentro.
 *  - dibujo (línea del NT): las líneas oscuras se engruesan `cierre` px para
 *    cerrar huecos del contorno, se rellena el fondo desde el borde y lo que no
 *    se alcanza es la prenda (el interior cerrado). Al final se adelgaza lo mismo
 *    para devolver el contorno a su lugar.
 *
 * Coordenadas: todo en % de la imagen que entra (x de 0 a 100 de izquierda a
 * derecha, y de 0 a 100 de arriba abajo). Los lados son DE LA IMAGEN
 * (`imgIzq` / `imgDer`). Pasarlos a lados de quien usa la prenda depende de la
 * vista: `ladoDeQuienUsa()`. Para pasar un punto de foto 2:3 a la caja 3:4 de la
 * pantalla: `aCaja34()` (mismo recorte que scripts/calibrar-modelos/rejilla.ts).
 *
 * Lo que no se lee con limpieza NO se rellena: el campo queda null y `avisos`
 * dice por qué (placeholder honesto).
 */

export interface ImagenRGBA {
  width: number;
  height: number;
  /** RGBA, 4 bytes por píxel. */
  data: Uint8Array | Uint8ClampedArray;
}

export type ModoSilueta = "foto" | "dibujo";
export type LadoImagen = "imgIzq" | "imgDer";

export interface Punto {
  x: number;
  y: number;
}

export interface Manga {
  /** Costura del hombro: la esquina del contorno de arriba entre cuello y manga. */
  hombro: Punto;
  /** Centro del extremo de la manga (puño en manga larga, bastilla en corta). */
  punta: Punto;
  /** Vector unitario hombro → punta (en % con aspecto corregido a px). */
  eje: Punto;
  /** Largo hombro→punta en % del ALTO de la imagen. */
  largo: number;
}

export interface Landmarks {
  modo: ModoSilueta;
  ancho: number;
  alto: number;
  /** Caja de la máscara en %. */
  caja: { x0: number; y0: number; x1: number; y1: number };
  /** Fracción del área de la imagen que es prenda. */
  area: number;
  /** x del eje central del torso, en %. */
  eje: number;
  cuello: { arriba: Punto; abajo: Punto | null } | null;
  hombros: Record<LadoImagen, Punto | null>;
  axilas: Record<LadoImagen, Punto | null>;
  /** Ancho del torso a la altura de las axilas (2 % abajo), en % del ancho. */
  anchoTorsoAxilas: number | null;
  bastilla: { izq: Punto; centro: Punto; der: Punto } | null;
  mangas: Record<LadoImagen, Manga | null>;
  forma: "torso-con-mangas" | "torso-sin-hueco-de-manga" | "no-es-torso" | "no-leida";
  avisos: string[];
}

/* ---------------------------------------------------------------- máscara */

const UMBRAL_FONDO_FOTO = 245;
const UMBRAL_LINEA_DIBUJO = 200;

export function mascaraDePrenda(img: ImagenRGBA, modo: ModoSilueta, cierre = 2): Uint8Array {
  const { width: W, height: H, data } = img;
  const n = W * H;
  // 1 = bloquea el relleno del fondo
  let bloque: Uint8Array = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 4] ?? 0;
    const g = data[i * 4 + 1] ?? 0;
    const b = data[i * 4 + 2] ?? 0;
    const a = data[i * 4 + 3] ?? 0;
    if (modo === "foto") {
      const fondo =
        a < 20 || (r > UMBRAL_FONDO_FOTO && g > UMBRAL_FONDO_FOTO && b > UMBRAL_FONDO_FOTO);
      bloque[i] = fondo ? 0 : 1;
    } else {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      bloque[i] = a >= 20 && lum < UMBRAL_LINEA_DIBUJO ? 1 : 0;
    }
  }
  if (modo === "dibujo" && cierre > 0) bloque = dilatar(bloque, W, H, cierre);
  // relleno del fondo desde el borde
  const fondo = new Uint8Array(n);
  const pila = new Int32Array(n);
  let sp = 0;
  const empuja = (i: number) => {
    if (!bloque[i] && !fondo[i]) {
      fondo[i] = 1;
      pila[sp++] = i;
    }
  };
  for (let x = 0; x < W; x++) {
    empuja(x);
    empuja((H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    empuja(y * W);
    empuja(y * W + W - 1);
  }
  while (sp > 0) {
    const i = pila[--sp]!;
    const x = i % W;
    if (x > 0) empuja(i - 1);
    if (x < W - 1) empuja(i + 1);
    if (i >= W) empuja(i - W);
    if (i < n - W) empuja(i + W);
  }
  let m: Uint8Array = new Uint8Array(n);
  for (let i = 0; i < n; i++) m[i] = fondo[i] ? 0 : 1;
  if (modo === "dibujo" && cierre > 0) m = erosionar(m, W, H, cierre);
  return quedarseConLaMayor(m, W, H);
}

function dilatar(m: Uint8Array, W: number, H: number, r: number): Uint8Array {
  // separable: caja (2r+1) horizontal y luego vertical
  const t = new Uint8Array(m.length);
  for (let y = 0; y < H; y++) {
    // pasada doble para alcanzar a ambos lados
    let prev = -1e9;
    for (let x = 0; x < W; x++) {
      if (m[y * W + x]) prev = x;
      if (x - prev <= r) t[y * W + x] = 1;
    }
    let next = 1e9;
    for (let x = W - 1; x >= 0; x--) {
      if (m[y * W + x]) next = x;
      if (next - x <= r) t[y * W + x] = 1;
    }
  }
  const o = new Uint8Array(m.length);
  for (let x = 0; x < W; x++) {
    let prev = -1e9;
    for (let y = 0; y < H; y++) {
      if (t[y * W + x]) prev = y;
      if (y - prev <= r) o[y * W + x] = 1;
    }
    let next = 1e9;
    for (let y = H - 1; y >= 0; y--) {
      if (t[y * W + x]) next = y;
      if (next - y <= r) o[y * W + x] = 1;
    }
  }
  return o;
}

function erosionar(m: Uint8Array, W: number, H: number, r: number): Uint8Array {
  const inv = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1;
  const d = dilatar(inv, W, H, r);
  for (let i = 0; i < m.length; i++) inv[i] = d[i] ? 0 : 1;
  return inv;
}

/** Deja sólo el componente conexo más grande (quita etiquetas, sombras sueltas). */
/** Tamaño de la 2.ª pieza / la 1.ª en la última máscara (filipina + pantalón
 * en un mismo «dibujo», gorra con visera suelta…). */
let ultimaSegundaPieza = 0;

function quedarseConLaMayor(m: Uint8Array, W: number, H: number): Uint8Array {
  const n = W * H;
  const etiqueta = new Int32Array(n);
  const pila = new Int32Array(n);
  let mejor = 0;
  let mejorTam = 0;
  let segundoTam = 0;
  let sig = 0;
  for (let s = 0; s < n; s++) {
    if (!m[s] || etiqueta[s]) continue;
    sig++;
    let sp = 0;
    let tam = 0;
    etiqueta[s] = sig;
    pila[sp++] = s;
    while (sp > 0) {
      const i = pila[--sp]!;
      tam++;
      const x = i % W;
      const vec = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
      for (const j of vec) {
        if (j >= 0 && j < n && m[j] && !etiqueta[j]) {
          etiqueta[j] = sig;
          pila[sp++] = j;
        }
      }
    }
    if (tam > mejorTam) {
      segundoTam = mejorTam;
      mejorTam = tam;
      mejor = sig;
    } else if (tam > segundoTam) segundoTam = tam;
  }
  const o = new Uint8Array(n);
  for (let i = 0; i < n; i++) o[i] = etiqueta[i] === mejor && mejor > 0 ? 1 : 0;
  void H;
  ultimaSegundaPieza = mejorTam ? segundoTam / mejorTam : 0;
  return o;
}

/* ---------------------------------------------------------------- tramos */

type Tramo = [number, number]; // [x0, x1] inclusive

function tramosDeFila(m: Uint8Array, W: number, y: number, huecoMin: number): Tramo[] {
  const runs: Tramo[] = [];
  let s = -1;
  for (let x = 0; x < W; x++) {
    const v = m[y * W + x];
    if (v && s < 0) s = x;
    if ((!v || x === W - 1) && s >= 0) {
      runs.push([s, v ? x : x - 1]);
      s = -1;
    }
  }
  const out: Tramo[] = [];
  for (const r of runs) {
    const u = out[out.length - 1];
    if (u && r[0] - u[1] - 1 < huecoMin) u[1] = r[1];
    else out.push([r[0], r[1]]);
  }
  return out;
}

const mediana = (xs: number[]): number => {
  const v = [...xs].sort((a, b) => a - b);
  return v.length ? (v[Math.floor(v.length / 2)] ?? NaN) : NaN;
};

/* ---------------------------------------------------------------- landmarks */

export function landmarksDeMascara(
  m: Uint8Array,
  W: number,
  H: number,
  modo: ModoSilueta,
): Landmarks {
  const avisos: string[] = [];
  const px = (x: number, y: number): Punto => ({
    x: Math.round((x / W) * 1000) / 10,
    y: Math.round((y / H) * 1000) / 10,
  });
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  let area = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (m[y * W + x]) {
        area++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const vacio: Landmarks = {
    modo,
    ancho: W,
    alto: H,
    caja: { x0: 0, y0: 0, x1: 0, y1: 0 },
    area: 0,
    eje: 50,
    cuello: null,
    hombros: { imgIzq: null, imgDer: null },
    axilas: { imgIzq: null, imgDer: null },
    anchoTorsoAxilas: null,
    bastilla: null,
    mangas: { imgIzq: null, imgDer: null },
    forma: "no-es-torso",
    avisos: ["máscara vacía: no se leyó la silueta"],
  };
  if (x1 < 0) return vacio;
  // la silueta llena (casi) toda la imagen: no es un dibujo de línea sobre
  // blanco ni una foto sobre fondo blanco (p. ej. una foto con pared de fondo
  // subida como «dibujo» al NT). No se inventan referencias.
  const tocaBordes =
    (x0 === 0 ? 1 : 0) + (y0 === 0 ? 1 : 0) + (x1 === W - 1 ? 1 : 0) + (y1 === H - 1 ? 1 : 0);
  if (area / (W * H) > 0.95 || (tocaBordes === 4 && area / (W * H) > 0.9))
    return {
      ...vacio,
      caja: { x0: 0, y0: 0, x1: 100, y1: 100 },
      area: Math.round((area / (W * H)) * 1000) / 1000,
      forma: "no-leida",
      avisos: [
        "la prenda llena la imagen o toca 3+ bordes: no hay fondo blanco que separe la silueta",
      ],
    };
  const altoP = y1 - y0 + 1;
  // en dibujo el contorno ya viene limpio (sin brillos de tela): basta 1 px de
  // hueco para separar manga y torso; en foto se piden 0.6 % (tapeta, costuras)
  const huecoMin = modo === "dibujo" ? 1 : Math.max(2, Math.round(W * 0.006));

  // eje: mediana del centro de la extensión de cada fila (mangas simétricas)
  const centros: number[] = [];
  for (let y = y0; y <= y1; y += Math.max(1, Math.floor(altoP / 200))) {
    const t = tramosDeFila(m, W, y, huecoMin);
    if (t.length) centros.push((t[0]![0] + t[t.length - 1]![1]) / 2);
  }
  const ejeX = mediana(centros);
  const ejeCol = Math.round(ejeX);

  const cacheEje = new Map<number, Tramo | null>();
  const tramoDelEje = (y: number): Tramo | null => {
    if (!cacheEje.has(y)) cacheEje.set(y, tramoDelEjeSinCache(y));
    return cacheEje.get(y) ?? null;
  };
  const tramoDelEjeSinCache = (y: number): Tramo | null => {
    const t = tramosDeFila(m, W, y, huecoMin);
    // el tramo que cruza el eje; si una abertura (cierre, escote) lo corta, el
    // más cercano al eje por cada lado se une
    const c = t.find(([a, b]) => a <= ejeCol && b >= ejeCol);
    if (c) return c;
    const izq = [...t].reverse().find(([, b]) => b < ejeCol);
    const der = t.find(([a]) => a > ejeCol);
    if (izq && der && der[0] - izq[1] < W * 0.06) return [izq[0], der[1]];
    return null;
  };

  // ---- cuello arriba: la fila más alta con prenda a ±3 % del eje
  const banda = Math.max(2, Math.round(W * 0.03));
  let cuelloArribaY = -1;
  for (let y = y0; y <= y1 && cuelloArribaY < 0; y++)
    for (let x = ejeCol - banda; x <= ejeCol + banda; x++)
      if (x >= 0 && x < W && m[y * W + x]) {
        cuelloArribaY = y;
        break;
      }
  // borde de arriba por columna
  const arriba = new Int32Array(W).fill(-1);
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++)
      if (m[y * W + x]) {
        arriba[x] = y;
        break;
      }

  // ---- axilas: la primera fila (de arriba abajo) con hueco entre manga y torso
  let axilaY = -1;
  let axIzqX = -1;
  let axDerX = -1;
  const desde = y0 + Math.round(altoP * 0.08);
  const hasta = y0 + Math.round(altoP * 0.75);
  for (let y = desde; y <= hasta; y++) {
    const t = tramosDeFila(m, W, y, huecoMin);
    const c = tramoDelEje(y);
    if (!c) continue;
    const fuera = t.filter(([a, b]) => b < c[0] || a > c[1]);
    const hayIzq = fuera.some(([, b]) => b < c[0]);
    const hayDer = fuera.some(([a]) => a > c[1]);
    if (hayIzq && hayDer) {
      axilaY = y;
      axIzqX = c[0];
      axDerX = c[1];
      break;
    }
  }
  let forma: Landmarks["forma"] = "torso-con-mangas";
  if (axilaY < 0) {
    // sin mangas sueltas: la axila es el punto más hacia dentro del costado
    // entre el 15 % y el 55 % del alto
    let mejor = -1;
    let mejorAncho = Infinity;
    let a0 = -1;
    let a1 = -1;
    for (let y = y0 + Math.round(altoP * 0.15); y <= y0 + Math.round(altoP * 0.55); y++) {
      const c = tramoDelEje(y);
      if (!c) continue;
      const w = c[1] - c[0];
      if (w < mejorAncho) {
        mejorAncho = w;
        mejor = y;
        a0 = c[0];
        a1 = c[1];
      }
    }
    if (mejor >= 0) {
      axilaY = mejor;
      axIzqX = a0;
      axDerX = a1;
      forma = "torso-sin-hueco-de-manga";
      avisos.push(
        "sin hueco entre manga y torso (no tiene mangas, o la manga larga cae pegada al cuerpo): axila = punto más angosto del costado entre 15 y 55 % del alto, dudosa",
      );
    } else {
      forma = "no-es-torso";
      avisos.push("no hay torso que cruce el eje: no se leen axilas");
    }
  }

  // ---- cuello abajo: base del cuello = primera fila (bajando desde arriba) en
  // que el tramo del eje ya mide 1.6× lo que medía arriba (empiezan los hombros)
  let cuelloAbajoY = -1;
  if (cuelloArribaY >= 0) {
    const ref = tramoDelEje(Math.min(y1, cuelloArribaY + Math.round(altoP * 0.01)));
    const anchoCuello = ref ? ref[1] - ref[0] : 0;
    const tope = axilaY > 0 ? axilaY : y0 + Math.round(altoP * 0.3);
    for (let y = cuelloArribaY; y < tope; y++) {
      const c = tramoDelEje(y);
      if (c && anchoCuello > 0 && c[1] - c[0] > anchoCuello * 1.6) {
        cuelloAbajoY = y;
        break;
      }
    }
  }
  if (cuelloAbajoY < 0) avisos.push("base del cuello no leída");

  // ---- hombros: esquina del borde de arriba donde la línea del hombro (que
  // sale recta del cuello) se quiebra hacia la manga. Se ajusta la recta con
  // el primer 35 % del camino cuello→costado y el hombro es el último punto que
  // todavía va pegado a ella (desvío < 0.4 % del alto) antes de despegarse más
  // de 1.5 %.
  const hombro = (lado: LadoImagen): Punto | null => {
    if (forma === "no-es-torso") return null;
    const sgn = lado === "imgIzq" ? -1 : 1;
    const yb = cuelloAbajoY >= 0 ? cuelloAbajoY : cuelloArribaY;
    if (yb < 0) return null;
    const cb = tramoDelEje(yb);
    if (!cb) return null;
    const xa = lado === "imgIzq" ? cb[0] : cb[1];
    const xAx = lado === "imgIzq" ? axIzqX : axDerX;
    const xFin = lado === "imgIzq" ? x0 : x1;
    const tramo = Math.abs(xAx - xa);
    if (tramo < 3) return null;
    // recta del hombro por mínimos cuadrados en [xa, xa + 35 %]
    let n = 0,
      sx = 0,
      sy = 0,
      sxx = 0,
      sxy = 0;
    // La recta no puede salirse de la silueta: si la «axila» cayó fuera de la
    // caja (sin hueco de manga), el 35 % rebasaba la imagen y el hombro salía
    // con x < 0 y y = NaN (visto en fotos de quirúrgico, 2026-11-18).
    const xr = Math.max(x0, Math.min(x1, xa + sgn * Math.round(tramo * 0.35)));
    for (let x = xa + sgn * Math.round(tramo * 0.08); sgn < 0 ? x >= xr : x <= xr; x += sgn) {
      if (arriba[x]! < 0) continue;
      n++;
      sx += x;
      sy += arriba[x]!;
      sxx += x * x;
      sxy += x * arriba[x]!;
    }
    if (n < 2) return null;
    const den = n * sxx - sx * sx || 1;
    const pend = (n * sxy - sx * sy) / den;
    const ord = (sy - pend * sx) / n;
    const tolAlta = H * 0.015;
    const tolBaja = H * 0.004;
    let ultimoPegado = xr;
    for (let x = xr; sgn < 0 ? x >= xFin : x <= xFin; x += sgn) {
      if (arriba[x]! < 0) continue;
      const dev = arriba[x]! - (pend * x + ord); // + = por debajo de la recta
      if (dev <= tolBaja) ultimoPegado = x;
      if (dev > tolAlta) break;
    }
    const yh = arriba[ultimoPegado];
    if (yh === undefined || yh < 0) return null;
    return px(ultimoPegado, yh);
  };
  let axilaTapada = false;
  const hIzq = hombro("imgIzq");
  const hDer = hombro("imgDer");

  // ---- bastilla: lo más bajo del torso cerca del eje
  let bastilla: Landmarks["bastilla"] = null;
  if (forma !== "no-es-torso") {
    let yb = -1;
    for (let y = y1; y >= y0 && yb < 0; y--)
      for (let x = ejeCol - banda * 2; x <= ejeCol + banda * 2; x++)
        if (x >= 0 && x < W && m[y * W + x]) {
          yb = y;
          break;
        }
    const yMed = Math.max(y0, yb - Math.round(altoP * 0.015));
    const c = tramoDelEje(yMed);
    if (yb >= 0 && c) {
      bastilla = {
        izq: px(c[0], yMed),
        centro: px(ejeX, yb),
        der: px(c[1], yMed),
      };
    } else avisos.push("bastilla no leída");
  }

  // ---- mangas: píxeles fuera de la línea del costado (x de la axila), por
  // debajo del hombro. La dirección de la manga es hombro → centroide de esos
  // píxeles; la punta es el centro del borde más lejano en esa dirección (el
  // puño en manga larga, la bastilla de la manga en corta).
  const manga = (lado: LadoImagen, h: Punto | null): Manga | null => {
    if (forma !== "torso-con-mangas" || !h) return null;
    const hx = (h.x / 100) * W;
    const hy = (h.y / 100) * H;
    const lim = lado === "imgIzq" ? axIzqX : axDerX;
    const cand: Array<[number, number]> = [];
    let cx = 0;
    let cy = 0;
    for (let y = Math.round(hy); y <= y1; y++) {
      const xs: [number, number] = lado === "imgIzq" ? [x0, lim - 1] : [lim + 1, x1];
      for (let x = xs[0]; x <= xs[1]; x++) {
        if (!m[y * W + x]) continue;
        // debajo de la axila sólo cuentan los tramos que quedan ENTEROS fuera
        // del costado (la manga suelta); un tramo que lo cruza es torso, falda
        // de la bata o pierna del overol
        if (y > axilaY) {
          const t = tramosDeFila(m, W, y, huecoMin).find(([a, b]) => a <= x && b >= x);
          if (!t || (lado === "imgIzq" ? t[1] >= lim : t[0] <= lim)) continue;
        }
        cand.push([x, y]);
        cx += x;
        cy += y;
      }
    }
    if (cand.length < 20) return null;
    cx /= cand.length;
    cy /= cand.length;
    const L0 = Math.hypot(cx - hx, cy - hy) || 1;
    const dx = (cx - hx) / L0;
    const dy = (cy - hy) / L0;
    let pMax = -Infinity;
    for (const [x, y] of cand) pMax = Math.max(pMax, (x - hx) * dx + (y - hy) * dy);
    if (pMax < H * 0.03) return null;
    const bandaP = H * 0.015;
    let sx = 0;
    let sy = 0;
    let k = 0;
    for (const [x, y] of cand)
      if ((x - hx) * dx + (y - hy) * dy >= pMax - bandaP) {
        sx += x;
        sy += y;
        k++;
      }
    const pxp = sx / k;
    const pyp = sy / k;
    const vx = pxp - hx;
    const vy = pyp - hy;
    const L = Math.hypot(vx, vy) || 1;
    return {
      hombro: h,
      punta: px(pxp, pyp),
      eje: { x: Math.round((vx / L) * 1000) / 1000, y: Math.round((vy / L) * 1000) / 1000 },
      largo: Math.round((L / H) * 1000) / 10,
    };
  };

  // manga larga caída pegada al cuerpo (fotos): el primer hueco manga/torso
  // aparece hasta el puño. Si cae por debajo del 50 % del largo cuello→bastilla
  // esa NO es la axila (la de manga corta cae a ~45 %, la de camisa ML del NT a ~42 %): queda null con aviso; su x sí vale como costado.
  if (forma === "torso-con-mangas" && cuelloArribaY >= 0 && bastilla) {
    const yBast = (bastilla.centro.y / 100) * H;
    if (axilaY - cuelloArribaY > 0.5 * (yBast - cuelloArribaY)) {
      axilaTapada = true;
      avisos.push(
        "axila tapada: la manga cae pegada al cuerpo y el hueco aparece hasta el puño; axilas y ancho bajo axilas no se leen",
      );
    }
  }
  const axilaAbajo = axilaY >= 0 && !axilaTapada ? Math.min(y1, axilaY + Math.round(H * 0.02)) : -1;
  const ct = axilaAbajo >= 0 ? tramoDelEje(axilaAbajo) : null;
  const mIzq = manga("imgIzq", hIzq);
  const mDer = manga("imgDer", hDer);
  if (forma === "torso-con-mangas" && (!mIzq || !mDer)) avisos.push("alguna manga no se leyó");

  return {
    modo,
    ancho: W,
    alto: H,
    caja: { x0: px(x0, y0).x, y0: px(x0, y0).y, x1: px(x1, y1).x, y1: px(x1, y1).y },
    area: Math.round((area / (W * H)) * 1000) / 1000,
    eje: Math.round((ejeX / W) * 1000) / 10,
    cuello:
      cuelloArribaY >= 0
        ? {
            arriba: px(ejeX, cuelloArribaY),
            abajo: cuelloAbajoY >= 0 ? px(ejeX, cuelloAbajoY) : null,
          }
        : null,
    hombros: { imgIzq: hIzq, imgDer: hDer },
    axilas:
      axilaY >= 0 && !axilaTapada
        ? { imgIzq: px(axIzqX, axilaY), imgDer: px(axDerX, axilaY) }
        : { imgIzq: null, imgDer: null },
    anchoTorsoAxilas: ct ? Math.round(((ct[1] - ct[0]) / W) * 1000) / 10 : null,
    bastilla,
    mangas: { imgIzq: mIzq, imgDer: mDer },
    forma,
    avisos,
  };
}

/** ¿Dibujo de línea o foto? Varios «dibujos» del NT son en realidad fotos de
 * producto sobre blanco (filipina air, quirúrgico, polar…). En un dibujo de
 * línea casi todo es blanco puro y lo oscuro son trazos (< 15 % de los
 * píxeles); en una foto la tela ocupa buena parte de la imagen. */
export function detectarModo(img: ImagenRGBA): ModoSilueta {
  const { data } = img;
  const n = img.width * img.height;
  let noBlanco = 0;
  let medios = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 4] ?? 0;
    const g = data[i * 4 + 1] ?? 0;
    const b = data[i * 4 + 2] ?? 0;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 245) noBlanco++;
    // tonos medios o con color: tela, no trazo negro
    if ((lum > 60 && lum < 230) || Math.max(r, g, b) - Math.min(r, g, b) > 40) medios++;
  }
  return noBlanco / n > 0.15 && medios / n > 0.08 ? "foto" : "dibujo";
}

export function landmarksDeImagen(
  img: ImagenRGBA,
  modo: ModoSilueta | "auto" = "auto",
  cierre = 2,
): Landmarks {
  const md = modo === "auto" ? detectarModo(img) : modo;
  const m = mascaraDePrenda(img, md, cierre);
  const L = landmarksDeMascara(m, img.width, img.height, md);
  if (ultimaSegundaPieza > 0.3)
    L.avisos.push(
      `la imagen trae otra pieza separada (${Math.round(ultimaSegundaPieza * 100)} % de la mayor); sólo se midió la mayor`,
    );
  return L;
}

/* ---------------------------------------------------------------- ayudas */

/** Lado de la imagen → lado de quien usa la prenda. De frente su derecha
 * queda a la izquierda de la imagen; de espalda, igual que la imagen. */
export function ladoDeQuienUsa(
  vista: "frente" | "espalda",
  lado: LadoImagen,
): "derecho" | "izquierdo" {
  if (vista === "frente") return lado === "imgIzq" ? "derecho" : "izquierdo";
  return lado === "imgIzq" ? "izquierdo" : "derecho";
}

/** Punto en % de la foto (W×H) → % de la caja 3:4 recortada al centro, como
 * la enseña la pantalla (object-cover) y scripts/calibrar-modelos/rejilla.ts. */
export function aCaja34(p: Punto, W: number, H: number): Punto {
  const altoCaja = Math.round((W * 4) / 3);
  if (altoCaja >= H) return p;
  const top = Math.round((H - altoCaja) / 2);
  const y = ((p.y / 100) * H - top) / altoCaja;
  return { x: p.x, y: Math.round(y * 1000) / 10 };
}
