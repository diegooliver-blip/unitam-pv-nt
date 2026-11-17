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
 *  derecha, a partir de un punto. Es por donde empieza cada recorrido. */
export function primerPixel(m: Mascara, desde = 0): Punto | null {
  for (let i = desde; i < m.ancho * m.alto; i += 1) {
    if (m.tinta(i)) return { x: i % m.ancho, y: Math.floor(i / m.ancho) };
  }
  return null;
}

/** Recorre el borde de UNA figura y devuelve sus píxeles en orden.
 *
 * Trazado de Moore con el criterio de Jacob para saber cuándo cerró: no basta
 * con volver a tocar el píxel de inicio —un trazo delgado lo toca al bajar y al
 * subir—, hay que volver a él ENTRANDO POR EL MISMO LADO. Sin eso, la letra N
 * se cerraba en su primer palito y la caja medía un píxel de ancho. */
function trazarFigura(m: Mascara, inicio: Punto): Punto[] {
  const borde: Punto[] = [inicio];

  let actual = inicio;
  // De dónde venimos: al empezar por arriba-izquierda, el fondo queda al oeste.
  let regreso = 6;

  /* Se cierra cuando se vuelve a pisar el MISMO píxel VINIENDO DEL MISMO LADO.
   * Solo mirar el píxel no basta —un trazo delgado se toca al bajar y al
   * subir— y por eso la N se cerraba en su primer palito. Y sin el lado, el
   * recorrido daba veintidós vueltas a la misma figura antes de rendirse. */
  const pisados = new Set<string>([`${inicio.x},${inicio.y},${regreso}`]);

  for (;;) {
    let siguiente: Punto | null = null;
    let d = -1;

    for (let k = 1; k <= 8; k += 1) {
      const dir = (regreso + k) % 8;
      const [dx, dy] = VECINOS[dir]!;
      const nx = actual.x + dx;
      const ny = actual.y + dy;
      if (dentro(m, nx, ny)) {
        siguiente = { x: nx, y: ny };
        d = dir;
        break;
      }
    }

    // Un píxel suelto: no hay borde que recorrer.
    if (!siguiente) break;

    const nuevoRegreso = (d + 4) % 8;
    const estado = `${siguiente.x},${siguiente.y},${nuevoRegreso}`;
    if (pisados.has(estado)) break;
    pisados.add(estado);

    borde.push(siguiente);
    actual = siguiente;
    regreso = nuevoRegreso;
  }

  return borde;
}

/** Las figuras sueltas que hay en la imagen.
 *
 * UNA PALABRA SON VARIAS FIGURAS. "NETFLIX" son siete letras que no se tocan;
 * un logotipo con símbolo y texto son dos. Mirar solo la primera es quedarse
 * con la N y tirar el resto — que es exactamente lo que pasaba. */
export function figurasDe(m: Mascara): { borde: Punto[]; pixeles: number }[] {
  const visto = new Uint8Array(m.ancho * m.alto);
  const figuras: { borde: Punto[]; pixeles: number }[] = [];
  let desde = 0;

  while (figuras.length < 4000) {
    // Siguiente píxel con tinta que no pertenezca a una figura ya recorrida.
    let inicio: Punto | null = null;
    for (let i = desde; i < m.ancho * m.alto; i += 1) {
      if (m.tinta(i) && !visto[i]) {
        inicio = { x: i % m.ancho, y: Math.floor(i / m.ancho) };
        desde = i + 1;
        break;
      }
    }
    if (!inicio) break;

    // Se marca la figura COMPLETA, no solo su borde: si no, se vuelve a entrar
    // por dentro y la misma letra se cuenta muchas veces.
    let pixeles = 0;
    const pila: number[] = [inicio.y * m.ancho + inicio.x];
    while (pila.length > 0) {
      const i = pila.pop()!;
      if (visto[i] || !m.tinta(i)) continue;
      visto[i] = 1;
      pixeles += 1;
      const x = i % m.ancho;
      const y = Math.floor(i / m.ancho);
      for (const [dx, dy] of VECINOS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < m.ancho && ny < m.alto) pila.push(ny * m.ancho + nx);
      }
    }

    figuras.push({ borde: trazarFigura(m, inicio), pixeles });
  }

  return figuras;
}

/** Compatibilidad: el borde de la primera figura. Se conserva porque es útil
 *  para probar el trazado de una sola pieza. */
export function recorrerBorde(m: Mascara): Punto[] {
  return figurasDe(m)[0]?.borde ?? [];
}

/** La envolvente convexa de un montón de puntos (cadena monótona de Andrew).
 *
 * Es lo que hace una persona cuando el logotipo tiene piezas sueltas: no marca
 * letra por letra, rodea la palabra entera. Así la medida sale del conjunto. */
export function envolvente(puntos: readonly Punto[]): Punto[] {
  if (puntos.length < 3) return [...puntos];
  const p = [...puntos].sort((a, b) => a.x - b.x || a.y - b.y);
  const cruz = (o: Punto, a: Punto, b: Punto) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const abajo: Punto[] = [];
  for (const q of p) {
    while (abajo.length >= 2 && cruz(abajo[abajo.length - 2]!, abajo[abajo.length - 1]!, q) <= 0)
      abajo.pop();
    abajo.push(q);
  }
  const arriba: Punto[] = [];
  for (let i = p.length - 1; i >= 0; i -= 1) {
    const q = p[i]!;
    while (
      arriba.length >= 2 &&
      cruz(arriba[arriba.length - 2]!, arriba[arriba.length - 1]!, q) <= 0
    )
      arriba.pop();
    arriba.push(q);
  }
  abajo.pop();
  arriba.pop();
  return [...abajo, ...arriba];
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
/** Simplifica un contorno CERRADO.
 *
 * Douglas-Peucker trabaja sobre una línea abierta: aplicado tal cual a un lazo,
 * el primer y el último punto quedan pegados, el segmento entre ellos es de
 * largo cero y todo el contorno se colapsa a dos vértices. Por eso el lazo se
 * parte en dos mitades por el punto más lejano al inicio, se simplifica cada
 * una, y se vuelven a unir. */
export function simplificarCerrado(puntos: readonly Punto[], tolerancia: number): Punto[] {
  if (puntos.length < 4) return [...puntos];
  const a = puntos[0]!;
  let lejos = 1;
  let peor = -1;
  for (let i = 1; i < puntos.length; i += 1) {
    const d = Math.hypot(puntos[i]!.x - a.x, puntos[i]!.y - a.y);
    if (d > peor) {
      peor = d;
      lejos = i;
    }
  }
  const ida = simplificar(puntos.slice(0, lejos + 1), tolerancia);
  const vuelta = simplificar([...puntos.slice(lejos), a], tolerancia);
  // La unión repite el punto del quiebre y el de cierre: se quitan.
  return [...ida.slice(0, -1), ...vuelta.slice(0, -1)];
}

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

/** Douglas-Peucker sobre un lazo, pero devolviendo los ÍNDICES del borde que
 *  sobreviven (en orden, sin repetir el de cierre). Hace falta saber qué tramo
 *  del borde reemplaza cada cuerda para empujarla afuera. */
export function indicesCerrado(puntos: readonly Punto[], tolerancia: number): number[] {
  const n = puntos.length;
  if (n < 4) return puntos.map((_, i) => i);
  const a = puntos[0]!;
  let lejos = 1;
  let peor = -1;
  for (let i = 1; i < n; i += 1) {
    const d = Math.hypot(puntos[i]!.x - a.x, puntos[i]!.y - a.y);
    if (d > peor) {
      peor = d;
      lejos = i;
    }
  }
  const at = (i: number) => puntos[i % n]!;
  const out: number[] = [];
  const dp = (i0: number, i1: number) => {
    let peorD = 0;
    let k = -1;
    for (let i = i0 + 1; i < i1; i += 1) {
      const d = distanciaAlSegmento(at(i), at(i0), at(i1));
      if (d > peorD) {
        peorD = d;
        k = i;
      }
    }
    if (k < 0 || peorD <= tolerancia) return;
    dp(i0, k);
    out.push(k);
    dp(k, i1);
  };
  out.push(0);
  dp(0, lejos);
  out.push(lejos);
  dp(lejos, n);
  return out;
}

/** ¿El punto (con su borde) queda en el polígono? Rayo par-impar sobre el
 *  centro, más tolerancia de medio píxel por estar sobre una arista. */
function dentroDe(p: Punto, v: readonly Punto[]): boolean {
  let d = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const a = v[i]!;
    const b = v[j]!;
    if (distanciaAlSegmento(p, a, b) <= 0.5) return true;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}

/** Área de un polígono (fórmula del zapato). */
function areaDe(v: readonly Punto[]): number {
  let s = 0;
  for (let i = 0; i < v.length; i += 1) {
    const a = v[i]!;
    const b = v[(i + 1) % v.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Holgura de cada cuerda además del píxel: el XML viaja en enteros
 *  (`xmlDeContorno` redondea) y el redondeo puede meter medio píxel. */
const HOLGURA_DEL_REDONDEO = 0.5;

/** Las cuerdas de Douglas-Peucker empujadas hacia afuera.
 *
 * Cada cuerda i (de `idx[i]` a `idx[i+1]` en el borde) se corre sobre su normal
 * exterior lo justo para que queden dentro las CUATRO esquinas de cada píxel del
 * tramo —el píxel es un cuadro, no un punto—, más la holgura del redondeo. El
 * vértice nuevo es el cruce de dos cuerdas corridas vecinas. Si casi son
 * paralelas el cruce se va lejos; ahí se ponen dos vértices (un chaflán) en vez
 * de una punta inventada. Así el polígono no corta tinta y tampoco se infla. */
export function cuerdasAfuera(borde: readonly Punto[], idx: readonly number[]): Punto[] {
  const n = borde.length;
  const k = idx.length;
  if (k < 3) return idx.map((i) => ({ ...borde[i]! }));
  const V = idx.map((i) => borde[i]!);
  let area2 = 0;
  for (let i = 0; i < k; i += 1) {
    const a = V[i]!;
    const b = V[(i + 1) % k]!;
    area2 += a.x * b.y - b.x * a.y;
  }
  const s = area2 >= 0 ? 1 : -1;

  const lineas = V.map((a, i) => {
    const b = V[(i + 1) % k]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const e = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const nrm = { x: s * e.y, y: -s * e.x };
    const desde = idx[i]!;
    const hasta = i + 1 < k ? idx[i + 1]! : n;
    let d = 0;
    for (let j = desde; j <= hasta; j += 1) {
      const p = borde[j % n]!;
      for (const cx of [0, 1])
        for (const cy of [0, 1]) {
          const t = (p.x + cx - a.x) * nrm.x + (p.y + cy - a.y) * nrm.y;
          if (t > d) d = t;
        }
    }
    return { e, nrm, d: d + HOLGURA_DEL_REDONDEO };
  });

  const out: Punto[] = [];
  for (let i = 0; i < k; i += 1) {
    const L0 = lineas[(i - 1 + k) % k]!;
    const L1 = lineas[i]!;
    const v = V[i]!;
    const p0 = { x: v.x + L0.nrm.x * L0.d, y: v.y + L0.nrm.y * L0.d };
    const p1 = { x: v.x + L1.nrm.x * L1.d, y: v.y + L1.nrm.y * L1.d };
    const cruz = L0.e.x * L1.e.y - L0.e.y * L1.e.x;
    let cruce: Punto | null = null;
    if (Math.abs(cruz) > 1e-6) {
      // p0 + t·e0 = p1 + u·e1
      const t = ((p1.x - p0.x) * L1.e.y - (p1.y - p0.y) * L1.e.x) / cruz;
      const c = { x: p0.x + t * L0.e.x, y: p0.y + t * L0.e.y };
      if (Math.hypot(c.x - v.x, c.y - v.y) <= 8 * Math.max(1, L0.d, L1.d)) cruce = c;
    }
    if (cruce) out.push(cruce);
    else out.push(p0, p1);
  }
  /* Ningún vértice sale de la caja del borde. La caja es la MEDIDA que se
   * declara al ERP (`cajaDe` → `medidasDe`): empujar las cuerdas cubre las
   * puntas, pero no debe agrandar el ancho ni el alto. Un cruce de cuerdas en
   * una punta aguda se iba decenas de píxeles afuera (04 pasó de IoU de caja
   * 0.991 a 0.922 sin este tope). */
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of borde) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  const redondo = out.map((p) => ({
    x: Math.min(x1, Math.max(x0, Math.round(p.x))),
    y: Math.min(y1, Math.max(y0, Math.round(p.y))),
  }));
  return redondo.filter((p, i) => {
    const q = redondo[(i + 1) % redondo.length]!;
    return p.x !== q.x || p.y !== q.y;
  });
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
 * DOS CAMINOS, y la diferencia importa:
 *
 *  · Una sola figura —un escudo, un símbolo— se recorre por su borde. El
 *    polígono sigue la silueta real, con sus entrantes y salientes.
 *  · VARIAS FIGURAS —una palabra, un símbolo con texto al lado— se rodean
 *    todas juntas con una envolvente. Es lo que hace una persona: no marca
 *    letra por letra, rodea la palabra entera.
 *
 * El defecto que esto corrige: antes se recorría solo la PRIMERA figura, así
 * que de "NETFLIX" quedaba la N y el resto se tiraba. La medida salía de una
 * letra y el cliente recibía un bordado con una letra.
 *
 * Sube la tolerancia hasta que el polígono quepa en `maxVertices`, para que la
 * forma se conserve todo lo que se pueda en vez de cortar vértices a la mala. */
export function contornoDe(
  m: Mascara,
  maxVertices: number = MAX_VERTICES,
): { vertices: Punto[]; tolerancia: number; pixelesDelBorde: number; figuras: number } {
  const figuras = figurasDe(m);
  if (figuras.length === 0) return { vertices: [], tolerancia: 0, pixelesDelBorde: 0, figuras: 0 };

  const pixelesDelBorde = figuras.reduce((a, f) => a + f.borde.length, 0);

  /* Con una sola figura se respeta su silueta; con varias se rodea el conjunto.
   * La envolvente ya viene ordenada y cerrada, así que no se vuelve a recorrer. */
  const base =
    figuras.length === 1 ? figuras[0]!.borde : envolvente(figuras.flatMap((f) => f.borde));

  if (base.length < 3)
    return { vertices: [], tolerancia: 0, pixelesDelBorde, figuras: figuras.length };

  /* CONSERVADOR: Douglas-Peucker elige QUÉ vértices quedan, pero sus cuerdas
   * cortan la tinta que hay entre ellos —en una estrella o en unas antenas,
   * justo las puntas—. Por eso cada cuerda se empuja hacia afuera hasta dejar
   * del lado de dentro TODOS los píxeles del tramo que reemplaza, y los vértices
   * nuevos son los cruces de cuerdas vecinas (`cuerdasAfuera`). Mismo tope. */
  const ajustar = (lazo: readonly Punto[]) => {
    let tol = 1;
    let v = cuerdasAfuera(lazo, indicesCerrado(lazo, tol));
    // Paso fino (×1.25): el chaflán de las puntas suma vértices, y doblar la
    // tolerancia brincaba de una silueta que casi cabía a la caja de 4 vértices.
    while (v.length > maxVertices && tol < m.ancho) {
      tol *= 1.25;
      v = cuerdasAfuera(lazo, indicesCerrado(lazo, tol));
    }
    return { v, tol };
  };
  let { v: vertices, tol: tolerancia } = ajustar(base);
  /* Si la silueta no cabe en el tope (una estrella de 16 puntas pide 32
   * vértices), lo que queda tras simplificarla puede encerrar MÁS que la
   * envolvente de la figura. Entonces se manda la envolvente: rodea lo mismo,
   * con menos área de más. */
  if (figuras.length === 1) {
    const casco = ajustar(envolvente(base));
    const fuera = (v: readonly Punto[]) => base.filter((p) => !dentroDe(p, v)).length;
    const fs = fuera(vertices);
    const fc = casco.v.length >= 3 ? fuera(casco.v) : Infinity;
    if (fc < fs || (fc === fs && areaDe(casco.v) < areaDe(vertices))) {
      vertices = casco.v;
      tolerancia = casco.tol;
    }
  }

  /* El recorrido vuelve al principio, así que el último vértice puede repetir
   * el primero. Se quita: `segmentosDe()` cierra el polígono por su cuenta. */
  if (
    vertices.length > 1 &&
    vertices[0]!.x === vertices[vertices.length - 1]!.x &&
    vertices[0]!.y === vertices[vertices.length - 1]!.y
  ) {
    vertices = vertices.slice(0, -1);
  }

  return { vertices, tolerancia, pixelesDelBorde, figuras: figuras.length };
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
  /* Se cuenta CADA orilla por separado. Tocar una es un logotipo que quizá
   * viene cortado; tocar las CUATRO es otra cosa: es una fotografía, donde no
   * hay fondo que separar y lo que se recortaría es la foto entera. */
  const orillas = { arriba: false, abajo: false, izq: false, der: false };
  for (let y = 0; y < m.alto; y += 1) {
    for (let x = 0; x < m.ancho; x += 1) {
      if (!m.tinta(y * m.ancho + x)) continue;
      conTinta += 1;
      if (y === 0) orillas.arriba = true;
      if (y === m.alto - 1) orillas.abajo = true;
      if (x === 0) orillas.izq = true;
      if (x === m.ancho - 1) orillas.der = true;
    }
  }
  const cuantasOrillas = Object.values(orillas).filter(Boolean).length;
  const tocaOrilla = cuantasOrillas > 0;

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
  if (cuantasOrillas === 4) {
    /* Las cuatro orillas: no hay fondo. Recortar aquí no recorta un logotipo,
     * recorta la foto completa, y la medida que salga no significa nada. */
    valor -= 0.6;
    dudas.push({
      id: "sin-fondo",
      que: "La imagen llena el cuadro por los cuatro lados: no se distingue el logotipo del fondo. Puede ser una fotografía.",
    });
  } else if (tocaOrilla) {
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
