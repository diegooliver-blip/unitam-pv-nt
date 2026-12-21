import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import {
  conModeloNuevo,
  conTalla,
  modeloBase,
  prendaDe,
  variantesDelModelo,
} from "@/lib/edicion-pedido";
import {
  fusionarIguales,
  gruposDe,
  mangaDeGrupo,
  renglonConGrupos,
  siguienteIdDeGrupo,
  type GrupoDePiezas,
} from "@/lib/personalizacion/grupos-de-piezas";

/* MOVER PIEZAS (comentario 17, «personalizar pieza») · puro · 2026-12-21.
 *
 * «De las 10 CH, 2 eran XL» o «3 de éstas van en el otro color»: se RESTAN N
 * piezas de un grupo y se SUMAN en otra talla de la misma prenda, o en otra
 * prenda (otro modelo o color), llevándose su juego de bordados y su manga.
 *
 *  · Otra talla de la misma prenda: `conTalla` la agrega si no está; las
 *    piezas llegan como un grupo con el juego copiado y se fusionan con las
 *    que ya estén iguales.
 *  · Otro modelo/color: si el pedido ya trae esa prenda, se suman ahí; si no,
 *    se clona la partida con sólo esas piezas y `conModeloNuevo` la pasa al
 *    modelo nuevo (precio de la lista, existencia sin verificar).
 *
 * Nunca lanza: lo que no se puede (la talla no existe en el modelo destino, N
 * fuera de rango) deja el pedido IGUAL y lo dice en `avisos`. Los montos no se
 * calculan aquí. La firma del pedido la tira quien escribe el resultado. */

export type OrigenDePiezas = {
  partidaId: string;
  sku: string;
  /** El grupo del que salen. Ausente = el activo de esa talla. */
  grupoId?: string;
};

export type DestinoDePiezas = {
  /** SKU del modelo destino (con o sin color). Ausente = el mismo. */
  modelo?: string;
  /** Nombre del color entre las variantes del modelo. Ausente = el mismo. */
  color?: string;
  /** Ausente = la misma talla (sólo tiene sentido con otro modelo o color). */
  talla?: string;
};

export type ResultadoDeMover = {
  /** Las MISMAS partidas (misma referencia) si no se movió nada. */
  partidas: Partida[];
  movidas: number;
  /** Dónde quedaron, para enfocar la pantalla. */
  destino?: { partidaId: string; sku: string };
  avisos: string[];
};

const copia = (juego: Record<string, Eleccion>): Record<string, Eleccion> =>
  Object.fromEntries(Object.entries(juego).map(([k, e]) => [k, { ...e, generado: false }]));

/** SUMA `n` piezas con `juego` y esa manga a la talla de la partida. `null`
 *  si la talla no existe en la partida. */
function sumar(
  p: Partida,
  talla: string,
  n: number,
  juego: Record<string, Eleccion>,
  manga: ReturnType<typeof mangaDeGrupo>,
): { partida: Partida; sku: string } | null {
  const r = p.renglones.find((x) => x.talla === talla);
  if (!r) return null;
  let nuevo: RenglonTalla;
  if (r.cantidad <= 0 && !r.grupos?.length) {
    /* La talla estaba vacía: las piezas que llegan SON la talla. */
    nuevo = { ...r, cantidad: n, elecciones: juego, manga: manga.manga, recorte: manga.recorte };
  } else {
    const conPiezas = { ...r, cantidad: r.cantidad + n };
    const grupos = gruposDe(r);
    const llega: GrupoDePiezas = {
      id: siguienteIdDeGrupo(r),
      cantidad: n,
      elecciones: juego,
      manga: manga.manga,
      recorte: manga.recorte,
    };
    nuevo = fusionarIguales(
      renglonConGrupos(conPiezas, [...grupos, llega], grupos.find((g) => g.activo)?.id ?? llega.id),
    );
  }
  return {
    partida: { ...p, renglones: p.renglones.map((x) => (x === r ? nuevo : x)) },
    sku: nuevo.sku,
  };
}

/** RESTA `n` piezas del grupo. Si el grupo se queda sin piezas, desaparece; si
 *  era el único de la talla, la talla queda en 0 con su juego (como cuando el
 *  carrito la baja a 0). */
function restar(r: RenglonTalla, grupoId: string, n: number): RenglonTalla {
  const grupos = gruposDe(r);
  const menos = { ...r, cantidad: r.cantidad - n };
  if (grupos.length <= 1) return menos;
  const quedan = grupos
    .map((g) => (g.id === grupoId ? { ...g, cantidad: g.cantidad - n } : g))
    .filter((g) => g.cantidad >= 1);
  const activo = quedan.find((g) => g.activo) ?? quedan[0]!;
  return renglonConGrupos(menos, quedan, activo.id);
}

export function moverPiezas(
  pedido: { partidas: readonly Partida[] },
  origen: OrigenDePiezas,
  n: number,
  destino: DestinoDePiezas,
): ResultadoDeMover {
  const mismas = pedido.partidas as Partida[];
  const nada = (aviso: string): ResultadoDeMover => ({
    partidas: mismas,
    movidas: 0,
    avisos: [aviso],
  });
  const p = mismas.find((x) => x.id === origen.partidaId);
  const r = p?.renglones.find((x) => x.sku === origen.sku);
  if (!p || !r) return nada("No se encontró la talla de la que salen las piezas.");
  const g = gruposDe(r).find((x) => (origen.grupoId ? x.id === origen.grupoId : x.activo));
  if (!g) return nada("No se encontró el grupo de piezas.");
  if (!Number.isInteger(n) || n < 1 || n > g.cantidad)
    return nada(`Ese grupo tiene ${g.cantidad} ${g.cantidad === 1 ? "pieza" : "piezas"}.`);
  const talla = destino.talla ?? r.talla;
  const manga = mangaDeGrupo(r, g);
  const juego = copia(g.elecciones);

  /* ¿A qué prenda van? */
  let prenda = destino.modelo ? prendaDe(destino.modelo) : undefined;
  if (destino.modelo && !prenda) {
    const variantes = variantesDelModelo(destino.modelo);
    prenda =
      variantes.find((v) => v.sku === destino.modelo) ?? (destino.color ? undefined : variantes[0]);
  }
  if (destino.color) {
    const c = destino.color.trim().toUpperCase();
    prenda = variantesDelModelo(prenda?.sku ?? destino.modelo ?? p.modelo).find(
      (v) => v.color.trim().toUpperCase() === c,
    );
    if (!prenda) return nada(`El modelo no tiene el color ${destino.color}.`);
  }
  if (destino.modelo && !prenda) return nada(`El modelo ${destino.modelo} no está en el catálogo.`);
  const otraPrenda = prenda !== undefined && prenda.sku !== p.modelo;

  if (!otraPrenda) {
    if (talla === r.talla) return nada("Las piezas ya están en esa talla.");
    /* Primero se resta, luego se suma: la talla destino se agrega si falta. */
    const sin = { ...p, renglones: p.renglones.map((x) => (x === r ? restar(r, g.id, n) : x)) };
    const conLaTalla = sin.renglones.some((x) => x.talla === talla) ? sin : conTalla(sin, talla, 0);
    const suma = sumar(conLaTalla, talla, n, juego, manga);
    if (!suma) return nada(`La talla ${talla} no existe en este modelo.`);
    return {
      partidas: mismas.map((x) => (x === p ? suma.partida : x)),
      movidas: n,
      destino: { partidaId: p.id, sku: suma.sku },
      avisos: [],
    };
  }

  /* Otra prenda. Si ya está en el pedido (misma lista), se suma ahí. */
  const sinOrigen = { ...p, renglones: p.renglones.map((x) => (x === r ? restar(r, g.id, n) : x)) };
  const ya = mismas.find((x) => x.id !== p.id && x.modelo === prenda!.sku && x.lista === p.lista);
  if (ya) {
    const conLaTalla = ya.renglones.some((x) => x.talla === talla) ? ya : conTalla(ya, talla, 0);
    const suma = sumar(conLaTalla, talla, n, juego, manga);
    if (!suma) return nada(`La talla ${talla} no existe en ${prenda!.descripcion}.`);
    return {
      partidas: mismas.map((x) => (x === p ? sinOrigen : x === ya ? suma.partida : x)),
      movidas: n,
      destino: { partidaId: ya.id, sku: suma.sku },
      avisos: [],
    };
  }
  /* La partida CLONADA con sólo esas piezas, pasada al modelo nuevo. */
  let k = 2;
  while (mismas.some((x) => x.id === `${p.id}-m${k}`)) k += 1;
  const id = `${p.id}-m${k}`;
  const { grupoEnEdicion: _c, aplicada: _a, noAplicado: _n, ...molde } = p;
  const { grupos: _g, grupoActivo: _ga, mangaDelActivo: _m, recorteDelActivo: _rc, ...base } = r;
  const clon: Partida = {
    ...molde,
    id,
    grupo: p.grupo === p.id ? id : p.grupo,
    renglones: [
      {
        ...base,
        talla,
        cantidad: n,
        elecciones: juego,
        manga: manga.manga,
        recorte: manga.recorte,
      },
    ],
  };
  const cambio = conModeloNuevo(clon, prenda!);
  if (cambio.tallasSinLugar.length > 0)
    return nada(`La talla ${talla} no existe en ${prenda!.descripcion}.`);
  const i = mismas.indexOf(p);
  return {
    partidas: [...mismas.slice(0, i), sinOrigen, cambio.partida, ...mismas.slice(i + 1)],
    movidas: n,
    destino: { partidaId: id, sku: cambio.partida.renglones[0]?.sku ?? "" },
    avisos:
      modeloBase(prenda!.sku) === modeloBase(p.modelo)
        ? []
        : ["Es otro modelo: revisa que las posiciones del bordado existan en esa prenda."],
  };
}
