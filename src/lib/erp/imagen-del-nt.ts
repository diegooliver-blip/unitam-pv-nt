import { modoDeConexion } from "@/lib/erp/modo-de-conexion";
import { rutaAlBridge } from "@/lib/erp/ruta-al-bridge";
import { urlArteLogo } from "@/lib/logos-norte-url";

/* LA IMAGEN DE UN LOGOTIPO DEL CATÁLOGO, DE CUALQUIER SUCURSAL (Diego, 2026-10-19).
 *
 * Dos fuentes, en este orden:
 *  1. El blob de Azure (`urlArteLogo`): el PNG limpio de Diseño. Sólo existe para
 *     ~5 000 logotipos de NORTE.
 *  2. El servidor de imágenes del NT, por el bridge: `GET /erp/logotipos/:clave/imagen`
 *     (`bridge/logotipos-lectura.ts`), que lee `http://172.16.0.17/POS/logos/
 *     <sucursal>/<clave>.jpg` — la URL de `framework.config`, sección «ImagenesPV».
 *     Ahí están las de las 108 sucursales y PRUEBAS, incluidas las que sube la
 *     plataforma con `SolicitudLogotiposweb.php`.
 *
 * UN SOLO RESPALDO PARA TODA LA APP. Hay trece lugares que pintan un logotipo
 * con `urlArteLogo` (buscador, prenda, tira del 4.2, carrito, resumen…), cada
 * uno con su «si falla, escóndelo». En vez de tocarlos uno por uno,
 * `instalarRespaldoDeArte` escucha en captura el `error` de cualquier <img> del
 * blob y le cambia la fuente a la del NT; si ésa también falla, sigue el
 * comportamiento de cada componente (esconder o su respaldo).
 *
 * Sólo en modo `directo` (la tablet habla con el bridge). Sin bridge, la única
 * fuente es el blob, como antes. Los <canvas> que cargan con `new Image()` (PDF,
 * firma) no pasan por aquí: usan sólo el blob. */

const ENV = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
const BASE_DEL_BRIDGE: string | null =
  modoDeConexion({
    VITE_ERP_MODO: ENV["VITE_ERP_MODO"],
    VITE_ERP_BRIDGE_URL: ENV["VITE_ERP_BRIDGE_URL"],
  }) === "directo"
    ? (ENV["VITE_ERP_BRIDGE_URL"] ?? "").trim().replace(/\/+$/, "") || null
    : null;

/** La URL de la imagen en el NT por el bridge; null sin bridge. La sucursal es
 *  opcional: sin ella el bridge la busca en `pvcatlogotipos`. En otra laptop
 *  sale por el puente remoto (`ruta-al-bridge.ts`, mismo origen). */
export function urlImagenDelNt(clave: string, sucursal?: string | null): string | null {
  const c = clave.trim().toUpperCase();
  const base = BASE_DEL_BRIDGE ? (rutaAlBridge.baseParaImagen() ?? BASE_DEL_BRIDGE) : null;
  if (!base || !/^[A-Z0-9-]{2,15}$/.test(c)) return null;
  const s = (sucursal ?? "").trim().toUpperCase();
  return `${base}/erp/logotipos/${encodeURIComponent(c)}/imagen${
    s ? `?sucursal=${encodeURIComponent(s)}` : ""
  }`;
}

/** La imagen de una posición (`posicion`, «080604») o de una cinta (`cinta`,
 *  «AF») del NT por el bridge (`bridge/logotipos-lectura.ts`); null sin bridge. */
export function urlImagenDePosicionDelNt(tipo: "posicion" | "cinta", clave: string): string | null {
  const c = clave.trim().toUpperCase();
  const base = BASE_DEL_BRIDGE ? (rutaAlBridge.baseParaImagen() ?? BASE_DEL_BRIDGE) : null;
  if (!base || !/^[A-Z0-9]{1,8}$/.test(c)) return null;
  return `${base}/erp/${tipo === "cinta" ? "cintas" : "posiciones"}/${encodeURIComponent(c)}/imagen`;
}

const PREFIJO_BLOB = urlArteLogo("X").slice(0, -"X.png".length);

/** La clave de una URL del blob de logotipos; null si la URL no es de ahí. */
export function claveDeUrlDelBlob(src: string): string | null {
  if (!src.startsWith(PREFIJO_BLOB)) return null;
  const m = /^([A-Za-z0-9-]{2,15})\.png$/.exec(src.slice(PREFIJO_BLOB.length));
  return m ? m[1]!.toUpperCase() : null;
}

/** La fuente alterna de una URL del blob (la del NT), o null. */
export const alternaDe = (src: string): string | null => {
  const c = claveDeUrlDelBlob(src);
  return c ? urlImagenDelNt(c) : null;
};

let instalado = false;
/** Se llama una vez en la raíz de la app. */
export function instalarRespaldoDeArte(): void {
  if (instalado || typeof document === "undefined" || !BASE_DEL_BRIDGE) return;
  instalado = true;
  document.addEventListener(
    "error",
    (ev) => {
      const img = ev.target;
      if (!(img instanceof HTMLImageElement) || img.dataset["respaldoNt"]) return;
      const alterna = alternaDe(img.currentSrc || img.src);
      if (!alterna) return;
      img.dataset["respaldoNt"] = "si";
      /* El componente puede esconderla en su propio onError: al cargar la
       * alterna se vuelve a enseñar. */
      img.addEventListener(
        "load",
        () => {
          img.style.visibility = "";
        },
        { once: true },
      );
      img.src = alterna;
    },
    true,
  );
}
