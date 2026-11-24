/* LÍMITE DE MEDIDA QUE DETIENE (Diego, 2026-11-24): «un texto de 28 cm en
 * pecho izquierdo sale en letras naranjas pero DEJA continuar; NO debe
 * dejar». Si lo bordado mide más que la medida máxima de la posición en
 * ALGUNA talla del pedido (la del ERP, `medidaEnTalla`; W3: sin ancho ni
 * diámetro el SP mide contra 13 cm), continuar se deshabilita y se dice por
 * qué en una línea. Sin máximo conocido no se bloquea: se declara.
 * Lógica pura; la prueba: `evals/datos/reglas-limite-de-medida.ts`. */

export type BloqueoDeMedida = {
  bloquea: boolean;
  /** No hay medida máxima del ERP para esa posición: no se bloquea. */
  sinMaximo: boolean;
  /** La línea para mostrador, o `null` si no hay nada que decir. */
  motivo: string | null;
};

const fmt = (n: number) => String(Math.round(n * 10) / 10);
/** Tolerancia de redondeo (0.05 cm = medio milímetro). */
const HOLGURA_CM = 0.05;

export function bloqueoPorMedida(a: {
  /** Lo que mide el bordado (lado que se compara), en cm; null = sin medir. */
  cm: number | null;
  /** Máximo por talla del pedido; null/≤0 = la talla no lo trae. */
  maximosCm: readonly (number | null | undefined)[];
  /** «pecho izquierdo». */
  donde: string;
}): BloqueoDeMedida {
  const maximos = a.maximosCm.filter((m): m is number => m != null && m > 0);
  if (a.cm == null || !(a.cm > 0))
    return { bloquea: false, sinMaximo: maximos.length === 0, motivo: null };
  if (maximos.length === 0)
    return {
      bloquea: false,
      sinMaximo: true,
      motivo: `Sin medida máxima del ERP para ${a.donde}.`,
    };
  const max = Math.min(...maximos);
  if (a.cm <= max + HOLGURA_CM) return { bloquea: false, sinMaximo: false, motivo: null };
  return {
    bloquea: true,
    sinMaximo: false,
    motivo: `Mide ${fmt(a.cm)} cm; en ${a.donde} caben hasta ${fmt(max)} cm.`,
  };
}
