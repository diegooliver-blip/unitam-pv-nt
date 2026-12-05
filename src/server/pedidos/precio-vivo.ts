import { z } from "zod";

import { ID_DE_LISTA_EN_ERP, listaValida } from "@/lib/precios";
import { precioOficialDe } from "@/lib/precio-de-partida";

/* EL PRECIO QUE SE COBRA SALE DEL ERP EN VIVO · y la copia queda de respaldo DECLARADO.
 *
 * Diego, 2026-10-07: «extrae todo del SQL; mucho más actualizado». Hasta hoy
 * el servidor cobraba con `src/lib/precios.ts`, una COPIA del Excel oficial
 * del 2026-09-10. Desde entonces cambiaron 536 filas de IV00108 (157 de
 * artículos vigentes); p. ej. JQCSDCPB55 en APROMOCION vale 369.83 desde el
 * 2026-09-17 y la copia dice «no se vende en esa lista».
 *
 * Y el ERP NO recalcula al guardar: la línea que lo haría está comentada
 * (`spu_Pedidos_Ins_Upd.sql:253`). Lo que mande la plataforma es lo que queda
 * en el pedido. Por eso el precio vivo no es un adorno: es el cobro.
 *
 * REGLAS (las fija `evals/datos/reglas-precio-vivo.ts`):
 *  1. Si el ERP contestó por ese modelo × lista, GANA el ERP. Siempre.
 *  2. Si el ERP contestó y esa talla no trae precio en esa lista, es «no se
 *     vende en esa lista» → precio 0 y el cierre lo frena (`cierre.ts`). Eso
 *     sólo lo puede decir el ERP: la copia no lo decide si el ERP está vivo.
 *  3. Si el ERP NO contestó (caído, sin túnel, sin key), se usa la copia y el
 *     renglón lo DICE: `origenDelPrecio: "copia 2026-09-10"`, y el pedido
 *     lleva un aviso. Nunca en silencio.
 *  4. Nunca el precio del navegador: la solicitud no trae precios.
 *
 * Este archivo es PURO salvo `cargarPreciosVivos`, que recibe la consulta por
 * parámetro (el adaptador real vive en `precio-vivo.server.ts`). */

export const ORIGEN_COPIA = "copia 2026-09-10" as const;
export type OrigenDelPrecio = "erp" | typeof ORIGEN_COPIA;

export const AVISO_PRECIO_DE_COPIA =
  "El ERP no respondió: algunos precios salieron de la copia de la lista del 10-sep. Revisa antes de cobrar.";

/** Caché del servidor: corta, para que «actualizar» del ERP llegue en un minuto. */
export const TTL_PRECIOS_VIVOS_MS = 60_000;

/** Una fila de `GET /api/v1/precios?modelo=&lista=` (IV00108 ⨝ IV00101,
 *  MXP, UOMPRICE > 0). Precio SIN IVA. Puede venir una por color: sólo
 *  cuentan las del artículo pedido (`preciosDeFilas`, PRE-01). */
export const FilaDePrecioVivo = z
  .object({
    sku: z.string().optional(),
    talla: z.string(),
    color: z.string().optional(),
    lista: z.string().optional(),
    precio: z.number(),
  })
  .loose();
export type FilaDePrecioVivo = z.infer<typeof FilaDePrecioVivo>;

/** Lo que el ERP dijo de un modelo × lista: precio por talla (llave normalizada). */
export type PreciosDeModeloLista = {
  porTalla: ReadonlyMap<string, number>;
  /** Momento de la lectura (ISO). */
  al: string;
};

/** Tabla `modelo|LISTAERP` → lo que dijo el ERP, o `null` si no contestó. */
export type TablaDePreciosVivos = ReadonlyMap<string, PreciosDeModeloLista | null>;

const normTalla = (t: string) => (t || "").trim().toUpperCase();

/** El ID de 10 caracteres con que el ERP nombra la lista (IV00108.PRCLEVEL). */
export const listaErp = (lista: string): string => ID_DE_LISTA_EN_ERP[listaValida(lista)];

export const llaveDePrecio = (modelo: string, lista: string): string =>
  `${modelo.trim().toUpperCase()}|${listaErp(lista)}`;

/** ¿La fila es del artículo pedido? Con clave de 13 y fila con SKU, sólo
 *  cuentan las filas cuyo SKU empieza con esa clave. Una fila sin SKU (bridge
 *  viejo, o la tabla de lo firmado) no se puede distinguir y entra. */
function esDelArticulo(f: FilaDePrecioVivo, articulo: string): boolean {
  if (articulo.length < 13) return true;
  const sku = (f.sku ?? "").trim().toUpperCase();
  return !sku || sku.startsWith(articulo);
}

/** Agrupa las filas del ERP por talla (≤ 0 no cuenta).
 *
 *  PRE-01 (bitácora de ingenieros, 2026-12-04): EL PRECIO ES EL DE SU ARTÍCULO.
 *  Antes se tomaba el MÁXIMO entre colores: con la tarjeta de modelo (10) la
 *  ficha cobraba $344.83 (color 40U) mientras la tarjeta anunciaba $321.55
 *  (color 30U, descontinuado). Con `articulo` (clave de 13) sólo cuentan las
 *  filas de ese artículo. El máximo queda únicamente para dos filas del MISMO
 *  artículo y talla (no debería haberlas) y para una clave sin color, que el
 *  servidor ya no deja levantar (`motivoClaveIncompleta`). */
export function preciosDeFilas(
  filas: readonly FilaDePrecioVivo[],
  al: string,
  articulo = "",
): PreciosDeModeloLista {
  const clave = articulo.trim().toUpperCase();
  const porTalla = new Map<string, number>();
  for (const f of filas) {
    if (!(f.precio > 0)) continue;
    if (!esDelArticulo(f, clave)) continue;
    const t = normTalla(f.talla);
    porTalla.set(t, Math.max(porTalla.get(t) ?? 0, f.precio));
  }
  return { porTalla, al };
}

/** Busca la talla; si el ERP la nombra por tramo (p. ej. «UN»), cae al tramo
 *  que la cubre, igual que `precioDe` en la copia. */
function precioDeTalla(p: PreciosDeModeloLista, talla: string): number | null {
  const t = normTalla(talla);
  const directo = p.porTalla.get(t);
  if (directo !== undefined) return directo;
  if (p.porTalla.size === 1 && p.porTalla.has("UN")) return p.porTalla.get("UN")!;
  return null;
}

export type PrecioDelRenglon = { precio: number; origenDelPrecio: OrigenDelPrecio };

/** EL precio de un renglón: vivo si el ERP contestó, copia declarada si no. */
export function precioDelRenglon(
  tabla: TablaDePreciosVivos | null | undefined,
  modelo: string,
  talla: string,
  lista: string,
): PrecioDelRenglon {
  const vivo = tabla?.get(llaveDePrecio(modelo, lista));
  if (vivo) return { precio: precioDeTalla(vivo, talla) ?? 0, origenDelPrecio: "erp" };
  return { precio: precioOficialDe(modelo, talla, lista), origenDelPrecio: ORIGEN_COPIA };
}

/* ── La MISMA tabla en la pantalla (Paso 2) ──────────────────────────────
 * Paso 2 pide `GET /api/v1/precios?modelo=&lista=<listaErp>` con
 * `usePreciosDelModelo` —la misma ruta que `precio-vivo.server.ts`— y arma la
 * tabla con ESTA función, que usa las mismas piezas que el cobro
 * (`preciosDeFilas` → `precioDelRenglon`). Así el precio que firma el cliente
 * es el que cobra el servidor; si no, el pedido se rechazaría por «monto
 * distinto al firmado». `reglas-precio-vivo.ts` lo comprueba. */

/** Lo que trae `datos` de `/precios`: sólo las tallas vigentes cuentan. */
const DatosDePrecios = z.object({ precios: z.array(FilaDePrecioVivo) }).loose();

/** Tabla de una sola llave a partir de la respuesta de `/precios`.
 *  `datos === null` (404) = el ERP contestó que no hay renglones: tabla vacía
 *  (precio 0, igual que el servidor). Respuesta ausente o fuera de forma →
 *  `null` → copia declarada. */
export function tablaDeLaRespuesta(
  modelo: string,
  lista: string,
  respuesta: { datos: unknown; al: string; copiaLocal?: boolean } | null | undefined,
): TablaDePreciosVivos | null {
  if (!respuesta || respuesta.copiaLocal) return null;
  const llave = llaveDePrecio(modelo, lista);
  if (respuesta.datos === null) return new Map([[llave, preciosDeFilas([], respuesta.al)]]);
  const r = DatosDePrecios.safeParse(respuesta.datos);
  if (!r.success) return null;
  return new Map([[llave, preciosDeFilas(r.data.precios, respuesta.al, modelo)]]);
}

/** Varias respuestas de `/precios` (una por modelo × lista) en UNA tabla. Lo
 *  que no contestó o llegó de la copia local no entra: esa llave queda sin
 *  precio vivo y el renglón conserva el que tenía. */
export function tablaDeLasRespuestas(
  respuestas: ReadonlyArray<{
    modelo: string;
    lista: string;
    respuesta: { datos: unknown; al: string; copiaLocal?: boolean } | null | undefined;
  }>,
): TablaDePreciosVivos {
  const tabla = new Map<string, PreciosDeModeloLista | null>();
  for (const x of respuestas) {
    const una = tablaDeLaRespuesta(x.modelo, x.lista, x.respuesta);
    if (una) for (const [k, v] of una) tabla.set(k, v);
  }
  return tabla;
}

/** Los modelo × lista de un pedido, sin repetir (lo que hay que pedir al ERP). */
export function paresDePrecio(
  partidas: ReadonlyArray<{ modelo: string; lista: string }>,
): Array<{ modelo: string; lista: string }> {
  const unicos = new Map<string, { modelo: string; lista: string }>();
  for (const p of partidas)
    if (p.modelo.trim())
      unicos.set(llaveDePrecio(p.modelo, p.lista), { modelo: p.modelo, lista: p.lista });
  return [...unicos.values()];
}

/* ── UN SOLO PRECIO EN LA TABLET (auditoría 2026-11-12) ───────────────────
 * Las ediciones del carrito y del cierre («Agregar talla», cambiar modelo o
 * color, la lista de la prenda o del pedido, «Comprar otra vez») cotizan con
 * la copia (`precioOficialDe`). El servidor cobra con el precio vivo y
 * rechaza lo firmado si no cuadra, y volver a firmar no lo arreglaba porque
 * la tablet seguía con la copia. Esta función vuelve a cotizar con la MISMA
 * tabla del cobro cada renglón cuyo modelo × lista sí contestó el ERP; lo
 * demás no se toca. Si nada cambió, regresa el MISMO arreglo (sin render). */
export function conPreciosVivos<
  P extends {
    modelo: string;
    lista: string;
    renglones: ReadonlyArray<{ talla: string; precio: number }>;
  },
>(
  partidas: readonly P[],
  tabla: TablaDePreciosVivos | null | undefined,
): { partidas: P[]; cambiados: number } {
  let cambiados = 0;
  const nuevas = partidas.map((p) => {
    if (!tabla?.get(llaveDePrecio(p.modelo, p.lista))) return p;
    let tocada = false;
    const renglones = p.renglones.map((r) => {
      const precio = precioDelRenglon(tabla, p.modelo, r.talla, p.lista).precio;
      if (Math.abs(precio - r.precio) < 0.005) return r;
      tocada = true;
      cambiados += 1;
      return { ...r, precio };
    });
    return tocada ? { ...p, renglones } : p;
  });
  return { partidas: cambiados ? nuevas : (partidas as P[]), cambiados };
}

/** El precio de cada renglón como quedó en la tablet (lo firmado), en forma de
 *  tabla. Respaldo del envío al NT mientras la tabla viva no llega. */
export function tablaDeLasPartidas(
  partidas: ReadonlyArray<{
    modelo: string;
    lista: string;
    renglones: ReadonlyArray<{ talla: string; precio: number }>;
  }>,
  al: string,
): TablaDePreciosVivos {
  const filas = new Map<string, FilaDePrecioVivo[]>();
  for (const p of partidas) {
    const k = llaveDePrecio(p.modelo, p.lista);
    const f = filas.get(k) ?? [];
    for (const r of p.renglones) f.push({ talla: r.talla, precio: r.precio });
    filas.set(k, f);
  }
  return new Map([...filas].map(([k, f]) => [k, preciosDeFilas(f, al)]));
}

/* ── Carga con caché corta ─────────────────────────────────────────────── */

/** Consulta al ERP de un modelo × lista (ID del ERP). `null` o excepción =
 *  el ERP no contestó. Un arreglo vacío = contestó: no se vende en esa lista. */
export type ConsultaDePrecios = (
  modelo: string,
  listaErp: string,
) => Promise<readonly FilaDePrecioVivo[] | null>;

const cache = new Map<string, { hasta: number; valor: PreciosDeModeloLista }>();
export const vaciarCacheDePrecios = () => cache.clear();

/** Lee del ERP cada modelo × lista que pide el pedido (en paralelo, con caché
 *  de 60 s). Lo que falle queda `null` → copia declarada. Nunca lanza. */
export async function cargarPreciosVivos(
  pares: ReadonlyArray<{ modelo: string; lista: string }>,
  consultar: ConsultaDePrecios,
  reloj: () => number = Date.now,
  fresco = false,
): Promise<TablaDePreciosVivos> {
  const unicos = new Map<string, { modelo: string; lista: string }>();
  for (const p of pares) unicos.set(llaveDePrecio(p.modelo, p.lista), p);
  const tabla = new Map<string, PreciosDeModeloLista | null>();
  await Promise.all(
    [...unicos].map(async ([llave, p]) => {
      const ahora = reloj();
      const c = cache.get(llave);
      if (!fresco && c && c.hasta > ahora) {
        tabla.set(llave, c.valor);
        return;
      }
      try {
        const filas = await consultar(p.modelo.trim().toUpperCase(), listaErp(p.lista));
        if (!filas) {
          tabla.set(llave, null);
          return;
        }
        const valor = preciosDeFilas(filas, new Date(ahora).toISOString(), p.modelo);
        cache.set(llave, { hasta: ahora + TTL_PRECIOS_VIVOS_MS, valor });
        tabla.set(llave, valor);
      } catch {
        tabla.set(llave, null);
      }
    }),
  );
  return tabla;
}
