/* El rescate por el anillo · cuando el fondo es una textura que el clásico no ve.
 *
 * EL CASO. Un logotipo pintado en un muro de ladrillo, estampado en mezclilla
 * gruesa o sobre cualquier superficie con patrón: el localizador clásico
 * busca «una superficie grande que encierre algo», y en un ladrillo la junta
 * parte la superficie en cientos de piezas que se agrupan con el logotipo. Da
 * «no se encontró el logotipo» aun con la caja correcta como pista (medido en
 * `natural-ladrillo`, banco de fotos malas). La red sí lo ve.
 *
 * CÓMO. La caja de la red no se recorta tal cual (eso lo prohíbe
 * `localizar-logotipo.ts`). Se APRENDE el fondo del anillo que la rodea: los
 * colores de la textura, por k-medias. Es tinta lo que dentro de la caja no se
 * parece a ninguno de esos colores. El recorte sale de la TINTA, no de la caja.
 *
 * CUÁNDO NO. Se niega —y quien llama sigue con «volver a tomar»— si:
 *   · el anillo es muy chico para aprender el fondo;
 *   · alguna pieza grande de tinta toca la orilla de la ventana (el logotipo
 *     no está encerrado, o la «tinta» es la textura);
 *   · la tinta no llena la caja de la red o no coincide con ella;
 *   · el logotipo mide menos de `LADO_MINIMO_DEL_LOGO_PX`.
 *
 * NO ENDEREZA: sin soporte no hay referencia de perspectiva. Sale siempre «con
 * reservas», con `ubicado-por-la-red` y `sin-referencia`. MÓDULO PURO. */

import {
  LADO_MINIMO_DEL_LOGO_PX,
  MARGEN_DEL_RECORTE,
  problema,
  type Caja,
  type ImagenRgba,
  type PreAnalisis,
} from "@/lib/vector/pre-analisis";

/** Aire alrededor de la caja de la red, en fracción de su lado mayor. */
export const AIRE_DEL_ANILLO = 0.3;
/** Holgura de la caja antes de empezar el anillo: la red corta la tinta fina. */
export const HOLGURA_DE_LA_CAJA = 0.06;
/** Colores de la textura que se aprenden. Ladrillo: pieza, junta y sombra. */
export const COLORES_DEL_FONDO = 5;
/** Un color del anillo es textura si cubre al menos esta parte del anillo. */
export const PARTE_MINIMA_DE_TEXTURA = 0.08;
/** Distancia RGB mínima para que un color sea tinta y no textura. */
export const DISTANCIA_MINIMA_DE_TINTA = 48;
/** Una pieza de tinta «grande» (decide caja y rechazos), en fracción de la
 *  ventana. Las menores se conservan si caen dentro de la caja de la tinta. */
export const PIEZA_GRANDE = 0.0005;
/** La tinta tiene que cubrir al menos esto de la caja de la red. */
export const TINTA_MINIMA_EN_LA_CAJA = 0.04;
export const CONFIANZA_DEL_RESCATE = 0.6;

type V3 = [number, number, number];

function kMedias(muestras: V3[], k: number): V3[] {
  if (muestras.length === 0) return [];
  const lum = (c: V3) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const orden = [...muestras].sort((a, b) => lum(a) - lum(b));
  let centros: V3[] = [];
  for (let i = 0; i < k; i += 1) {
    const c = orden[Math.min(orden.length - 1, Math.floor(((i + 0.5) / k) * orden.length))]!;
    centros.push([c[0], c[1], c[2]]);
  }
  for (let it = 0; it < 10; it += 1) {
    const suma: [number, number, number, number][] = centros.map(() => [0, 0, 0, 0]);
    for (const m of muestras) {
      let mejor = 0;
      let dm = Infinity;
      centros.forEach((c, i) => {
        const d = (m[0] - c[0]) ** 2 + (m[1] - c[1]) ** 2 + (m[2] - c[2]) ** 2;
        if (d < dm) {
          dm = d;
          mejor = i;
        }
      });
      const s = suma[mejor]!;
      s[0] += m[0];
      s[1] += m[1];
      s[2] += m[2];
      s[3] += 1;
    }
    centros = centros.map((c, i) => {
      const s = suma[i]!;
      return s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : c;
    });
  }
  return centros;
}

const distancia = (centros: V3[], r: number, g: number, b: number) => {
  let dm = Infinity;
  for (const c of centros) {
    const d = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
    if (d < dm) dm = d;
  }
  return Math.sqrt(dm);
};

/** `null` si no se puede rescatar con honestidad. `base` es el pre-análisis que
 *  no encontró el logotipo: se hereda su diagnóstico de la foto (luz, ruido)
 *  y se le corrige lo que el rescate sí sabe. */
export type OpcionesDelRescate = {
  /** Sin red: la «caja» es la foto sin su orilla. Lo que toca la orilla de la
   *  FOTO es escena (la mesa, un lápiz), no logotipo: no cuenta. */
  soloLoEncerrado?: boolean;
  /** Tinta mínima, en fracción de la caja (por omisión
   *  `TINTA_MINIMA_EN_LA_CAJA`). */
  tintaMinima?: number;
};

export function rescatarPorElAnillo(
  foto: ImagenRgba,
  caja: Caja,
  base: PreAnalisis,
  opciones: OpcionesDelRescate = {},
): PreAnalisis | null {
  /* LA RED CORTA ORILLAS. Si una pieza de tinta llega a la orilla de la
   * ventana, lo más probable es que el logotipo siga afuera: se agranda la
   * zona y se vuelve a intentar, dos veces a lo más. */
  let zona = caja;
  for (let intento = 0; intento < 3; intento += 1) {
    const r = unIntento(foto, zona, caja, base, opciones);
    if (r !== "crecer") return r;
    const g = 0.2 * Math.max(zona.ancho, zona.alto);
    zona = { x: zona.x - g, y: zona.y - g, ancho: zona.ancho + 2 * g, alto: zona.alto + 2 * g };
  }
  return null;
}

function unIntento(
  foto: ImagenRgba,
  caja: Caja,
  cajaDeLaRed: Caja,
  base: PreAnalisis,
  opciones: OpcionesDelRescate = {},
): PreAnalisis | null | "crecer" {
  const { width: FW, height: FH, data } = foto;
  const lado = Math.max(caja.ancho, caja.alto);
  const aire = AIRE_DEL_ANILLO * lado;
  const vx = Math.max(0, Math.floor(caja.x - aire));
  const vy = Math.max(0, Math.floor(caja.y - aire));
  const vw = Math.min(FW, Math.ceil(caja.x + caja.ancho + aire)) - vx;
  const vh = Math.min(FH, Math.ceil(caja.y + caja.alto + aire)) - vy;
  if (vw < 48 || vh < 48) return null;
  const h = HOLGURA_DE_LA_CAJA * lado;
  const ix0 = caja.x - h;
  const iy0 = caja.y - h;
  const ix1 = caja.x + caja.ancho + h;
  const iy1 = caja.y + caja.alto + h;

  // 1. El fondo, aprendido del anillo.
  const paso = Math.max(1, Math.round(Math.max(vw, vh) / 400));
  const anillo: V3[] = [];
  for (let y = vy; y < vy + vh; y += paso)
    for (let x = vx; x < vx + vw; x += paso) {
      if (x >= ix0 && x <= ix1 && y >= iy0 && y <= iy1) continue;
      const o = (y * FW + x) * 4;
      anillo.push([data[o]!, data[o + 1]!, data[o + 2]!]);
    }
  if (anillo.length < 1500) return null;
  /* Sólo cuenta como textura lo que es MUCHO del anillo. Un pedazo del
   * logotipo que la caja de la red dejó afuera (la barra bajo el escudo) cae
   * en el anillo, pero es una minoría de color propio: no es fondo. */
  const todos = kMedias(anillo, COLORES_DEL_FONDO);
  const cuenta = todos.map(() => 0);
  const asignado = new Uint8Array(anillo.length);
  for (let k = 0; k < anillo.length; k += 1) {
    const m = anillo[k]!;
    let mejor = 0;
    let dm = Infinity;
    todos.forEach((c, i) => {
      const d = (m[0] - c[0]) ** 2 + (m[1] - c[1]) ** 2 + (m[2] - c[2]) ** 2;
      if (d < dm) {
        dm = d;
        mejor = i;
      }
    });
    cuenta[mejor]! += 1;
    asignado[k] = mejor;
  }
  const centros = todos.filter((_, i) => cuenta[i]! >= PARTE_MINIMA_DE_TEXTURA * anillo.length);
  if (centros.length === 0) return null;
  /* El umbral sale de lo que SÍ es textura: las muestras del anillo que caen
   * en un color de textura, su percentil 99 de distancia, con margen. Las
   * muestras de la minoría (el pedazo de logotipo que quedó afuera) no
   * cuentan, o el umbral crecería hasta tragarse la tinta. */
  const esTextura = todos.map((_, i) => cuenta[i]! >= PARTE_MINIMA_DE_TEXTURA * anillo.length);
  const dAnillo: number[] = [];
  anillo.forEach((m, k) => {
    if (esTextura[asignado[k]!]) dAnillo.push(distancia(centros, m[0], m[1], m[2]));
  });
  dAnillo.sort((a, b) => a - b);
  const umbral = Math.max(
    DISTANCIA_MINIMA_DE_TINTA,
    1.5 * dAnillo[Math.floor(0.99 * (dAnillo.length - 1))]! + 12,
  );

  // 2. La tinta en la ventana, a resolución nativa.
  const N = vw * vh;
  const tinta = new Uint8Array(N);
  for (let y = 0; y < vh; y += 1)
    for (let x = 0; x < vw; x += 1) {
      const o = ((y + vy) * FW + (x + vx)) * 4;
      if (distancia(centros, data[o]!, data[o + 1]!, data[o + 2]!) > umbral) tinta[y * vw + x] = 1;
    }

  // 3. Piezas conexas.
  const pieza = new Int32Array(N).fill(-1);
  const info: { area: number; x0: number; y0: number; x1: number; y1: number; borde: boolean }[] =
    [];
  const pila: number[] = [];
  for (let s = 0; s < N; s += 1) {
    if (!tinta[s] || pieza[s] !== -1) continue;
    const id = info.length;
    const f = { area: 0, x0: vw, y0: vh, x1: -1, y1: -1, borde: false };
    pieza[s] = id;
    pila.push(s);
    while (pila.length) {
      const p = pila.pop()!;
      const x = p % vw;
      const y = (p - x) / vw;
      f.area += 1;
      if (x < f.x0) f.x0 = x;
      if (x > f.x1) f.x1 = x;
      if (y < f.y0) f.y0 = y;
      if (y > f.y1) f.y1 = y;
      if (x === 0 || y === 0 || x === vw - 1 || y === vh - 1) f.borde = true;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= vw || yy >= vh) continue;
          const q = yy * vw + xx;
          if (tinta[q] && pieza[q] === -1) {
            pieza[q] = id;
            pila.push(q);
          }
        }
    }
    info.push(f);
  }
  const grande = PIEZA_GRANDE * N;
  const grandes = info.filter((f) => f.area >= grande && !(opciones.soloLoEncerrado && f.borde));
  if (grandes.length === 0) return null;
  // Toca la orilla de la ventana, y la orilla no es la de la foto: no está encerrado.
  const tocaOrillaInterior = (f: (typeof info)[number]) =>
    f.borde &&
    ((f.x0 === 0 && vx > 0) ||
      (f.y0 === 0 && vy > 0) ||
      (f.x1 === vw - 1 && vx + vw < FW) ||
      (f.y1 === vh - 1 && vy + vh < FH));
  /* Una pieza grande que toca la orilla de la ventana: o el logotipo sigue
   * afuera (se agranda y se reintenta) o la «tinta» es la textura (al tercer
   * intento, se niega). */
  if (grandes.some(tocaOrillaInterior)) return "crecer";

  let x0 = vw;
  let y0 = vh;
  let x1 = -1;
  let y1 = -1;
  let area = 0;
  for (const f of grandes) {
    x0 = Math.min(x0, f.x0);
    y0 = Math.min(y0, f.y0);
    x1 = Math.max(x1, f.x1);
    y1 = Math.max(y1, f.y1);
    area += f.area;
  }
  const cajaTinta: Caja = { x: x0 + vx, y: y0 + vy, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 };
  if (
    area <
    (opciones.tintaMinima ?? TINTA_MINIMA_EN_LA_CAJA) * cajaDeLaRed.ancho * cajaDeLaRed.alto
  )
    return null;

  /* La tinta puede salirse de la caja de la red —la red corta orillas—, pero
   * no de la ventana (eso ya se rechazó arriba), y quien llama exige que las
   * dos cajas coincidan. */
  const ladoTinta = Math.max(cajaTinta.ancho, cajaTinta.alto);
  if (ladoTinta < LADO_MINIMO_DEL_LOGO_PX) {
    return {
      ...base,
      veredicto: "volver-a-tomar",
      problemas: [problema("logo-muy-chico")],
      diagnostico: {
        ...base.diagnostico,
        logo: {
          caja: cajaTinta,
          ladoMayorPx: ladoTinta,
          parteDeLaFoto: (cajaTinta.ancho * cajaTinta.alto) / (FW * FH),
        },
      },
    };
  }

  // 4. El recorte: la tinta con margen, fondo transparente.
  const m = Math.round(MARGEN_DEL_RECORTE * ladoTinta);
  const rx = Math.max(0, cajaTinta.x - m);
  const ry = Math.max(0, cajaTinta.y - m);
  const rw = Math.min(FW, cajaTinta.x + cajaTinta.ancho + m) - rx;
  const rh = Math.min(FH, cajaTinta.y + cajaTinta.alto + m) - ry;
  const out = new Uint8ClampedArray(rw * rh * 4);
  for (let y = 0; y < rh; y += 1)
    for (let x = 0; x < rw; x += 1) {
      const X = x + rx;
      const Y = y + ry;
      const o = (Y * FW + X) * 4;
      const d = (y * rw + x) * 4;
      out[d] = data[o]!;
      out[d + 1] = data[o + 1]!;
      out[d + 2] = data[o + 2]!;
      const wx = X - vx;
      const wy = Y - vy;
      const dentroVentana = wx >= 0 && wy >= 0 && wx < vw && wy < vh;
      const p = wy * vw + wx;
      const esTinta =
        dentroVentana &&
        tinta[p] === 1 &&
        X >= cajaTinta.x &&
        Y >= cajaTinta.y &&
        X < cajaTinta.x + cajaTinta.ancho &&
        Y < cajaTinta.y + cajaTinta.alto &&
        info[pieza[p]!]!.area > 2;
      out[d + 3] = esTinta ? 255 : 0;
    }

  return {
    diagnostico: {
      ...base.diagnostico,
      logo: {
        caja: cajaTinta,
        ladoMayorPx: ladoTinta,
        parteDeLaFoto: (cajaTinta.ancho * cajaTinta.alto) / (FW * FH),
      },
      soporte: { tipo: "superficie", esquinas: null },
    },
    veredicto: "con-reservas",
    confianza: CONFIANZA_DEL_RESCATE,
    hecho: [
      {
        id: "zona-de-la-red",
        que: `El detector ubicó el logotipo; el fondo se aprendió del anillo alrededor (${centros.length} colores de la textura) y se recortó la tinta, ${cajaTinta.ancho} × ${cajaTinta.alto} px.`,
      },
      {
        id: "fondo-del-anillo",
        que: "Se quitó el fondo con los colores de la textura que lo rodea.",
      },
    ],
    problemas: [problema("ubicado-por-la-red"), problema("sin-referencia")],
    aplicado: true,
    imagen: { data: out, width: rw, height: rh },
    cajaEnSalida: {
      x: cajaTinta.x - rx,
      y: cajaTinta.y - ry,
      ancho: cajaTinta.ancho,
      alto: cajaTinta.alto,
    },
    resumen:
      "Logotipo sobre una textura: lo ubicó la red y se recortó la tinta contra el fondo aprendido alrededor.",
  };
}
