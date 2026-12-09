import { cveColorDelErp, nombreDelHilo, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import { HILOS_DEL_ESTUDIO } from "@/lib/hilos-mapa";

/* EL BUSCADOR DEL HILO DEL TEXTO y «LOS HILOS QUE MÁS USA ESTE CLIENTE»
 * (orden de Diego, 2026-12-09). Módulo puro: sin React, sin red.
 *
 * CÓMO BUSCA EL ERP UN COLOR DE HILO
 *   - `BD/Stored Procedures/Spu_SolLogObtieneColoresHilo.sql:14-16` (lo llama
 *     `Unitam.Repositories/ColoresHilos/CatColorRepository.cs:29-30`):
 *       set @cadterm = '%'+rtrim(ltrim(@cadterm))+'%'
 *       … where (cve_color like @cadterm) or (color like @cadterm)
 *     UN término, recortado, por CONTENCIÓN, contra la clave (`cve_color`) O el
 *     nombre (`color`, que ya lleva la clave IRIS: «ROJO 1018»). Regla R48.4
 *     de `conocimiento/negocio/reglas-de-pedido.md`.
 *   - En la rejilla de NOMBRES del pedido (el texto bordado) el color es un
 *     `RepositoryItemLookUpEdit` de DevExpress con UNA columna, el nombre
 *     (`Unitam.UI/Pedidos/UscGridNombres.cs:64-67`; lista de
 *     `BordadosRepository.cs:14-26`, SP `spu_pvCatColor_Lkp`): sin SQL de
 *     búsqueda propio, se teclea sobre el nombre. El nombre trae la clave IRIS,
 *     así que «código y nombre» viven en la misma columna.
 *   Aquí se usa la regla del SP (la única búsqueda de hilos escrita en el
 *   ERP), la misma del estudio de hilos (`buscarHilo`): contiene, en clave IRIS
 *   o nombre, y ADEMÁS en el `cve_color` de pvcatcolor. Sobre el ERP sólo se
 *   añade tolerancia a mayúsculas y acentos. SIN los alias ni el nombre en
 *   inglés de la carta (no se ven en la pastilla). Orden del catálogo del estudio.
 *
 * Los hilos son los mismos del estudio (`HILOS_DEL_ESTUDIO`, 111 dados de alta
 * en pvcatcolor); los que el volcado no trae (B9, C1, 40) siguen como hueco
 * declarado: no aparecen y no se inventan. */

const plano = (t: string): string =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/** Lo que la pantalla escribe junto al círculo: el nombre del ERP en español
 *  SIN la clave repetida («ROJO 1018» → «ROJO») y la clave IRIS aparte. */
export function descripcionDelHilo(h: HiloDelCatalogo): { clave: string; nombre: string } {
  const completo = nombreDelHilo(h).trim();
  const sinClave = completo.replace(new RegExp(`\\s*\\b${h.clave}\\b\\s*$`), "").trim();
  return { clave: h.clave, nombre: sinClave || completo };
}

/** Busca como el ERP: un término contra clave O nombre, por contención.
 *  Vacío = todo el catálogo en su orden. */
export function buscarHiloDeTexto(
  termino: string,
  catalogo: readonly HiloDelCatalogo[] = HILOS_DEL_ESTUDIO,
): HiloDelCatalogo[] {
  const t = plano(termino);
  if (t === "") return [...catalogo];
  /* SÓLO LO QUE LA COLABORADORA VE (corrección del 2026-12-09): la clave IRIS,
   * el nombre del ERP que sale en la pastilla y el `cve_color`. `buscarHilo`
   * también mira el nombre en inglés de la carta y sus alias: con él «rojo»
   * traía NARANJA 1254 (INTENSE WARM RED) y CAFE 1189, que en pantalla no dicen
   * «rojo» por ningún lado. El SP del ERP sólo compara `cve_color` y `color`. */
  return catalogo.filter(
    (h) =>
      plano(h.clave).includes(t) ||
      plano(nombreDelHilo(h)).includes(t) ||
      plano(h.erp?.cveColor ?? "").includes(t),
  );
}

/* ── LOS QUE MÁS USA EL CLIENTE ──────────────────────────────────────────── */

/** Un color de texto en el historial del cliente (`pvPedNombre.cve_colorn /
 *  cve_colord / cve_colort3`), ya agregado por el bridge. */
export type UsoDeHiloDeTexto = {
  cveColor: string;
  /** Renglones de texto bordados con ese color. */
  renglones: number;
  /** Pedidos distintos que lo llevan. */
  pedidos: number;
  /** ISO del pedido más reciente; "" si no se sabe. */
  ultimaFecha: string;
};

export const MAX_HILOS_DEL_CLIENTE = 6;

export type HiloMasUsado = { hilo: HiloDelCatalogo; renglones: number; pedidos: number };

/** El `cve_color` como llega del SQL puede traer ceros o espacios («01 »). */
function hiloDeCveColor(
  cve: string,
  catalogo: readonly HiloDelCatalogo[],
): HiloDelCatalogo | undefined {
  const k = cve.trim().toUpperCase();
  if (!k) return undefined;
  const sinCeros = k.replace(/^0+(?=.)/, "");
  return catalogo.find((h) => {
    const c = (h.erp?.cveColor ?? "").trim().toUpperCase();
    return c !== "" && (c === k || c.replace(/^0+(?=.)/, "") === sinCeros);
  });
}

/** Los hilos de texto que más usa el cliente: por renglones bordados, luego por
 *  pedidos, luego el más reciente; tope `max`. Un color que ya no está en el
 *  catálogo (baja en pvcatcolor), sin existencia o sin cve_color NO se ofrece:
 *  no se podría elegir. Sin historial, lista vacía: la pantalla no enseña nada. */
export function hilosMasUsados(
  usos: readonly UsoDeHiloDeTexto[],
  catalogo: readonly HiloDelCatalogo[] = HILOS_DEL_ESTUDIO,
  max: number = MAX_HILOS_DEL_CLIENTE,
): HiloMasUsado[] {
  const suma = new Map<string, HiloMasUsado & { ultima: string }>();
  for (const u of usos) {
    if (!(u.renglones > 0)) continue;
    const hilo = hiloDeCveColor(u.cveColor, catalogo);
    if (!hilo || !hilo.disponible || cveColorDelErp(hilo.clave) == null) continue;
    const g = suma.get(hilo.clave) ?? { hilo, renglones: 0, pedidos: 0, ultima: "" };
    g.renglones += u.renglones;
    g.pedidos += Math.max(0, u.pedidos);
    if (u.ultimaFecha > g.ultima) g.ultima = u.ultimaFecha;
    suma.set(hilo.clave, g);
  }
  return [...suma.values()]
    .sort(
      (a, b) =>
        b.renglones - a.renglones ||
        b.pedidos - a.pedidos ||
        b.ultima.localeCompare(a.ultima) ||
        a.hilo.clave.localeCompare(b.hilo.clave, "es"),
    )
    .slice(0, Math.max(0, max))
    .map(({ hilo, renglones, pedidos }) => ({ hilo, renglones, pedidos }));
}
