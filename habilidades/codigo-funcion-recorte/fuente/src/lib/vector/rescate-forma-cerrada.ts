/* Refinar la caja ganadora · la forma cerrada entera, y la caja a la tinta.
 *
 * Corre AL FINAL de `localizar` (localizar-logotipo.ts), sobre la caja que ya
 * ganó. No busca el logotipo: sólo corrige dos errores medidos en ENTRENAMIENTO
 * HERRAMIENTA LOGO que la cadena de decisión deja pasar. Módulo puro.
 *
 * 1. LA TINTA DENTRO DE UNA FORMA CERRADA (foto 02, Svetia en bolsa verde).
 *    El logotipo es un círculo BLANCO sobre la bolsa verde, con la palabra
 *    «Svetia», la hoja que le cuelga arriba a la derecha y la curva con el lema
 *    abajo. El clásico se quedaba con la palabra (IoU 0.30): lo «encerrado»
 *    que ve es la tinta verde sobre blanco, no el círculo. Regla: si la caja
 *    ganadora cae dentro de una forma clara, grande, cerrada (no toca la orilla
 *    de la foto) y que contrasta con lo que la rodea, el logotipo es la forma
 *    entera MÁS lo que la toca o cuelga de ella — sin que eso se salga de la
 *    forma más de `SALIENTE_MAXIMA` (así no entran la etiqueta negra de arriba,
 *    «metco» ni la ventana de la bolsa, que sí la tocan de lejos).
 *    El recorte sale derecho (0°): si la forma es un círculo o placa con
 *    renglones horizontales, el «giro de 45°» que a veces proponían los trazos
 *    de la palabra es falso.
 *
 * 2. LA CAJA A LA TINTA (foto 01, Kingston en la caja). La caja salía ~18 px
 *    más alta arriba y ~7 abajo: tomaba la sombra del doblez del cartón y el
 *    reflejo de la orilla. Se recortan los renglones y columnas de la orilla de
 *    la caja que no tienen tinta (lo que se aleja del fondo dominante de la
 *    caja). Sólo recorta, nunca agranda, y a lo más `RECORTE_MAXIMO` por lado:
 *    «TECHNOLOGY» gris claro sigue siendo tinta contra el cartón blanco. */

import {
  MARGEN_DEL_RECORTE,
  type Caja,
  type ImagenRgba,
  type PreAnalisis,
} from "@/lib/vector/pre-analisis";

/** Lado mayor al que se reduce la foto para buscar la forma. */
export const LADO_DE_LA_FORMA = 480;
/** Distancia RGB al color de la forma para contar como forma. */
export const DISTANCIA_A_LA_FORMA = 48;
/** Erosión (fracción del lado mayor reducido) que corta los brillos delgados
 *  del plástico que tocan la forma. */
export const EROSION_DE_LA_FORMA = 0.012;
/** La forma es «grande» si su caja es al menos esto de la caja ganadora… */
export const FORMA_CONTRA_LA_CAJA = 1.3;
/** …y a lo más esto de la foto (la foto entera ya es fondo, no forma). */
export const FORMA_MAXIMA_DE_LA_FOTO = 0.45;
/** Llenado mínimo de su caja (un círculo llena 0.785; las letras son huecos). */
export const LLENADO_DE_LA_FORMA = 0.5;
/** Por encima de esto la forma es un rectángulo lleno: soporte, no emblema. */
export const LLENADO_DEL_SOPORTE = 0.9;
/** Giro máximo (grados, a cada lado) con que se busca el rectángulo que ciñe la
 *  forma para decidir si es soporte (v7). */
export const GIRO_DEL_SOPORTE = 20;

/** El mayor llenado de la forma (sus tramos por renglón) contra un rectángulo
 *  girado de -`GIRO_DEL_SOPORTE` a +`GIRO_DEL_SOPORTE` grados, de 1 en 1. */
function llenadoGirado(tramos: readonly [number, number, number][], llenos: number): number {
  let mejor = 0;
  for (let g = -GIRO_DEL_SOPORTE; g <= GIRO_DEL_SOPORTE; g += 1) {
    const t = (g * Math.PI) / 180,
      c = Math.cos(t),
      s = Math.sin(t);
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    for (const [y, a, b] of tramos)
      for (const x of [a, b + 1])
        for (const yy of [y, y + 1]) {
          const u = x * c + yy * s,
            v = -x * s + yy * c;
          if (u < u0) u0 = u;
          if (u > u1) u1 = u;
          if (v < v0) v0 = v;
          if (v > v1) v1 = v;
        }
    const area = (u1 - u0) * (v1 - v0);
    if (area > 0) mejor = Math.max(mejor, llenos / area);
  }
  return mejor;
}

/** Contraste mínimo (RGB) entre la forma y el anillo que la rodea. */
export const CONTRASTE_DE_LA_FORMA = 60;
/** Franja de la orilla de la foto (fracción de su lado mayor) donde se mide la
 *  tela, para reconocer un hueco del logotipo que deja verla. */
export const ORILLA_DE_LA_TELA = 0.03;
/** Parte de la caja ganadora que debe caer en la caja de la forma. */
export const CONTENCION_EN_LA_FORMA = 0.85;
/** Distancia RGB al fondo que rodea la forma para ser tinta que «cuelga». */
export const DISTANCIA_DE_LO_QUE_CUELGA = 55;
/** Alcance para tocar la forma (o algo que ya cuelga), fracción de su lado. */
export const ALCANCE_DE_LO_QUE_CUELGA = 0.05;
/** Una pieza que sale de la caja de la forma más que esto de su lado mayor no
 *  cuelga de ella: es otra cosa (la etiqueta de arriba, la ventana de abajo). */
export const SALIENTE_MAXIMA = 0.22;
/** Aire que se devuelve a la caja de la forma (lo delgado que se perdió al reducir). */
export const AIRE_DE_LA_FORMA = 0.02;
/** Pieza mínima (px reducidos) para contar. */
const PIEZA_MINIMA = 6;

/** Tinta de la caja a la tinta: distancia RGB al fondo dominante. */
export const DISTANCIA_DE_TINTA = 60;
/** Un renglón/columna de la orilla sin tinta: menos de esta parte de su largo. */
export const RENGLON_VACIO = 0.004;
/** Aire que se le devuelve a la caja ya pegada a la tinta, en fracción del
 *  lado de SU eje (v4): el ancho para izquierda/derecha, el alto para arriba/abajo.
 *  Hasta v3 era fracción del lado MAYOR en los cuatro lados: en un logotipo
 *  ancho (OBRA 808, 371 × 58 px) eran 7 px arriba y abajo, 24 % de alto de más,
 *  y la caja quedaba en IoU 0.78 con la tinta exacta. */
export const AIRE_DE_LA_TINTA = 0.02;
/** Piso del aire por lado, en px de la foto: el antialias de la orilla (1–2 px)
 *  cae bajo `SALTO_DE_TINTA` y no se puede cortar. */
export const AIRE_MINIMO_DE_LA_TINTA = 2;
/** Salto de luminancia (entre vecinos a 2 px) que es orilla de un trazo. */
export const SALTO_DE_TINTA = 40;
/** Lo más que se recorta por lado, en fracción de ese lado. */
export const RECORTE_MAXIMO = 0.25;
/** El fondo dominante debe cubrir al menos esto de la caja (si no, no es un
 *  logotipo sobre fondo liso y no se toca). */
export const FONDO_DOMINANTE = 0.5;

const dist = (d: Uint8ClampedArray, o: number, c: readonly number[]) =>
  Math.hypot(d[o]! - c[0]!, d[o + 1]! - c[1]!, d[o + 2]! - c[2]!);

/** Claro y sin color: blanco, gris claro. El amarillo de «SUPER COOL!» (07)
 *  es claro pero no neutro, y no es una placa: son las letras. */
export const LUZ_DE_LO_CLARO = 150;
export const CROMA_DE_LO_NEUTRO = 40;
function esClaroNeutro(c: readonly number[]): boolean {
  const luz = (c[0]! + c[1]! + c[2]!) / 3;
  return (
    luz >= LUZ_DE_LO_CLARO &&
    Math.max(c[0]!, c[1]!, c[2]!) - Math.min(c[0]!, c[1]!, c[2]!) <= CROMA_DE_LO_NEUTRO
  );
}

function mediana(v: number[][]): number[] {
  return [0, 1, 2].map((k) => {
    const s = v.map((p) => p[k]!).sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)] ?? 0;
  });
}

function reducir(foto: ImagenRgba, lado: number): { img: ImagenRgba; s: number } {
  const s = Math.min(1, lado / Math.max(foto.width, foto.height));
  const w = Math.max(1, Math.round(foto.width * s));
  const h = Math.max(1, Math.round(foto.height * s));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      // promedio de la celda (no vecino más cercano: el JPEG meterían ruido)
      const X0 = Math.floor(x / s);
      const Y0 = Math.floor(y / s);
      const X1 = Math.min(foto.width, Math.max(X0 + 1, Math.floor((x + 1) / s)));
      const Y1 = Math.min(foto.height, Math.max(Y0 + 1, Math.floor((y + 1) / s)));
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let Y = Y0; Y < Y1; Y += 1)
        for (let X = X0; X < X1; X += 1) {
          const o = (Y * foto.width + X) * 4;
          r += foto.data[o]!;
          g += foto.data[o + 1]!;
          b += foto.data[o + 2]!;
          n += 1;
        }
      const d = (y * w + x) * 4;
      out[d] = r / n;
      out[d + 1] = g / n;
      out[d + 2] = b / n;
      out[d + 3] = 255;
    }
  return { img: { data: out, width: w, height: h }, s };
}

/** Dilata (o erosiona, con `erosion`) una máscara binaria con un cuadrado. */
function morfologia(m: Uint8Array, w: number, h: number, r: number, erosion: boolean): Uint8Array {
  const pasar = (src: Uint8Array, horiz: boolean) => {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        let v = erosion ? 1 : 0;
        for (let k = -r; k <= r && v === (erosion ? 1 : 0); k += 1) {
          const X = horiz ? x + k : x;
          const Y = horiz ? y : y + k;
          const dentro = X >= 0 && Y >= 0 && X < w && Y < h;
          const p = dentro ? src[Y * w + X]! : 0;
          if (erosion && !p) v = 0;
          if (!erosion && p) v = 1;
        }
        out[y * w + x] = v;
      }
    return out;
  };
  return pasar(pasar(m, true), false);
}

/** Piezas conexas (4-vecinos). Devuelve la etiqueta de cada píxel y la caja de cada pieza. */
function piezas(m: Uint8Array, w: number, h: number) {
  const eti = new Int32Array(w * h).fill(-1);
  const info: { x0: number; y0: number; x1: number; y1: number; n: number }[] = [];
  const pila: number[] = [];
  for (let i = 0; i < w * h; i += 1) {
    if (!m[i] || eti[i]! >= 0) continue;
    const id = info.length;
    const c = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    eti[i] = id;
    pila.push(i);
    while (pila.length) {
      const p = pila.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      c.n += 1;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (const q of [
        x > 0 ? p - 1 : -1,
        x < w - 1 ? p + 1 : -1,
        y > 0 ? p - w : -1,
        y < h - 1 ? p + w : -1,
      ])
        if (q >= 0 && m[q] && eti[q]! < 0) {
          eti[q] = id;
          pila.push(q);
        }
    }
    info.push(c);
  }
  return { eti, info };
}

/** La caja de la forma cerrada que contiene a `caja`, con lo que le cuelga, en
 *  px de la foto; `null` si no hay tal forma. Exportada para los evals. */
export function formaCerradaAlrededor(foto: ImagenRgba, caja: Caja): Caja | null {
  const { img, s } = reducir(foto, LADO_DE_LA_FORMA);
  const { width: w, height: h, data } = img;
  const bx0 = Math.max(0, Math.floor(caja.x * s));
  const by0 = Math.max(0, Math.floor(caja.y * s));
  const bx1 = Math.min(w - 1, Math.ceil((caja.x + caja.ancho) * s));
  const by1 = Math.min(h - 1, Math.ceil((caja.y + caja.alto) * s));
  if (bx1 - bx0 < 4 || by1 - by0 < 4) return null;
  // El color de la forma: la mediana de la caja ganadora (la tinta es delgada).
  const enCaja: number[][] = [];
  // Del centro de la caja (la mitad): si la caja es el logotipo entero, ahí
  // está la forma; si es la palabra, ahí está el fondo de la palabra.
  const qx = Math.round((bx1 - bx0) / 4),
    qy = Math.round((by1 - by0) / 4);
  for (let y = by0 + qy; y <= by1 - qy; y += 1)
    for (let x = bx0 + qx; x <= bx1 - qx; x += 1) {
      const o = (y * w + x) * 4;
      enCaja.push([data[o]!, data[o + 1]!, data[o + 2]!]);
    }
  const color = mediana(enCaja);
  // Clara: la forma es lo claro que contrasta (placa, círculo blanco).
  if (!esClaroNeutro(color)) return null;
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) m[i] = dist(data, i * 4, color) < DISTANCIA_A_LA_FORMA ? 1 : 0;
  const e = Math.max(1, Math.round(EROSION_DE_LA_FORMA * Math.max(w, h)));
  /* Primero se CIERRA (las letras de la tinta dejan de partir la forma en
   * franjas) y luego se ABRE (los brillos delgados del plástico se sueltan). */
  const cerrada = morfologia(morfologia(m, w, h, e, false), w, h, e, true);
  const er = morfologia(cerrada, w, h, e, true);
  const { eti, info } = piezas(er, w, h);
  // La pieza con más píxeles dentro de la caja ganadora.
  const votos = new Map<number, number>();
  for (let y = by0; y <= by1; y += 1)
    for (let x = bx0; x <= bx1; x += 1) {
      const id = eti[y * w + x]!;
      if (id >= 0) votos.set(id, (votos.get(id) ?? 0) + 1);
    }
  let id = -1;
  let mejor = 0;
  for (const [k, v] of votos) if (v > mejor) [id, mejor] = [k, v];
  if (id < 0) return null;
  const f = info[id]!;
  // Caja de la forma devuelta a su tamaño (se deshace la erosión).
  const fx0 = f.x0 - e,
    fy0 = f.y0 - e,
    fx1 = f.x1 + e,
    fy1 = f.y1 + e;
  const fw = fx1 - fx0 + 1,
    fh = fy1 - fy0 + 1;
  // Cerrada: no toca la orilla de la foto.
  if (fx0 <= 1 || fy0 <= 1 || fx1 >= w - 2 || fy1 >= h - 2) return null;
  const fArea = fw * fh;
  const cArea = (bx1 - bx0 + 1) * (by1 - by0 + 1);
  if (fArea > FORMA_MAXIMA_DE_LA_FOTO * w * h) return null;
  // Llenado: la forma (dilatada de vuelta) más sus huecos cerrados por renglón.
  const forma = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) forma[i] = eti[i] === id ? 1 : 0;
  const formaD = morfologia(forma, w, h, e, false);
  let llenos = 0;
  const tramos: [number, number, number][] = [];
  for (let y = fy0; y <= fy1; y += 1) {
    let a = -1,
      b = -1;
    for (let x = fx0; x <= fx1; x += 1)
      if (formaD[y * w + x]) {
        if (a < 0) a = x;
        b = x;
      }
    if (a >= 0) {
      llenos += b - a + 1;
      tramos.push([y, a, b]);
    }
  }
  /* Un rectángulo lleno (> `LLENADO_DEL_SOPORTE`) es el SOPORTE —la tarjeta,
   * la pantalla, la hoja—, no un emblema: el logotipo va encima, no es él.
   * Medido: sin esta guarda, «tarjeta-perspectiva» y «pantalla» del banco
   * caían de IoU 0.9 a 0.23–0.32. El llenado del soporte se mide contra el
   * rectángulo GIRADO que mejor lo ciñe (±`GIRO_DEL_SOPORTE`), no contra la
   * caja derecha (v7): la tarjeta de «logo-chico» va girada 6° y su caja
   * derecha la dejaba en ~0.8, así que pasaba por emblema y el recorte se
   * quedaba con la tarjeta entera (IoU 0.92 → 0.32). Un círculo llena 0.785
   * de su rectángulo a cualquier giro: no le cambia nada. */
  if (llenos / fArea < LLENADO_DE_LA_FORMA || llenadoGirado(tramos, llenos) > LLENADO_DEL_SOPORTE)
    return null;
  // Contiene a la caja ganadora.
  const ix = Math.max(0, Math.min(bx1, fx1) - Math.max(bx0, fx0) + 1);
  const iy = Math.max(0, Math.min(by1, fy1) - Math.max(by0, fy0) + 1);
  /* O la caja cae en la forma (la palabra dentro del círculo) y la forma es
   * más grande, o la forma cae en la caja (la red vio el logotipo entero). */
  const contiene =
    (ix * iy) / cArea >= CONTENCION_EN_LA_FORMA && fArea >= FORMA_CONTRA_LA_CAJA * cArea;
  const dentro = (ix * iy) / fArea >= CONTENCION_EN_LA_FORMA && fArea >= 0.3 * cArea;
  if (!contiene && !dentro) return null; // Contraste con el anillo que la rodea.
  const lado = Math.max(fw, fh);
  const aire = Math.round(0.08 * lado);
  const anillo: number[][] = [];
  for (let y = Math.max(0, fy0 - aire); y <= Math.min(h - 1, fy1 + aire); y += 1)
    for (let x = Math.max(0, fx0 - aire); x <= Math.min(w - 1, fx1 + aire); x += 1) {
      if (formaD[y * w + x]) continue;
      if (x >= fx0 && x <= fx1 && y >= fy0 && y <= fy1) continue;
      const o = (y * w + x) * 4;
      anillo.push([data[o]!, data[o + 1]!, data[o + 2]!]);
    }
  if (anillo.length < 20) return null;
  const fondo = mediana(anillo);
  if (
    Math.hypot(fondo[0]! - color[0]!, fondo[1]! - color[1]!, fondo[2]! - color[2]!) <
    CONTRASTE_DE_LA_FORMA
  )
    return null;
  /* UN HUECO NO ES UNA PLACA. Cuando la forma cae DENTRO de la caja (la red
   * vio el logotipo entero), lo claro puede ser el hueco del logotipo: la
   * tela que se ve a través. Medido en «sin-escudo-prenda-bordada»: el
   * círculo blanco del escudo azul, 192 × 192 px, ganó contra el escudo
   * entero (IoU caja 0.94 → 0.23, máscara 0.99 → 0). Un hueco tiene el color
   * de la tela, la que llega a la ORILLA de la foto; una placa, no. (Afuera
   * de la caja no sirve: la caja de la red cae dentro del escudo y afuera
   * de ella todavía es azul.) */
  if (!contiene) {
    const ac = Math.max(2, Math.round(ORILLA_DE_LA_TELA * Math.max(w, h)));
    const fuera: number[][] = [];
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        if (x >= ac && x < w - ac && y >= ac && y < h - ac) continue;
        const o = (y * w + x) * 4;
        fuera.push([data[o]!, data[o + 1]!, data[o + 2]!]);
      }
    if (fuera.length >= 20) {
      const tela = mediana(fuera);
      if (
        Math.hypot(tela[0]! - color[0]!, tela[1]! - color[1]!, tela[2]! - color[2]!) <
        CONTRASTE_DE_LA_FORMA
      )
        return null;
    }
  }
  /* LO QUE CUELGA: tinta que se aleja del fondo que rodea la forma, en piezas;
   * se juntan las que quedan al alcance de lo ya juntado, y se descarta la
   * pieza que sale de la forma más que `SALIENTE_MAXIMA`. */
  const sal = Math.round(SALIENTE_MAXIMA * lado);
  const vx0 = Math.max(0, fx0 - sal),
    vy0 = Math.max(0, fy0 - sal);
  const vx1 = Math.min(w - 1, fx1 + sal),
    vy1 = Math.min(h - 1, fy1 + sal);
  const tinta = new Uint8Array(w * h);
  for (let y = vy0; y <= vy1; y += 1)
    for (let x = vx0; x <= vx1; x += 1) {
      const i = y * w + x;
      if (!formaD[i] && dist(data, i * 4, fondo) >= DISTANCIA_DE_LO_QUE_CUELGA) tinta[i] = 1;
    }
  const pz = piezas(tinta, w, h);
  let u = { x0: fx0, y0: fy0, x1: fx1, y1: fy1 };
  const alcance = Math.max(1, Math.round(ALCANCE_DE_LO_QUE_CUELGA * lado));
  const vivas = pz.info
    .map((p, k) => ({ ...p, k }))
    .filter(
      (p) =>
        p.n >= PIEZA_MINIMA &&
        p.x0 > vx0 &&
        p.y0 > vy0 &&
        p.x1 < vx1 &&
        p.y1 < vy1 && // no se sale de la ventana
        p.x0 >= fx0 - sal &&
        p.y0 >= fy0 - sal &&
        p.x1 <= fx1 + sal &&
        p.y1 <= fy1 + sal,
    );
  // La forma engordada por el alcance: tocarla es tener un píxel ahí.
  const formaA = morfologia(formaD, w, h, alcance, false);
  const tomadas: typeof vivas = [];
  for (let vuelta = 0; vuelta < 6; vuelta += 1) {
    let crecio = false;
    for (const p of vivas) {
      if (tomadas.includes(p)) continue;
      let toca = tomadas.some(
        (q) =>
          p.x1 >= q.x0 - alcance &&
          p.x0 <= q.x1 + alcance &&
          p.y1 >= q.y0 - alcance &&
          p.y0 <= q.y1 + alcance,
      );
      for (let y = p.y0; y <= p.y1 && !toca; y += 1)
        for (let x = p.x0; x <= p.x1 && !toca; x += 1) {
          const i = y * w + x;
          if (pz.eti[i] === p.k && formaA[i]) toca = true;
        }
      if (!toca) continue;
      tomadas.push(p);
      u = {
        x0: Math.min(u.x0, p.x0),
        y0: Math.min(u.y0, p.y0),
        x1: Math.max(u.x1, p.x1),
        y1: Math.max(u.y1, p.y1),
      };
      crecio = true;
    }
    if (!crecio) break;
  }
  /* Lo delgado (el tallo de la hoja) se pierde al reducir: se devuelve un
   * aire de `AIRE_DE_LA_FORMA` del lado, medido en 02 (faltaban 17 px de 810). */
  const g = AIRE_DE_LA_FORMA * lado;
  const x0 = Math.max(0, (u.x0 - g) / s),
    y0 = Math.max(0, (u.y0 - g) / s);
  const x1 = Math.min(foto.width, (u.x1 + 1 + g) / s),
    y1 = Math.min(foto.height, (u.y1 + 1 + g) / s);
  return {
    x: Math.round(x0),
    y: Math.round(y0),
    ancho: Math.round(x1 - x0),
    alto: Math.round(y1 - y0),
  };
}

/** La caja recortada a la tinta, en px de la foto; `null` si no cambia o no
 *  aplica (fondo no dominante). Exportada para los evals. */
export function cajaALaTinta(foto: ImagenRgba, caja: Caja): Caja | null {
  const { width: W, data } = foto;
  const x0 = Math.max(0, Math.round(caja.x));
  const y0 = Math.max(0, Math.round(caja.y));
  const x1 = Math.min(foto.width, Math.round(caja.x + caja.ancho));
  const y1 = Math.min(foto.height, Math.round(caja.y + caja.alto));
  const cw = x1 - x0,
    ch = y1 - y0;
  if (cw < 16 || ch < 16) return null;
  const paso = Math.max(1, Math.floor(Math.sqrt((cw * ch) / 40000)));
  const muestra: number[][] = [];
  for (let y = y0; y < y1; y += paso)
    for (let x = x0; x < x1; x += paso) {
      const o = (y * W + x) * 4;
      muestra.push([data[o]!, data[o + 1]!, data[o + 2]!]);
    }
  const fondo = mediana(muestra);
  const cerca = muestra.filter(
    (p) =>
      Math.hypot(p[0]! - fondo[0]!, p[1]! - fondo[1]!, p[2]! - fondo[2]!) < DISTANCIA_DE_TINTA / 2,
  ).length;
  if (cerca < FONDO_DOMINANTE * muestra.length) return null;
  /* Sólo sobre fondo claro y neutro (cartón, papel, placa blanca): en 05
   * (venado sobre azul marino) el salto de luz de los cuernos finos no llega
   * y la caja se comía la punta (19/20 → 2/20). */
  if (!esClaroNeutro(fondo)) return null;
  /* La tinta de un renglón es CAMBIO HORIZONTAL fuerte (el trazo de una
   * letra); la sombra del doblez y el reflejo de la orilla son franjas
   * horizontales: cambian en vertical, no en horizontal. Y al revés para las
   * columnas. Así «TECHNOLOGY» gris claro cuenta y el doblez no. */
  const L = (x: number, y: number) => {
    const o = (y * W + x) * 4;
    return 0.299 * data[o]! + 0.587 * data[o + 1]! + 0.114 * data[o + 2]!;
  };
  const xa = Math.max(1, x0),
    xb = Math.min(foto.width - 1, x1);
  const ya = Math.max(1, y0),
    yb = Math.min(foto.height - 1, y1);
  const fila = (y: number) => {
    let n = 0;
    for (let x = xa; x < xb - 1; x += 1)
      if (Math.abs(L(x + 1, y) - L(x - 1, y)) >= SALTO_DE_TINTA) n += 1;
    return n;
  };
  const col = (x: number) => {
    let n = 0;
    for (let y = ya; y < yb - 1; y += 1)
      if (Math.abs(L(x, y + 1) - L(x, y - 1)) >= SALTO_DE_TINTA) n += 1;
    return n;
  };
  const minF = Math.max(2, RENGLON_VACIO * cw),
    minC = Math.max(2, RENGLON_VACIO * ch);
  const tope = (n: number) => Math.floor(RECORTE_MAXIMO * n);
  let a = y0,
    b = y1 - 1,
    l = x0,
    r = x1 - 1;
  while (a < y0 + tope(ch) && fila(a) < minF) a += 1;
  while (b > y1 - 1 - tope(ch) && fila(b) < minF) b -= 1;
  while (l < x0 + tope(cw) && col(l) < minC) l += 1;
  while (r > x1 - 1 - tope(cw) && col(r) < minC) r -= 1;
  if (a === y0 && b === y1 - 1 && l === x0 && r === x1 - 1) return null;
  /* Un aire de `AIRE_DE_LA_TINTA` del lado de cada eje (con piso de
   * `AIRE_MINIMO_DE_LA_TINTA` px), sin pasar de la caja original: el
   * antialias y la orilla gris de «TECHNOLOGY» caen bajo el salto y la caja
   * pegada al trazo cortaba el logotipo (cobertura 0.89). Por eje y no del
   * lado mayor (v4): un logotipo ancho no gana alto de más. */
  const gx = Math.max(AIRE_MINIMO_DE_LA_TINTA, Math.round(AIRE_DE_LA_TINTA * (r - l)));
  const gy = Math.max(AIRE_MINIMO_DE_LA_TINTA, Math.round(AIRE_DE_LA_TINTA * (b - a)));
  l = Math.max(x0, l - gx);
  r = Math.min(x1 - 1, r + gx);
  a = Math.max(y0, a - gy);
  b = Math.min(y1 - 1, b + gy);
  if (a === y0 && b === y1 - 1 && l === x0 && r === x1 - 1) return null;
  return { x: l, y: a, ancho: r - l + 1, alto: b - a + 1 };
}

function recorteDe(img: ImagenRgba, c: Caja): { imagen: ImagenRgba; cajaEnSalida: Caja } {
  const m = Math.round(MARGEN_DEL_RECORTE * Math.max(c.ancho, c.alto));
  const rx = Math.max(0, Math.floor(c.x - m));
  const ry = Math.max(0, Math.floor(c.y - m));
  const rw = Math.min(img.width, Math.ceil(c.x + c.ancho + m)) - rx;
  const rh = Math.min(img.height, Math.ceil(c.y + c.alto + m)) - ry;
  const out = new Uint8ClampedArray(rw * rh * 4);
  for (let y = 0; y < rh; y += 1)
    out.set(
      img.data.subarray(((y + ry) * img.width + rx) * 4, ((y + ry) * img.width + rx + rw) * 4),
      y * rw * 4,
    );
  return {
    imagen: { data: out, width: rw, height: rh },
    cajaEnSalida: { x: c.x - rx, y: c.y - ry, ancho: c.ancho, alto: c.alto },
  };
}

const conLaCaja = (p: PreAnalisis, c: Caja): PreAnalisis["diagnostico"] => ({
  ...p.diagnostico,
  logo: {
    caja: c,
    ladoMayorPx: Math.max(c.ancho, c.alto),
    parteDeLaFoto: (c.ancho * c.alto) / (p.diagnostico.anchoPx * p.diagnostico.altoPx),
  },
});

/* 3. LA SILUETA SOBRE FONDO LISO (carpeta demo de Diego, 2026-10-26).
 *    Regla de Diego: «el recorte toma el logotipo completo por su borde
 *    exterior e ignora todo lo de adentro». Medido: en Vans y Santa Cruz la
 *    caja ganadora era la palabra DENTRO del círculo (la forma cerrada de
 *    arriba sólo acepta formas claras: el círculo rojo o el aro negro no
 *    pasan); en Bimbo, «BO» sin «BIM», el osito ni las cintas; en 7-Eleven, el
 *    7 sin la tarjeta; en Angela la caja era buena pero sin recorte, y los
 *    íconos «Ai»/«Eps» de la esquina entraban al limpio.
 *    Cuando la orilla de la foto es un fondo LISO (uno o dos colores que la
 *    cubren casi toda), el logotipo es la silueta de lo que no es fondo: las
 *    piezas que tocan la caja ganadora, más las que quedan a menos de
 *    `ALCANCE_DE_LA_SILUETA` de ellas (el osito, las cintas, la corona de
 *    Corona). Lo que está más lejos —íconos de formato, marcas de agua, texto
 *    de página— queda fuera. Se niega si la silueta toca la orilla de la foto
 *    (eso es escena, no un logotipo suelto) o no contiene a la caja ganadora. */
/** Ancho (fracción del lado mayor de la foto) del anillo de la orilla que se lee como fondo. */
export const ORILLA_DEL_FONDO_LISO = 0.02;
/** Parte de la orilla que deben cubrir los colores de fondo para llamarlo liso. */
export const COBERTURA_DEL_FONDO_LISO = 0.9;
/** Un segundo color de fondo cuenta si cubre al menos esto de la orilla. */
export const SEGUNDO_FONDO = 0.1;
/** Distancia RGB a un color de fondo para ser fondo. */
export const DISTANCIA_AL_FONDO_LISO = 48;
/** Piezas a menos de esto (fracción del lado mayor de la foto) se juntan. */
export const ALCANCE_DE_LA_SILUETA = 0.025;
/** La silueta no puede ser casi toda la foto. */
export const SILUETA_MAXIMA_DE_LA_FOTO = 0.98;
/** La silueta, a lo más esto veces la mayor caja propuesta como logotipo. */
export const SILUETA_CONTRA_LA_GUIA = 2.5;
/** IoU mínimo entre la silueta y una caja de la red para darla por respaldada. */
export const IOU_DE_LA_SILUETA = 0.5;
/** …y sin pasar de esto veces esa caja: medido, la silueta de «borrosa» (el halo
 *  del desenfoque) coincide 0.59 con la red y la pasa 1.68×; Bimbo
 *  queda en 1.5×, 7-Eleven en 1.4×. */
export const SILUETA_CONTRA_SU_CAJA = 1.6;
/** Score de la caja de la red que, si encierra a la caja ganadora, respalda la silueta. */
export const SCORE_QUE_ENCIERRA = 0.5;
const interDe = (a: Caja, b: Caja) =>
  Math.max(0, Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y));
const iouDe = (a: Caja, b: Caja) => {
  const i = interDe(a, b);
  return i / (a.ancho * a.alto + b.ancho * b.alto - i || 1);
};
/** Qué parte de `a` cae dentro de `b`. */
const dentroDe = (a: Caja, b: Caja) => interDe(a, b) / (a.ancho * a.alto || 1);

export function siluetaSobreFondoLiso(
  foto: ImagenRgba,
  caja: Caja,
): (Caja & { tintaFuera: number }) | null {
  const { img, s } = reducir(foto, LADO_DE_LA_FORMA);
  const { width: w, height: h, data } = img;
  const a = Math.max(2, Math.round(ORILLA_DEL_FONDO_LISO * Math.max(w, h)));
  // Colores de la orilla, en cubetas de 16 niveles por canal.
  const cubetas = new Map<number, { n: number; r: number; g: number; b: number }>();
  let total = 0;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      if (x >= a && x < w - a && y >= a && y < h - a) continue;
      const o = (y * w + x) * 4;
      const k = ((data[o]! >> 4) << 8) | ((data[o + 1]! >> 4) << 4) | (data[o + 2]! >> 4);
      const c = cubetas.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
      c.n += 1;
      c.r += data[o]!;
      c.g += data[o + 1]!;
      c.b += data[o + 2]!;
      cubetas.set(k, c);
      total += 1;
    }
  const orden = [...cubetas.values()].sort((p, q) => q.n - p.n);
  /* Las cubetas vecinas son el mismo fondo partido por el ruido del JPEG
   * (250 y 238 caen en cubetas distintas): se juntan por distancia. */
  const grupos: { col: number[]; n: number }[] = [];
  for (const c of orden) {
    const col = [c.r / c.n, c.g / c.n, c.b / c.n];
    const g = grupos.find(
      (q) =>
        Math.hypot(col[0]! - q.col[0]!, col[1]! - q.col[1]!, col[2]! - q.col[2]!) <
        DISTANCIA_AL_FONDO_LISO / 2,
    );
    if (g) g.n += c.n;
    else if (grupos.length < 8) grupos.push({ col, n: c.n });
  }
  grupos.sort((p, q) => q.n - p.n);
  const fondos = grupos
    .filter((g, i) => i === 0 || (i === 1 && g.n >= SEGUNDO_FONDO * total))
    .map((g) => g.col);
  const esFondo = (o: number) => fondos.some((f) => dist(data, o, f) < DISTANCIA_AL_FONDO_LISO);
  let cubierta = 0;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      if (x >= a && x < w - a && y >= a && y < h - a) continue;
      if (esFondo((y * w + x) * 4)) cubierta += 1;
    }
  if (cubierta < COBERTURA_DEL_FONDO_LISO * total) return null;
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) m[i] = esFondo(i * 4) ? 0 : 1;
  /* Sin abertura: borraría los trazos de 1–2 px del arte lineal (Angela). Las
   * motas sueltas sólo entran si tocan la caja ganadora o su alcance. */
  const limpia = m;
  const r = Math.max(1, Math.round((ALCANCE_DE_LA_SILUETA * Math.max(w, h)) / 2));
  const junta = morfologia(limpia, w, h, r, false);
  const { eti, info } = piezas(junta, w, h);
  const bx0 = Math.max(0, Math.floor(caja.x * s)),
    by0 = Math.max(0, Math.floor(caja.y * s));
  const bx1 = Math.min(w - 1, Math.ceil((caja.x + caja.ancho) * s)),
    by1 = Math.min(h - 1, Math.ceil((caja.y + caja.alto) * s));
  const ids = new Set<number>();
  for (let y = by0; y <= by1; y += 1)
    for (let x = bx0; x <= bx1; x += 1)
      if (limpia[y * w + x] && eti[y * w + x]! >= 0) ids.add(eti[y * w + x]!);
  if (ids.size === 0) return null;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (!limpia[i] || !ids.has(eti[i]!)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  void info;
  /* Tocar la orilla se permite (el círculo de Santa Cruz y las cintas de
   * Bimbo llegan a ella): el fondo ya cubre casi toda la orilla, así que lo
   * que la toca es el logotipo a sangre, no una escena. */
  if (x1 < 0) return null;
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > SILUETA_MAXIMA_DE_LA_FOTO * w * h) return null;
  const c: Caja = {
    x: Math.max(0, Math.floor(x0 / s)),
    y: Math.max(0, Math.floor(y0 / s)),
    ancho: Math.min(foto.width, Math.ceil((x1 + 1) / s)) - Math.max(0, Math.floor(x0 / s)),
    alto: Math.min(foto.height, Math.ceil((y1 + 1) / s)) - Math.max(0, Math.floor(y0 / s)),
  };
  // Contiene a la caja ganadora (con tolerancia de una celda reducida).
  const ix = Math.max(0, Math.min(c.x + c.ancho, caja.x + caja.ancho) - Math.max(c.x, caja.x));
  const iy = Math.max(0, Math.min(c.y + c.alto, caja.y + caja.alto) - Math.max(c.y, caja.y));
  if ((ix * iy) / (caja.ancho * caja.alto) < CONTENCION_EN_LA_FORMA) return null;
  // La tinta que queda FUERA de la silueta (íconos, marcas de agua), en parte de la foto.
  let fuera = 0;
  for (let i = 0; i < w * h; i += 1) if (limpia[i] && !ids.has(eti[i]!)) fuera += 1;
  return { ...c, tintaFuera: fuera / (w * h) };
}

/** Tinta fuera de la silueta (parte de la foto) para que un arte que el
 *  pre-análisis dejó sin recortar se recorte: si no hay nada suelto que
 *  dejar fuera, recortar no gana nada y el arte sigue sin tocar. */
export const TINTA_FUERA_PARA_RECORTAR = 0.001;
/** Para respaldar por encierro, la caja segura de la red tiene que ser al
 *  menos esto veces la caja ganadora (la palabra dentro del círculo). Si son
 *  casi iguales, «encerrar» no dice nada y la silueta podría ser el soporte
 *  (la tarjeta de «logo-chico», el halo de «borrosa»). */
export const ENCIERRO_CONTRA_LA_CAJA = 1.5;

/** EL REFINAMIENTO. Devuelve el pre-análisis con la caja corregida, o el mismo
 *  si nada aplica. Nunca cambia un «volver a tomar». */
export function refinarLaCajaGanadora(
  foto: ImagenRgba,
  p: PreAnalisis,
  cajasDeLaRed: readonly Caja[] = [],
  guias: readonly { caja: Caja; score: number }[] = [],
): PreAnalisis {
  const caja = p.diagnostico.logo.caja;
  if (!caja || p.veredicto === "volver-a-tomar") return p;
  /* La silueta sobre fondo liso va primero (ver arriba). Para no tomar la
   * prenda entera de una foto sobre mesa blanca, la silueta no puede pasar de
   * `SILUETA_CONTRA_LA_GUIA` veces la mayor caja que la red o el clásico
   * propusieron como logotipo. Y la red tiene que respaldarla: o una de sus
   * cajas coincide con la silueta (IoU ≥ `IOU_DE_LA_SILUETA`), o una caja
   * segura (score ≥ `SCORE_QUE_ENCIERRA`) encierra a la caja ganadora (la
   * palabra dentro del círculo). Sin red que la respalde, una figura sintética
   * sobre fondo liso o una red mentirosa no deciden el recorte. */
  if (!p.intacto && guias.length > 0) {
    const sil = siluetaSobreFondoLiso(foto, caja);
    const guia = Math.max(caja.ancho * caja.alto, ...guias.map((g) => g.caja.ancho * g.caja.alto));
    const respaldada =
      sil !== null &&
      guias.some(
        (g) =>
          (iouDe(sil, g.caja) >= IOU_DE_LA_SILUETA &&
            sil.ancho * sil.alto <= SILUETA_CONTRA_SU_CAJA * g.caja.ancho * g.caja.alto) ||
          (g.score >= SCORE_QUE_ENCIERRA &&
            g.caja.ancho * g.caja.alto >= ENCIERRO_CONTRA_LA_CAJA * caja.ancho * caja.alto &&
            dentroDe(caja, g.caja) >= CONTENCION_EN_LA_FORMA),
      );
    const vale = sil !== null && (p.aplicado || sil.tintaFuera >= TINTA_FUERA_PARA_RECORTAR);
    if (sil && vale && respaldada && sil.ancho * sil.alto <= SILUETA_CONTRA_LA_GUIA * guia) {
      const { tintaFuera: _f, ...cs } = sil;
      void _f;
      const r = recorteDe(foto, cs);
      const igual =
        Math.abs(sil.x - caja.x) +
        Math.abs(sil.y - caja.y) +
        Math.abs(sil.ancho - caja.ancho) +
        Math.abs(sil.alto - caja.alto);
      return {
        ...p,
        diagnostico: {
          ...conLaCaja(p, cs),
          giroGrados: 0,
          fuenteDelGiro: "ninguna",
          soporte: { tipo: "superficie", esquinas: null },
        },
        hecho: [
          {
            id: "silueta-sobre-fondo-liso",
            que:
              igual <= 4
                ? "El fondo es liso: el logotipo es su silueta; se recortó para dejar fuera lo que está suelto lejos de él."
                : `El fondo es liso: el logotipo es la silueta entera por su borde exterior, ${sil.ancho} × ${sil.alto} px, derecho; lo suelto lejos de él queda fuera.`,
          },
          { id: "recorte", que: "Se recortó la silueta con su margen." },
        ],
        problemas: p.problemas.filter((x) => x.id !== "otras-figuras"),
        aplicado: true,
        imagen: r.imagen,
        cajaEnSalida: r.cajaEnSalida,
      };
    }
  }
  /* La forma se busca primero alrededor de la caja ganadora y luego alrededor
   * de cada caja segura de la red: en las variaciones de 02 el clásico se
   * queda con la etiqueta negra o con el lema, y sólo la red ve el círculo.
   * La red no manda sola: la forma tiene que pasar todas sus pruebas
   * (cerrada, clara, llena, con contraste). */
  let forma: Caja | null = null;
  // Si ya hay un soporte rectangular (tarjeta enderezada), la forma es él.
  if (p.diagnostico.soporte.tipo !== "rectangulo")
    for (const c of [caja, ...cajasDeLaRed]) if ((forma = formaCerradaAlrededor(foto, c))) break;
  if (forma) {
    const r = recorteDe(foto, forma);
    return {
      ...p,
      diagnostico: {
        ...conLaCaja(p, forma),
        giroGrados: 0,
        fuenteDelGiro: "ninguna",
        soporte: { tipo: "superficie", esquinas: null },
      },
      hecho: [
        {
          id: "forma-cerrada",
          que: `La tinta está dentro de una forma clara y cerrada: el logotipo es la forma entera con lo que le cuelga, ${forma.ancho} × ${forma.alto} px, derecho.`,
        },
        { id: "recorte", que: "Se recortó la forma con su margen." },
      ],
      problemas: p.problemas.filter((x) => x.id !== "otras-figuras"),
      aplicado: true,
      imagen: r.imagen,
      cajaEnSalida: r.cajaEnSalida,
    };
  }
  // A la tinta: sólo si el recorte de salida es la foto sin girar ni deformar.
  if (p.hecho.some((h) => h.id === "giro" || h.id === "perspectiva")) return p;
  /* Lo que el pre-análisis dejó SIN TOCAR a propósito (arte digital plano, arte
   * con alfa) no se recorta a la tinta (v7): es «no se tocó», no una foto. Hasta
   * v3 esto salía nulo de casualidad —el aire del lado mayor llenaba la caja
   * original—; con el aire por eje (v4) el PNG «limpia» del banco salía
   * recortado 6 px y dejaba de estar intacto. */
  if (!p.aplicado) return p;
  const t = cajaALaTinta(foto, caja);
  if (!t) return p;
  const s = p.cajaEnSalida && p.aplicado ? p.cajaEnSalida.ancho / caja.ancho : 1;
  const base = p.aplicado ? p.imagen : foto;
  const enSalida: Caja =
    p.aplicado && p.cajaEnSalida
      ? {
          x: p.cajaEnSalida.x + (t.x - caja.x) * s,
          y: p.cajaEnSalida.y + (t.y - caja.y) * s,
          ancho: t.ancho * s,
          alto: t.alto * s,
        }
      : t;
  const r = recorteDe(base, enSalida);
  return {
    ...p,
    diagnostico: conLaCaja(p, t),
    hecho: [
      ...p.hecho,
      {
        id: "a-la-tinta",
        que: `La caja se ajustó a la tinta: ${Math.round(caja.alto - t.alto)} px de alto y ${Math.round(caja.ancho - t.ancho)} de ancho eran orilla o reflejo.`,
      },
    ],
    aplicado: true,
    imagen: r.imagen,
    cajaEnSalida: r.cajaEnSalida,
  };
}
