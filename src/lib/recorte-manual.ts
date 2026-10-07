/* ═══════════════════════════════════════════════════════════════════════════
 * RECORTE MANUAL · «Marca tu logotipo» antes del escáner
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Orden de Diego (2026-10-07): la imagen sube, se ve completa y quien atiende
 * marca el logotipo con un recuadro; sólo entonces corre el pipeline, y sólo
 * sobre lo marcado.
 *
 * VÍA ELEGIDA: el recorte ENTRA COMO LA IMAGEN DE ENTRADA del pipeline (no como
 * caja forzada). Así `prepararLogotipo` no cambia ni una línea y, para la misma
 * entrada, da la misma salida. Si el recuadro abarca la imagen entera («Usar
 * toda la imagen») se pasa el dataURL original INTACTO, sin re-codificar: la
 * corrida es byte a byte la de antes de esta etapa.
 *
 * Las cajas van en píxeles de la imagen original (la que subió el cliente). */
import type { Caja } from "@/lib/vector/pre-analisis";

export type { Caja };

/** Lo más chico que puede quedar el recuadro, en px de la original. */
export const LADO_MINIMO_DEL_RECORTE = 16;

/** Aire alrededor de la caja sugerida por el detector (fracción de su lado):
 *  el pipeline localiza con margen (`AIRE_DE_LA_VENTANA`); recortarle justo a
 *  la tinta le quitaría el fondo que usa para separar. */
export const AIRE_DE_LA_SUGERENCIA = 0.15;

export function cajaCompleta(ancho: number, alto: number): Caja {
  return { x: 0, y: 0, ancho, alto };
}

export function esCompleta(c: Caja, ancho: number, alto: number): boolean {
  return c.x <= 0 && c.y <= 0 && c.x + c.ancho >= ancho && c.y + c.alto >= alto;
}

/** Mete la caja en la imagen, enteros, con el lado mínimo. */
export function acotar(c: Caja, ancho: number, alto: number): Caja {
  const min = Math.min(LADO_MINIMO_DEL_RECORTE, ancho, alto);
  const w = Math.round(Math.min(ancho, Math.max(min, c.ancho)));
  const h = Math.round(Math.min(alto, Math.max(min, c.alto)));
  const x = Math.round(Math.min(ancho - w, Math.max(0, c.x)));
  const y = Math.round(Math.min(alto - h, Math.max(0, c.y)));
  return { x, y, ancho: w, alto: h };
}

/** La caja del detector con su aire, ya dentro de la imagen. */
export function conAire(c: Caja, ancho: number, alto: number, aire = AIRE_DE_LA_SUGERENCIA): Caja {
  const dx = c.ancho * aire;
  const dy = c.alto * aire;
  const x0 = Math.max(0, c.x - dx);
  const y0 = Math.max(0, c.y - dy);
  const x1 = Math.min(ancho, c.x + c.ancho + dx);
  const y1 = Math.min(alto, c.y + c.alto + dy);
  return acotar({ x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 }, ancho, alto);
}

export type Asa = "n" | "s" | "e" | "o" | "ne" | "no" | "se" | "so" | "mover";

/** Aplica un arrastre (dx, dy en px de la original) desde la caja de inicio. */
export function arrastrar(
  inicio: Caja,
  asa: Asa,
  dx: number,
  dy: number,
  ancho: number,
  alto: number,
): Caja {
  if (asa === "mover")
    return acotar({ ...inicio, x: inicio.x + dx, y: inicio.y + dy }, ancho, alto);
  const min = Math.min(LADO_MINIMO_DEL_RECORTE, ancho, alto);
  let x0 = inicio.x;
  let y0 = inicio.y;
  let x1 = inicio.x + inicio.ancho;
  let y1 = inicio.y + inicio.alto;
  if (asa.includes("o")) x0 = Math.min(x1 - min, Math.max(0, x0 + dx));
  if (asa.includes("e")) x1 = Math.max(x0 + min, Math.min(ancho, x1 + dx));
  if (asa.includes("n")) y0 = Math.min(y1 - min, Math.max(0, y0 + dy));
  if (asa.includes("s")) y1 = Math.max(y0 + min, Math.min(alto, y1 + dy));
  return acotar({ x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 }, ancho, alto);
}

/** La imagen que entra al pipeline: el recorte, o la original intacta si la
 *  caja la abarca entera. */
export async function recortarParaElPipeline(src: string, c: Caja): Promise<string> {
  const img = await new Promise<HTMLImageElement>((ok, mal) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => mal(new Error("No se pudo abrir la imagen para recortarla."));
    i.src = src;
  });
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const k = acotar(c, W, H);
  if (esCompleta(k, W, H)) return src;
  const lienzo = document.createElement("canvas");
  lienzo.width = k.ancho;
  lienzo.height = k.alto;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("El navegador no dio un lienzo 2D para recortar.");
  ctx.drawImage(img, k.x, k.y, k.ancho, k.alto, 0, 0, k.ancho, k.alto);
  return lienzo.toDataURL("image/png");
}

/** La sugerencia del detector, en px de la original (o `null`). Usa la misma
 *  `prepararFoto` del pipeline: su caché por huella deja el trabajo hecho para
 *  la corrida de «Usar toda la imagen». */
export async function sugerirCaja(src: string, ancho: number, alto: number): Promise<Caja | null> {
  const { prepararFoto, LADO_MAXIMO_DE_ENTRADA } =
    await import("@/lib/vector/pre-analisis-navegador");
  const f = await prepararFoto(src);
  const c = f.preAnalisis.diagnostico.logo.caja;
  if (!c) return null;
  const escala = Math.min(1, LADO_MAXIMO_DE_ENTRADA / Math.max(ancho, alto));
  const r = 1 / escala;
  return conAire({ x: c.x * r, y: c.y * r, ancho: c.ancho * r, alto: c.alto * r }, ancho, alto);
}
