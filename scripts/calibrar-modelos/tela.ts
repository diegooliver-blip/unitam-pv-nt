/* ¿ES TELA? sobre la caja 3:4 de una foto de `public/prendas/` (2026-10-21).
 *
 * Fondo = lo que se parece al color de la esquina Y está conectado con la orilla
 * de la foto (relleno desde los bordes). Así la raya blanca de una camisa de
 * rayas o el brillo de una prenda blanca NO cuentan como fondo: están rodeados
 * de tela. La comparación píxel por píxel contra el fondo (sin el relleno)
 * marcaba fuera de la tela medio logotipo bien puesto en las camisas de rayas.
 *
 * Coordenadas en % de la caja 3:4 (la foto 2:3 con `object-cover`, centrada). */
import sharp from "sharp";

export type Tela = {
  /** ¿Es tela el punto (x, y) en % de la caja 3:4? */
  es: (xPct: number, yPct: number) => boolean;
  /** Caja de la silueta, en % de la caja 3:4: [x0, y0, x1, y1]. */
  caja: [number, number, number, number];
};

const GW = 300;
const GH = 400;

/* PRENDA CLARA SOBRE FONDO BLANCO (2026-10-31): con la tolerancia general (40) el
 * relleno desde la orilla se mete en la tela casi blanca y se come media prenda
 * (BLCSPMLB5502D-frente perdía el pecho derecho y la manga derecha entera) o deja
 * huecos en la orilla del puño o la manga. En estas fotos la tolerancia es 20, que
 * separa la tela del fondo; las demás se quedan en 40 para no mover sus medidas. */
const TOLERANCIA_POR_FOTO: Readonly<Record<string, number>> = {
  "BLCSPMLB5502D-frente": 20,
  "BLVSML0F4302D-frente": 20,
  "CACSMLPK1678C-frente": 20,
  "BLEJSLBS6602D-frente": 20,
  /* 2026-11-30: con 40 el relleno se comía el pecho derecho de la camisa blanca (el logotipo
   * 0803O2 bien puesto salía «21 % fuera de la prenda»). */
  "CAEJSLBS6602C-frente": 20,
  "CACSML0A2203C-espalda": 20,
  "CAEJSLBS6602C-espalda": 20,
  /* Laterales blanco sobre blanco (2026-11-18): con 40 la manga se funde con el fondo. */
  "CAEJSLBS6602C-lado-der": 8,
  "CAEJSLBS6602C-lado-izq": 8,
  "BLEJSLBS6602D-lado-der": 8,
  "BLEJSLBS6602D-lado-izq": 8,
  /* Polos blancas de las fotos del 2026-12-11 (medido el 2026-12-14): con 40 el relleno se come
   * media prenda (la espalda de PLCSCCHD1002C quedaba en 26 % de la caja; de 20 a 3 mide 54 %,
   * estable) y las medidas a ojo de su propia foto salían «fuera de la tela».
   * PLCSCRGB0502U-frente no entra: ninguna tolerancia separa esa playera del fondo (SILUETA_A_MANO). */
  "PLCSCCHD1002C-frente": 20,
  "PLCSCCHD1002C-espalda": 20,
  "PLCSCPPJ6202C-frente": 20,
  "PLCSDCHD1002D-lado-der": 20,
  "PLCSDCHD1002D-lado-izq": 20,
  "PLCSPCPD0902C-frente": 20,
  "PLCSPCPD0902C-espalda": 20,
  "PLCSPCPD0902C-lado-izq": 20,
  "PLCSPDPD0902D-frente": 12,
  "PLCSPDPD0902D-lado-izq": 20,
  "PLCSTPCJ6302C-frente": 20,
};

/* SILUETA MEDIDA A MANO (2026-12-14): foto donde NINGUNA tolerancia separa la prenda del fondo
 * (playera blanca de tienda sobre blanco: con 12 el relleno deja 39 % y con 11 ya es toda la
 * imagen). La tela son estos rectángulos [x0, y0, x1, y1] en % de la caja 3:4, medidos sobre
 * rejilla al 5 % y por dentro del contorno que se ve a ojo: torso, manga derecha de quien la
 * usa (izquierda de la foto) y manga izquierda. */
const SILUETA_A_MANO: Readonly<Record<string, readonly (readonly number[])[]>> = {
  "PLCSCRGB0502U-frente": [
    [21, 25, 81, 81],
    [5, 32, 21, 43],
    [81, 31, 95, 43],
  ],
};

export async function telaDe(foto: string, tolerancia?: number): Promise<Tela> {
  const aMano = tolerancia == null ? SILUETA_A_MANO[foto] : undefined;
  if (aMano)
    return {
      /* Sin coordenadas (NaN) responde «tela», igual que la máscara de píxeles. */
      es: (x, y) =>
        Number.isNaN(x) ||
        Number.isNaN(y) ||
        aMano.some(([x0, y0, x1, y1]) => x >= x0! && x <= x1! && y >= y0! && y <= y1!),
      caja: [
        Math.min(...aMano.map((r) => r[0]!)),
        Math.min(...aMano.map((r) => r[1]!)),
        Math.max(...aMano.map((r) => r[2]!)),
        Math.max(...aMano.map((r) => r[3]!)),
      ],
    };
  const img = sharp(`public/prendas/${foto}.webp`);
  const { width: W = 0, height: H = 0 } = await img.metadata();
  const alto = Math.round((W * 4) / 3);
  const { data } = await img
    .extract({
      left: 0,
      top: Math.max(0, Math.round((H - alto) / 2)),
      width: W,
      height: Math.min(H, alto),
    })
    .resize(GW, GH, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const f = [data[0]!, data[1]!, data[2]!];
  const tol = tolerancia ?? TOLERANCIA_POR_FOTO[foto] ?? 40;
  const parecido = (i: number) =>
    Math.abs(data[i * 3]! - f[0]!) +
      Math.abs(data[i * 3 + 1]! - f[1]!) +
      Math.abs(data[i * 3 + 2]! - f[2]!) <=
    tol;
  const fondo = new Uint8Array(GW * GH);
  const cola: number[] = [];
  const sembrar = (x: number, y: number) => {
    const i = y * GW + x;
    if (!fondo[i] && parecido(i)) {
      fondo[i] = 1;
      cola.push(i);
    }
  };
  for (let x = 0; x < GW; x++) {
    sembrar(x, 0);
    sembrar(x, GH - 1);
  }
  for (let y = 0; y < GH; y++) {
    sembrar(0, y);
    sembrar(GW - 1, y);
  }
  while (cola.length) {
    const i = cola.pop()!;
    const x = i % GW;
    const y = (i - x) / GW;
    if (x > 0) sembrar(x - 1, y);
    if (x < GW - 1) sembrar(x + 1, y);
    if (y > 0) sembrar(x, y - 1);
    if (y < GH - 1) sembrar(x, y + 1);
  }
  let x0 = GW;
  let y0 = GH;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < GH; y++)
    for (let x = 0; x < GW; x++)
      if (!fondo[y * GW + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return {
    es: (xPct, yPct) => {
      const x = Math.floor((xPct / 100) * GW);
      const y = Math.floor((yPct / 100) * GH);
      if (x < 0 || y < 0 || x >= GW || y >= GH) return false;
      return !fondo[y * GW + x];
    },
    caja: [(x0 / GW) * 100, (y0 / GH) * 100, (x1 / GW) * 100, (y1 / GH) * 100],
  };
}

/** Cuántos de los 9 puntos de la caja del logotipo (centro, esquinas, medios;
 *  alto = ¾ del ancho) caen fuera de la tela. */
export function puntosFuera(t: Tela, x: number, y: number, ancho: number): number {
  const a = Math.max(2, ancho * 0.8) / 2;
  const b = a * 0.75;
  return [
    [0, 0],
    [-a, -b],
    [a, -b],
    [-a, b],
    [a, b],
    [0, -b],
    [0, b],
    [-a, 0],
    [a, 0],
  ].filter(([dx, dy]) => !t.es(x + dx!, y + dy!)).length;
}
