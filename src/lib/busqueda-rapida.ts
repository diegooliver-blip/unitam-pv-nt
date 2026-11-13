/* Captura rápida en el buscador · dos atajos del ERP.
 *
 * 1. CANTIDAD POR MULTIPLICADOR. En el ERP se teclea `3*PLCSCTPD0310C` en el
 *    campo de SKU y se agregan tres piezas de un golpe
 *    (Unitam.Core/Facturas/Models/EditorVentaMostrador.cs:185). El ERP exige el
 *    formato exacto: dos partes, número al inicio; cualquier otra cosa se
 *    rechaza.
 *
 *    Aquí se adapta a cómo se busca en la plataforma, que es por prenda y no
 *    por SKU con talla: `12*polo blanca` busca la polo blanca y deja 12 piezas
 *    listas para asignarle a la talla que se toque. El ERP no puede hacer eso
 *    porque allá el SKU YA trae la talla; aquí la talla se elige después.
 *
 * 2. RESULTADO ÚNICO SE ABRE SOLO. Si la búsqueda devuelve exactamente un
 *    resultado, el ERP lo abre sin pedir que lo elijan
 *    (Unitam.UI/ConsultaPedido/UscGridBusqPedidos.cs:59-66). Un toque menos, y
 *    en mostrador los toques se cuentan.
 */

export type ConsultaRapida = {
  /** Lo que se busca, ya sin el multiplicador. */
  texto: string;
  /** Piezas a asignar de un golpe. null cuando no se pidió cantidad. */
  cantidad: number | null;
};

/** Máximo que acepta un renglón de talla. Más que eso no es una captura, es un
 * dedo pegado a la tecla. */
export const MAX_MULTIPLICADOR = 99;

export function leerConsulta(q: string): ConsultaRapida {
  const t = q.trim();
  if (!t.includes("*")) return { texto: t, cantidad: null };

  const partes = t.split("*");
  // El ERP exige exactamente dos partes. Lo mismo aquí.
  if (partes.length !== 2) return { texto: t, cantidad: null };

  const n = Number(partes[0]!.trim());
  const resto = partes[1]!.trim();
  if (!Number.isInteger(n) || n < 1 || n > MAX_MULTIPLICADOR || resto === "") {
    return { texto: t, cantidad: null };
  }
  return { texto: resto, cantidad: n };
}

/** Lo que se le dice a quien capturó el multiplicador, para que sepa qué sigue. */
export function avisoMultiplicador(cantidad: number | null): string {
  if (cantidad == null) return "";
  return `${cantidad} ${cantidad === 1 ? "pieza lista" : "piezas listas"} para asignar: toca la talla.`;
}

/** Texto listo para comparar: minúsculas y sin acentos. «bambu» encuentra
 *  «BAMBÚ» y «puno» encuentra «PUÑO» (en mostrador se teclea sin acento). */
export function paraComparar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** Largo del modelo en el ERP; el SKU completo de la etiqueta trae 2 más de
 *  talla (`PLCSCTPD0310C` + `0M` = `PLCSCTPD0310C0M`, IV00108). */
export const LARGO_MODELO = 13;
export const LARGO_SKU_CON_TALLA = 15;

/** SKU DE 15 (modelo + talla), como se teclea en el ERP o se lee en la
 *  etiqueta. Si el texto mide 15, no lleva espacios y sus primeros 13 son un
 *  modelo del catálogo, devuelve el modelo y la talla; si no, null y la
 *  búsqueda sigue con el texto tal cual. */
export function partirSkuConTalla(
  texto: string,
  esModelo: (modelo: string) => boolean,
): { modelo: string; talla: string } | null {
  const t = texto.trim().toUpperCase();
  if (t.length !== LARGO_SKU_CON_TALLA || /\s/.test(t)) return null;
  const modelo = t.slice(0, LARGO_MODELO);
  if (!esModelo(modelo)) return null;
  return { modelo, talla: t.slice(LARGO_MODELO) };
}
