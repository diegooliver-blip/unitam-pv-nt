/* ── La tela bajo el bordado: el hilo hereda pliegues y sombras ──────────
 *
 * Un bordado real está cosido a la tela: si la prenda hace un pliegue o cae
 * en sombra, el hilo también. Aquí se lee la foto de la prenda (mismo origen,
 * `/prendas/…`) justo debajo del lienzo del bordado y se multiplica el hilo
 * por la luz LOCAL de la tela (relativa a su media en ese rectángulo), acotada
 * a [TELA_MIN, TELA_MAX]. Sólo visual; el alfa no se toca, la forma es la
 * del arte (regla «no deforma», 2026-10-07). Sin desplazamiento por pliegue:
 * eso deformaría la máscara y no está aprobado.
 *
 * Si la foto no se deja leer o el bordado va girado, no se finge: se devuelve
 * `null` y el bordado queda como antes (`data-tela="no"`). */

export const TELA_MIN = 0.62;
export const TELA_MAX = 1.18;

/** Luz relativa de la tela, w×h, o null si no se pudo leer. */
export function luzDeLaTela(lienzo: HTMLCanvasElement, w: number, h: number): Float32Array | null {
  const marco = lienzo.closest("[data-bordados]");
  const foto = marco?.querySelector(":scope > img") as HTMLImageElement | null;
  if (!foto || !foto.complete || !foto.naturalWidth) return null;
  if (lienzo.closest("[data-giro]")) return null;
  const caja = foto.getBoundingClientRect();
  const r = lienzo.getBoundingClientRect();
  if (!caja.width || !r.width) return null;
  /* object-cover: escala que cubre la caja y recorte centrado. */
  const k = Math.max(caja.width / foto.naturalWidth, caja.height / foto.naturalHeight);
  const ox = (caja.width - foto.naturalWidth * k) / 2;
  const oy = (caja.height - foto.naturalHeight * k) / 2;
  const sx = (r.left - caja.left - ox) / k;
  const sy = (r.top - caja.top - oy) / k;
  const sw = r.width / k;
  const sh = r.height / k;
  try {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    /* Un poco de desenfoque: queremos el pliegue, no el tejido. */
    ctx.filter = `blur(${Math.max(1, Math.round(w / 120))}px)`;
    ctx.drawImage(foto, sx, sy, sw, sh, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const luz = new Float32Array(w * h);
    let suma = 0;
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      const l = 0.2126 * d[o]! + 0.7152 * d[o + 1]! + 0.0722 * d[o + 2]!;
      luz[i] = l;
      suma += l;
    }
    const media = suma / (w * h) || 1;
    for (let i = 0; i < luz.length; i++)
      luz[i] = Math.min(TELA_MAX, Math.max(TELA_MIN, luz[i]! / media));
    return luz;
  } catch {
    return null; // lienzo contaminado: la foto no se deja leer
  }
}

/** Multiplica el hilo (RGBA, en su lugar) por la luz de la tela. Alfa intacto. */
export function coserALaTela(hilo: Uint8ClampedArray, luz: Float32Array): void {
  for (let i = 0; i < luz.length; i++) {
    const o = i * 4;
    if (hilo[o + 3] === 0) continue;
    const f = luz[i]!;
    hilo[o] = hilo[o]! * f;
    hilo[o + 1] = hilo[o + 1]! * f;
    hilo[o + 2] = hilo[o + 2]! * f;
  }
}
