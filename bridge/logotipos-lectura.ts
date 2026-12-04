import { consultorCatalogo, type Consultor } from "./consultar-catalogo";
import { revisarSoloLectura } from "./guarda";

/* LA IMAGEN DE UN LOGOTIPO, LEÍDA DEL NT · `GET /erp/logotipos/:clave/imagen`.
 *
 * Dónde la lee el NT (framework.config de una PC con el NT, sección
 * «ImagenesPV», dato de Diego 2026-10-19): `logotipos` =
 * `http://172.16.0.17/POS/logos/`, y la pantalla le pega
 * `<cve_sucursal>\<cve_logo>.jpg` (`ObtenerRutaLogotipo`, LogotipoItem.cs:35/86;
 * conocimiento/logotipo/02-almacenamiento-y-formato.md §3). Es la misma carpeta
 * donde `SolicitudLogotiposweb.php` deja lo que sube la plataforma. Probado el
 * 2026-10-19: PRUEBAS\PB416, NORTE\LN22946, EJERCITO\LE100, BTIJUANA2\KL3513 → 200.
 *
 * Sólo se alcanza desde la red de UNITAM: la tablet la pide al bridge y el
 * bridge al servidor de imágenes. Sólo lectura: un GET al HTTP del NT y, si no
 * viene la sucursal, un SELECT de `pvcatlogotipos.cve_sucursal`. Memoria chica
 * de bytes (las miniaturas del buscador se repiten mucho). Nada se escribe. */

export const URL_LECTURA_POR_OMISION = "http://172.16.0.17/POS/logos/";
const CLAVE = /^[A-Z0-9-]{2,15}$/;
const SUCURSAL = /^[A-Z0-9]{1,15}$/;
const TOPE_BYTES = 4 * 1024 * 1024;
const TIEMPO_MS = 6_000;

export const SQL_SUCURSAL_DEL_LOGO = `SELECT TOP 1 cve_sucursal FROM pvcatlogotipos WHERE cve_logo = @clave`;
{
  const v = revisarSoloLectura(SQL_SUCURSAL_DEL_LOGO);
  if (!v.ok) throw new Error(`SQL_SUCURSAL_DEL_LOGO no pasa la guarda: ${v.motivo}`);
}

let consultorPropio: Consultor | null = null;
export function configurarConsultorLectura(c: Consultor | null): void {
  consultorPropio = c;
}

type Imagen = { bytes: Buffer; tipo: string };
const memoria = new Map<string, Imagen | null>();
const sucursales = new Map<string, string | null>();
const TOPE_MEMORIA = 400;
function recordar<T>(m: Map<string, T>, k: string, v: T) {
  if (m.size >= TOPE_MEMORIA) m.delete(m.keys().next().value as string);
  m.set(k, v);
}

/* UNA IMAGEN LENTA NO ESTORBA A LAS DEMÁS (V8, 2026-12-03). Por IIS las
 * miniaturas y las consultas del ERP comparten las 6 conexiones del navegador.
 * Antes, una imagen que el servidor de imágenes no entregaba ocupaba su
 * conexión hasta 18 s y, como sólo se recordaban los 404, cada repintado la
 * volvía a pedir: con seis miniaturas atoradas, las posiciones del estudio
 * esperaban su turno hasta agotarse. Ahora: una sola descarga en vuelo por
 * imagen, y la que falla por red o tiempo no se reintenta en `PAUSA_TRAS_FALLA_MS`. */
export const PAUSA_TRAS_FALLA_MS = 30_000;
const enVuelo = new Map<string, Promise<Imagen | null>>();
const fallidas = new Map<string, number>();
function unaALaVez(llave: string, traer: () => Promise<Imagen | null>): Promise<Imagen | null> {
  const hasta = fallidas.get(llave);
  if (hasta !== undefined) {
    if (hasta > Date.now()) return Promise.resolve(null);
    fallidas.delete(llave);
  }
  const ya = enVuelo.get(llave);
  if (ya) return ya;
  const p = traer().finally(() => enVuelo.delete(llave));
  enVuelo.set(llave, p);
  return p;
}
function anotarFalla(llave: string) {
  if (fallidas.size >= TOPE_MEMORIA) fallidas.delete(fallidas.keys().next().value as string);
  fallidas.set(llave, Date.now() + PAUSA_TRAS_FALLA_MS);
}
/** Sólo para pruebas. */
export function olvidarFallasDeImagen(): void {
  fallidas.clear();
  enVuelo.clear();
}

async function sucursalDe(clave: string): Promise<string | null> {
  if (sucursales.has(clave)) return sucursales.get(clave) ?? null;
  const q = consultorPropio ?? (await consultorCatalogo());
  const filas = await q({
    nombre: "logotipo_sucursal",
    texto: SQL_SUCURSAL_DEL_LOGO,
    parametros: [{ nombre: "clave", tipo: "varchar", largo: 15, valor: clave }],
    timeoutMs: 8_000,
  });
  const s =
    String(filas[0]?.["cve_sucursal"] ?? "")
      .trim()
      .toUpperCase() || null;
  recordar(sucursales, clave, s);
  return s;
}

/** La imagen del NT, o null si no existe. `sucursal` ahorra la consulta. */
export async function imagenDelLogotipo(
  claveCruda: string,
  sucursalCruda: string | null,
  opciones: { base?: string; f?: typeof fetch } = {},
): Promise<Imagen | null> {
  const clave = claveCruda.trim().toUpperCase();
  if (!CLAVE.test(clave)) return null;
  let suc = (sucursalCruda ?? "").trim().toUpperCase();
  if (suc && !SUCURSAL.test(suc)) return null;
  if (!suc) suc = (await sucursalDe(clave)) ?? "";
  if (!suc || !SUCURSAL.test(suc)) return null;
  const llave = `${suc}/${clave}`;
  if (memoria.has(llave)) return memoria.get(llave) ?? null;

  const base =
    (opciones.base ?? process.env["ERP_LOGOTIPOS_LECTURA_URL"] ?? "").trim() ||
    URL_LECTURA_POR_OMISION;
  const url = `${base.replace(/\/+$/, "")}/${encodeURIComponent(suc)}/${encodeURIComponent(clave)}.jpg`;
  return unaALaVez(llave, () => descargar(llave, url, opciones.f));
}

async function descargar(llave: string, url: string, f?: typeof fetch): Promise<Imagen | null> {
  const opciones = { f };
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), TIEMPO_MS);
  try {
    const r = await (opciones.f ?? fetch)(url, { signal: control.signal, redirect: "error" });
    const tipo = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\//i.test(tipo)) {
      if (r.status === 404) recordar(memoria, llave, null);
      return null;
    }
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length === 0 || bytes.length > TOPE_BYTES) return null;
    const img = { bytes, tipo: tipo.split(";")[0]!.trim() };
    recordar(memoria, llave, img);
    return img;
  } catch {
    anotarFalla(llave);
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

/** `/erp/logotipos/LN123/imagen` → `LN123`; null si la ruta no es ésta. */
export function claveDeRutaImagen(ruta: string): string | null {
  const m = /^\/erp\/logotipos\/([^/]+)\/imagen$/.exec(ruta);
  return m ? decodeURIComponent(m[1] ?? "") : null;
}

/* EL CONTORNO DE UN LOGOTIPO, LEÍDO DEL NT · `GET /erp/logotipos/:clave/contorno`
 * (2026-10-23, orden de Diego: las recodificaciones llegan con sus puntos y el
 * estudio muestra el contorno REAL del original).
 *
 * Tabla `pvuPuntContornoImgLogo` (conocimiento/logotipo/12-contorno-del-nt.md §1):
 * un renglón por segmento, en el lienzo de 500 del NT, sin columna de orden y
 * sin sucursal. Equivale a `spu_pvuPuntContornoImgLogo_Sel` (que no trae `Aro`),
 * pero como SELECT TOP: el consultor sólo acepta lecturas acotadas. 256 cubre los
 * contornos viejos (hasta 203 segmentos; la captura topa en 8 desde 2024-04-22,
 * `spu_LimitePuntosManualMed_Sel`). El polígono se reconstruye
 * encadenando LinFin → LinIni (§3); eso lo hace quien lo dibuja. */
export const SQL_CONTORNO_DEL_LOGO = `SELECT TOP 256 LinIniX, LinIniY, LinFinX, LinFinY, Aro FROM dbo.pvuPuntContornoImgLogo WHERE cve_logo = @clave`;
{
  const v = revisarSoloLectura(SQL_CONTORNO_DEL_LOGO);
  if (!v.ok) throw new Error(`SQL_CONTORNO_DEL_LOGO no pasa la guarda: ${v.motivo}`);
}
/* Opción B (2026-10-23): la medida del catálogo, para decidir si el contorno del
 * original es malo (caja > 0.5 cm fuera, `contornoDelOriginalEsMalo`). */
export const SQL_MEDIDA_DEL_LOGO = `SELECT TOP 1 ancho, alto FROM dbo.pvcatlogotipos WHERE cve_logo = @clave`;
{
  const v = revisarSoloLectura(SQL_MEDIDA_DEL_LOGO);
  if (!v.ok) throw new Error(`SQL_MEDIDA_DEL_LOGO no pasa la guarda: ${v.motivo}`);
}

export type SegmentoDelNt = { LinIniX: number; LinIniY: number; LinFinX: number; LinFinY: number };
export type ContornoDelNt = {
  clave: string;
  segmentos: SegmentoDelNt[];
  /** Aro de captura (cm); null si no hay contorno. */
  aro: number | null;
  /** true si el original no tiene puntos (< 3 segmentos): el recodificado nacerá
   *  sin ellos y el NT los pedirá a mano. Se avisa en pantalla, no se inventa. */
  sinContorno: boolean;
  /** Ancho y alto del catálogo (pvcatlogotipos), en cm; null si no hay dato. */
  anchoCm: number | null;
  altoCm: number | null;
};

/** El contorno del NT de una clave; null si la clave no es válida. */
export async function contornoDelLogotipo(claveCruda: string): Promise<ContornoDelNt | null> {
  const clave = claveCruda.trim().toUpperCase();
  if (!CLAVE.test(clave)) return null;
  const q = consultorPropio ?? (await consultorCatalogo());
  const filas = await q({
    nombre: "logotipo_contorno",
    texto: SQL_CONTORNO_DEL_LOGO,
    parametros: [{ nombre: "clave", tipo: "varchar", largo: 15, valor: clave }],
    timeoutMs: 8_000,
  });
  const n = (v: unknown) => (v == null || v === "" ? NaN : Math.round(Number(v)));
  const segmentos = filas
    .map((f) => ({
      LinIniX: n(f["LinIniX"]),
      LinIniY: n(f["LinIniY"]),
      LinFinX: n(f["LinFinX"]),
      LinFinY: n(f["LinFinY"]),
    }))
    .filter((s) => [s.LinIniX, s.LinIniY, s.LinFinX, s.LinFinY].every(Number.isFinite));
  const aroCrudo = Number(filas[0]?.["Aro"]);
  const medida = await q({
    nombre: "logotipo_medida",
    texto: SQL_MEDIDA_DEL_LOGO,
    parametros: [{ nombre: "clave", tipo: "varchar", largo: 15, valor: clave }],
    timeoutMs: 8_000,
  }).catch(() => []);
  const cm = (v: unknown) => {
    const x = Number(String(v ?? "").trim());
    return Number.isFinite(x) && x > 0 ? x : null;
  };
  return {
    clave,
    segmentos,
    aro: segmentos.length && Number.isFinite(aroCrudo) && aroCrudo > 0 ? aroCrudo : null,
    sinContorno: segmentos.length < 3,
    anchoCm: cm(medida[0]?.["ancho"]),
    altoCm: cm(medida[0]?.["alto"]),
  };
}

/** `/erp/logotipos/LN123/contorno` → `LN123`; null si la ruta no es ésta. */
export function claveDeRutaContorno(ruta: string): string | null {
  const m = /^\/erp\/logotipos\/([^/]+)\/contorno$/.exec(ruta);
  return m ? decodeURIComponent(m[1] ?? "") : null;
}

/* LA IMAGEN DE UNA POSICIÓN O DE UNA CINTA, LEÍDA DEL NT (2026-11-25, hoja del
 * pedido). RptPedidoPersonalizacion pinta `[Posicion.Imagen]`
 * (ReportePedidoRepository.cs:216-250): `ObtenerRutaPosicion("<lin><sublin><posic>.jpg")`
 * para un logotipo y `ObtenerRutaCinta("<Posic>.jpg")` para una cinta. El cuerpo
 * de ImagenesPVConfiguration no está en el SVN; las carpetas se ubicaron en el
 * mismo servidor de imágenes del NT, probadas el 2026-11-25 (GET 200 image/jpeg):
 * posiciones en `POS/modelos/` (080604, 0803O2, 0801Y3, 0801PS, 080158, 0801QP,
 * 080702, 0808KS: las de PB10662; la 0803O2 es el dibujo de la camisa con la
 * flecha al pecho derecho) y cintas en `POS/cintas/` (B, 2, A, AF, AN, 4, 39; en
 * `POS/modelos/` casi todas dan 404). Sólo GET, sin escritura. */
export const URL_POSICIONES_POR_OMISION = "http://172.16.0.17/POS/modelos/";
export const URL_CINTAS_POR_OMISION = "http://172.16.0.17/POS/cintas/";
const POSICION = /^[A-Z0-9]{1,8}$/;

export async function imagenDePosicion(
  tipo: "posicion" | "cinta",
  claveCruda: string,
  opciones: { base?: string; f?: typeof fetch } = {},
): Promise<Imagen | null> {
  const clave = claveCruda.trim().toUpperCase();
  if (!POSICION.test(clave)) return null;
  const llave = `${tipo}:${clave}`;
  if (memoria.has(llave)) return memoria.get(llave) ?? null;
  const variable = tipo === "cinta" ? "ERP_CINTAS_LECTURA_URL" : "ERP_POSICIONES_LECTURA_URL";
  const base =
    (opciones.base ?? process.env[variable] ?? "").trim() ||
    (tipo === "cinta" ? URL_CINTAS_POR_OMISION : URL_POSICIONES_POR_OMISION);
  const url = `${base.replace(/\/+$/, "")}/${encodeURIComponent(clave)}.jpg`;
  return unaALaVez(llave, () => descargar(llave, url, opciones.f));
}

/** `/erp/posiciones/0803O2/imagen` → posición; `/erp/cintas/AF/imagen` → cinta. */
export function rutaImagenDePosicion(
  ruta: string,
): { tipo: "posicion" | "cinta"; clave: string } | null {
  const m = /^\/erp\/(posiciones|cintas)\/([^/]+)\/imagen$/.exec(ruta);
  if (!m) return null;
  return { tipo: m[1] === "cintas" ? "cinta" : "posicion", clave: decodeURIComponent(m[2] ?? "") };
}
