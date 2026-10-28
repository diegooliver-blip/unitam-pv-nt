/* Geometría del motor de puntadas: formas con huecos, en milímetros.
 *
 * La entrada es el vector del compilador (`src/lib/vector/compilar.ts`): un
 * grupo por color, contornos cerrados con su marca de `hueco`. Aquí NO se
 * vectoriza nada; sólo se agrupa cada hueco con el contorno que lo contiene,
 * porque una puntada no se puede rutear sobre «todos los contornos del color»:
 * necesita saber qué es una pieza (la O con su hueco) para recorrerla entera
 * antes de saltar a la siguiente.
 *
 * MÓDULO PURO: sin DOM, sin Node. Corre igual en scripts y en el navegador. */

export type Pt = { x: number; y: number };
export type Anillo = readonly Pt[];

/** Una pieza bordable: un contorno exterior y los huecos que caen dentro. */
export type Forma = { exterior: Anillo; huecos: readonly Anillo[] };

/** Un color del arte = un hilo = un grupo de formas. `hex` es el color del
 *  arte, NO un hilo del catálogo: el emparejamiento con hilo real está
 *  declarado como hueco en `post-proceso.ts` (los hilos IRIS no traen RGB). */
export type CapaDeHilo = {
  hex: string;
  formas: readonly Forma[];
  /** Detalle (los bordes de `por-bordes.ts`: contornos, ojos, líneas finas).
   *  Nunca se junta ni se tira por chico, y va encima del relleno: en el
   *  TrueView su sombra cae más marcada sobre lo de abajo. */
  detalle?: boolean;
};

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export function areaFirmada(anillo: Anillo): number {
  let s = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i, i += 1) {
    const a = anillo[j]!;
    const b = anillo[i]!;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export const areaDeForma = (f: Forma): number =>
  Math.abs(areaFirmada(f.exterior)) - f.huecos.reduce((s, h) => s + Math.abs(areaFirmada(h)), 0);

export function perimetro(anillo: Anillo): number {
  let s = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i, i += 1)
    s += dist(anillo[j]!, anillo[i]!);
  return s;
}

/** Par-impar contra un solo anillo. */
export function dentroDeAnillo(p: Pt, anillo: Anillo): boolean {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i, i += 1) {
    const a = anillo[i]!;
    const b = anillo[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      dentro = !dentro;
  }
  return dentro;
}

export const anillosDe = (f: Forma): Anillo[] => [f.exterior, ...f.huecos];

export const dentroDeForma = (p: Pt, f: Forma): boolean =>
  dentroDeAnillo(p, f.exterior) && !f.huecos.some((h) => dentroDeAnillo(p, h));

/** Distancia de un punto a un segmento, y el punto más cercano. */
export function aSegmento(p: Pt, a: Pt, b: Pt): { d: number; q: Pt; t: number } {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const L2 = vx * vx + vy * vy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L2)) : 0;
  const q = { x: a.x + t * vx, y: a.y + t * vy };
  return { d: dist(p, q), q, t };
}

/** Distancia de un punto a la orilla de la forma (cualquiera de sus anillos). */
export function distanciaAOrilla(p: Pt, f: Forma): number {
  let m = Infinity;
  for (const r of anillosDe(f))
    for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
      const d = aSegmento(p, r[j]!, r[i]!).d;
      if (d < m) m = d;
    }
  return m;
}

/** ¿El segmento a→b queda dentro de la forma? Se muestrea cada 0.3 mm: sirve
 *  para decidir si un traslado puede ir por dentro (oculto bajo el relleno)
 *  o tiene que ser salto. */
export function segmentoDentro(a: Pt, b: Pt, f: Forma, holgura = 0.15): boolean {
  const n = Math.max(2, Math.ceil(dist(a, b) / 0.3));
  for (let i = 1; i < n; i += 1) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
    if (!dentroDeForma(p, f) && distanciaAOrilla(p, f) > holgura) return false;
  }
  return true;
}

/** Agrupa contornos marcados `hueco` con el exterior más chico que los
 *  contiene. Un hueco sin dueño (el trazo lo dejó suelto) se descarta: sin
 *  exterior no hay tela que perforar. */
export function formasDeContornos(
  contornos: readonly { puntos: readonly Pt[]; hueco: boolean }[],
): Forma[] {
  const exteriores = contornos
    .filter((c) => !c.hueco && c.puntos.length >= 3)
    .map((c) => ({
      exterior: c.puntos,
      huecos: [] as Anillo[],
      area: Math.abs(areaFirmada(c.puntos)),
    }));
  for (const c of contornos) {
    if (!c.hueco || c.puntos.length < 3) continue;
    const muestra = c.puntos[0]!;
    let dueno: (typeof exteriores)[number] | null = null;
    for (const e of exteriores)
      if (dentroDeAnillo(muestra, e.exterior) && (!dueno || e.area < dueno.area)) dueno = e;
    dueno?.huecos.push(c.puntos);
  }
  return exteriores.map(({ exterior, huecos }) => ({ exterior, huecos }));
}

/* ── Barrido por filas ─────────────────────────────────────────────────────
 *
 * Todo relleno (tatami, satín por ángulo, bases) es el mismo barrido: girar la
 * forma para que las filas queden horizontales, cortar cada fila contra los
 * anillos con par-impar, y regresar. Las filas viven en el marco girado. */

export const girar = (p: Pt, c: number, s: number): Pt => ({
  x: p.x * c - p.y * s,
  y: p.x * s + p.y * c,
});

export type Fila = { y: number; tramos: [number, number][] };

/** Intervalos de cada fila, en el marco girado `-angulo`. */
export function barrer(
  f: Forma,
  anguloRad: number,
  espaciado: number,
): { filas: Fila[]; c: number; s: number } {
  const c = Math.cos(-anguloRad);
  const s = Math.sin(-anguloRad);
  const anillos = anillosDe(f).map((r) => r.map((p) => girar(p, c, s)));
  let ymin = Infinity;
  let ymax = -Infinity;
  for (const r of anillos)
    for (const p of r) {
      if (p.y < ymin) ymin = p.y;
      if (p.y > ymax) ymax = p.y;
    }
  const filas: Fila[] = [];
  /* Filas alineadas a una rejilla global (múltiplos del espaciado), no a la
   * orilla de cada forma: dos formas vecinas del mismo color quedan con la
   * misma trama, como en una máquina. */
  for (let k = Math.ceil(ymin / espaciado + 0.5) - 0.5; k * espaciado < ymax; k += 1) {
    const y = k * espaciado;
    const xs: number[] = [];
    for (const r of anillos)
      for (let i = 0, j = r.length - 1; i < r.length; j = i, i += 1) {
        const a = r[j]!;
        const b = r[i]!;
        if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
      }
    xs.sort((m, n) => m - n);
    const tramos: [number, number][] = [];
    for (let i = 0; i + 1 < xs.length; i += 2)
      if (xs[i + 1]! - xs[i]! > 1e-6) tramos.push([xs[i]!, xs[i + 1]!]);
    if (tramos.length) filas.push({ y, tramos });
  }
  return { filas, c, s };
}

/** Un bloque: una pila de filas consecutivas con UN solo tramo cada una, que
 *  se puede bordar de ida y vuelta sin saltar. Es la descomposición clásica
 *  de barrido: un bloque se cierra cuando la fila se parte (la forma se abre
 *  en dos brazos) o se junta (dos brazos se unen). */
export type Bloque = { filas: { y: number; a: number; b: number }[] };

export function bloquesDe(filas: readonly Fila[], espaciado: number): Bloque[] {
  const bloques: Bloque[] = [];
  let abiertos: { tramo: [number, number]; bloque: Bloque }[] = [];
  let yPrevia = -Infinity;
  for (const fila of filas) {
    const contigua = Math.abs(fila.y - yPrevia - espaciado) < espaciado * 0.01;
    const nuevos: typeof abiertos = [];
    for (const tramo of fila.tramos) {
      const tocan = contigua
        ? abiertos.filter((o) => o.tramo[0] < tramo[1] && tramo[0] < o.tramo[1])
        : [];
      const unico = tocan.length === 1 ? tocan[0]! : null;
      const exclusivo =
        unico !== null &&
        fila.tramos.filter((t) => unico.tramo[0] < t[1] && t[0] < unico.tramo[1]).length === 1;
      let bloque: Bloque;
      if (unico && exclusivo) bloque = unico.bloque;
      else {
        bloque = { filas: [] };
        bloques.push(bloque);
      }
      bloque.filas.push({ y: fila.y, a: tramo[0], b: tramo[1] });
      nuevos.push({ tramo, bloque });
    }
    abiertos = nuevos;
    yPrevia = fila.y;
  }
  return bloques;
}

/** Ancho máximo de la forma barrida a un ángulo: el tramo más largo. */
export function tramoMasLargo(f: Forma, anguloRad: number, espaciado: number): number {
  let m = 0;
  for (const fila of barrer(f, anguloRad, espaciado).filas)
    for (const [a, b] of fila.tramos) if (b - a > m) m = b - a;
  return m;
}

/** Recorre un anillo de `desde` a `hasta` por el lado más corto. Sirve de
 *  traslado escondido entre dos bloques de la misma forma: la máquina no
 *  corta, camina por la orilla y la cara lo tapa. */
export function caminoPorAnillo(anillo: Anillo, desde: Pt, hasta: Pt): Pt[] {
  const n = anillo.length;
  const masCercano = (p: Pt) => {
    let mejor = 0;
    let dm = Infinity;
    for (let i = 0; i < n; i += 1) {
      const d = dist(p, anillo[i]!);
      if (d < dm) {
        dm = d;
        mejor = i;
      }
    }
    return mejor;
  };
  const i0 = masCercano(desde);
  const i1 = masCercano(hasta);
  const ida: Pt[] = [];
  const vuelta: Pt[] = [];
  for (let i = i0; i !== i1; i = (i + 1) % n) ida.push(anillo[i]!);
  ida.push(anillo[i1]!);
  for (let i = i0; i !== i1; i = (i - 1 + n) % n) vuelta.push(anillo[i]!);
  vuelta.push(anillo[i1]!);
  const camino = perimetroAbierto(ida) <= perimetroAbierto(vuelta) ? ida : vuelta;
  return [desde, ...camino, hasta];
}

/** El camino más corto que conozco de `de` a `a` sin salirse de la forma:
 *  recto si cabe; si no, por la orilla del anillo que da el rodeo más corto,
 *  siempre que las dos patas que llegan a la orilla también queden dentro.
 *  `null` si no hay manera: entonces toca saltar. */
export function rutaInterior(de: Pt, a: Pt, f: Forma): Pt[] | null {
  if (segmentoDentro(de, a, f)) return [de, a];
  let mejor: Pt[] | null = null;
  let costo = Infinity;
  for (const anillo of anillosDe(f)) {
    const camino = caminoPorAnillo(anillo, de, a);
    if (camino.length < 3) continue;
    if (
      !segmentoDentro(camino[0]!, camino[1]!, f) ||
      !segmentoDentro(camino[camino.length - 2]!, camino[camino.length - 1]!, f)
    )
      continue;
    const L = perimetroAbierto(camino);
    if (L < costo) {
      costo = L;
      mejor = camino;
    }
  }
  return mejor;
}

export function perimetroAbierto(pts: readonly Pt[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i += 1) s += dist(pts[i - 1]!, pts[i]!);
  return s;
}

/** Remuestrea una polilínea a pasos de `paso` (el último tramo se reparte). */
export function remuestrear(pts: readonly Pt[], paso: number): Pt[] {
  if (pts.length < 2) return [...pts];
  const salida: Pt[] = [pts[0]!];
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const L = dist(a, b);
    const n = Math.max(1, Math.ceil(L / paso - 1e-9));
    for (let k = 1; k <= n; k += 1)
      salida.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return salida;
}

/** Remuestrea por LARGO DE ARCO: un punto cada `paso` mm exactos a lo largo
 *  de la polilínea, sin importar dónde caen los vértices. `remuestrear` parte
 *  cada tramo por su cuenta y, con vértices cada 0.4 mm, un paso de 0.2 mm
 *  sale de 0.14. */
export function remuestrearUniforme(pts: readonly Pt[], paso: number): Pt[] {
  if (pts.length < 2) return [...pts];
  const salida: Pt[] = [pts[0]!];
  let falta = paso;
  for (let i = 1; i < pts.length; i += 1) {
    let a = pts[i - 1]!;
    const b = pts[i]!;
    let L = dist(a, b);
    while (L >= falta) {
      const t = falta / L;
      a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      salida.push(a);
      L -= falta;
      falta = paso;
    }
    falta -= L;
  }
  return salida;
}

/** Mete un anillo `d` mm hacia adentro de la forma, vértice por vértice, por
 *  la bisectriz. No es un offset exacto (no resuelve auto-cruces); por eso un
 *  punto que queda fuera de la forma se descarta. Basta para la base de orilla. */
export function meterAnillo(anillo: Anillo, f: Forma, d: number): Pt[] {
  const n = anillo.length;
  const salida: Pt[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = anillo[(i - 1 + n) % n]!;
    const p = anillo[i]!;
    const b = anillo[(i + 1) % n]!;
    const t1 = { x: p.x - a.x, y: p.y - a.y };
    const t2 = { x: b.x - p.x, y: b.y - p.y };
    const l1 = Math.hypot(t1.x, t1.y) || 1;
    const l2 = Math.hypot(t2.x, t2.y) || 1;
    const nx = -(t1.y / l1 + t2.y / l2);
    const ny = t1.x / l1 + t2.x / l2;
    const ln = Math.hypot(nx, ny);
    if (ln < 1e-9) continue;
    for (const signo of [1, -1]) {
      const q = { x: p.x + (signo * d * nx) / ln, y: p.y + (signo * d * ny) / ln };
      if (dentroDeForma(q, f) && distanciaAOrilla(q, f) > d * 0.5) {
        salida.push(q);
        break;
      }
    }
  }
  return salida;
}
