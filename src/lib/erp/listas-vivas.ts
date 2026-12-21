import { listaValida, type Lista } from "@/lib/precios";
import { listaInicialDelCliente } from "@/lib/erp/listas-del-cliente";

/* LAS LISTAS VIVAS GANAN A LA FICHA · puro (comentario 13, 2026-12-21).
 *
 * Al elegir un cliente salen DOS preguntas al bridge a la vez:
 *   · sus listas (`/clientes/:clave/listas`): `fncClasifCli` en vivo, la misma
 *     prioridad con que el ERP juzga el guardado;
 *   · su ficha (`cliente()`): CUSTPRIORITY a secas, y de ahí unas listas por la
 *     regla local.
 * Las dos escribían `listasHabilitadas`: si la ficha llegaba DESPUÉS, pisaba
 * las listas vivas y un cliente que `fncClasifCli` sube a distribuidor se
 * quedaba sin DISTRIBUIDOR según el orden de llegada. Ahora lo vivo gana,
 * llegue en el orden que llegue. */

export type ParcheDeListas = {
  listasHabilitadas: Lista[];
  prioridad: number | null;
  lista: Lista;
};

export type ListasVivas = { clave: string; parche: ParcheDeListas };

/** El parche de listas que deja la respuesta viva, o `null` si no trae listas. */
export function parcheDeListasVivas(
  datos: { habilitadas: readonly string[]; prioridad: number; preferida: string },
  preferidaFicha: string | null,
): ParcheDeListas | null {
  const habilitadas = [...new Set(datos.habilitadas.map((l) => listaValida(l)))];
  if (habilitadas.length === 0) return null;
  return {
    listasHabilitadas: habilitadas,
    prioridad: datos.prioridad,
    lista: listaInicialDelCliente(datos.preferida || preferidaFicha, habilitadas),
  };
}

/** El parche de la ficha, sin pisar las listas vivas de ESE cliente si ya
 *  llegaron. Las de otro cliente no cuentan. */
export function fichaSinPisarListas<P extends object>(
  parcheDeFicha: P,
  vivas: ListasVivas | null,
  clave: string,
): P {
  return vivas && vivas.clave === clave ? { ...parcheDeFicha, ...vivas.parche } : parcheDeFicha;
}
