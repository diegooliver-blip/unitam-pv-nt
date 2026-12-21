/* ESPALDA DE LA FAMILIA PESCADOR (retro de sucursal 2026-12-21, comentario 15).
 *
 * Tipos de prenda del ERP 19 (camisa pescador caballero) y 82 (blusa pescador dama): la espalda
 * lleva una SOLAPA (capa) cuyo borde inferior es la referencia de casi todas sus posiciones.
 * Aquí vive lo que se midió sobre la foto y cómo se lee el texto de la posición en esta familia.
 * Sólo lo usa `scripts/calibrar-modelos/generar-por-clave.ts` para la vista espalda de estos dos
 * tipos; ninguna otra familia pasa por aquí.
 *
 * Coordenadas en % de la caja 3:4 (y = 0 arriba). */

/** Tipos del ERP de la familia pescador con foto. */
export const TIPOS_PESCADOR: readonly string[] = ["19", "82"];

/** Borde inferior de la solapa en el eje, MEDIDO sobre la foto de espalda el 2026-12-21 con la
 * rejilla al 1 % (`rejilla.ts --zoom 25,30,75,55`). El obstáculo «costura» de
 * calibracion-por-modelo abarca en tres fotos el pespunte de arriba Y el borde (4–5 puntos) y su
 * punto medio quedaba 2–3 puntos arriba del borde real. B5510C y B5546D comparten medida con su
 * foto gemela (mismo encuadre, otro color). */
export const BORDE_DE_SOLAPA_MEDIDO: Readonly<Record<string, number>> = {
  CACSPMLB5501C: 45.5,
  CACSPMLB5510C: 45.5,
  CACSPMLB5502C: 44,
  CACSPMLB5546C: 44.2,
  CACSPMLE07E9C: 43.4,
  BLCSPMLB5501D: 44,
  BLCSPMLB5546D: 44,
  BLCSPMLB5502D: 45.3,
};

/** ESTIMACIÓN, NO DATO (hueco declarado: no hay medida de prenda en cm en `datos-reales/`).
 * Largo de la espalda, del pie del cuello a la bastilla, talla M. Con la escala general
 * (≈0.8 % de alto por cm) la camisa mediría ≈107 cm de largo y ≈59 cm de hombro a hombro; con
 * 80 cm de largo el hombro a hombro da ≈49 cm, que sí es una camisa. Pendiente con Diseño: el
 * largo real por talla. */
export const LARGO_DE_ESPALDA_ESTIMADO_CM: Readonly<Record<string, number>> = {
  "19": 80,
  "82": 76,
};

/** Medio ancho del logotipo que se supone para una posición «a N cm del costado»: el centro
 * va a N cm + esto del costado. SUPUESTO declarado (10 cm de ancho, lo usual en espalda baja). */
export const MEDIO_LOGO_AL_COSTADO_CM = 5;

/** % de alto de la caja por cm sobre la espalda de esta foto (cuello y bastilla leídos en ella). */
export function pctDeAltoPorCmPescador(
  tipo: string,
  cuelloAbajoY: number,
  bastillaY: number,
): number {
  return (bastillaY - cuelloAbajoY) / LARGO_DE_ESPALDA_ESTIMADO_CM[tipo]!;
}

export type LecturaPescador = {
  /** De dónde se mide. */
  ancla: "cuello" | "bastilla" | "solapa";
  cm: number;
  /** 1 = el borde SUPERIOR del logo en la línea (mide hacia abajo); -1 = el inferior. */
  borde: 1 | -1;
  /** La posición va del lado derecho de quien la usa junto al costado. */
  alCostado?: "der" | "izq";
};

/** Lee la descripción de una posición de ESPALDA de pescador. `null` = no trae medida propia de
 * esta familia y se queda donde la dejó la traducción general del NT.
 *
 *  «A N CM DEL CUELLO …» manda aunque después diga «SIN SELLAR LA BATA» (08013T): la bata ahí
 *    es lo que NO se sella, no de dónde se mide;
 *  «EN LA SOLAPA A N CM DE LA BASTILLA HACIA ARRIBA» (0801PG, 08037E): la bastilla es la de la
 *    SOLAPA (su borde), no la de la blusa;
 *  «A 5CM DEL COSTADO Y A 10 DE LA BASTILLA» (0801JF): la vertical son los 10, y va al costado;
 *  «A N CM DE LA COSTURA (DE LA SOLAPA) HACIA ARRIBA/ABAJO», «SELLANDO LA SOLAPA» y «EN LA BATA
 *    SELLÁNDOLA» sin medida: el borde de la solapa. */
export function leerPosicionDeEspaldaPescador(descr: string): LecturaPescador | null {
  const d = descr.toUpperCase().replace(/\s+/g, " ");
  const num = (m: RegExpExecArray | null) => (m ? Number(m[1]) : null);
  const cuello = num(/(\d+(?:\.\d+)?) ?CM\.? DEL CUELLO/.exec(d));
  if (cuello != null) return { ancla: "cuello", cm: cuello, borde: 1 };
  const yBastilla = num(/Y A (\d+(?:\.\d+)?) ?(?:CM\.? )?DE LA BASTILLA/.exec(d));
  const bastilla = yBastilla ?? num(/(\d+(?:\.\d+)?) ?CM\.? DE LA BASTILLA/.exec(d));
  if (bastilla != null) {
    if (/EN LA SOLAPA/.test(d) && !/ESPALDA BAJA/.test(d))
      return { ancla: "solapa", cm: bastilla, borde: -1 };
    const lado = /LADO DERECHO/.test(d) ? "der" : /LADO IZQUIERDO/.test(d) ? "izq" : undefined;
    return {
      ancla: "bastilla",
      cm: bastilla,
      borde: -1,
      ...(lado && /COSTADO/.test(d) ? { alCostado: lado } : {}),
    };
  }
  const costura = /(\d+(?:\.\d+)?) ?CM\.? DE (?:LA |AL )?COSTURA/.exec(d);
  if (costura && /SOLAPA/.test(d))
    return { ancla: "solapa", cm: Number(costura[1]), borde: /ARRIBA/.test(d) ? -1 : 1 };
  const sinSellar = /SIN SELLAR|S\/SELLAR/.test(d);
  if (!sinSellar && /SELLAND|SELANDO/.test(d) && /SOLAPA|BATA/.test(d))
    return { ancla: "solapa", cm: 0, borde: -1 };
  return null;
}
