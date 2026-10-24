import type { Eleccion, Partida } from "@/lib/calculo";
import {
  esGorra,
  huellaDelJuego,
  juegoDe,
  marcarBordadoEn,
  personalizadaAMano,
  replicarBordado,
} from "@/lib/bordado-para-todas";

export { huellaDelJuego, personalizadaAMano };

/* LAS PERSONALIZACIONES DEL PEDIDO (Diego, 2026-10-23) · puro.
 *
 * «La primera prenda personalizada es la PERSONALIZACIÓN 1; si personalicé otra
 * prenda diferente con otros logos, esa es la PERSONALIZACIÓN 2.» En la hoja
 * final cada prenda SIN personalización propia puede prender una de ellas
 * (interruptores excluyentes) y se le aplica con las reglas de familia de
 * `replicarBordado`: reparto por familia, manga corta sin puño, gorra fuera con
 * su leyenda, ajuste a la medida máxima.
 *
 * QUÉ ES UNA PERSONALIZACIÓN. El juego de una prenda personalizada A MANO:
 * posiciones + logotipo o texto + tamaño y técnica + medida + hilos. Dos
 * prendas con el mismo juego son la misma personalización. Se numeran por
 * orden de aparición en el pedido (el pedido no guarda hora de creación).
 *
 * A MANO vs. HEREDADA. Lo que pone «aplicar» queda marcado en la partida
 * (`Partida.aplicada`: de qué prenda vino y la huella de lo que se le puso).
 * Si después alguien la edita en el estudio, su huella deja de coincidir y la
 * prenda pasa a ser personalizada a mano: su juego es ya otra personalización.
 *
 * NO CAMBIA NINGÚN MONTO: los cargos, la digitalización (una sola partida) y el
 * JSON al NT salen de las elecciones que quedan, como siempre. */

export type Personalizacion = {
  /** 1, 2, 3… */
  numero: number;
  /** La primera prenda que la lleva a mano: de ella se replica. */
  origenId: string;
  /** Todas las prendas que la llevan a mano. */
  partidas: string[];
  huella: string;
  /** Los bordados del juego, para la miniatura (logotipo o texto). */
  disenos: Eleccion[];
};

/** ¿El bordado de esta prenda lo puso «aplicar» y nadie lo ha cambiado? */
export function esHeredada(p: Partida): boolean {
  return !!p.aplicada && p.aplicada.huella === huellaDelJuego(p);
}

/** Las personalizaciones distintas del pedido, numeradas por aparición. */
export function personalizacionesDelPedido(partidas: readonly Partida[]): Personalizacion[] {
  const lista: Personalizacion[] = [];
  for (const p of partidas) {
    if (!personalizadaAMano(p)) continue;
    const huella = huellaDelJuego(p);
    const ya = lista.find((x) => x.huella === huella);
    if (ya) {
      ya.partidas.push(p.id);
      continue;
    }
    const juego = juegoDe(p)!;
    lista.push({
      numero: lista.length + 1,
      origenId: p.id,
      partidas: [p.id],
      huella,
      disenos: Object.values(juego),
    });
  }
  return lista;
}

const disenosDe = (es: readonly Eleccion[]) =>
  [...new Set(es.map((e) => (e.logo ? `l:${e.logo}` : `t:${e.texto.texto.trim()}`)))]
    .sort()
    .join("|");

/** La personalización que lleva la prenda: la propia si es a mano, o la
 *  heredada (por la prenda de la que vino). null = ninguna. */
export function personalizacionDe(
  p: Partida,
  lista: readonly Personalizacion[],
): Personalizacion | null {
  if (personalizadaAMano(p)) return lista.find((x) => x.huella === huellaDelJuego(p)) ?? null;
  if (!esHeredada(p)) return null;
  /* Heredada de una prenda que DESPUÉS cambió de diseños (otro logotipo u
   * otro texto): ya no es esa personalización; ninguna sale prendida. Que el
   * origen ajuste medida o hilos después no la desconoce. */
  const per = lista.find((x) => x.partidas.includes(p.aplicada!.origenId)) ?? null;
  if (
    per &&
    p.aplicada!.huella !== "" &&
    disenosDe(Object.values(juegoDe(p) ?? {})) !== disenosDe(per.disenos)
  )
    return null;
  return per;
}

/** ¿Se le ofrecen los interruptores? Sin personalización propia y no gorra
 *  (la gorra queda fuera de «aplicar», con su leyenda). */
export function ofrecePersonalizaciones(p: Partida): boolean {
  return !personalizadaAMano(p) && !esGorra(p);
}

/** Prender (origenId) o apagar (null) una personalización en UNA prenda. Se
 *  aplica con `replicarBordado` sobre un pedido donde sólo el origen y esta
 *  prenda cuentan: así valen las mismas reglas de familia, y ninguna otra
 *  prenda se toca. Una prenda personalizada a mano no se toca nunca. */
export function aplicarPersonalizacionEn(
  partidas: readonly Partida[],
  partidaId: string,
  origenId: string | null,
): Partida[] {
  const destino = partidas.find((p) => p.id === partidaId);
  if (!destino || personalizadaAMano(destino)) return [...partidas];
  const limpia: Partida = (() => {
    const { aplicada: _a, noAplicado: _n, ...resto } = marcarBordadoEn(destino, false);
    return resto;
  })();
  if (!origenId) return partidas.map((p) => (p.id === partidaId ? limpia : p));
  const base = partidas.map((p) =>
    p.id === partidaId
      ? marcarBordadoEn(limpia, true)
      : p.id === origenId
        ? p
        : { ...p, llevaBordado: false },
  );
  const { partidas: nuevas } = replicarBordado(base, origenId);
  const puesta = nuevas.find((p) => p.id === partidaId) ?? limpia;
  return partidas.map((p) => (p.id === partidaId ? puesta : p));
}
