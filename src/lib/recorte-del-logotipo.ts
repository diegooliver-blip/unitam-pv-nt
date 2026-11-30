/* EL RECORTE DEL LOGOTIPO: LA ÚNICA EDICIÓN QUE QUEDA (Diego, 2026-11-30:
 * «no quiero que las personas puedan editar la imagen en la plataforma, solo
 * permíteles RECORTAR la imagen, y que REALMENTE se guarde la imagen con el
 * recorte que hizo el usuario»).
 *
 * Un rectángulo en PÍXELES DE LA IMAGEN (naturalWidth/naturalHeight, ya con
 * la orientación EXIF que el navegador aplica al decodificar), nunca de la
 * pantalla. «Aplicar recorte» hornea un PNG nuevo con canvas: sin red, sin
 * `crypto.subtle` (el IIS sirve por http://<ip>) y sin sharp. Ese PNG pasa a
 * ser la imagen de trabajo del pedido; la de antes del recorte se guarda como
 * respaldo (`ArteAjustado.sinRecortar`) para volver a recortar.
 *
 * Las funciones puras (caja, arrastre, medida) se prueban en
 * `evals/datos/reglas-recorte-del-logotipo.ts`. */

export type CajaPx = { x: number; y: number; ancho: number; alto: number };

/** Lo más chico que puede quedar el recorte, por lado, en px de la imagen. */
export const LADO_MINIMO_DEL_RECORTE = 32;

/** Tope de área del lienzo: Safari de iPad no pinta un canvas de más de
 *  16.7 MP (devuelve un PNG vacío sin error). Un recorte mayor se reduce. */
export const AREA_MAXIMA_DEL_LIENZO = 16_000_000;

export type Asa = "n" | "s" | "e" | "o" | "ne" | "no" | "se" | "so" | "mover";

export function cajaCompleta(ancho: number, alto: number): CajaPx {
  return { x: 0, y: 0, ancho, alto };
}

/** Mete la caja en la imagen, en enteros y con el lado mínimo. */
export function acotarCaja(c: CajaPx, ancho: number, alto: number): CajaPx {
  const min = Math.min(LADO_MINIMO_DEL_RECORTE, ancho, alto);
  const w = Math.round(Math.min(ancho, Math.max(min, c.ancho)));
  const h = Math.round(Math.min(alto, Math.max(min, c.alto)));
  const x = Math.round(Math.min(ancho - w, Math.max(0, c.x)));
  const y = Math.round(Math.min(alto - h, Math.max(0, c.y)));
  return { x, y, ancho: w, alto: h };
}

/** Un arrastre (dx, dy en px de la imagen) desde la caja de inicio. */
export function arrastrarCaja(
  inicio: CajaPx,
  asa: Asa,
  dx: number,
  dy: number,
  ancho: number,
  alto: number,
): CajaPx {
  if (asa === "mover")
    return acotarCaja({ ...inicio, x: inicio.x + dx, y: inicio.y + dy }, ancho, alto);
  const min = Math.min(LADO_MINIMO_DEL_RECORTE, ancho, alto);
  let x0 = inicio.x;
  let y0 = inicio.y;
  let x1 = inicio.x + inicio.ancho;
  let y1 = inicio.y + inicio.alto;
  if (asa.includes("o")) x0 = Math.min(x1 - min, Math.max(0, x0 + dx));
  if (asa.includes("e")) x1 = Math.max(x0 + min, Math.min(ancho, x1 + dx));
  if (asa.startsWith("n")) y0 = Math.min(y1 - min, Math.max(0, y0 + dy));
  if (asa.startsWith("s")) y1 = Math.max(y0 + min, Math.min(alto, y1 + dy));
  return acotarCaja({ x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 }, ancho, alto);
}

/** LA CAJA DE DETECCIÓN que propone el primer recorte: lo que tiene tinta
 *  (alfa visible y no casi blanco), con un poco de aire. Sin tinta, toda la
 *  imagen. RGBA plano, `w × h`. */
export function cajaDeLaTinta(rgba: ArrayLike<number>, w: number, h: number, aire = 0.04): CajaPx {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = rgba[i + 3]!;
      if (a < 16 || Math.min(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!) > 245) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  if (x1 < 0) return cajaCompleta(w, h);
  const dx = Math.round((x1 - x0 + 1) * aire);
  const dy = Math.round((y1 - y0 + 1) * aire);
  const a = Math.max(0, x0 - dx);
  const b = Math.max(0, y0 - dy);
  return acotarCaja(
    { x: a, y: b, ancho: Math.min(w, x1 + 1 + dx) - a, alto: Math.min(h, y1 + 1 + dy) - b },
    w,
    h,
  );
}

/** La medida en la prenda tras recortar: cada centímetro sigue midiendo lo
 *  mismo (el recorte QUITA arte, no agranda lo que queda). Un decimal. */
export function medidaTrasRecorte(
  anchoCm: number | null,
  altoCm: number | null,
  antes: { ancho: number; alto: number },
  despues: { ancho: number; alto: number },
): { anchoCm: number; altoCm: number } | null {
  if (anchoCm == null || altoCm == null || antes.ancho <= 0 || antes.alto <= 0) return null;
  const r = (n: number) => Math.max(0.1, Math.round(n * 10) / 10);
  return {
    anchoCm: r((anchoCm * despues.ancho) / antes.ancho),
    altoCm: r((altoCm * despues.alto) / antes.alto),
  };
}

/** El tamaño de salida de un recorte: el del rectángulo, salvo que pase del
 *  área que el iPad puede pintar; entonces se reduce en proporción. */
export function tamanoDeSalida(c: CajaPx): { ancho: number; alto: number } {
  const area = c.ancho * c.alto;
  if (area <= AREA_MAXIMA_DEL_LIENZO) return { ancho: c.ancho, alto: c.alto };
  const k = Math.sqrt(AREA_MAXIMA_DEL_LIENZO / area);
  return { ancho: Math.floor(c.ancho * k), alto: Math.floor(c.alto * k) };
}

export function cargarImagen(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  return new Promise((ok, mal) => {
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error("No se pudo leer la imagen"));
    img.src = src;
  });
}

/** La caja de la tinta de una imagen ya cargada (lienzo reducido a ≤ 512 px
 *  para no recorrer millones de píxeles en la tablet). */
export function cajaDeLaTintaDe(img: HTMLImageElement): CajaPx {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const k = Math.min(1, 512 / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext("2d");
  if (!ctx) return cajaCompleta(w, h);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const p = cajaDeLaTinta(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  return acotarCaja({ x: p.x / k, y: p.y / k, ancho: p.ancho / k, alto: p.alto / k }, w, h);
}

/** «Aplicar recorte»: un PNG NUEVO (sin pérdida) con exactamente los píxeles
 *  del rectángulo (salvo el tope de área). */
export async function recortarImagen(
  src: string,
  caja: CajaPx,
): Promise<{ src: string; ancho: number; alto: number; caja: CajaPx }> {
  const img = await cargarImagen(src);
  const k = acotarCaja(caja, img.naturalWidth, img.naturalHeight);
  const sal = tamanoDeSalida(k);
  const c = document.createElement("canvas");
  c.width = sal.ancho;
  c.height = sal.alto;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("El navegador no dio canvas 2D");
  ctx.drawImage(img, k.x, k.y, k.ancho, k.alto, 0, 0, sal.ancho, sal.alto);
  const png = c.toDataURL("image/png");
  if (!png.startsWith("data:image/png")) throw new Error("No se pudo guardar el recorte");
  return { src: png, ancho: sal.ancho, alto: sal.alto, caja: k };
}
