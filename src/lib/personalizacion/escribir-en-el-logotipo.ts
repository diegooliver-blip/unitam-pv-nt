import type { Eleccion, Partida } from "@/lib/calculo";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { conTodosLosJuegos } from "@/lib/personalizacion/grupos-de-piezas";

/* LO QUE ES DEL LOGOTIPO SE ESCRIBE EN TODOS SUS USOS · puro (2026-12-09).
 *
 * Los datos del alta de un logotipo nuevo (descripción, tela de muestra) y el
 * cierre de su solicitud (`solicitudCerrada`) no son de una talla ni de un grupo
 * de piezas: son del LOGOTIPO. Antes el cierre los escribía con `setEleccion`
 * talla por talla, que sólo llega al grupo ACTIVO (`r.elecciones`): un logotipo
 * nuevo en un grupo apartado dejaba el cierre bloqueado hasta que alguien
 * «activara» ese grupo en el estudio.
 *
 * Esto recorre TODOS los juegos de TODAS las tallas (el activo, los apartados,
 * los que hoy no caben y las tallas en 0) y le pone el parche a cada elección
 * que `esEste` reconozca. `parcheDe` recibe la elección para los parches que
 * dependen de ella (la tela vive dentro de SU `arte`); devolver `null` la deja
 * igual. `asentar` es el mismo remate que da `setEleccion` (recodificación,
 * `generado`). Si nada cambia devuelve LAS MISMAS partidas.
 * Lo fija `evals/datos/reglas-grupos-en-la-firma.ts`. */
export function conParcheEnElLogotipo(
  partidas: readonly Partida[],
  esEste: (e: Eleccion) => boolean,
  parcheDe: (e: Eleccion) => Partial<Eleccion> | null,
  asentar: (previa: Eleccion, siguiente: Eleccion, posicion: string) => Eleccion = (_p, s) => s,
): Partida[] {
  let alguna = false;
  const nuevas = partidas.map((p) => {
    let toco = false;
    const renglones = p.renglones.map((r) =>
      conTodosLosJuegos(r, (juego) => {
        let cambio = false;
        const siguiente = Object.fromEntries(
          Object.entries(juego).map(([posicion, e]) => {
            if (!esEste(e)) return [posicion, e];
            const parche = parcheDe(e);
            if (!parche) return [posicion, e];
            cambio = true;
            return [posicion, asentar(e, { ...e, ...parche }, posicion)];
          }),
        );
        if (!cambio) return juego;
        toco = true;
        return siguiente;
      }),
    );
    if (!toco) return p;
    alguna = true;
    return { ...p, renglones };
  });
  return alguna ? nuevas : (partidas as Partida[]);
}

/* ── EL MISMO LOGOTIPO NUEVO, EN TODO EL PEDIDO ──────────────────────────
 *
 * La identidad con la que el plan junta un logotipo nuevo (`plan-json.ts` la
 * reexporta de aquí): el MISMO arte, tamaño y técnica en varias tallas, grupos
 * o prendas es UNA sola alta, o sea UNA clave en el NT con UNA imagen y UN
 * juego de hilos. Vive aquí, sin dependencias, para que la pantalla la use sin
 * arrastrar el plan. */
/* COMBINACIONES DE HILO (comentario 8, 2026-12-21): cada combinación con id es
 * SU PROPIA clave en el NT (un alta con sus hilos y su imagen recoloreada), así
 * que entra en la identidad. La BASE no tiene id y conserva la llave de siempre:
 * un pedido sin combinaciones no cambia en nada. */
export const llaveDelLogoNuevo = (e: Eleccion) =>
  `${e.logoNombre}::${e.tamano}::${e.tipo}${e.combinacionId ? `::${e.combinacionId}` : ""}`;

export const esLogoNuevo = (e: Eleccion) => Boolean(e.arteDelCliente) && e.modo === "imagen";

/** ¿Es el mismo logotipo nuevo que `referencia`? Nunca un logotipo del
 *  catálogo, un texto, ni el mismo arte a otro tamaño o técnica. */
export const esElMismoLogoNuevo =
  (referencia: Eleccion) =>
  (e: Eleccion): boolean =>
    esLogoNuevo(referencia) &&
    esLogoNuevo(e) &&
    llaveDelLogoNuevo(e) === llaveDelLogoNuevo(referencia);

/** El parche de hilos para un uso: `null` si ya trae ese mapa. */
export const parcheDeMapa =
  (mapa: MapaDeHilos) =>
  (e: Eleccion): Partial<Eleccion> | null =>
    e.mapaHilos === mapa ? null : { mapaHilos: mapa };

/** EL HILO ELEGIDO EN EL ESTUDIO VALE PARA ESE LOGOTIPO EN TODO EL PEDIDO
 *  (Diego, 2026-12-09); desde el 2026-12-21, en todas las piezas de la MISMA
 *  combinación de hilos (`llaveDelLogoNuevo` ya la incluye). Antes el estudio lo guardaba sólo en la prenda (y el
 *  grupo de piezas) abierta, y el alta toma el mapa del PRIMER uso que lo
 *  traiga: con el mismo logotipo en una prenda anterior, al NT viajaban los
 *  hilos de antes. Lo fija `evals/datos/reglas-imagen-al-nt.ts` (sección 6). */
export function conMapaEnElLogotipo(
  partidas: readonly Partida[],
  referencia: Eleccion,
  mapa: MapaDeHilos,
): Partida[] {
  return conParcheEnElLogotipo(partidas, esElMismoLogoNuevo(referencia), parcheDeMapa(mapa));
}
