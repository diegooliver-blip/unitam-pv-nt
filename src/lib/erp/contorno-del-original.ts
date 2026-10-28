import { modoDeConexion } from "@/lib/erp/modo-de-conexion";
import { rutaAlBridge } from "@/lib/erp/ruta-al-bridge";
import { contornoDelOriginalEsMalo, recortarDeNuevo, type SegmentoNt } from "@/lib/erp/contorno-nt";
import { mascaraDe, type Mascara } from "@/lib/logo-trazo";
import { separarDelFondo } from "@/lib/mascara";
import { AROS_CONOCIDOS } from "@/lib/medidas-aro";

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
      /** Medida del catálogo del original (cm); null si el bridge no la dio. */
      anchoCm: number | null;
      altoCm: number | null;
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
    const camino = `/erp/logotipos/${encodeURIComponent(c)}/contorno`;
    /* La app usa la ruta compartida (local o puente remoto); las pruebas, su base. */
    const r =
      opciones.base === undefined && !opciones.f
        ? await rutaAlBridge.pedir(camino)
        : await (opciones.f ?? fetch)(`${base.replace(/\/+$/, "")}${camino}`);
    if (!r.ok)
      return { disponible: false, motivo: `El NT no contestó el contorno (HTTP ${r.status}).` };
    const j = (await r.json()) as {
      clave?: string;
      segmentos?: SegmentoDelNt[];
      aro?: number | null;
      sinContorno?: boolean;
      anchoCm?: number | null;
      altoCm?: number | null;
    };
    const segmentos = Array.isArray(j.segmentos) ? j.segmentos : [];
    return {
      disponible: true,
      clave: j.clave ?? c,
      segmentos,
      aro: typeof j.aro === "number" ? j.aro : null,
      sinContorno: j.sinContorno ?? segmentos.length < 3,
      anchoCm: typeof j.anchoCm === "number" ? j.anchoCm : null,
      altoCm: typeof j.altoCm === "number" ? j.altoCm : null,
    };
  } catch {
    return { disponible: false, motivo: "No se pudo leer el contorno del NT." };
  }
}

/** El encadenado LinFin → LinIni vive en un solo lugar: `contorno-nt.ts`. */
export { poligonoDeSegmentos } from "@/lib/erp/contorno-nt";

/* OPCIÓN B (Diego, 2026-10-23): EL CONTORNO QUE VIAJA CON LA RECODIFICACIÓN.
 *
 * Si el contorno que la sucursal le marcó al original es malo
 * (`contornoDelOriginalEsMalo`: sin puntos, < 4 segmentos o caja > 0.5 cm fuera
 * del catálogo), se re-recorta solo desde la imagen del NT (`recortarDeNuevo`,
 * hasta 50 puntos sin cortar tinta) y ése viaja en `pedidoLogos[].contorno`; el
 * SP v4.5 lo escribe en la clave recodificada. Si es bueno, viaja el del
 * original (el SP lo copia). Sin imagen o sin medida no se inventa: se queda el
 * del original y se dice por qué. */
export type ContornoQueViaja = {
  /** Los segmentos que llegarán al NT (lienzo de 500). */
  segmentos: SegmentoNt[];
  /** "nuevo" = re-recortado aquí y viaja en el JSON; "original" = el SP copia. */
  origen: "nuevo" | "original";
  motivo: string | null;
};

/** El aro más chico de la lista del NT en el que cabe la diagonal del logo. */
const aroParaMedida = (anchoCm: number, altoCm: number): number | null =>
  AROS_CONOCIDOS.filter((a) => a > 0)
    .sort((a, b) => a - b)
    .find((a) => Math.hypot(anchoCm, altoCm) <= a) ?? null;

async function mascaraDeUrl(url: string): Promise<Mascara | null> {
  if (typeof document === "undefined") return null;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, 0, 0);
  const datos = g.getImageData(0, 0, c.width, c.height);
  const sep = separarDelFondo(datos);
  return mascaraDe(c.width, c.height, sep.mascara);
}

export async function contornoQueViaja(
  original: Extract<ContornoDelOriginal, { disponible: true }>,
  urlImagen: string | null,
  opciones: { mascaraDe?: (url: string) => Promise<Mascara | null> } = {},
): Promise<ContornoQueViaja> {
  const aroOriginal = original.aro ?? 0;
  const delOriginal: SegmentoNt[] = original.segmentos.map((x) => ({ ...x, Aro: aroOriginal }));
  const juicio = contornoDelOriginalEsMalo(delOriginal, {
    anchoCm: original.anchoCm,
    altoCm: original.altoCm,
  });
  if (!juicio.malo) return { segmentos: delOriginal, origen: "original", motivo: null };
  const ancho = original.anchoCm;
  const aro =
    original.aro ?? (ancho && original.altoCm ? aroParaMedida(ancho, original.altoCm) : null);
  if (!urlImagen || !ancho || !aro)
    return {
      segmentos: delOriginal,
      origen: "original",
      motivo: `${juicio.motivo}; no se pudo re-recortar (falta ${!urlImagen ? "la imagen" : !ancho ? "la medida del catálogo" : "el aro"})`,
    };
  try {
    const m = await (opciones.mascaraDe ?? mascaraDeUrl)(urlImagen);
    const nuevo = m ? recortarDeNuevo(m, aro, ancho) : [];
    if (nuevo.length >= 3) return { segmentos: nuevo, origen: "nuevo", motivo: juicio.motivo };
  } catch {
    /* sin imagen legible: se queda el del original */
  }
  return {
    segmentos: delOriginal,
    origen: "original",
    motivo: `${juicio.motivo}; no se pudo leer la imagen para re-recortar`,
  };
}
