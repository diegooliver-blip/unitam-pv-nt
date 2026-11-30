import type { Prenda } from "@/lib/catalogo-oficial";
import type { CompraAnterior, PrendaCompradaDelErp } from "@/lib/erp/contrato-bridge";
import { TALLAS } from "@/lib/datos-reales";
import { esCancelada } from "@/lib/repetir-ultimo-pedido";

/* «LO QUE SUELE COMPRAR» (Diego, 2026-11-30: «mostrar de manera automática,
 * en el catálogo, las prendas que ESE cliente en específico suele comprar»).
 * Lógica pura: sin React, sin red. Prueba: evals/datos/reglas-habituales.ts.
 *
 * Reglas (decisiones v44 en docs/decisiones-producto.md):
 *  · PRODUCTO = el modelo de 10 (estilo); el color es la variante (posiciones
 *    11-12 del modelo de 13, como `SUBSTRING(clave, 11, 2)` en spu_Pedidos_Sel).
 *  · AFINIDAD = Σ, por cada PEDIDO distinto que contiene el producto, de
 *    0.5^(días/180). Por pedido, no por pieza: 300 piezas en un pedido no
 *    pesan más que dos pedidos. Ventana de 24 meses.
 *  · Desempate: piezas y luego la fecha más reciente.
 *  · «Lo compra seguido» con ≥ 2 pedidos distintos; «Compró la última vez»
 *    con uno solo.
 *  · COLOR HABITUAL = el color de mayor puntaje (mismo cálculo por color) que
 *    exista en el catálogo; si su tarjeta no está, el siguiente.
 *  · TALLAS = la curva de su compra MÁS RECIENTE de ese producto.
 *  · Sin tarjeta en el catálogo para ningún color = descontinuada: no se
 *    muestra y va al reporte (`descontinuadas`).
 *  · Agotada (el ERP la da sin existencia en todas sus tallas) = al final,
 *    no agregable (la tarjeta del catálogo ya se deshabilita).
 * El precio NO vive aquí: la tarjeta y la ficha cobran el vigente. */

export const VENTANA_MESES = 24;
export const VIDA_MEDIA_DIAS = 180;
/** Tarjetas a la vista antes de «Ver todas». */
export const MAX_EN_SECCION = 8;

const DIA_MS = 86_400_000;
const norm = (s: string) => s.trim().toUpperCase();

/** Un renglón plano: un modelo de 13, una talla, un pedido. */
export type CompraDePrenda = {
  modelo: string;
  talla: string;
  pedido: string;
  fecha: string;
  piezas: number;
};

/** La respuesta de `/clientes/:clave/prendas` → renglones planos. */
export function aplanarPrendas(prendas: readonly PrendaCompradaDelErp[]): CompraDePrenda[] {
  return prendas.flatMap((p) =>
    p.compras.map((c) => ({
      modelo: norm(p.modelo),
      talla: norm(p.talla),
      pedido: norm(c.pedido),
      fecha: c.fecha,
      piezas: c.piezas,
    })),
  );
}

/** RESPALDO: sin la ruta nueva (bridge viejo o caído en esa consulta), los
 *  resúmenes de `?n=5` traen los modelos de cada compra (la lista `?todos=1`
 *  no trae modelos). Sin tallas ni piezas por modelo: la razón no dice tallas.
 *  Las canceladas no cuentan (`esCancelada`, la misma regla del historial). */
export function comprasDesdeResumenes(compras: readonly CompraAnterior[]): CompraDePrenda[] {
  return compras
    .filter((c) => !esCancelada(c))
    .flatMap((c) =>
      [...new Set(c.modelos.map(norm))]
        .filter((m) => m.length === 13)
        .map((modelo) => ({
          modelo,
          talla: "",
          pedido: `${norm(c.serie)}${norm(c.folio)}`,
          fecha: c.fecha,
          piezas: 0,
        })),
    );
}

/** El peso de un pedido de hace `dias` días: 1 hoy, 0.5 a los 180, 0.25 al año. */
export const pesoDePedido = (dias: number): number => 0.5 ** (Math.max(0, dias) / VIDA_MEDIA_DIAS);

const ORDEN_TALLA = new Map<string, number>(TALLAS.map((t) => [t.codigo as string, t.orden]));
const ordenDeTalla = (t: string) => ORDEN_TALLA.get(t) ?? 999;

export type Habitual = {
  /** Modelo de 10. */
  estilo: string;
  /** La tarjeta del catálogo del color habitual: la que se pinta y se abre. */
  prenda: Prenda;
  /** Las tarjetas de los colores que ha comprado, del de más puntaje al de
   *  menos (la primera es `prenda`): para cambiar el color propuesto. */
  colores: Prenda[];
  puntaje: number;
  pedidos: number;
  piezas: number;
  ultimaFecha: string;
  /** La curva de su compra más reciente, de chica a grande. */
  tallas: string[];
  motivo: "seguido" | "ultima";
  agotada: boolean;
};

export type Descontinuada = {
  estilo: string;
  modelos: string[];
  pedidos: number;
  ultimaFecha: string;
};

export type ResultadoHabituales = { habituales: Habitual[]; descontinuadas: Descontinuada[] };

export function calcularHabituales(
  compras: readonly CompraDePrenda[],
  catalogo: readonly Prenda[],
  opciones: { ahora: number; agotados?: ReadonlySet<string>; ventanaMeses?: number },
): ResultadoHabituales {
  const { ahora } = opciones;
  const agotados = opciones.agotados ?? new Set<string>();
  const desde = ahora - (opciones.ventanaMeses ?? VENTANA_MESES) * 30.4375 * DIA_MS;
  const porSku = new Map<string, Prenda>();
  for (const p of catalogo) if (!porSku.has(norm(p.sku))) porSku.set(norm(p.sku), p);
  const tarjetaDe = (modelo: string) => porSku.get(modelo) ?? porSku.get(modelo.slice(0, 10));

  type Acum = {
    pedidos: Map<string, number>; // pedido → fecha (ms)
    piezas: number;
    colores: Map<string, Map<string, number>>; // modelo → pedido → fecha
    tallasPorPedido: Map<string, Set<string>>;
  };
  const porEstilo = new Map<string, Acum>();
  for (const c of compras) {
    const modelo = norm(c.modelo);
    const f = Date.parse(c.fecha);
    if (modelo.length < 10 || !c.pedido || !Number.isFinite(f) || f < desde) continue;
    const estilo = modelo.slice(0, 10);
    const a = porEstilo.get(estilo) ?? {
      pedidos: new Map(),
      piezas: 0,
      colores: new Map(),
      tallasPorPedido: new Map(),
    };
    a.pedidos.set(c.pedido, f);
    a.piezas += Math.max(0, c.piezas);
    const col = a.colores.get(modelo) ?? new Map<string, number>();
    col.set(c.pedido, f);
    a.colores.set(modelo, col);
    if (c.talla) {
      const ts = a.tallasPorPedido.get(c.pedido) ?? new Set<string>();
      ts.add(norm(c.talla));
      a.tallasPorPedido.set(c.pedido, ts);
    }
    porEstilo.set(estilo, a);
  }

  const puntajeDe = (pedidos: Map<string, number>) =>
    [...pedidos.values()].reduce((s, f) => s + pesoDePedido((ahora - f) / DIA_MS), 0);
  const ultima = (pedidos: Map<string, number>) => Math.max(...pedidos.values());

  const habituales: Habitual[] = [];
  const descontinuadas: Descontinuada[] = [];
  for (const [estilo, a] of porEstilo) {
    const colores = [...a.colores.entries()]
      .map(([modelo, ps]) => ({ modelo, puntaje: puntajeDe(ps), ultima: ultima(ps) }))
      .sort((x, y) => y.puntaje - x.puntaje || y.ultima - x.ultima);
    const tarjetas: Prenda[] = [];
    for (const c of colores) {
      const t = tarjetaDe(c.modelo);
      if (t && !tarjetas.includes(t)) tarjetas.push(t);
    }
    const fechaUltima = ultima(a.pedidos);
    if (tarjetas.length === 0) {
      descontinuadas.push({
        estilo,
        modelos: colores.map((c) => c.modelo),
        pedidos: a.pedidos.size,
        ultimaFecha: new Date(fechaUltima).toISOString(),
      });
      continue;
    }
    /* La curva de la compra más reciente: el pedido de fecha mayor (empate:
     * el de clave mayor, que es el folio posterior). */
    const reciente = [...a.pedidos.entries()].sort(
      (x, y) => y[1] - x[1] || y[0].localeCompare(x[0]),
    )[0]![0];
    const tallas = [...(a.tallasPorPedido.get(reciente) ?? [])].sort(
      (x, y) => ordenDeTalla(x) - ordenDeTalla(y) || x.localeCompare(y),
    );
    const prenda = tarjetas[0]!;
    habituales.push({
      estilo,
      prenda,
      colores: tarjetas,
      puntaje: puntajeDe(a.pedidos),
      pedidos: a.pedidos.size,
      piezas: a.piezas,
      ultimaFecha: new Date(fechaUltima).toISOString(),
      tallas,
      motivo: a.pedidos.size >= 2 ? "seguido" : "ultima",
      agotada: agotados.has(norm(prenda.sku)),
    });
  }
  habituales.sort(
    (x, y) =>
      Number(x.agotada) - Number(y.agotada) ||
      y.puntaje - x.puntaje ||
      y.piezas - x.piezas ||
      y.ultimaFecha.localeCompare(x.ultimaFecha) ||
      x.estilo.localeCompare(y.estilo),
  );
  descontinuadas.sort((x, y) => y.ultimaFecha.localeCompare(x.ultimaFecha));
  return { habituales, descontinuadas };
}

/** «hoy», «hace 5 días», «hace 3 meses». */
export function haceCuantoCompro(fechaIso: string, ahora: number): string {
  const dias = Math.floor((ahora - Date.parse(fechaIso)) / DIA_MS);
  if (!Number.isFinite(dias)) return "";
  if (dias < 1) return "hoy";
  if (dias < 31) return `hace ${dias} ${dias === 1 ? "día" : "días"}`;
  const meses = Math.max(1, Math.floor(dias / 30.4375));
  return `hace ${meses} ${meses === 1 ? "mes" : "meses"}`;
}

/** «M a XL», «M» o "" sin tallas (respaldo sin detalle). La talla va con
 *  la clave del ERP, la MISMA que enseña la ficha en su rejilla de tallas. */
export function rangoDeTallas(tallas: readonly string[]): string {
  if (tallas.length === 0) return "";
  /* La clave del ERP trae ceros de relleno («0M», «030»); en la tarjeta se lee
   * la talla como la dice la colaboradora: «M», «30». */
  const t = (x: string) => x.trim().replace(/^0+(?=[0-9A-Za-z])/, "");
  if (tallas.length === 1) return t(tallas[0]!);
  return `${t(tallas[0]!)} a ${t(tallas[tallas.length - 1]!)}`;
}

/** La razón en una línea: «4 pedidos · último hace 3 meses · azul marino, M a XL». */
export function razonDeHabitual(
  h: Pick<Habitual, "pedidos" | "ultimaFecha" | "tallas" | "prenda">,
  ahora: number,
): string {
  const pedidos = `${h.pedidos} ${h.pedidos === 1 ? "pedido" : "pedidos"}`;
  const cuando = haceCuantoCompro(h.ultimaFecha, ahora);
  const ultimo = cuando ? `${h.pedidos === 1 ? "" : "último "}${cuando}` : "";
  const color = h.prenda.color.trim().toLowerCase();
  const tallas = rangoDeTallas(h.tallas);
  const como = [color, tallas].filter(Boolean).join(", ");
  return [pedidos, ultimo, como].filter(Boolean).join(" · ");
}

/** La razón SINTETIZADA de la tarjeta (Diego, 2026-11-30: «debe de ser lo más
 *  sintetizado posible»): «4 pedidos · M a XL». El color ya lo propone la
 *  hoja de la prenda; la razón completa queda en el `title`. */
export function razonBreve(h: Pick<Habitual, "pedidos" | "tallas">): string {
  const pedidos = `${h.pedidos} ${h.pedidos === 1 ? "pedido" : "pedidos"}`;
  return [pedidos, rangoDeTallas(h.tallas)].filter(Boolean).join(" · ");
}

export const TEXTO_DEL_MOTIVO: Record<Habitual["motivo"], string> = {
  seguido: "Lo compra seguido",
  ultima: "Compró la última vez",
};

/** En la búsqueda: entre prendas de igual relevancia, las habituales suben.
 *  Devuelve el comparador de desempate (0 = mismo lugar). */
export function desempateHabitual(estilos: ReadonlyMap<string, number>) {
  const p = (sku: string) => estilos.get(norm(sku).slice(0, 10)) ?? 0;
  return (x: { sku: string }, y: { sku: string }) => p(y.sku) - p(x.sku);
}
