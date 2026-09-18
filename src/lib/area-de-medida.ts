import { areasDeTipoLogotipo, type AreaDeMedida } from "@/lib/limites-bordado";
import { truncarUnDecimal } from "@/lib/medidas-aro";

/* EL ÁREA MANDA LA MEDIDA, NO EL ARO · SolicitudLogotipos del ERP (2026-09-17).
 *
 * `medidas-aro.ts` asume que TODO logotipo se mide contra un bastidor circular
 * (el aro). Es falso para dos técnicas. `Unitam.UI/SolicitudLogotipos/
 * UscManualMedidas.cs:66-77`:
 *
 *     if (this.EditorSol.TipoLogotipo == 3 || this.EditorSol.TipoLogotipo == 8)
 *     { this.bo.ObtenerMedidasAreas(...); this.cm.LblArea.Text = "Area"; }
 *     else { this.cm.LblArea.Text = "Aro"; }
 *
 * Impreso (3) y Vinil (8) se miden contra un RECUADRO (`spu_MedidasAreas_Lkp`,
 * ya expuesto en `limites-bordado.ts` como `areasDeTipoLogotipo`). Los demás
 * seis tipos siguen midiéndose contra el aro circular, sin tocar nada de eso
 * aquí.
 *
 * QUÉ SE ROMPE SIN ESTO. Un recuadro no tiene diagonal que valga como límite:
 * la restricción real es ANCHO y ALTO por separado. Medir un impreso contra la
 * diagonal del aro rechaza logotipos que sí caben en su recuadro, y aceptaría
 * (si algún día se invirtiera el error) uno que no cabe en ninguno de los dos
 * lados. Y la etiqueta que ve la trabajadora en pantalla dice "Área", no
 * "Aro": mostrarle el nombre equivocado es mostrarle una pantalla que el ERP
 * nunca tuvo.
 *
 * MÓDULO PURO. Sin React, sin DOM, sin canvas. Corre en Node.
 */

/* ── 1. Quién usa área y quién usa aro ───────────────────────────────────── */

/** Los dos únicos tipos que el ERP mide con recuadro. `UscManualMedidas.cs:66`
 *  compara exactamente estos dos números, ningún otro. */
export const TIPOS_QUE_USAN_AREA = [3, 8] as const;

/** `true` = se mide con `Área` (recuadro ancho × alto). `false` = se mide con
 *  `Aro` (bastidor circular, `medidas-aro.ts` de aquí en adelante). */
export function usaArea(idTipoLogotipo: number): boolean {
  return idTipoLogotipo === 3 || idTipoLogotipo === 8;
}

/** La etiqueta que el ERP pinta en pantalla, letra por letra
 *  (`UscManualMedidas.cs:66-77`, `this.cm.LblArea.Text = "Area"` / `"Aro"`).
 *  No se traduce ni se le pone acento que el ERP no le puso: es el rótulo
 *  literal que ya vio la trabajadora miles de veces. */
export function etiquetaDeMedida(idTipoLogotipo: number): "Area" | "Aro" {
  return usaArea(idTipoLogotipo) ? "Area" : "Aro";
}

/* ── 2. Elegir el área, con el mismo criterio que el aro ─────────────────── */

/** El área más chica del catálogo donde cabe un recuadro de `anchoCm × altoCm`.
 *
 * MISMO CRITERIO QUE `aroMinimoPara` (`logo-compilador.ts`): lo más
 * restrictivo que sirve, nunca lo más grande "por si acaso". La diferencia es
 * la comparación: el aro es un círculo y se juzga por la DIAGONAL contra el
 * diámetro; el área es un recuadro y se juzga por ANCHO y ALTO cada uno contra
 * su propio lado — el ERP no rota el arte para que quepa de lado
 * (`ManualMedidasEditor.cs:760-792`, `ObtieneMedidaAro`):
 *
 *     if (posicion.Ancho <= area.Ancho && posicion.Alto <= area.Alto) { ... }
 *
 * Devuelve `null` si no cabe en ninguna: igual que `aroMinimoPara`, no hay
 * fallback al área más grande. El ERP sí lo tiene (`areas.Count == 0` →
 * `.Last()`, la más grande, al revés de la regla) y ahí mismo se marca como
 * "anomalía... fallback silencioso, sin aviso al usuario"
 * (`conocimiento/logotipo/05-tecnica-posicion-prenda.md`, §6.1). Repetir esa
 * anomalía sería preferir el bug del ERP sobre la regla que el propio ERP
 * dice seguir. Aquí se declara que no cabe, no se le miente a la trabajadora
 * con un recuadro que en realidad le va a quedar chico. */
export function areaMinimaPara(
  anchoCm: number,
  altoCm: number,
  areas: readonly AreaDeMedida[],
): AreaDeMedida | null {
  const ordenadas = [...areas].sort((a, b) => a.ancho - b.ancho);
  return ordenadas.find((a) => anchoCm <= a.ancho && altoCm <= a.alto) ?? null;
}

/** Atajo: el área mínima directamente por tipo de logotipo, sin que quien
 *  llama tenga que ir a buscar la tabla a `limites-bordado.ts`. Devuelve
 *  `null` también cuando el tipo no usa área (para no fingir un recuadro que
 *  ese tipo no tiene) o cuando ese tipo no tiene áreas cargadas. */
export function areaMinimaDeTipo(
  idTipoLogotipo: number,
  anchoCm: number,
  altoCm: number,
): AreaDeMedida | null {
  if (!usaArea(idTipoLogotipo)) return null;
  return areaMinimaPara(anchoCm, altoCm, areasDeTipoLogotipo(idTipoLogotipo));
}

/* ── 3. De píxeles a centímetros, en el mismo recuadro ───────────────────── */

/** `ManualMedidasEditor.cs:2870-2888` — `CalcularTamanioImpresos()`:
 *
 *     float anchoReal = this.area != null ? (float)this.area.Ancho : 0;
 *     float escalaCmPorPx = anchoReal / 400f;
 *     float anchoCm = anchoPx * escalaCmPorPx;
 *     float altoCm  = altoPx  * escalaCmPorPx;
 *
 * El `400` es el lado del recuadro de referencia que el ERP dibuja en pantalla
 * para encuadrar impresos y viniles, `DibujaAreaRectangulo` — `float lado =
 * 400f` (`ManualMedidasEditor.cs:2890-2903`). Es la MISMA idea que la holgura
 * del aro (píxeles por centímetro), solo que aquí el ERP fija el lienzo en
 * 400 px SIEMPRE y deja que el ANCHO REAL DEL ÁREA ELEGIDA sea el que cambia
 * la escala — por eso el reporte insiste en que "la escala cm/px de estas
 * técnicas depende del área elegida" (`conocimiento/logotipo/00-REPORTE.md`,
 * hallazgo B6, y `05-tecnica-posicion-prenda.md` §8.2): la misma foto, en una
 * posición que solo admite el recuadro de 13×13, mide más centímetros que en
 * una que admite el de 38×58.
 *
 * NO ES UN HUECO: es una tabla de un solo renglón fijo (400) más el dato que
 * ya es real y ya vive en `limites-bordado.ts` (el ancho del área). Citada
 * cuatro veces de forma independiente y cruzada con el catálogo real de
 * artículos (`LG006B … 38X58`, `VINR0G … 27X22` — ver `areasDeMedida` en
 * `datos-reales/negocio/limites-bordado.json`), así que no es un número
 * suelto sin procedencia como el "26" de la holgura del aro. */
export const LADO_DEL_AREA_ERP = 400;

/** Píxeles por centímetro para un área ya elegida. Misma unidad y mismo
 *  nombre de concepto que `holguraDeAro`, para que quien lea los dos módulos
 *  reconozca que es la misma idea aplicada a una forma distinta.
 *
 *  `null` si el área no tiene ancho positivo: sin ancho no hay escala que
 *  calcular, y dividir entre cero no es "no cabe", es un dato roto. */
export function holguraDeArea(area: AreaDeMedida): number | null {
  if (!(area.ancho > 0)) return null;
  return LADO_DEL_AREA_ERP / area.ancho;
}

/** Ancho y alto en centímetros de un recuadro en píxeles, ya elegida el área.
 *  Misma aritmética que `medidaEnCm` de `medidas-aro.ts`: se trunca a un
 *  decimal, nunca se redondea. */
export function medidasEnCmDeArea(
  area: AreaDeMedida,
  anchoPx: number,
  altoPx: number,
): { anchoCm: number; altoCm: number } | null {
  const holgura = holguraDeArea(area);
  if (holgura === null) return null;
  if (!Number.isFinite(anchoPx) || !Number.isFinite(altoPx)) return null;
  return {
    anchoCm: truncarUnDecimal(anchoPx / holgura),
    altoCm: truncarUnDecimal(altoPx / holgura),
  };
}
