import { listasDelEncabezado } from "@/lib/erp/listas-del-cliente";
import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import { bordadosDeRenglon } from "@/lib/calculo";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import {
  PRENDAS,
  seOfrece,
  tallaSeOfrece,
  tallasDeModelo,
  type Prenda,
} from "@/lib/catalogo-oficial";
import { puedeCortarLaManga } from "@/lib/erp/corte-de-manga";
import { deAlmacen, disponibleDe, SIN_VERIFICAR } from "@/lib/existencia";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { LISTAS } from "@/lib/precios";

/* EDITAR EL PEDIDO SIN VOLVER ATRÁS (7-C) · puro, sin React.
 *
 * El carrito y el desglose del cierre dejan cambiar cantidades, tallas, modelo,
 * color y listas de una partida en cualquier momento. Todo lo que cambia el
 * dinero pasa por las mismas funciones que cobra el servidor: el precio sale de
 * `precioOficialDe` (lista × SKU × talla) y el total de `calcularTotales`. Aquí
 * solo se arma la partida nueva; el estado lo escribe `usePedido`.
 *
 * LA REGLA QUE MANDA: NADA DE LA PERSONALIZACIÓN SE PIERDE. Cambiar de color
 * conserva posiciones, logotipos y técnica de cada talla; una talla que el
 * modelo nuevo no tiene se AVISA en la línea, no se tira en silencio. Y lo que
 * la edición deje inválido (un corte de manga que el modelo nuevo no admite,
 * una talla que no existe) no se corrige solo: se MARCA en la línea con su
 * motivo y frena el cierre (`problemasDeLaPartida`, enganchada en
 * `bloqueosParaLevantar` de `cierre.ts`). */

/** Las primeras 10 letras del SKU: el modelo genérico, sin color. */
export const modeloBase = (sku: string): string => sku.trim().toUpperCase().slice(0, 10);

/** La prenda del catálogo de este modelo exacto, si la hay. */
export const prendaDe = (modelo: string): Prenda | undefined =>
  PRENDAS.find((x) => x.sku === modelo);

/** Las variantes (colores) del mismo modelo base que se pueden cobrar. La
 *  tarjeta de 10 letras sin color solo cuenta si no hay otra variante. */
export function variantesDelModelo(modelo: string): Prenda[] {
  const base = modeloBase(modelo);
  const todas = PRENDAS.filter((x) => x.cotizable && modeloBase(x.sku) === base);
  const conColor = todas.filter((x) => x.sku.length > 10);
  const lista = conColor.length > 0 ? conColor : todas;
  /* Los colores sin foto no se ofrecen (`seOfrece`); el que ya trae la
   * partida se queda aunque no tenga foto: no se le cambia a nadie. */
  const ofrecidos = lista.filter((x) => seOfrece(x) || x.sku === modelo);
  return ofrecidos.length > 0 ? ofrecidos : lista;
}

/** Cómo se nombra una variante en el selector: su color, o la clave de color
 *  del SKU cuando el catálogo no trae el nombre (nunca uno inventado). */
export const nombreDeVariante = (p: Pick<Prenda, "sku" | "color">): string =>
  p.color.trim() || (p.sku.length > 10 ? `clave ${p.sku.slice(10)}` : "sin color declarado");

/** Las tallas que se pueden pedir de este modelo, en el orden del catálogo. */
export function tallasDelModelo(modelo: string): string[] {
  const prenda = prendaDe(modelo);
  return prenda?.tallas.length ? prenda.tallas : tallasDeModelo(modelo, prenda?.clase ?? "");
}

/** Las tallas que se OFRECEN para agregar: las del modelo con precio por talla
 *  en IV00108 (`tallaSeOfrece`). `tallasDelModelo` sigue entera para el orden y
 *  para el aviso «La talla X no existe en este modelo» de un pedido viejo. */
export const tallasQueSeOfrecenDelModelo = (modelo: string): string[] =>
  tallasDelModelo(modelo).filter((t) => tallaSeOfrece(modelo, t));

/** El juego de bordados que lleva la partida: el del primer renglón con
 *  piezas y bordado. Es el que hereda una talla nueva, igual que `setEleccion`
 *  pone el bordado en TODAS las tallas por omisión. */
export function plantillaDeBordado(p: Partida): Record<string, Eleccion> {
  const r =
    p.renglones.find((x) => x.cantidad > 0 && bordadosDeRenglon(x).length > 0) ??
    p.renglones.find((x) => bordadosDeRenglon(x).length > 0);
  return r ? { ...r.elecciones } : {};
}

/** Un renglón nuevo para `talla`, con el precio oficial y el bordado de la
 *  partida. */
function renglonNuevo(p: Partida, talla: string, cantidad: number): RenglonTalla {
  return {
    sku: `${p.modelo}-${talla}`,
    talla,
    cantidad,
    precio: precioOficialDe(p.modelo, talla, p.lista),
    manga: "Original",
    recorte: false,
    elecciones: plantillaDeBordado(p),
    disponibilidad: SIN_VERIFICAR,
  };
}

/** Los bordados de UNA talla contando TODOS sus grupos de piezas, no sólo el
 *  activo (auditoría 2026-12-09): la confirmación al quitar una talla decía «0
 *  bordados» si vivían en un grupo apartado. Sin grupos, lo de siempre. */
export const bordadosDeLaTalla = (r: RenglonTalla): number =>
  renglonesPorGrupo([r]).reduce((a, x) => a + bordadosDeRenglon(x).length, 0);

/** Agrega una talla del modelo a la partida. Si ya está, no hace nada. */
export function conTalla(p: Partida, talla: string, cantidad = 1): Partida {
  if (p.renglones.some((r) => r.talla === talla)) return p;
  const orden = tallasDelModelo(p.modelo);
  const renglones = [...p.renglones, renglonNuevo(p, talla, cantidad)].sort(
    (a, b) => (orden.indexOf(a.talla) + 1 || 99) - (orden.indexOf(b.talla) + 1 || 99),
  );
  return { ...p, renglones };
}

/** Quita una talla de la partida. La última no se quita: la partida entera se
 *  quita con su propio botón (y su confirmación si lleva bordado). */
export function sinTalla(p: Partida, sku: string): Partida {
  if (p.renglones.length <= 1) return p;
  /* El candado de grupos se va con su talla (auditoría 2026-12-09). */
  const { grupoEnEdicion, ...resto } = p;
  return {
    ...resto,
    ...(grupoEnEdicion && grupoEnEdicion !== sku ? { grupoEnEdicion } : {}),
    renglones: p.renglones.filter((r) => r.sku !== sku),
  };
}

export type CambioDeModelo = {
  partida: Partida;
  /** Tallas con piezas que el modelo nuevo no tiene: se avisan en la línea. */
  tallasSinLugar: { talla: string; cantidad: number }[];
};

/** Reemplaza el modelo (o el color) de la partida por `nueva`, CONSERVANDO el
 *  bordado de cada talla, la manga pedida y las cantidades de las tallas que
 *  existan en el modelo nuevo. El precio se vuelve a buscar en la lista de la
 *  partida. El corte de manga NO se recalcula aquí: si el modelo nuevo no lo
 *  admite, `problemasDeLaPartida` lo marca en vez de borrarlo en silencio. */
export function conModeloNuevo(p: Partida, nueva: Prenda): CambioDeModelo {
  const tallas = new Set(
    (nueva.tallas.length ? nueva.tallas : tallasDeModelo(nueva.sku, nueva.clase)).filter((t) =>
      tallaSeOfrece(nueva.sku, t),
    ),
  );
  const plantilla = plantillaDeBordado(p);
  const tallasSinLugar: CambioDeModelo["tallasSinLugar"] = [];
  const renglones: RenglonTalla[] = [];
  for (const r of p.renglones) {
    if (!tallas.has(r.talla)) {
      if (r.cantidad > 0) tallasSinLugar.push({ talla: r.talla, cantidad: r.cantidad });
      continue;
    }
    /* La marca del ERP era del SKU anterior: con otro modelo ya no vale. */
    const { tallaDelErp: _delModeloAnterior, deTienda: _deOtraPrenda, ...resto } = r;
    renglones.push({
      ...resto,
      sku: `${nueva.sku}-${r.talla}`,
      precio: precioOficialDe(nueva.sku, r.talla, p.lista),
      /* Otra prenda, otra existencia: lo que se sabía de la anterior no vale. */
      disponibilidad: SIN_VERIFICAR,
    });
  }
  /* El candado de grupos nombraba una SKU del modelo anterior: sigue a su talla
   * si cupo en el modelo nuevo, y si no, se suelta (auditoría 2026-12-09). */
  const { grupoEnEdicion: candadoViejo, ...sinCandado } = p;
  const tallaDelCandado = p.renglones.find((r) => r.sku === candadoViejo)?.talla;
  const candado =
    tallaDelCandado && tallas.has(tallaDelCandado) ? `${nueva.sku}-${tallaDelCandado}` : undefined;
  const base: Partida = {
    ...sinCandado,
    ...(candado ? { grupoEnEdicion: candado } : {}),
    modelo: nueva.sku,
    descripcion: nueva.descripcion,
    color: nueva.color,
    genero: nueva.genero || p.genero,
    material: nueva.material,
    mangaBase: nueva.manga,
    renglones,
  };
  /* Ninguna talla cupo: queda la primera del modelo nuevo en cero, con el
   * bordado puesto, para que la personalización no se pierda con el cambio. */
  if (renglones.length === 0) {
    const primera = [...tallas][0];
    if (primera) {
      base.renglones = [{ ...renglonNuevo(base, primera, 0), elecciones: plantilla }];
    }
  }
  return { partida: base, tallasSinLugar };
}

export type ProblemaDeLaPartida = {
  tipo: "sin-piezas" | "corte" | "talla" | "existencia" | "precio" | "lista";
  motivo: string;
};

/** Lo que una edición dejó inválido en la partida, con su motivo en palabras
 *  de mostrador. Vacío = la línea está bien. Se marca en la línea y solo frena
 *  el cierre; nunca se corrige sola.
 *
 *  `habilitadas` son las listas del cliente (`listasHabilitadas`); sin ellas
 *  cualquier lista de la plataforma vale. */
export function problemasDeLaPartida(
  p: Partida,
  habilitadas: readonly string[] = LISTAS,
  /** Las listas que sirven para el BORDADO (`listasDeBordadoDelEncabezado`):
   *  el permiso del cliente y que el bordado tenga precio (2026-10-14). */
  habilitadasBordado: readonly string[] = habilitadas,
): ProblemaDeLaPartida[] {
  const out: ProblemaDeLaPartida[] = [];
  const conPiezas = p.renglones.filter((r) => r.cantidad > 0);
  if (conPiezas.length === 0)
    out.push({
      tipo: "sin-piezas",
      motivo: "La prenda no tiene piezas: sube una talla o quítala.",
    });

  const prenda = prendaDe(p.modelo);
  const cortadas = conPiezas.filter((r) => r.recorte);
  if (cortadas.length > 0) {
    const v = puedeCortarLaManga({
      sku: p.modelo,
      clase: prenda?.clase ?? "",
      descripcion: prenda?.descripcion ?? p.descripcion,
    });
    if (!v.sePuedeCortar)
      out.push({
        tipo: "corte",
        motivo: `Corte de manga en ${cortadas.map((r) => r.talla).join(", ")}: ${v.motivo}`,
      });
  }

  /* NV-6 (bitácora 2026-12-04) · La talla que el ERP confirmó al copiar una
   * compra (`tallaDelErp`, comprar-otra-vez.ts) vale aunque el catálogo de la
   * plataforma no la tenga: PAVSSP0B0642D talla 26 está vigente en
   * UNITA..IV00101 (ITEMTYPE 1) y frenaba el cierre de un pedido válido. */
  const tallas = tallasDelModelo(p.modelo);
  if (tallas.length > 0)
    for (const r of conPiezas)
      if (!tallas.includes(r.talla) && !r.tallaDelErp)
        out.push({ tipo: "talla", motivo: `La talla ${r.talla} no existe en este modelo.` });

  for (const r of conPiezas) {
    const hay = r.disponibilidad ? disponibleDe(r.disponibilidad) : null;
    if (hay !== null && deAlmacen(r) > hay)
      out.push({
        tipo: "existencia",
        motivo: `Talla ${r.talla}: hay ${hay} en existencia y se piden ${deAlmacen(r)}.`,
      });
    if (r.precio <= 0)
      out.push({
        tipo: "precio",
        motivo: `Talla ${r.talla}: sin precio en la lista ${p.lista}.`,
      });
  }

  if (!habilitadas.includes(p.lista))
    out.push({
      tipo: "lista",
      motivo: `La lista ${p.lista} no está habilitada para este cliente.`,
    });
  /* La lista con que se cobra el bordado: la suya, o la de la prenda. */
  const listaDelBordado = p.listaBordado ?? p.lista;
  const llevaBordado = p.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0);
  if (llevaBordado && !habilitadasBordado.includes(listaDelBordado))
    out.push({
      tipo: "lista",
      motivo: p.listaBordado
        ? `La lista del bordado ${p.listaBordado} no sirve para este cliente: elige otra en «Lista del bordado».`
        : `El bordado no se puede cobrar en ${p.lista}: elige la «Lista del bordado».`,
    });
  return out;
}

/** Las listas que el selector ofrece: las del cliente si el encabezado ya las
 *  trae (`listasHabilitadas`), si no todas las de la plataforma. */
export function listasParaElSelector(encabezado: {
  listasHabilitadas?: readonly string[] | undefined;
  prioridad?: number | null | undefined;
  sucursal?: string;
}): readonly string[] {
  /* v43 · Sin ficha del ERP ya no cae al catálogo completo: prioridad 0. */
  return listasDelEncabezado(encabezado);
}

/** Piezas con recorte de manga en todo el pedido. */
export const piezasConCorte = (partidas: readonly Partida[]): number =>
  partidas.reduce(
    (a, p) => a + p.renglones.reduce((b, r) => b + (r.recorte ? r.cantidad : 0), 0),
    0,
  );
