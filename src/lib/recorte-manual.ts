/* ═══════════════════════════════════════════════════════════════════════════
 * RECORTE MANUAL · «Marca tu logotipo» antes del escáner
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Orden de Diego (2026-10-07): la imagen sube, se ve completa y quien atiende
 * marca el logotipo con un recuadro; sólo entonces corre el pipeline, y sólo
 * sobre lo marcado.
 *
 * VÍA VIGENTE (bitácora del laboratorio I12/I13): el pipeline recibe SIEMPRE
 * la foto completa normalizada, tanto con «Procesar este logotipo» como con
 * «Usar toda la imagen»: la salida es idéntica a la de antes de esta etapa.
 * Pasar el recorte como entrada EMPEORABA el resultado (útil para bordar
 * 26.9 % → 19.2 % en el banco) porque le quita al pipeline el fondo con el que
 * separa. El recuadro se guarda en `cajaDelUsuario` como evidencia y para
 * «Volver a marcar», y al terminar se compara con la caja que encontró el
 * pipeline (`avisoDelRecuadro`): si lo corta o está en otro lugar, se avisa.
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

/** La sugerencia del detector, en px de la original (o `null`). Usa la misma
 *  `prepararFoto` del pipeline: su caché por huella deja el trabajo hecho para
 *  la corrida de «Usar toda la imagen». */
export async function sugerirCaja(src: string, ancho: number, alto: number): Promise<Caja | null> {
  const { prepararFoto, LADO_MAXIMO_DE_ENTRADA } =
    await import("@/lib/vector/pre-analisis-navegador");
  /* v44, R7: en el worker del pipeline cuando lo hay. En la pantalla nacía un
   * segundo detector (el modelo se bajaba dos veces) y la corrida no quedaba
   * en la caché que luego usa el pipeline, que vive en el worker. */
  const { cajaDelLogoEnWorker } = await import("@/lib/vector/pipeline-en-worker");
  /* C36 (FIRESA): sobre fondo liso la sugerencia crece a toda la tinta vecina
   * (emblema + texto), `cajaSugeridaDe`. El recorte del pipeline no cambia. */
  const c = await cajaDelLogoEnWorker(src).catch(async () => {
    const { cajaSugeridaDe } = await import("@/lib/vector/caja-sugerida");
    return cajaSugeridaDe((await prepararFoto(src)).preAnalisis);
  });
  if (!c) return null;
  const escala = Math.min(1, LADO_MAXIMO_DE_ENTRADA / Math.max(ancho, alto));
  const r = 1 / escala;
  return conAire({ x: c.x * r, y: c.y * r, ancho: c.ancho * r, alto: c.alto * r }, ancho, alto);
}

/* ── El aviso al terminar: el recuadro contra la caja del pipeline ── */

/** Cuánto puede salirse la caja del pipeline del recuadro, por lado, como
 *  fracción del lado de esa caja, antes de decir que el recuadro la corta. */
export const HOLGURA_DEL_RECUADRO = 0.03;
/** Por debajo de este IoU (y con la mayor parte de la caja fuera del recuadro)
 *  el logotipo que encontró el pipeline está en otro lugar. */
export const IOU_DE_OTRO_LUGAR = 0.3;

export type AvisoDelRecuadro = "corta" | "otro-lugar";

export const TEXTO_DEL_AVISO: Record<AvisoDelRecuadro, string> = {
  corta: "Tu recuadro corta el logotipo; se usó el logotipo completo",
  "otro-lugar": "El sistema encontró el logotipo en otro lugar de la foto",
};

/** Caja del pipeline, 0..1 sobre la foto (`AvisoDeEtapa.caja` de «identificar»). */
export type CajaRelativa = { x: number; y: number; w: number; h: number };

export function iou(a: Caja, b: Caja): number {
  const ix = Math.max(0, Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y));
  const inter = ix * iy;
  const union = a.ancho * a.alto + b.ancho * b.alto - inter;
  return union > 0 ? inter / union : 0;
}

/** ¿Qué decir del recuadro del usuario (px de la foto `ancho × alto`) frente a
 *  la caja que encontró el pipeline? `null` = nada. Nunca bloquea: sólo avisa.
 *  Un recuadro de toda la imagen («Usar toda la imagen») no avisa nunca. */
export function avisoDelRecuadro(
  usuario: Caja | null,
  delPipeline: CajaRelativa | null | undefined,
  ancho: number,
  alto: number,
): AvisoDelRecuadro | null {
  if (!usuario || !delPipeline || !(ancho > 0) || !(alto > 0)) return null;
  if (esCompleta(usuario, ancho, alto)) return null;
  const p: Caja = {
    x: delPipeline.x * ancho,
    y: delPipeline.y * alto,
    ancho: delPipeline.w * ancho,
    alto: delPipeline.h * alto,
  };
  if (!(p.ancho > 0) || !(p.alto > 0)) return null;
  const ix = Math.max(
    0,
    Math.min(usuario.x + usuario.ancho, p.x + p.ancho) - Math.max(usuario.x, p.x),
  );
  const iy = Math.max(
    0,
    Math.min(usuario.y + usuario.alto, p.y + p.alto) - Math.max(usuario.y, p.y),
  );
  const inter = ix * iy;
  /* «Otro lugar» es que no se tocan: IoU bajo Y la mayor parte de cada caja
   * fuera de la otra. Un recuadro enorme con el logotipo adentro, o uno chico
   * dentro del logotipo, también tienen IoU bajo y no son otro lugar. */
  if (
    iou(usuario, p) < IOU_DE_OTRO_LUGAR &&
    inter / (p.ancho * p.alto) < 0.5 &&
    inter / (usuario.ancho * usuario.alto) < 0.5
  )
    return "otro-lugar";
  const hx = p.ancho * HOLGURA_DEL_RECUADRO;
  const hy = p.alto * HOLGURA_DEL_RECUADRO;
  const sale =
    usuario.x - p.x > hx ||
    p.x + p.ancho - (usuario.x + usuario.ancho) > hx ||
    usuario.y - p.y > hy ||
    p.y + p.alto - (usuario.y + usuario.alto) > hy;
  return sale ? "corta" : null;
}
