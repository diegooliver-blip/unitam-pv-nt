/* Escala real del bordado sobre la prenda · sin inventar lo que falta.
 *
 * EL ÚLTIMO ESLABÓN. El dueño del producto lo dijo así: "de ahí en adelante a
 * esa imagen del logo recortado por los puntos delimitados, será la imagen
 * que se aplicará el estilo de bordado y se generará la previsualización en
 * la prenda". El estilo de bordado lo pone `texturaDePuntada` de
 * `bordado-render.ts` — este módulo resuelve la otra mitad: A QUÉ TAMAÑO, EN
 * PÍXELES, se dibuja ese arte encima de la foto de la prenda.
 *
 * POR QUÉ NO ES UN SIMPLE "QUE QUEPA BONITO".
 *
 * El arte ya trae su medida real en centímetros (`Resultado.anchoCm` de
 * `logo-imagen.ts`, derivada del aro real donde se monta). Si el bordado mide
 * 8 cm y la prenda tendida mide 45 cm de ancho, el bordado tiene que ocupar
 * 8/45 partes del ancho de la FOTO — ni más ni menos — para que lo que el
 * cliente firma se parezca a lo que va a traer puesto. Cualquier otro tamaño
 * es una promesa visual que el bordado real no va a cumplir.
 *
 * EL HUECO DECLARADO. Hoy NINGÚN archivo de `datos-reales/` trae el ancho
 * real de una prenda tendida en centímetros (ver
 * `datos-reales/MASTER-DATOS-REALES.md` §8, "Huecos declarados"): ni el
 * catálogo comercial, ni las fotos, ni el ERP. Mientras ese dato no llegue,
 * quien conecte este módulo pasa `anchoPrendaCm: null`, y la función lo dice
 * en vez de inventar un ancho a ojo. Es exactamente el defecto que este
 * proyecto más persigue: una previsualización bonita de una escala falsa.
 *
 * MÓDULO PURO. Sin React, sin DOM, sin canvas: solo aritmética sobre números
 * que ya llegaron medidos. Corre igual en Node (donde viven las pruebas) que
 * en el navegador, igual que `bordado-render.ts` y `encajar.ts`.
 *
 * DETERMINISTA. La misma entrada da siempre la misma salida: no hay reloj,
 * no hay `Math.random()`, no hay estado guardado entre llamadas.
 */

/* ── 1. El contrato ────────────────────────────────────────────────────── */

export type EntradaEscala = {
  /** Ancho real del bordado, en centímetros — `Resultado.anchoCm` de
   *  `logo-imagen.ts`. `null` cuando el ajuste todavía no lo midió. */
  anchoLogoCm: number | null;
  /** Ancho real de la prenda TENDIDA, en centímetros. HUECO DECLARADO (ver
   *  cabecera): hoy casi siempre llega `null`. */
  anchoPrendaCm: number | null;
  /** Ancho de la foto de la prenda que se está mostrando, en píxeles —el
   *  `naturalWidth` de la imagen real, no el ancho en pantalla, que cambia
   *  con el layout y no serviría para medir nada. */
  anchoFotoPx: number;
};

/** `ok: true` trae el tamaño ya resuelto. `ok: false` trae POR QUÉ no se
 *  pudo resolver — ese texto es el que se enseña en vez de dibujar una
 *  escala inventada. */
export type EscalaDelBordado =
  | {
      ok: true;
      /** Cuántos píxeles debe medir de ANCHO el bordado en la previsualización,
       *  entero y de al menos 1px. */
      anchoPx: number;
      /** El mismo dato, como porcentaje del ancho de la foto — lo que
       *  necesita un `style.width` en CSS, que no se recalcula solo si la
       *  foto cambia de tamaño en pantalla. */
      anchoPct: number;
    }
  | {
      ok: false;
      /** Qué dato falta o qué no cuadra, en una frase que se puede mostrar
       *  tal cual en pantalla. */
      motivo: string;
    };

/** Ningún bordado se dibuja en menos de 1px: un `Math.round` a 0 no es "no
 *  se ve", es un elemento roto que el navegador no sabe posicionar. */
const ANCHO_MINIMO_PX = 1;

function numeroValido(v: number | null): v is number {
  return v !== null && Number.isFinite(v) && v > 0;
}

/* ── 2. La cuenta ──────────────────────────────────────────────────────── */

/** A cuántos píxeles de la previsualización corresponde el ancho real del
 *  bordado, dado el ancho real de la prenda y el tamaño en píxeles de su
 *  foto. Ver la cabecera del archivo: si falta cualquier dato, o si la
 *  medida no es creíble, esto lo DECLARA en vez de adivinar. */
export function escalaDelBordadoEnPx(entrada: EntradaEscala): EscalaDelBordado {
  const { anchoLogoCm, anchoPrendaCm, anchoFotoPx } = entrada;

  if (!numeroValido(anchoLogoCm)) {
    return {
      ok: false,
      motivo: "Falta la medida real del bordado en centímetros: no se puede escalar.",
    };
  }

  if (!numeroValido(anchoPrendaCm)) {
    return {
      ok: false,
      motivo:
        "Falta el ancho real de la prenda en centímetros, así que no se puede dibujar el " +
        "bordado a su tamaño verdadero. Se ve dónde va, no de qué tamaño queda. " +
        "Qué destraba esto: las 15 ranuras de previsualización de " +
        "datos-reales/negocio/limites-bordado.json están las 15 en PENDIENTE, sin maxAncho " +
        "ni maxAlto ni maxDiametro. Con esa medida cargada —o con el ancho de pecho por " +
        "talla— este mismo componente escala solo, sin tocarle una línea.",
    };
  }

  if (!numeroValido(anchoFotoPx)) {
    return {
      ok: false,
      motivo: "La foto de la prenda todavía no tiene un tamaño en píxeles válido.",
    };
  }

  const proporcion = anchoLogoCm / anchoPrendaCm;

  /* SANIDAD, NO ADIVINANZA: un bordado más ancho que la prenda entera es una
   * medida que no puede ser cierta —el aro no cabría—, así que se declara en
   * vez de dibujarse encogido a la fuerza para que "quepa bonito". */
  if (proporcion > 1) {
    return {
      ok: false,
      motivo:
        `El bordado mediría ${anchoLogoCm} cm sobre una prenda de ${anchoPrendaCm} cm de ` +
        "ancho: la medida no es creíble, no se dibuja.",
    };
  }

  const anchoPx = Math.max(ANCHO_MINIMO_PX, Math.round(anchoFotoPx * proporcion));

  return { ok: true, anchoPx, anchoPct: proporcion * 100 };
}
