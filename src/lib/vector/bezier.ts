/* Curvas Bézier sobre el contorno · pocos nodos, esquinas donde hay esquinas.
 *
 * QUÉ RESUELVE. El trazo sale como polilínea y Ramer-Douglas-Peucker la
 * adelgaza: una «o» de 1 cm queda en 30 o 40 vértices rectos. Wilcom la abre,
 * pero Diseño ve un polígono, no una curva, y tiene que rehacer los nodos para
 * que la puntada corra suave. Aquí cada tramo entre dos esquinas se ajusta con
 * cúbicas (algoritmo de Schneider, "An Algorithm for Automatically Fitting
 * Digitized Curves", Graphics Gems, 1990): la «o» queda en cuatro nodos.
 *
 * LAS ESQUINAS SE CONSERVAN. Antes de ajustar se buscan los vértices donde el
 * contorno gira más de `ANGULO_DE_ESQUINA` medido a una distancia fija sobre la
 * orilla —no entre vecinos inmediatos, que en un contorno de píxeles giran 90°
 * a cada escalón—. Ahí se corta, y la curva no puede redondear la esquina de
 * una «E» porque la esquina es el extremo de dos curvas distintas.
 *
 * LA TOLERANCIA ES DE MILÍMETROS, la misma de la simplificación: ninguna curva
 * se aleja del contorno trazado más que eso. Si una cúbica no alcanza, se parte
 * en el punto de mayor error y se ajusta cada mitad. Un tramo que es recta se
 * escribe como recta.
 *
 * MÓDULO PURO. */

import type { Punto } from "@/lib/vector/trazar";

/** Giro (a una distancia de orilla fija) a partir del cual un vértice es
 *  esquina. 55° deja pasar las esquinas de letra —de 90° para arriba— y no
 *  corta una curva amplia. */
export const ANGULO_DE_ESQUINA = 55;

export type Tramo = { tipo: "L"; a: Punto } | { tipo: "C"; c1: Punto; c2: Punto; a: Punto };

export type AnilloEnCurvas = { inicio: Punto; tramos: Tramo[] };

const resta = (a: Punto, b: Punto): Punto => ({ x: a.x - b.x, y: a.y - b.y });
const suma = (a: Punto, b: Punto): Punto => ({ x: a.x + b.x, y: a.y + b.y });
const por = (a: Punto, k: number): Punto => ({ x: a.x * k, y: a.y * k });
const punto = (a: Punto, b: Punto): number => a.x * b.x + a.y * b.y;
const largo = (a: Punto): number => Math.hypot(a.x, a.y);
const unitario = (a: Punto): Punto => {
  const l = largo(a);
  return l === 0 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
};

function bezier(c: readonly [Punto, Punto, Punto, Punto], t: number): Punto {
  const u = 1 - t;
  return {
    x: u * u * u * c[0].x + 3 * u * u * t * c[1].x + 3 * u * t * t * c[2].x + t * t * t * c[3].x,
    y: u * u * u * c[0].y + 3 * u * u * t * c[1].y + 3 * u * t * t * c[2].y + t * t * t * c[3].y,
  };
}

function derivada(c: readonly [Punto, Punto, Punto, Punto], t: number): Punto {
  const u = 1 - t;
  return {
    x:
      3 * u * u * (c[1].x - c[0].x) + 6 * u * t * (c[2].x - c[1].x) + 3 * t * t * (c[3].x - c[2].x),
    y:
      3 * u * u * (c[1].y - c[0].y) + 6 * u * t * (c[2].y - c[1].y) + 3 * t * t * (c[3].y - c[2].y),
  };
}

function segundaDerivada(c: readonly [Punto, Punto, Punto, Punto], t: number): Punto {
  const u = 1 - t;
  return {
    x: 6 * u * (c[2].x - 2 * c[1].x + c[0].x) + 6 * t * (c[3].x - 2 * c[2].x + c[1].x),
    y: 6 * u * (c[2].y - 2 * c[1].y + c[0].y) + 6 * t * (c[3].y - 2 * c[2].y + c[1].y),
  };
}

/** Parámetro por longitud de cuerda. */
function porCuerda(p: readonly Punto[]): number[] {
  const u = [0];
  for (let i = 1; i < p.length; i += 1) u.push(u[i - 1]! + largo(resta(p[i]!, p[i - 1]!)));
  const total = u[u.length - 1]! || 1;
  return u.map((v) => v / total);
}

function ajustarUna(
  p: readonly Punto[],
  u: readonly number[],
  t0: Punto,
  t1: Punto,
): [Punto, Punto, Punto, Punto] {
  const a = p[0]!;
  const b = p[p.length - 1]!;
  let c00 = 0;
  let c01 = 0;
  let c11 = 0;
  let x0 = 0;
  let x1 = 0;
  for (let i = 0; i < p.length; i += 1) {
    const t = u[i]!;
    const s = 1 - t;
    const b1 = 3 * s * s * t;
    const b2 = 3 * s * t * t;
    const A1 = por(t0, b1);
    const A2 = por(t1, b2);
    c00 += punto(A1, A1);
    c01 += punto(A1, A2);
    c11 += punto(A2, A2);
    const base = suma(por(a, s * s * s + b1), por(b, b2 + t * t * t));
    const d = resta(p[i]!, base);
    x0 += punto(A1, d);
    x1 += punto(A2, d);
  }
  const det = c00 * c11 - c01 * c01;
  const cuerda = largo(resta(b, a));
  let alfa1 = det === 0 ? 0 : (x0 * c11 - x1 * c01) / det;
  let alfa2 = det === 0 ? 0 : (c00 * x1 - c01 * x0) / det;
  const minimo = 1e-6 * cuerda;
  if (!(alfa1 > minimo) || !(alfa2 > minimo) || alfa1 > 2 * cuerda || alfa2 > 2 * cuerda) {
    alfa1 = cuerda / 3;
    alfa2 = cuerda / 3;
  }
  return [a, suma(a, por(t0, alfa1)), suma(b, por(t1, alfa2)), b];
}

function errorMaximo(
  p: readonly Punto[],
  u: readonly number[],
  c: readonly [Punto, Punto, Punto, Punto],
): { error: number; indice: number } {
  let error = 0;
  let indice = Math.floor(p.length / 2);
  for (let i = 1; i < p.length - 1; i += 1) {
    const d = largo(resta(bezier(c, u[i]!), p[i]!));
    if (d > error) {
      error = d;
      indice = i;
    }
  }
  return { error, indice };
}

/** ¿La curva se sale del contorno ENTRE las muestras? El error de Schneider se
 *  mide sólo en los parámetros de los puntos; una cúbica puede hacer un rizo
 *  entre dos de ellos y pasar la prueba. Aquí se muestrea la curva y se mide
 *  contra la polilínea. */
function seAleja(
  c: readonly [Punto, Punto, Punto, Punto],
  p: readonly Punto[],
  tolerancia: number,
): boolean {
  for (let k = 1; k < 16; k += 1) {
    const q = bezier(c, k / 16);
    let mejor = Number.POSITIVE_INFINITY;
    for (let i = 0; i + 1 < p.length; i += 1) {
      const u = p[i]!;
      const v = p[i + 1]!;
      const d = resta(v, u);
      const l2 = punto(d, d);
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, punto(resta(q, u), d) / l2));
      mejor = Math.min(mejor, largo(resta(q, suma(u, por(d, t)))));
    }
    if (mejor > 1.5 * tolerancia) return true;
  }
  return false;
}

function reparametrizar(
  p: readonly Punto[],
  u: readonly number[],
  c: readonly [Punto, Punto, Punto, Punto],
): number[] {
  return u.map((t, i) => {
    const d = resta(bezier(c, t), p[i]!);
    const q1 = derivada(c, t);
    const q2 = segundaDerivada(c, t);
    const num = punto(d, q1);
    const den = punto(q1, q1) + punto(d, q2);
    if (den === 0) return t;
    return Math.max(0, Math.min(1, t - num / den));
  });
}

function tangente(p: readonly Punto[], desde: number, hacia: number): Punto {
  // Promedio de las primeras direcciones, para que un escalón de píxel no mande.
  const n = Math.min(3, Math.abs(hacia - desde));
  const paso = hacia > desde ? 1 : -1;
  let t = { x: 0, y: 0 };
  for (let k = 1; k <= n; k += 1) t = suma(t, unitario(resta(p[desde + k * paso]!, p[desde]!)));
  return unitario(t);
}

function ajustarTramo(
  p: readonly Punto[],
  tolerancia: number,
  t0: Punto,
  t1: Punto,
  salida: Tramo[],
  hondura = 0,
): void {
  const b = p[p.length - 1]!;
  if (p.length === 2) {
    salida.push({ tipo: "L", a: b });
    return;
  }
  // ¿Es recta?
  const a = p[0]!;
  const cuerda = resta(b, a);
  const lc = largo(cuerda);
  let recta = lc > 0;
  if (recta) {
    const n = { x: -cuerda.y / lc, y: cuerda.x / lc };
    for (const q of p) if (Math.abs(punto(resta(q, a), n)) > tolerancia) recta = false;
  }
  if (recta) {
    salida.push({ tipo: "L", a: b });
    return;
  }
  let u = porCuerda(p);
  let c = ajustarUna(p, u, t0, t1);
  let { error, indice } = errorMaximo(p, u, c);
  if (error <= tolerancia && !seAleja(c, p, tolerancia)) {
    salida.push({ tipo: "C", c1: c[1], c2: c[2], a: b });
    return;
  }
  if (error <= 4 * tolerancia) {
    for (let k = 0; k < 6; k += 1) {
      u = reparametrizar(p, u, c);
      c = ajustarUna(p, u, t0, t1);
      ({ error, indice } = errorMaximo(p, u, c));
      if (error <= tolerancia && !seAleja(c, p, tolerancia)) {
        salida.push({ tipo: "C", c1: c[1], c2: c[2], a: b });
        return;
      }
    }
  }
  if (hondura > 12 || p.length < 4) {
    for (let i = 1; i < p.length; i += 1) salida.push({ tipo: "L", a: p[i]! });
    return;
  }
  const medio = unitario(
    resta(p[Math.max(0, indice - 1)]!, p[Math.min(p.length - 1, indice + 1)]!),
  );
  ajustarTramo(p.slice(0, indice + 1), tolerancia, t0, medio, salida, hondura + 1);
  ajustarTramo(p.slice(indice), tolerancia, por(medio, -1), t1, salida, hondura + 1);
}

/** Índices de las esquinas de un anillo cerrado. */
export function esquinasDe(
  anillo: readonly Punto[],
  alcance: number,
  angulo = ANGULO_DE_ESQUINA,
): number[] {
  const n = anillo.length;
  if (n < 5) return anillo.map((_, i) => i);
  // Longitud acumulada para medir el giro a una distancia de orilla fija.
  const acumulado = [0];
  for (let i = 1; i <= n; i += 1)
    acumulado.push(acumulado[i - 1]! + largo(resta(anillo[i % n]!, anillo[i - 1]!)));
  const perimetro = acumulado[n]!;
  const alc = Math.min(alcance, perimetro / 6);
  const aDistancia = (i: number, d: number): Punto => {
    // Punto a distancia d (con signo) sobre la orilla desde el vértice i.
    let j = i;
    let recorrido = 0;
    const paso = d > 0 ? 1 : -1;
    for (let k = 0; k < n; k += 1) {
      const sig = (j + paso + n) % n;
      const l = largo(resta(anillo[sig]!, anillo[j]!));
      if (recorrido + l >= Math.abs(d)) {
        const f = l === 0 ? 0 : (Math.abs(d) - recorrido) / l;
        return suma(anillo[j]!, por(resta(anillo[sig]!, anillo[j]!), f));
      }
      recorrido += l;
      j = sig;
    }
    return anillo[j]!;
  };
  const giro = anillo.map((p, i) => {
    const a = unitario(resta(p, aDistancia(i, -alc)));
    const b = unitario(resta(aDistancia(i, alc), p));
    return (Math.acos(Math.max(-1, Math.min(1, punto(a, b)))) * 180) / Math.PI;
  });
  const esquinas: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (giro[i]! < angulo) continue;
    // Máximo local dentro del alcance.
    let esMaximo = true;
    for (let k = 1; k < n && esMaximo; k += 1) {
      const j = (i + k) % n;
      const dist = Math.min(
        Math.abs(acumulado[j]! - acumulado[i]!),
        perimetro - Math.abs(acumulado[j]! - acumulado[i]!),
      );
      if (dist > alc) break;
      if (giro[j]! > giro[i]! || (giro[j]! === giro[i]! && j < i)) esMaximo = false;
    }
    for (let k = 1; k < n && esMaximo; k += 1) {
      const j = (i - k + n) % n;
      const dist = Math.min(
        Math.abs(acumulado[j]! - acumulado[i]!),
        perimetro - Math.abs(acumulado[j]! - acumulado[i]!),
      );
      if (dist > alc) break;
      if (giro[j]! > giro[i]!) esMaximo = false;
    }
    if (esMaximo) esquinas.push(i);
  }
  return esquinas;
}

/** Un anillo cerrado en cúbicas y rectas. `alcance` es la distancia de orilla
 *  a la que se mide el giro para decidir esquinas (mm). */
export function anilloEnCurvas(
  anillo: readonly Punto[],
  tolerancia: number,
  alcance: number,
): AnilloEnCurvas {
  const n = anillo.length;
  if (n < 3)
    return {
      inicio: anillo[0] ?? { x: 0, y: 0 },
      tramos: anillo.slice(1).map((a) => ({ tipo: "L", a })),
    };
  let cortes = esquinasDe(anillo, alcance);
  if (cortes.length === 0) {
    // Sin esquinas (una «o»): se corta en dos puntos opuestos y cada mitad se
    // ajusta con tangente continua en el corte.
    cortes = [0, Math.floor(n / 2)];
  }
  const sinEsquina = esquinasDe(anillo, alcance).length === 0;
  const inicio = anillo[cortes[0]!]!;
  const tramos: Tramo[] = [];
  for (let k = 0; k < cortes.length; k += 1) {
    const i0 = cortes[k]!;
    const i1 = cortes[(k + 1) % cortes.length]!;
    const trozo: Punto[] = [];
    for (let i = i0; ; i = (i + 1) % n) {
      trozo.push(anillo[i]!);
      if (i === i1 && trozo.length > 1) break;
      if (trozo.length > n + 1) break;
    }
    if (trozo.length < 2) continue;
    let t0: Punto;
    let t1: Punto;
    if (sinEsquina) {
      // Tangente continua en el corte: la dirección de la orilla ahí.
      const antes = anillo[(i0 - 1 + n) % n]!;
      const despues = anillo[(i0 + 1) % n]!;
      t0 = unitario(resta(despues, antes));
      const antes1 = anillo[(i1 - 1 + n) % n]!;
      const despues1 = anillo[(i1 + 1) % n]!;
      t1 = unitario(resta(antes1, despues1));
    } else {
      t0 = tangente(trozo, 0, trozo.length - 1);
      t1 = tangente(trozo, trozo.length - 1, 0);
    }
    ajustarTramo(trozo, tolerancia, t0, t1, tramos);
  }
  return { inicio, tramos };
}

/** Puntos sobre las curvas, para quien sólo sabe leer rectas (el rasterizador
 *  del paquete, la compuerta). `muestras` por cúbica. */
export function aplanarAnillo(anillo: AnilloEnCurvas, muestras = 12): Punto[] {
  const puntos: Punto[] = [anillo.inicio];
  let actual = anillo.inicio;
  for (const t of anillo.tramos) {
    if (t.tipo === "L") puntos.push(t.a);
    else {
      const c: [Punto, Punto, Punto, Punto] = [actual, t.c1, t.c2, t.a];
      for (let k = 1; k <= muestras; k += 1) puntos.push(bezier(c, k / muestras));
    }
    actual = t.a;
  }
  return puntos;
}
