/* v17 · EL EMPAQUE PEGADO AL MARCO — eval sintética.
 *
 * Juzga `sinEmpaqueEnElMarco` (v17c, cableada; reemplazó a la rechazada
 * `sinEmpaquePegadoAlMarco`, que se escribió mirando sólo la foto
 * 02 (Svetia en bolsa), que es de VALIDACIÓN). Aquí se calibra y se juzga con
 * escenas generadas: un logotipo (texto + figura) sobre una placa blanca (la
 * placa ES logotipo, como el disco de Svetia), encima de un empaque de color
 * con brillos blancos finos que cruzan el recorte, una etiqueta oscura con
 * texto en una orilla y puentes finos (tallo, brillo) que la unen a la placa.
 *
 * Se mide con la ruta real (`separarDelFondoRobusto` → `sinHalo` →
 * `sinRayaDeLaOrilla` → `sinEmpaqueEnElMarco`) contra la verdad:
 *   · IoU de la tinta final con la máscara verdadera (placa + logotipo);
 *   · % de la tinta que cae fuera de la caja verdadera.
 * Y CONTROLES donde el logotipo toca la orilla con razón (arte a sangre,
 * logotipo cortado por la foto, texto que llega a la orilla, placa sin
 * empaque): la regla NO debe cambiarlos.
 *
 * `SOBRE_EMPAQUE_BARRIDO=1` barre las constantes (sólo con estas escenas);
 * `SOBRE_EMPAQUE_PNG=<carpeta>` vuelca foto | tinta antes | tinta después. */
import { separarDelFondoRobusto, sinEmpaqueEnElMarco } from "@/lib/vector/contraformas";
import { sinRayaDeLaOrilla } from "@/lib/vector/sin-reflejo";
import { sinHalo } from "@/lib/vector/compilar";

type Rgb = [number, number, number];
type Escena = {
  nombre: string;
  control: boolean;
  /** calidad JPEG con la que se recomprime la escena (foto real) */
  jpeg?: number;
  img: { data: Uint8ClampedArray; width: number; height: number };
  verdad: Uint8Array;
};

/** Generador determinista (mulberry32). */
function azar(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lienzo(W: number, H: number, fondo: Rgb, ruido: number, semilla: number) {
  const r = azar(semilla);
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      /* arruga suave: banda diagonal algo más oscura */
      const arruga = 10 * Math.sin((x + 0.6 * y) / 37);
      const n = (r() - 0.5) * 2 * ruido;
      const o = (y * W + x) * 4;
      data[o] = fondo[0] + arruga + n;
      data[o + 1] = fondo[1] + arruga + n;
      data[o + 2] = fondo[2] + arruga + n;
      data[o + 3] = 255;
    }
  const verdad = new Uint8Array(W * H);
  const pinta = (x: number, y: number, c: Rgb, esLogo: boolean | null) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4;
    data[o] = c[0];
    data[o + 1] = c[1];
    data[o + 2] = c[2];
    if (esLogo === true) verdad[y * W + x] = 1;
    if (esLogo === false) verdad[y * W + x] = 0;
  };
  const rect = (x0: number, y0: number, w: number, h: number, c: Rgb, esLogo: boolean | null) => {
    for (let y = Math.floor(y0); y < y0 + h; y += 1)
      for (let x = Math.floor(x0); x < x0 + w; x += 1) pinta(x, y, c, esLogo);
  };
  const disco = (cx: number, cy: number, R: number, c: Rgb, esLogo: boolean | null, rIn = 0) => {
    for (let y = Math.floor(cy - R); y <= cy + R; y += 1)
      for (let x = Math.floor(cx - R); x <= cx + R; x += 1) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= R && d >= rIn) pinta(x, y, c, esLogo);
      }
  };
  const elipse = (
    cx: number,
    cy: number,
    a: number,
    b: number,
    ang: number,
    c: Rgb,
    esLogo: boolean | null,
  ) => {
    const co = Math.cos(ang);
    const si = Math.sin(ang);
    const M = Math.max(a, b);
    for (let y = Math.floor(cy - M); y <= cy + M; y += 1)
      for (let x = Math.floor(cx - M); x <= cx + M; x += 1) {
        const u = (x - cx) * co + (y - cy) * si;
        const v = -(x - cx) * si + (y - cy) * co;
        if ((u * u) / (a * a) + (v * v) / (b * b) <= 1) pinta(x, y, c, esLogo);
      }
  };
  /** Trazo de grosor `g` de (x0,y0) a (x1,y1). */
  const linea = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    g: number,
    c: Rgb,
    esLogo: boolean | null,
  ) => {
    const L = Math.hypot(x1 - x0, y1 - y0);
    for (let t = 0; t <= L; t += 0.5) {
      const x = x0 + ((x1 - x0) * t) / L;
      const y = y0 + ((y1 - y0) * t) / L;
      for (let dy = -g / 2; dy < g / 2; dy += 1)
        for (let dx = -g / 2; dx < g / 2; dx += 1) pinta(x + dx, y + dy, c, esLogo);
    }
  };
  /** Texto como barras de letras (alto h, n letras, ancho de letra w). */
  const texto = (
    x0: number,
    y0: number,
    n: number,
    w: number,
    h: number,
    c: Rgb,
    esLogo: boolean | null,
  ) => {
    for (let i = 0; i < n; i += 1) {
      const x = x0 + i * w * 1.35;
      rect(x, y0, w * 0.28, h, c, esLogo);
      rect(x + w * 0.72, y0, w * 0.28, h, c, esLogo);
      rect(x, y0 + h * 0.42, w, h * 0.18, c, esLogo);
      if (i % 2 === 0) rect(x, y0, w, h * 0.18, c, esLogo);
    }
  };
  return { img: { data, width: W, height: H }, verdad, pinta, rect, disco, elipse, linea, texto };
}

const BLANCO: Rgb = [246, 246, 244];
const BRILLO: Rgb = [252, 252, 252];
const OSCURO: Rgb = [28, 30, 32];

type Empaque = {
  nombre: string;
  fondo: Rgb;
  tinta: Rgb;
  hoja: Rgb;
  /** grosor de los brillos y del tallo (px) */
  brillo: number;
  tallo: number;
  /** centro de la placa como fracción */
  cx: number;
  cy: number;
  R: number;
  etiqueta: "abajo" | "derecha" | "arriba-izq";
  brillos: number;
  semilla: number;
};

function empaque(e: Empaque): Escena {
  const W = 620;
  const H = 760;
  const L = lienzo(W, H, e.fondo, 6, e.semilla);
  const r = azar(e.semilla * 7 + 1);
  const cx = e.cx * W;
  const cy = e.cy * H;
  const R = e.R * Math.min(W, H);
  /* brillos del plástico: blancos finos de orilla a orilla (no son logo) */
  for (let k = 0; k < e.brillos; k += 1) {
    const yA = r() * H;
    const yB = r() * H;
    const desde = k % 2 === 0;
    if (desde) L.linea(0, yA, W - 1, yB, e.brillo, BRILLO, false);
    else L.linea(r() * W, 0, r() * W, H - 1, e.brillo, BRILLO, false);
  }
  /* un brillo que nace en la orilla y muere en la placa (puente) */
  L.linea(W - 1, cy - R * 0.3, cx + R * 0.8, cy - R * 0.1, e.brillo, BRILLO, false);
  /* etiqueta oscura con texto blanco, pegada a una orilla */
  let ex = 0;
  let ey = 0;
  const ew = W * 0.42;
  const eh = H * 0.1;
  if (e.etiqueta === "abajo") {
    ex = W * 0.08;
    ey = H - eh;
  } else if (e.etiqueta === "derecha") {
    ex = W - ew;
    ey = H * 0.7;
  } else {
    ex = 0;
    ey = 0;
  }
  L.rect(ex, ey, ew, eh, OSCURO, false);
  L.texto(ex + 14, ey + eh * 0.3, 6, ew / 9, eh * 0.4, BRILLO, false);
  /* tallo de la hoja hasta la etiqueta (puente fino de color de la hoja) */
  L.linea(cx, cy + R * 0.95, ex + ew / 2, ey + eh / 2, e.tallo, e.hoja, false);
  /* placa (logo) y logotipo encima */
  L.disco(cx, cy, R, BLANCO, true);
  L.texto(cx - R * 0.7, cy - R * 0.12, 5, R * 0.21, R * 0.3, e.tinta, true);
  L.elipse(cx + R * 0.55, cy - R * 0.85, R * 0.32, R * 0.14, -0.7, e.hoja, true);
  L.disco(cx - R * 0.35, cy + R * 0.5, R * 0.16, e.hoja, true);
  return { nombre: e.nombre, control: false, img: L.img, verdad: L.verdad };
}

function escenas(): Escena[] {
  const base: Empaque = {
    nombre: "",
    fondo: [78, 107, 44],
    tinta: [40, 60, 150],
    hoja: [86, 189, 54],
    brillo: 4,
    tallo: 4,
    cx: 0.5,
    cy: 0.45,
    R: 0.32,
    etiqueta: "abajo",
    brillos: 3,
    semilla: 1,
  };
  const S: Escena[] = [
    empaque({ ...base, nombre: "E1 verde, brillo 4, etiqueta abajo" }),
    empaque({
      ...base,
      nombre: "E2 rojo, brillo 3, etiqueta derecha",
      fondo: [170, 30, 40],
      tinta: [20, 20, 20],
      hoja: [240, 190, 20],
      brillo: 3,
      tallo: 3,
      etiqueta: "derecha",
      semilla: 2,
    }),
    empaque({
      ...base,
      nombre: "E3 azul, brillo 6, etiqueta esquina",
      fondo: [30, 70, 160],
      tinta: [200, 30, 40],
      hoja: [250, 160, 20],
      brillo: 6,
      tallo: 6,
      etiqueta: "arriba-izq",
      cy: 0.55,
      semilla: 3,
    }),
    empaque({
      ...base,
      nombre: "E4 naranja, placa a la izq",
      fondo: [230, 120, 30],
      tinta: [30, 40, 120],
      hoja: [40, 130, 60],
      cx: 0.4,
      cy: 0.42,
      R: 0.28,
      semilla: 4,
    }),
    empaque({
      ...base,
      nombre: "E5 morado, brillos 5, tallo 8",
      fondo: [90, 40, 120],
      tinta: [20, 20, 20],
      hoja: [230, 60, 140],
      brillos: 5,
      tallo: 8,
      brillo: 5,
      semilla: 5,
    }),
    empaque({
      ...base,
      nombre: "E6 verde oscuro, placa grande",
      fondo: [30, 80, 50],
      tinta: [180, 20, 30],
      hoja: [120, 200, 80],
      R: 0.38,
      cy: 0.47,
      semilla: 6,
    }),
    empaque({
      ...base,
      nombre: "E7 café, brillo 2, etiqueta derecha",
      fondo: [110, 70, 40],
      tinta: [20, 60, 30],
      hoja: [220, 50, 30],
      brillo: 2,
      tallo: 2,
      etiqueta: "derecha",
      semilla: 7,
    }),
    empaque({
      ...base,
      nombre: "E8 turquesa, placa chica",
      fondo: [20, 140, 150],
      tinta: [10, 30, 90],
      hoja: [250, 220, 40],
      R: 0.24,
      cy: 0.4,
      brillos: 4,
      semilla: 8,
    }),
  ];

  /* ── CONTROLES: el logotipo toca la orilla con razón ─────────────────── */
  {
    /* K1 arte a sangre: banda de color de lado a lado con texto blanco, y un
     * emblema arriba que NO toca la orilla. */
    const W = 600;
    const H = 400;
    const L = lienzo(W, H, [250, 250, 250], 2, 11);
    L.rect(0, 220, W, 120, [200, 30, 40], true);
    L.texto(60, 250, 8, 50, 60, BLANCO, true);
    L.disco(300, 110, 80, [30, 40, 120], true);
    S.push({
      nombre: "K1 arte a sangre (banda de orilla a orilla)",
      control: true,
      img: L.img,
      verdad: L.verdad,
    });
  }
  {
    /* K2 cortado por la foto (como SUPER COOL!): aro negro grueso con
     * relleno amarillo que sale por la esquina de abajo a la derecha. */
    const W = 600;
    const H = 500;
    const L = lienzo(W, H, [248, 248, 248], 2, 12);
    L.disco(420, 330, 230, [20, 20, 20], true);
    L.disco(420, 330, 190, [250, 220, 30], true);
    L.texto(260, 300, 5, 50, 70, [200, 30, 40], true);
    S.push({
      nombre: "K2 logotipo cortado por la foto",
      control: true,
      img: L.img,
      verdad: L.verdad,
    });
  }
  {
    /* K3 texto que llega a la orilla: renglón de lado a lado bajo una figura
     * que no toca. Las letras de las puntas tocan el marco y están lejos de
     * la figura. */
    const W = 620;
    const H = 420;
    const L = lienzo(W, H, [250, 250, 250], 2, 13);
    L.disco(310, 130, 100, [30, 90, 40], true);
    L.texto(0, 280, 10, 47.2, 90, [20, 20, 20], true);
    S.push({
      nombre: "K3 texto que llega a la orilla",
      control: true,
      img: L.img,
      verdad: L.verdad,
    });
  }
  {
    /* K4 placa sobre empaque sin brillos ni etiqueta: no toca el marco. */
    const W = 620;
    const H = 760;
    const L = lienzo(W, H, [78, 107, 44], 6, 14);
    L.disco(310, 340, 200, BLANCO, true);
    L.texto(170, 310, 5, 50, 70, [40, 60, 150], true);
    S.push({
      nombre: "K4 placa sobre empaque limpio",
      control: true,
      img: L.img,
      verdad: L.verdad,
    });
  }
  {
    /* K5 insignia a sangre: marco rectangular del logotipo pegado a las
     * cuatro orillas, con escudo y texto adentro. */
    const W = 500;
    const H = 500;
    const L = lienzo(W, H, [250, 250, 250], 2, 15);
    L.rect(0, 0, W, 30, [20, 50, 130], true);
    L.rect(0, H - 30, W, 30, [20, 50, 130], true);
    L.rect(0, 0, 30, H, [20, 50, 130], true);
    L.rect(W - 30, 0, 30, H, [20, 50, 130], true);
    L.disco(250, 200, 110, [200, 30, 40], true);
    L.texto(110, 360, 5, 50, 60, [20, 20, 20], true);
    S.push({
      nombre: "K5 insignia con marco a sangre",
      control: true,
      img: L.img,
      verdad: L.verdad,
    });
  }
  {
    /* K6 como K3 pero con letras más altas (toca ≈ 11.6 % del marco): mide
     * si el umbral de marco tocado separa por mecanismo o sólo por tamaño. */
    const W = 620;
    const H = 420;
    const L = lienzo(W, H, [250, 250, 250], 2, 16);
    L.disco(310, 110, 85, [30, 90, 40], true);
    L.texto(0, 240, 10, 47.2, 128, [20, 20, 20], true);
    S.push({
      nombre: "K6 texto alto que llega a la orilla",
      control: true,
      img: L.img,
      verdad: L.verdad,
    });
  }
  /* ── v17c · CONTROLES con lo que tienen las fotos 03 y 07 ──────────────
   * (medido en la bitácora 2026-10-05 v17c: en las dos la mayor región NO
   * toca el marco; lo que quitaba la regla era el paso 2, «lo fino que toca
   * el marco es brillo»: una punta de estrella que el marco corta en su
   * tramo fino y una mota de pelusa en la orilla.) Geometría propia, no
   * medida en las fotos. */
  const poligono = (L: ReturnType<typeof lienzo>, W: number, H: number, P: number[][], c: Rgb) => {
    for (let y = 0; y < H; y += 1) {
      const xs: number[] = [];
      for (let i = 0; i < P.length; i += 1) {
        const [x0, y0] = P[i]!;
        const [x1, y1] = P[(i + 1) % P.length]!;
        if ((y0! <= y && y1! > y) || (y1! <= y && y0! > y))
          xs.push(x0! + ((y - y0!) * (x1! - x0!)) / (y1! - y0!));
      }
      xs.sort((a, b) => a - b);
      for (let j = 0; j + 1 < xs.length; j += 2)
        for (let x = Math.ceil(xs[j]!); x <= xs[j + 1]!; x += 1) L.pinta(x, y, c, true);
    }
  };
  const estrella = (
    cx: number,
    cy: number,
    n: number,
    ri: number,
    ro: (i: number) => number,
    f: number,
    giro: number,
  ) => {
    const P: number[][] = [];
    for (let i = 0; i < 2 * n; i += 1) {
      const a = giro + (Math.PI * i) / n;
      const r = (i % 2 === 0 ? ro(i / 2) : ri) * f;
      P.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return P;
  };
  for (const [nombre, W, H, n, sale, semilla, q] of [
    ["K7 estallido con una punta cortada por la orilla", 640, 480, 14, 12, 21, 0],
    ["K8 estallido JPEG q50, dos puntas a la orilla", 700, 520, 12, 6, 22, 50],
  ] as const) {
    /* Arte de colores planos que llena el recorte: estallido negro con
     * relleno azul y rojo y texto amarillo; la punta de la izquierda (y en
     * K8 la de arriba) la corta el marco donde ya es fina. */
    const L = lienzo(W, H, [252, 252, 252], 2, semilla);
    const cx = W * 0.52;
    const cy = H * 0.5;
    const ri = Math.min(W, H) * 0.27;
    const r = azar(semilla);
    const largos = Array.from({ length: n }, () => ri * (1.45 + 0.35 * r()));
    /* la punta 0 apunta a la izquierda (giro π) y su vértice cae `sale` px
     * fuera del recorte; en K8 la de arriba (n·3/4) también */
    largos[0] = cx + sale;
    if (q) largos[Math.round((n * 3) / 4)] = cy + sale;
    const ro = (i: number) => largos[i]!;
    poligono(L, W, H, estrella(cx, cy, n, ri, ro, 1, Math.PI), [18, 18, 18]);
    poligono(
      L,
      W,
      H,
      estrella(cx, cy, n, ri * 0.92, (i) => ro(i) * 0.86, 1, Math.PI),
      [70, 140, 210],
    );
    poligono(
      L,
      W,
      H,
      estrella(cx, cy, n, ri * 0.7, (i) => ro(i) * 0.62, 1, Math.PI + 0.12),
      [215, 40, 40],
    );
    L.texto(cx - ri * 0.95, cy - ri * 0.45, 5, ri * 0.3, ri * 0.42, [18, 18, 18], true);
    L.texto(cx - ri * 0.92, cy - ri * 0.42, 5, ri * 0.26, ri * 0.36, [250, 236, 20], true);
    L.texto(cx - ri * 0.75, cy + ri * 0.12, 4, ri * 0.3, ri * 0.42, [18, 18, 18], true);
    L.texto(cx - ri * 0.72, cy + ri * 0.15, 4, ri * 0.26, ri * 0.36, [250, 236, 20], true);
    S.push({ nombre, control: true, img: L.img, verdad: L.verdad, jpeg: q || undefined });
  }
  {
    /* K9 bordado multicolor sobre tela oscura con sarga, degradado de luz y
     * pelusa clara (motas de 1–3 px, unas en la orilla), JPEG q50. */
    const W = 560;
    const H = 420;
    const L = lienzo(W, H, [52, 54, 58], 0, 23);
    const r = azar(23);
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const sarga = ((x + y) % 4 < 2 ? 9 : -9) + (r() - 0.5) * 16;
        const luz = 22 * (x / W) - 10 * (y / H);
        const o = (y * W + x) * 4;
        for (let c = 0; c < 3; c += 1) L.img.data[o + c] = [52, 54, 58][c]! + sarga + luz;
      }
    for (let k = 0; k < 90; k += 1) {
      const enOrilla = k < 12;
      const x = enOrilla ? (k % 2 ? 0 : W - 2) + (k % 4 < 2 ? 0 : 0) : r() * W;
      const y = enOrilla ? r() * H : r() * H;
      const t = 1 + Math.floor(r() * 3);
      const v = 120 + r() * 60;
      for (let dy = 0; dy < t; dy += 1)
        for (let dx = 0; dx < t; dx += 1) L.pinta(x + dx, y + dy, [v, v, v + 4], null);
    }
    /* figura: tres barras inclinadas de color (triángulo abierto) */
    L.linea(240, 70, 330, 50, 22, [110, 200, 230], true);
    L.linea(335, 60, 330, 150, 20, [60, 190, 70], true);
    L.linea(255, 120, 325, 160, 22, [240, 120, 20], true);
    L.texto(90, 205, 9, 34, 50, [200, 205, 210], true);
    L.texto(105, 290, 14, 18, 16, [150, 210, 225], true);
    S.push({
      nombre: "K9 bordado en tela con pelusa, JPEG q50",
      control: true,
      img: L.img,
      verdad: L.verdad,
      jpeg: 50,
    });
  }
  return S;
}

function medir(m: readonly boolean[], v: Uint8Array, W: number, H: number) {
  let inter = 0;
  let union = 0;
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let p = 0; p < W * H; p += 1)
    if (v[p]) {
      const x = p % W;
      const y = (p - x) / W;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  let tinta = 0;
  let fuera = 0;
  for (let p = 0; p < W * H; p += 1) {
    const a = m[p] ? 1 : 0;
    if (a && v[p]) inter += 1;
    if (a || v[p]) union += 1;
    if (a) {
      tinta += 1;
      const x = p % W;
      const y = (p - x) / W;
      if (x < x0 || x > x1 || y < y0 || y > y1) fuera += 1;
    }
  }
  return { iou: inter / Math.max(1, union), fuera: (100 * fuera) / Math.max(1, tinta) };
}

/** Ruta real hasta antes de la regla (lo que la regla recibe). */
function previa(e: Escena) {
  const { width: W, height: H } = e.img;
  const sep = separarDelFondoRobusto(e.img);
  const conHalo = sinHalo(e.img, sep.mascara);
  return sinRayaDeLaOrilla(W, H, conHalo).mascara;
}

const S = escenas();
/* Las escenas con `jpeg` se recomprimen (bloques y anillos de una foto real). */
{
  const sharp = (await import("sharp")).default;
  for (const e of S) {
    if (!e.jpeg) continue;
    const { width: W, height: H } = e.img;
    const jpg = await sharp(Buffer.from(e.img.data), { raw: { width: W, height: H, channels: 4 } })
      .removeAlpha()
      .jpeg({ quality: e.jpeg })
      .toBuffer();
    const { data } = await sharp(jpg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    e.img.data.set(data);
  }
}
/* SOBRE_EMPAQUE_CACHE=<archivo> guarda/lee la tinta previa (la separación tarda ~40 s). */
const cache = process.env.SOBRE_EMPAQUE_CACHE;
const { existsSync, readFileSync, writeFileSync } = await import("node:fs");
const previas: boolean[][] =
  cache && existsSync(cache)
    ? (JSON.parse(readFileSync(cache, "utf8")) as string[]).map((t) => [...t].map((c) => c === "1"))
    : S.map((e) => previa(e) as boolean[]);
if (cache && !existsSync(cache))
  writeFileSync(cache, JSON.stringify(previas.map((m) => m.map((b) => (b ? "1" : "0")).join(""))));

type Ajuste = { radio?: number; region?: number; empaque?: number; largo?: number };
function evaluar(aj: Ajuste, imprime: boolean) {
  let fallas = 0;
  let peorIouEmpaque = 1;
  let peorFueraEmpaque = 0;
  let controlesIguales = 0;
  const filas: string[] = [];
  S.forEach((e, i) => {
    const { width: W, height: H } = e.img;
    const antes = previas[i]!;
    const tz: NonNullable<NonNullable<Parameters<typeof sinEmpaqueEnElMarco>[2]>["traza"]> = {};
    const despues = sinEmpaqueEnElMarco(e.img, antes as boolean[], { ...aj, traza: tz });
    if (imprime && process.env.SOBRE_EMPAQUE_TRAZA)
      console.log(
        `   ${e.nombre}: finasMarco`,
        JSON.stringify(
          (tz.finasMarco ?? []).map((f) => [
            f.n,
            f.ext,
            +f.frac.toFixed(3),
            +f.alarg.toFixed(1),
          ]),
        ),
      );
    const a = medir(antes, e.verdad, W, H);
    const d = medir(despues, e.verdad, W, H);
    let cambian = 0;
    for (let p = 0; p < W * H; p += 1) if (!!antes[p] !== !!despues[p]) cambian += 1;
    let ok: boolean;
    if (e.control) {
      ok = cambian === 0;
      if (ok) controlesIguales += 1;
    } else {
      ok = d.iou >= 0.95 && d.fuera <= 0.5 && d.iou >= a.iou;
      peorIouEmpaque = Math.min(peorIouEmpaque, d.iou);
      peorFueraEmpaque = Math.max(peorFueraEmpaque, d.fuera);
    }
    if (!ok) fallas += 1;
    filas.push(
      `${ok ? "  ok  " : " FALLA"} ${e.nombre.padEnd(44)} IoU ${a.iou.toFixed(3)} → ${d.iou.toFixed(3)} · fuera ${a.fuera.toFixed(1)} % → ${d.fuera.toFixed(1)} %${e.control ? ` · cambian ${cambian} px` : ""}`,
    );
  });
  if (imprime) for (const f of filas) console.log(f);
  return { fallas, peorIouEmpaque, peorFueraEmpaque, controlesIguales };
}

if (process.env.SOBRE_EMPAQUE_PNG) {
  /* Volcado para mirar: foto | tinta antes | tinta después, por escena. */
  const sharp = (await import("sharp")).default;
  for (const [i, e] of S.entries()) {
    const { width: W, height: H } = e.img;
    const antes = previas[i]!;
    const despues = sinEmpaqueEnElMarco(e.img, antes as boolean[]);
    const out = Buffer.alloc(W * 3 * H * 3);
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        const p = y * W + x;
        for (let c = 0; c < 3; c += 1) {
          out[(y * W * 3 + x) * 3 + c] = e.img.data[p * 4 + c]!;
          out[(y * W * 3 + W + x) * 3 + c] = antes[p] ? 0 : 255;
          out[(y * W * 3 + 2 * W + x) * 3 + c] = despues[p] ? 0 : 255;
        }
      }
    await sharp(out, { raw: { width: W * 3, height: H, channels: 3 } })
      .png()
      .toFile(`${process.env.SOBRE_EMPAQUE_PNG}/${e.nombre.slice(0, 2)}.png`);
    let marco = 0;
    for (let x = 0; x < W; x += 1) marco += (antes[x] ? 1 : 0) + (antes[(H - 1) * W + x] ? 1 : 0);
    for (let y = 1; y < H - 1; y += 1)
      marco += (antes[y * W] ? 1 : 0) + (antes[y * W + W - 1] ? 1 : 0);
    console.log(`${e.nombre}: toca ${((100 * marco) / (2 * (W + H) - 4)).toFixed(1)} % del marco`);
  }
} else if (process.env.SOBRE_EMPAQUE_BARRIDO === "largo") {
  for (const largo of [
    0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.065, 0.07, 0.08, 0.09, 0.1, 0.12, 0.15,
  ]) {
    const r = evaluar({ largo }, false);
    console.log(
      `largo ${largo}: fallas ${r.fallas} · peor IoU ${r.peorIouEmpaque.toFixed(3)} · peor fuera ${r.peorFueraEmpaque.toFixed(1)} % · controles iguales ${r.controlesIguales}/${S.filter((e) => e.control).length}`,
    );
  }
} else if (process.env.SOBRE_EMPAQUE_BARRIDO === "1") {
  for (const radio of [2, 3, 4, 5, 6])
    for (const region of [10, 14, 18, 24, 30])
      for (const empaque of [10, 15, 20, 25, 30]) {
        const r = evaluar({ radio, region, empaque }, false);
        console.log(
          `radio ${radio} region ${region} empaque ${empaque}: fallas ${r.fallas} · peor IoU ${r.peorIouEmpaque.toFixed(3)} · peor fuera ${r.peorFueraEmpaque.toFixed(1)} % · controles iguales ${r.controlesIguales}/${S.filter((e) => e.control).length}`,
        );
      }
} else {
  const r = evaluar({}, true);
  /* v17c (2026-10-05): la regla está en el pipeline; esta prueba es dura. */
  console.log(
    `\n${r.fallas === 0 ? "todo en verde" : "ROJO"} · ${r.fallas} falla(s) · peor IoU empaque ${r.peorIouEmpaque.toFixed(3)} · peor fuera ${r.peorFueraEmpaque.toFixed(1)} % · controles iguales ${r.controlesIguales}/${S.filter((e) => e.control).length}`,
  );
  if (r.fallas) process.exitCode = 1;
}
