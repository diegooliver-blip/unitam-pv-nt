/* Piezas de dibujo compartidas por TelaViva y Celebracion.
 *
 * Los colores NO se escriben aquí: se leen en vivo de las variables CSS que
 * salen de packages/design-system/tokens.css. Solo se llama desde useEffect
 * (en el servidor no hay `document`). */

export type Paleta = { navy: string; azure: string; tinta: string; papel: string };

export function leerPaleta(): Paleta {
  const s = getComputedStyle(document.documentElement);
  const v = (n: string, resp: string) => s.getPropertyValue(n).trim() || resp;
  return {
    navy: v("--color-unitam-navy", "#081d3e"),
    azure: v("--color-unitam-azure", "#1979c3"),
    tinta: v("--color-unitam-navy-ink", "#050f22"),
    papel: v("--color-neutral-0", "#fff"),
  };
}

export function prefiereQuieto(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Botón de camisa de cuatro agujeros, centrado en (0,0). */
export function dibujarBoton(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  papel: string,
): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = papel;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.14);
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(0.6, r * 0.06);
  ctx.stroke();
  const d = r * 0.26;
  const h = r * 0.12;
  ctx.fillStyle = color;
  for (const [x, y] of <[number, number][]>[
    [-d, -d],
    [d, -d],
    [-d, d],
    [d, d],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, h, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Aguja de coser horizontal, ojo a la izquierda, punta a la derecha. */
export function dibujarAguja(
  ctx: CanvasRenderingContext2D,
  largo: number,
  color: string,
  papel: string,
): void {
  const g = Math.max(1.4, largo * 0.045);
  ctx.beginPath();
  ctx.moveTo(-largo / 2, -g);
  ctx.lineTo(largo / 2 - largo * 0.12, -g * 0.6);
  ctx.lineTo(largo / 2, 0);
  ctx.lineTo(largo / 2 - largo * 0.12, g * 0.6);
  ctx.lineTo(-largo / 2, g);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-largo / 2 + largo * 0.09, 0, largo * 0.05, g * 0.45, 0, 0, Math.PI * 2);
  ctx.fillStyle = papel;
  ctx.fill();
}
