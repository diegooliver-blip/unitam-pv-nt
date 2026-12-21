import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import {
  fusionarIguales,
  gruposDe,
  llaveDelLogo,
  motivoPorTopeDeRenglones,
  renglonConGrupos,
  siguienteIdDeGrupo,
  type GrupoDePiezas,
} from "@/lib/personalizacion/grupos-de-piezas";

/* COMBINACIONES DE HILO («colorways», comentario 8) · puro · 2026-12-21.
 *
 * Un mismo logotipo puede bordarse con VARIOS juegos de hilo dentro del
 * pedido: «las CH en azul marino, las XL en blanco». Cada juego es una
 * `CombinacionDeHilos`; la tabla vive a nivel PEDIDO, por logotipo
 * (`CombinacionesDelPedido`, campo opcional del borrador y del store).
 *
 * CÓMO SE GUARDA EN CADA PIEZA. No hay entidad «pieza»: la unidad es un grupo
 * de N piezas de una talla (`GrupoDePiezas`). Cada elección lleva
 * `combinacionId?` (ausente = la BASE, la combinación implícita del logotipo)
 * y `mapaHilos`, que se DERIVA de la combinación al asignarla y sigue siendo
 * lo único que leen el PDF, la firma y el alta. Dos grupos con mapas distintos
 * tienen firmas distintas (`firmaDeElecciones` ya incluye `mapaHilos`), así
 * que no se fusionan y viajan como partidas distintas del NT; `combinacionId`
 * NO entra en la firma (un pedido sin combinaciones conserva todo byte a byte).
 *
 * ── LOS TRES ESCRITORES QUE HOY FUERZAN «UN LOGOTIPO = UN JUEGO DE HILOS» ──
 * No se tocaron (lo hace el equipo del comentario 8). Cómo deben relajarse:
 *
 *  1. `src/components/flujo/paso3/Logo.tsx` · `parcharLogotipo` (≈2127): al
 *     cambiar hilos parcha TODA elección con el mismo logotipo. Debe parchar
 *     sólo las de «mismo logotipo Y misma combinación» (`mismaCombinacion`), y
 *     si lo que se edita es una combinación con id, escribir además su
 *     `mapaHilos` en la tabla (`conMapaDeCombinacion`).
 *  2. `src/lib/pedido-erp.tsx` · `setEleccion` (≈760-782): propaga
 *     `parche.mapaHilos` a los grupos apartados con el mismo `logo`. La
 *     condición `x.logo !== siguiente.logo` debe volverse
 *     `!mismaCombinacion(x, siguiente)`.
 *  3. `src/lib/hilo-por-prenda.ts` (≈71-89): iguala los hilos de la prenda por
 *     logotipo con `conTodosLosJuegos`. Mismo cambio: sólo los juegos cuya
 *     elección es de la misma combinación.
 *
 * En los tres, al cambiar `mapaHilos` sigue aplicando lo de hoy:
 * `conRecodificacionPorCambio` y `generado = false` (aquí `generado` ya se
 * apaga; la recodificación es del store porque depende de la técnica).
 *
 * SELECCIÓN DE PIEZAS. Las piezas de una talla se numeran 1…cantidad en el
 * orden de sus grupos (g1 primero). El número es POSICIONAL, no una identidad:
 * después de separar o fusionar, la pieza 4 puede ser otra. La pantalla debe
 * pedir la selección sobre lo que se ve en ese momento. */

export type MapaDeHilosDeCombinacion = NonNullable<Eleccion["mapaHilos"]>;

export type CombinacionDeHilos = {
  /** «c1», «c2»…: único dentro de su logotipo. La base no tiene id. */
  id: string;
  nombre: string;
  mapaHilos: MapaDeHilosDeCombinacion;
};

/** llave del logotipo (`llaveDelLogotipo`) → sus combinaciones, sin la base. */
export type CombinacionesDelPedido = Record<string, CombinacionDeHilos[]>;

export type PedidoConCombinaciones = {
  partidas: readonly Partida[];
  combinaciones?: CombinacionesDelPedido | undefined;
};

/** La llave con que la tabla nombra un logotipo (la misma de las letras A, B, C). */
export const llaveDelLogotipo = (e: Eleccion): string => llaveDelLogo(e);

const esDelLogo = (e: Eleccion | undefined, logo: string): e is Eleccion =>
  Boolean(e && !e.sinPosicion && e.modo !== "texto" && e.logo && llaveDelLogo(e) === logo);

/** ¿Dos elecciones son del mismo logotipo Y de la misma combinación? */
export const mismaCombinacion = (a: Eleccion, b: Eleccion): boolean =>
  llaveDelLogo(a) === llaveDelLogo(b) && (a.combinacionId ?? "") === (b.combinacionId ?? "");

/* ── La tabla ──────────────────────────────────────────────────────────── */

export function crearCombinacion(
  tabla: CombinacionesDelPedido,
  logo: string,
  nombre: string,
  mapaHilos: MapaDeHilosDeCombinacion,
): { tabla: CombinacionesDelPedido; id: string } {
  const lista = tabla[logo] ?? [];
  const n = Math.max(0, ...lista.map((c) => Number(/^c(\d+)$/.exec(c.id)?.[1] ?? 0))) + 1;
  const id = `c${n}`;
  const limpio = nombre.trim() || `Combinación ${n + 1}`;
  return { tabla: { ...tabla, [logo]: [...lista, { id, nombre: limpio, mapaHilos }] }, id };
}

export function renombrarCombinacion(
  tabla: CombinacionesDelPedido,
  logo: string,
  id: string,
  nombre: string,
): CombinacionesDelPedido {
  const lista = tabla[logo];
  const limpio = nombre.trim();
  if (!limpio || !lista?.some((c) => c.id === id && c.nombre !== limpio)) return tabla;
  return { ...tabla, [logo]: lista.map((c) => (c.id === id ? { ...c, nombre: limpio } : c)) };
}

export const combinacionDe = (
  tabla: CombinacionesDelPedido | undefined,
  logo: string,
  id: string | null | undefined,
): CombinacionDeHilos | undefined => (id ? tabla?.[logo]?.find((c) => c.id === id) : undefined);

/* ── Quién usa qué ─────────────────────────────────────────────────────── */

export type UsoDeCombinacion = {
  partidaId: string;
  sku: string;
  talla: string;
  grupoId: string;
  posicion: string;
  piezas: number;
};

/** Las piezas que llevan ESTA combinación del logotipo (`null` = la base). */
export function piezasConCombinacion(
  partidas: readonly Partida[],
  logo: string,
  id: string | null,
): UsoDeCombinacion[] {
  const usos: UsoDeCombinacion[] = [];
  for (const p of partidas)
    for (const r of p.renglones)
      for (const g of gruposDe(r))
        for (const [posicion, e] of Object.entries(g.elecciones))
          if (esDelLogo(e, logo) && (e.combinacionId ?? null) === id)
            usos.push({
              partidaId: p.id,
              sku: r.sku,
              talla: r.talla,
              grupoId: g.id,
              posicion,
              piezas: g.cantidad,
            });
  return usos;
}

/** El juego de hilos de la BASE del logotipo: el de cualquier pieza que la
 *  use. `undefined` si ninguna pieza va con la base (o la base son los hilos
 *  de origen del logotipo, sin mapa). */
export function mapaDeLaBase(
  partidas: readonly Partida[],
  logo: string,
): MapaDeHilosDeCombinacion | undefined {
  for (const p of partidas)
    for (const r of p.renglones)
      for (const g of gruposDe(r))
        for (const e of Object.values(g.elecciones))
          if (esDelLogo(e, logo) && !e.combinacionId && e.mapaHilos) return e.mapaHilos;
  return undefined;
}

/* ── Escribir en las piezas ────────────────────────────────────────────── */

const igual = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** El juego con la combinación puesta en cada elección del logotipo; EL MISMO
 *  objeto si ya la traía. */
function juegoCon(
  elecciones: Record<string, Eleccion>,
  logo: string,
  id: string | null,
  mapa: MapaDeHilosDeCombinacion | undefined,
  solo?: (e: Eleccion) => boolean,
): Record<string, Eleccion> {
  let cambio = false;
  const juego = Object.fromEntries(
    Object.entries(elecciones).map(([pos, e]) => {
      if (!esDelLogo(e, logo) || (solo && !solo(e))) return [pos, e];
      if ((e.combinacionId ?? null) === id && igual(e.mapaHilos, mapa)) return [pos, e];
      cambio = true;
      const { combinacionId: _c, mapaHilos: _m, ...resto } = e;
      return [
        pos,
        {
          ...resto,
          ...(mapa !== undefined ? { mapaHilos: mapa } : {}),
          ...(id ? { combinacionId: id } : {}),
          generado: igual(e.mapaHilos, mapa) ? e.generado : false,
        } as Eleccion,
      ];
    }),
  );
  return cambio ? juego : elecciones;
}

const llevaElLogo = (elecciones: Record<string, Eleccion>, logo: string): boolean =>
  Object.values(elecciones).some((e) => esDelLogo(e, logo));

/** Todas las elecciones del pedido que cumplen `solo`, con (id, mapa). */
function reescribir(
  partidas: readonly Partida[],
  logo: string,
  id: string | null,
  mapa: MapaDeHilosDeCombinacion | undefined,
  solo: (e: Eleccion) => boolean,
): Partida[] {
  let cambio = false;
  const nuevas = partidas.map((p) => {
    let cambioP = false;
    const renglones = p.renglones.map((r) => {
      const grupos = gruposDe(r);
      if (grupos.length === 0) return r;
      const con = grupos.map((g) => {
        const juego = juegoCon(g.elecciones, logo, id, mapa, solo);
        return juego === g.elecciones ? g : { ...g, elecciones: juego };
      });
      if (con.every((g, i) => g === grupos[i])) return r;
      cambioP = true;
      return fusionarIguales(renglonConGrupos(r, con, con.find((g) => g.activo)!.id));
    });
    if (!cambioP) return p;
    cambio = true;
    return { ...p, renglones };
  });
  return cambio ? nuevas : (partidas as Partida[]);
}

/** CAMBIAR LOS HILOS DE UNA COMBINACIÓN ya creada: la tabla y todas las piezas
 *  que la llevan. */
export function conMapaDeCombinacion(
  pedido: PedidoConCombinaciones,
  logo: string,
  id: string,
  mapaHilos: MapaDeHilosDeCombinacion,
): { partidas: Partida[]; combinaciones: CombinacionesDelPedido } {
  const tabla = pedido.combinaciones ?? {};
  if (!combinacionDe(tabla, logo, id))
    return { partidas: pedido.partidas as Partida[], combinaciones: tabla };
  return {
    combinaciones: {
      ...tabla,
      [logo]: tabla[logo]!.map((c) => (c.id === id ? { ...c, mapaHilos } : c)),
    },
    partidas: reescribir(pedido.partidas, logo, id, mapaHilos, (e) => e.combinacionId === id),
  };
}

/** BORRAR una combinación: sale de la tabla y sus piezas vuelven a la base. */
export function borrarCombinacion(
  pedido: PedidoConCombinaciones,
  logo: string,
  id: string,
): { partidas: Partida[]; combinaciones: CombinacionesDelPedido; piezas: UsoDeCombinacion[] } {
  const tabla = pedido.combinaciones ?? {};
  const piezas = piezasConCombinacion(pedido.partidas, logo, id);
  const lista = (tabla[logo] ?? []).filter((c) => c.id !== id);
  const { [logo]: _fuera, ...resto } = tabla;
  return {
    combinaciones: lista.length > 0 ? { ...resto, [logo]: lista } : resto,
    partidas: reescribir(
      pedido.partidas,
      logo,
      null,
      mapaDeLaBase(pedido.partidas, logo),
      (e) => e.combinacionId === id,
    ),
    piezas,
  };
}

/** CAMBIAR LA BASE: el juego de hilos de toda pieza del logotipo que no lleva
 *  una combinación con id. Devuelve QUÉ piezas la usan (las que cambian). */
export function cambiarLaBase(
  pedido: PedidoConCombinaciones,
  logo: string,
  mapaHilos: MapaDeHilosDeCombinacion,
): { partidas: Partida[]; piezas: UsoDeCombinacion[] } {
  return {
    piezas: piezasConCombinacion(pedido.partidas, logo, null),
    partidas: reescribir(pedido.partidas, logo, null, mapaHilos, (e) => !e.combinacionId),
  };
}

/* ── Aplicar a una selección de piezas ─────────────────────────────────── */

export type SeleccionDePiezas =
  /** Todas las piezas del pedido que llevan el logotipo. */
  | { tipo: "todas" }
  /** Todas las de una talla («CH»), en cualquier prenda. */
  | { tipo: "talla"; talla: string; partidaId?: string }
  /** Todas las de un color de prenda (`Partida.color`). */
  | { tipo: "color"; color: string }
  /** Las piezas `desde`…`hasta` (1 = la primera) de UNA talla. */
  | { tipo: "rango"; partidaId: string; sku: string; desde: number; hasta: number }
  /** Piezas sueltas de UNA talla, por su número (1 = la primera). */
  | { tipo: "piezas"; partidaId: string; sku: string; piezas: readonly number[] };

/** Los números de pieza (1…cantidad) de este renglón que caen en la selección;
 *  `"todas"` evita armar la lista cuando es la talla entera. */
function elegidas(p: Partida, r: RenglonTalla, s: SeleccionDePiezas): "todas" | Set<number> | null {
  switch (s.tipo) {
    case "todas":
      return "todas";
    case "talla":
      return r.talla === s.talla && (!s.partidaId || s.partidaId === p.id) ? "todas" : null;
    case "color":
      return p.color.trim().toUpperCase() === s.color.trim().toUpperCase() ? "todas" : null;
    case "rango": {
      if (p.id !== s.partidaId || r.sku !== s.sku) return null;
      const set = new Set<number>();
      for (let i = Math.max(1, Math.floor(s.desde)); i <= Math.min(r.cantidad, s.hasta); i += 1)
        set.add(i);
      return set;
    }
    case "piezas":
      if (p.id !== s.partidaId || r.sku !== s.sku) return null;
      return new Set(s.piezas.filter((n) => Number.isInteger(n) && n >= 1 && n <= r.cantidad));
  }
}

export type ResultadoDeAplicar = {
  /** Las MISMAS partidas (misma referencia) si nada cambió. */
  partidas: Partida[];
  /** Piezas a las que se les cambió la combinación. */
  piezas: number;
  /** Piezas elegidas que no llevan ese logotipo (no se tocaron). */
  sinElLogo: number;
  /** Lo que hay que decir: la combinación no existe, o una prenda pasó del
   *  tope de renglones (`motivoPorTopeDeRenglones`). Nunca lanza. */
  avisos: string[];
};

/** PONER una combinación (`null` = la base) a una selección de piezas. Separa
 *  el grupo cuando sólo algunas de sus piezas están elegidas y vuelve a
 *  fusionar los que queden iguales, sola. */
export function aplicarCombinacion(
  pedido: PedidoConCombinaciones,
  seleccion: SeleccionDePiezas,
  combinacionId: string | null,
  logo: string,
): ResultadoDeAplicar {
  const mismas = pedido.partidas as Partida[];
  const combo = combinacionDe(pedido.combinaciones, logo, combinacionId);
  if (combinacionId && !combo)
    return {
      partidas: mismas,
      piezas: 0,
      sinElLogo: 0,
      avisos: [`La combinación ${combinacionId} no existe para ese logotipo.`],
    };
  const mapa = combo ? combo.mapaHilos : mapaDeLaBase(pedido.partidas, logo);
  let piezas = 0;
  let sinElLogo = 0;
  let cambio = false;
  const partidas = mismas.map((p) => {
    let cambioP = false;
    const renglones = p.renglones.map((r) => {
      const s = r.cantidad > 0 ? elegidas(p, r, seleccion) : null;
      if (!s || (s !== "todas" && s.size === 0)) return r;
      const grupos = gruposDe(r);
      const salida: GrupoDePiezas[] = [];
      let activoId = grupos.find((g) => g.activo)!.id;
      let proximo = Number(siguienteIdDeGrupo(r).slice(1));
      let desde = 1;
      let tocado = false;
      for (const g of grupos) {
        const hasta = desde + g.cantidad - 1;
        let k = g.cantidad;
        if (s !== "todas") {
          k = 0;
          for (const n of s) if (n >= desde && n <= hasta) k += 1;
        }
        desde = hasta + 1;
        if (k === 0) {
          salida.push(g);
          continue;
        }
        if (!llevaElLogo(g.elecciones, logo)) {
          sinElLogo += k;
          salida.push(g);
          continue;
        }
        const juego = juegoCon(g.elecciones, logo, combinacionId, mapa);
        if (juego === g.elecciones) {
          salida.push(g);
          continue;
        }
        tocado = true;
        piezas += k;
        if (k === g.cantidad) salida.push({ ...g, elecciones: juego });
        else {
          /* Sólo algunas: el grupo se parte; las elegidas se van a uno nuevo
           * con el juego copiado y la combinación puesta. */
          salida.push({ ...g, cantidad: g.cantidad - k });
          const { id: _i, cantidad: _n, elecciones: _e, ...propio } = g as GrupoDePiezas;
          salida.push({ ...propio, id: `g${proximo}`, cantidad: k, elecciones: juego });
          proximo += 1;
        }
      }
      if (!tocado) return r;
      cambioP = true;
      if (!salida.some((g) => g.id === activoId)) activoId = salida[0]!.id;
      return fusionarIguales(renglonConGrupos(r, salida, activoId));
    });
    if (!cambioP) return p;
    cambio = true;
    return { ...p, renglones };
  });
  const avisos = cambio
    ? partidas.flatMap((p) => {
        const m = motivoPorTopeDeRenglones(p);
        return m ? [m] : [];
      })
    : [];
  return { partidas: cambio ? partidas : mismas, piezas, sinElLogo, avisos };
}
