/* EL ARREGLO DEL LOGOTIPO, 100 % EN EL NAVEGADOR (Diego, 2026-11-25: «necesito
 * que este menú me permita hacer de todo lo posible SIN necesitar una API»).
 * Cada operación toma un data URL y devuelve otro PNG, con canvas y nada más:
 * sin red, sin `crypto.subtle` ni `crypto.randomUUID` (el IIS sirve por
 * http://<ip>, donde no existen). */

/** Márgenes a quitar, en fracción (0–0.9) de cada lado. */
export type Margenes = { izq: number; der: number; arr: number; aba: number };

export const SIN_MARGENES: Margenes = { izq: 0, der: 0, arr: 0, aba: 0 };

function cargar(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  return new Promise((ok, mal) => {
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error("No se pudo leer la imagen"));
    img.src = src;
  });
}

function lienzo(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("El navegador no dio canvas 2D");
  return { c, ctx };
}

/** La caja en px que deja un recorte por márgenes (pura, para probarla). */
export function cajaDeMargenes(ancho: number, alto: number, m: Margenes) {
  const x = Math.round(ancho * m.izq);
  const y = Math.round(alto * m.arr);
  const w = Math.max(1, Math.round(ancho * (1 - m.izq - m.der)));
  const h = Math.max(1, Math.round(alto * (1 - m.arr - m.aba)));
  return { x, y, w: Math.min(w, ancho - x), h: Math.min(h, alto - y) };
}

export async function recortarMargenes(src: string, m: Margenes): Promise<string> {
  const img = await cargar(src);
  const k = cajaDeMargenes(img.naturalWidth, img.naturalHeight, m);
  const { c, ctx } = lienzo(k.w, k.h);
  ctx.drawImage(img, k.x, k.y, k.w, k.h, 0, 0, k.w, k.h);
  return c.toDataURL("image/png");
}

export async function girar(src: string, grados: 90 | -90): Promise<string> {
  const img = await cargar(src);
  const { c, ctx } = lienzo(img.naturalHeight, img.naturalWidth);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((grados * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  return c.toDataURL("image/png");
}

export async function voltear(src: string): Promise<string> {
  const img = await cargar(src);
  const { c, ctx } = lienzo(img.naturalWidth, img.naturalHeight);
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0);
  return c.toDataURL("image/png");
}

async function porPixel(
  src: string,
  f: (d: Uint8ClampedArray, i: number) => void,
): Promise<string> {
  const img = await cargar(src);
  const { c, ctx } = lienzo(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, 0, 0);
  const datos = ctx.getImageData(0, 0, c.width, c.height);
  const d = datos.data;
  for (let i = 0; i < d.length; i += 4) f(d, i);
  ctx.putImageData(datos, 0, 0);
  return c.toDataURL("image/png");
}

/** Brillo (−1…1) y contraste (−1…1) horneados en el PNG; el alfa no cambia. */
export function luz(src: string, brillo: number, contraste: number): Promise<string> {
  const b = brillo * 255;
  const k = (1 + contraste) / (1 - Math.min(0.99, contraste));
  return porPixel(src, (d, i) => {
    for (let j = 0; j < 3; j++) d[i + j] = (d[i + j]! - 128) * k + 128 + b;
  });
}

/** Quita el fondo claro: lo casi blanco se vuelve transparente, con borde suave. */
export function quitarFondoClaro(src: string, umbral = 235): Promise<string> {
  return porPixel(src, (d, i) => {
    const m = Math.min(d[i]!, d[i + 1]!, d[i + 2]!);
    if (m >= umbral) d[i + 3] = 0;
    else if (m >= umbral - 20) d[i + 3] = Math.round(d[i + 3]! * ((umbral - m) / 20));
  });
}

/** Recorta al contenido: quita los bordes transparentes o blancos. */
export async function recortarAlContenido(src: string): Promise<string> {
  const img = await cargar(src);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const { ctx } = lienzo(w, h);
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const vacio = d[i + 3]! < 16 || Math.min(d[i]!, d[i + 1]!, d[i + 2]!) > 245;
      if (vacio) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  if (x1 < 0) return src;
  const pad = 2;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad);
  y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  if (cw === w && ch === h) return src;
  const out = lienzo(cw, ch);
  out.ctx.drawImage(img, x0, y0, cw, ch, 0, 0, cw, ch);
  return out.c.toDataURL("image/png");
}
