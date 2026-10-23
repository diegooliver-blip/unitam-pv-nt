import { modoDeConexion } from "@/lib/erp/modo-de-conexion";

/* EL CONTORNO DEL ORIGINAL DE UNA RECODIFICACIÓN, LEÍDO DEL NT (Diego, 2026-10-23).
 *
 * `GET /erp/logotipos/:clave/contorno` del bridge (`bridge/logotipos-lectura.ts`,
 * SELECT TOP 64 de `pvuPuntContornoImgLogo`). Son los puntos que el SP v4.4 le
 * copia al recodificado, así que el estudio dibuja ESOS, no un cálculo propio.
 * Coordenadas del lienzo de 500 del NT; el polígono se arma encadenando
 * LinFin → LinIni (conocimiento/logotipo/12-contorno-del-nt.md §3).
 *
 * Placeholder honesto: si el original no tiene contorno (`sinContorno`), el
 * recodificado nace sin él y el NT lo pedirá a mano; la pantalla lo dice. Sin
 * bridge (modo distinto de `directo`) devuelve `{ disponible: false }`: no se
 * finge que se leyó. */

export type SegmentoDelNt = { LinIniX: number; LinIniY: number; LinFinX: number; LinFinY: number };
export type ContornoDelOriginal =
  | { disponible: false; motivo: string }
  | {
      disponible: true;
      clave: string;
      segmentos: SegmentoDelNt[];
      aro: number | null;
      sinContorno: boolean;
    };

const ENV = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
const BASE_DEL_BRIDGE: string | null =
  modoDeConexion({
    VITE_ERP_MODO: ENV["VITE_ERP_MODO"],
    VITE_ERP_BRIDGE_URL: ENV["VITE_ERP_BRIDGE_URL"],
  }) === "directo"
    ? (ENV["VITE_ERP_BRIDGE_URL"] ?? "").trim().replace(/\/+$/, "") || null
    : null;

export async function leerContornoDelOriginal(
  clave: string,
  opciones: { base?: string | null; f?: typeof fetch } = {},
): Promise<ContornoDelOriginal> {
  const c = clave.trim().toUpperCase();
  const base = opciones.base === undefined ? BASE_DEL_BRIDGE : opciones.base;
  if (!base)
    return { disponible: false, motivo: "Sin conexión al NT: no se pueden leer sus puntos." };
  if (!/^[A-Z0-9-]{2,15}$/.test(c))
    return { disponible: false, motivo: `«${c}» no es una clave de logotipo.` };
  try {
    const r = await (opciones.f ?? fetch)(
      `${base.replace(/\/+$/, "")}/erp/logotipos/${encodeURIComponent(c)}/contorno`,
    );
    if (!r.ok)
      return { disponible: false, motivo: `El NT no contestó el contorno (HTTP ${r.status}).` };
    const j = (await r.json()) as {
      clave?: string;
      segmentos?: SegmentoDelNt[];
      aro?: number | null;
      sinContorno?: boolean;
    };
    const segmentos = Array.isArray(j.segmentos) ? j.segmentos : [];
    return {
      disponible: true,
      clave: j.clave ?? c,
      segmentos,
      aro: typeof j.aro === "number" ? j.aro : null,
      sinContorno: j.sinContorno ?? segmentos.length < 3,
    };
  } catch {
    return { disponible: false, motivo: "No se pudo leer el contorno del NT." };
  }
}

/** El polígono en orden, encadenando LinFin → LinIni (la tabla no guarda orden).
 *  Vacío si los segmentos no cierran un solo lazo. */
export function poligonoDeSegmentos(
  segmentos: readonly SegmentoDelNt[],
): { x: number; y: number }[] {
  const utiles = segmentos.filter((s) => s.LinIniX !== s.LinFinX || s.LinIniY !== s.LinFinY);
  if (utiles.length < 3) return [];
  const pendientes = [...utiles];
  const out: { x: number; y: number }[] = [];
  let s = pendientes.shift()!;
  out.push({ x: s.LinIniX, y: s.LinIniY });
  while (pendientes.length) {
    const i = pendientes.findIndex((t) => t.LinIniX === s.LinFinX && t.LinIniY === s.LinFinY);
    if (i < 0) return [];
    s = pendientes.splice(i, 1)[0]!;
    out.push({ x: s.LinIniX, y: s.LinIniY });
  }
  return s.LinFinX === out[0]!.x && s.LinFinY === out[0]!.y ? out : [];
}
