import type { Eleccion, Partida } from "@/lib/calculo";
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
