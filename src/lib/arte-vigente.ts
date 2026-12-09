/* EL ARTE VIGENTE DEL LOGOTIPO (2026-11-17, orden de Diego: «necesito que
 * SIEMPRE funcione»).
 *
 * El mismo logotipo salía con dos artes distintos según el reloj (v77, ~1 de
 * cada 5): la vía HD (DEFINIDO 2026-10-07) cambia el arte rápido del ajuste
 * (al ras, sin alfa) por la HD ×4 con alfa, pero sólo en las elecciones que YA
 * existían cuando llegó. Una elección creada después —la posición asignada en
 * el estudio copiando el arte de un render anterior, un borrador, «a todas las
 * prendas»— nacía con el arte rápido y nadie la volvía a tocar.
 *
 * Aquí el cambio deja de ser un evento y pasa a ser una REGLA del pedido:
 * «el arte X ya se sustituyó por Y». Toda elección sin generar que lleve X,
 * exista ya o se cree después, lleva Y. Puro y sin React: lo aplica el
 * proveedor del pedido (`pedido-erp.tsx`) y lo prueba
 * `evals/datos/reglas-arte-vigente.ts` en todos los órdenes de llegada. */
import type { ArteHD } from "@/lib/logo-hd";
import type { Eleccion, Partida } from "@/lib/calculo";
import { conTodosLosJuegos } from "@/lib/personalizacion/grupos-de-piezas";

/** Lo que cambia en una elección cuyo arte se sustituyó. */
export type ParcheDeArte = {
  /** El arte nuevo (dataURL): el que ve la prenda y el que va al NT. */
  logoNombre: string;
  /** La HD que lo produjo, para `arte.hd`. */
  hd?: ArteHD;
  /** El PNG sin fondo de la HD, para `arte.fondoBase`. */
  fondoBase?: string;
};

/** arte anterior → lo que lo sustituye. Siempre colapsado: un solo salto. */
export type Sustituciones = Map<string, ParcheDeArte>;

/** Anota que `anterior` ya es `parche.logoNombre`. Las cadenas se colapsan
 *  (A→B y luego B→C deja A→C y B→C) y la vigente nunca es llave: no hay ciclos. */
export function registrarSustitucion(
  m: Sustituciones,
  anterior: string,
  parche: ParcheDeArte,
): void {
  if (!anterior || !parche.logoNombre || anterior === parche.logoNombre) return;
  for (const [k, v] of m) if (v.logoNombre === anterior) m.set(k, { ...v, ...parche });
  m.set(anterior, parche);
  m.delete(parche.logoNombre);
}

/** La elección con su arte vigente. Una elección generada no se toca: cambiar
 *  su arte tiraría la firma (misma regla que la vía HD). */
export function eleccionVigente(e: Eleccion, m: Sustituciones): Eleccion {
  if (e.generado || !e.logoNombre) return e;
  const p = m.get(e.logoNombre);
  if (!p) return e;
  const arte =
    e.arte && (p.hd || p.fondoBase)
      ? {
          ...e.arte,
          ...(p.hd ? { hd: p.hd } : {}),
          ...(p.fondoBase ? { fondoBase: p.fondoBase } : {}),
        }
      : e.arte;
  return { ...e, logoNombre: p.logoNombre, ...(arte ? { arte } : {}) };
}

/** Las partidas con el arte vigente en cada elección. Devuelve el MISMO
 *  arreglo si nada cambió (para no provocar otro render). */
export function conArteVigente(partidas: Partida[], m: Sustituciones): Partida[] {
  if (m.size === 0) return partidas;
  let alguna = false;
  const ps = partidas.map((p) => {
    let toco = false;
    const renglones = p.renglones.map((r) => {
      /* Todos los grupos de piezas de la talla (2026-12-09), no sólo el activo. */
      const nuevo = conTodosLosJuegos(r, (juego) => {
        let enEste = false;
        const elecciones = Object.fromEntries(
          Object.entries(juego).map(([k, e]) => {
            const v = eleccionVigente(e, m);
            if (v !== e) enEste = true;
            return [k, v];
          }),
        );
        return enEste ? elecciones : juego;
      });
      if (nuevo !== r) toco = true;
      return nuevo;
    });
    if (!toco) return p;
    alguna = true;
    return { ...p, renglones };
  });
  return alguna ? ps : partidas;
}
