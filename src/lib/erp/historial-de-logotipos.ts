/* HISTORIAL DE LOGOTIPOS DEL CLIENTE (Diego, 2026-10-15).
 *
 * «Cuál fue el logotipo que utilizó por última vez y así consecutivamente,
 * con las fechas de uso de cada logotipo». De dónde sale la fecha:
 *   pvPedKitLog.logo (= cve_logo; transacciones-del-pedido.md T17/W7)
 *   ⋈ pvpedidos (cve_sucursal, serie, folio) WHERE pvpedidos.cve_cte = @cte
 *   → MAX/MIN(pvpedidos.fechagen) y COUNT de pedidos distintos.
 * El SELECT vive en `bridge/servicio.ts` (`SQL_USO_DE_LOGOTIPOS`).
 *
 * Puro: sin React, sin red. Un logotipo sin uso en pedidos queda con
 * `ultimoUso: null` y la pantalla dice «sin uso registrado» (placeholder
 * honesto): nunca se le pone una fecha. */
import type { UsoDeLogotipo } from "./contrato-bridge";

/** El texto bordado viaja en pvPedKitLog con `logo = LG006A` (la clave de
 *  tamaño, no un cve_logo: transacciones-del-pedido.md W7, «pvPedKitLog con
 *  LG006A fijo»). Una clave LG + 3 dígitos es de tamaño, no un logotipo. */
export function esClaveDeTamano(clave: string): boolean {
  return /^LG\d{3}[A-Z]?$/i.test(clave.trim());
}

/** Las filas del SELECT → contrato, sin claves de tamaño ni vacías, una por clave. */
export function adaptarUsoDeLogotipos(filas: readonly Record<string, unknown>[]): UsoDeLogotipo[] {
  const iso = (v: unknown): string => {
    const d = v instanceof Date ? v : new Date(String(v ?? ""));
    return Number.isNaN(d.getTime()) ? "" : d.toISOString();
  };
  const porClave = new Map<string, UsoDeLogotipo>();
  for (const f of filas) {
    const clave = String(f["logo"] ?? "").trim();
    const ultimoUso = iso(f["ultimoUso"]);
    if (!clave || esClaveDeTamano(clave) || !ultimoUso) continue;
    const u: UsoDeLogotipo = {
      clave,
      ultimoUso,
      primerUso: iso(f["primerUso"]) || ultimoUso,
      pedidos: Math.max(0, Math.trunc(Number(f["pedidos"] ?? 0)) || 0),
    };
    const k = clave.toUpperCase();
    const previo = porClave.get(k);
    if (!previo) porClave.set(k, u);
    else
      porClave.set(k, {
        clave: previo.clave,
        ultimoUso: previo.ultimoUso > u.ultimoUso ? previo.ultimoUso : u.ultimoUso,
        primerUso: previo.primerUso < u.primerUso ? previo.primerUso : u.primerUso,
        pedidos: previo.pedidos + u.pedidos,
      });
  }
  return ordenarUsos([...porClave.values()]);
}

/** Del más reciente al más viejo; a igual fecha, más pedidos primero, luego clave. */
export function ordenarUsos(usos: readonly UsoDeLogotipo[]): UsoDeLogotipo[] {
  return [...usos].sort(
    (a, b) =>
      b.ultimoUso.localeCompare(a.ultimoUso) ||
      b.pedidos - a.pedidos ||
      a.clave.localeCompare(b.clave),
  );
}

export type ConUso<T> = T & {
  ultimoUso: string | null;
  pedidos: number;
  /** El primero de la lista con uso: «Último que usó». */
  esElMasReciente: boolean;
};

/** Ordena los logotipos del cliente (cualquier forma con `clave`) por su último
 *  uso: los usados del más reciente al más viejo, después los que nunca
 *  viajaron en un pedido, en el orden en que llegaron. */
export function ordenarPorUltimoUso<T extends { clave: string }>(
  logos: readonly T[],
  usos: readonly UsoDeLogotipo[] | null,
): ConUso<T>[] {
  const mapa = new Map((usos ?? []).map((u) => [u.clave.trim().toUpperCase(), u]));
  const con = logos.map((l, i) => {
    const u = mapa.get(l.clave.trim().toUpperCase());
    return { l, i, ultimoUso: u?.ultimoUso ?? null, pedidos: u?.pedidos ?? 0 };
  });
  con.sort((a, b) => {
    if (a.ultimoUso && b.ultimoUso)
      return b.ultimoUso.localeCompare(a.ultimoUso) || b.pedidos - a.pedidos || a.i - b.i;
    if (a.ultimoUso) return -1;
    if (b.ultimoUso) return 1;
    return a.i - b.i;
  });
  return con.map((c, k) => ({
    ...c.l,
    ultimoUso: c.ultimoUso,
    pedidos: c.pedidos,
    esElMasReciente: k === 0 && c.ultimoUso !== null,
  }));
}

/** EL ÚNICO LOGOTIPO A LA VISTA en «¿Cómo nos pasa su logotipo?» (4.1, Diego
 *  2026-10-16: sólo el último). Primero el último de los suyos (índice por
 *  nombre); si el índice no trae ninguno, el último que ha usado según el ERP
 *  y sus pedidos. Antes la pantalla decía «todavía no tiene logotipos» con
 *  16 usados plegados debajo (auditoría 2026-11-12). `null` = ninguna fuente
 *  trajo uno, y sólo entonces se dice que no tiene. */
export function ultimoALaVista<A extends { clave: string }, B extends { clave: string }>(
  suyos: readonly A[],
  usados: readonly B[],
): { logo: A | B; de: "suyos" | "usados"; cuantos: number } | null {
  const claves = new Set(
    [...suyos, ...usados].map((l) => l.clave.trim().toUpperCase()).filter(Boolean),
  );
  if (suyos.length > 0) return { logo: suyos[0]!, de: "suyos", cuantos: claves.size };
  if (usados.length > 0) return { logo: usados[0]!, de: "usados", cuantos: claves.size };
  return null;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** dd/mmm/aaaa. `fechagen` es hora local del ERP sin zona: el driver la entrega
 *  como si fuera UTC, así que se lee en UTC para no correr el día. */
export function fechaDeUso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getUTCDate()).padStart(2, "0")}/${MESES[d.getUTCMonth()]}/${d.getUTCFullYear()}`;
}

/** «Último uso: 07/oct/2026 · 6 pedidos» o «Sin uso registrado». */
export function textoDeUso(u: { ultimoUso: string | null; pedidos: number }): string {
  if (!u.ultimoUso) return "Sin uso registrado";
  const n = u.pedidos === 1 ? "1 pedido" : `${u.pedidos} pedidos`;
  return `Último uso: ${fechaDeUso(u.ultimoUso)} · ${n}`;
}
