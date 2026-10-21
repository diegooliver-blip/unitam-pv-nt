import { useSyncExternalStore } from "react";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { colorDeEsquinas, mascaraDeImagen } from "@/lib/logo-imagen";
import { huellaDeCambios, recolorearPixeles } from "@/lib/hilo-por-prenda";

/* LA IMAGEN DEL BORDADO CON LOS HILOS QUE SE ESCOGIERON EN LA HOJA.
 *
 * Sólo visual: el arte que viaja al NT no cambia (va el original y su mapa de
 * hilos). Se recolorea en un lienzo y se guarda en caché por arte + cambios;
 * mientras se calcula se enseña el arte tal cual. Un arte que el lienzo no
 * puede leer (otro origen sin CORS) se queda como está: no se inventa. */

const cache = new Map<string, string | null>();
const enCurso = new Set<string>();
const oyentes = new Set<() => void>();
let version = 0;
const avisar = () => {
  version++;
  for (const f of oyentes) f();
};

async function recolorear(src: string, mapa: MapaDeHilos): Promise<string | null> {
  const img = new Image();
  if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx || !c.width || !c.height) return null;
  ctx.drawImage(img, 0, 0);
  const datos = ctx.getImageData(0, 0, c.width, c.height);
  const { usoAlfa } = mascaraDeImagen(datos);
  const fondo = usoAlfa ? null : colorDeEsquinas(datos.data, c.width, c.height);
  if (recolorearPixeles(datos.data, mapa.areas, mapa, fondo) === 0) return null;
  ctx.putImageData(datos, 0, 0);
  return c.toDataURL("image/png");
}

/** El arte con los hilos cambiados, o el mismo `src` mientras se calcula o si
 *  no hay cambios. Llamar dentro de un componente que use `useArtesConHilos`. */
export function arteConHilos(
  src: string | null,
  mapa: MapaDeHilos | null | undefined,
): string | null {
  if (!src || typeof document === "undefined") return src;
  const huella = huellaDeCambios(mapa);
  if (!huella || !mapa) return src;
  const llave = `${huella}\u0000${src}`;
  if (cache.has(llave)) return cache.get(llave) ?? src;
  if (!enCurso.has(llave)) {
    enCurso.add(llave);
    recolorear(src, mapa)
      .catch(() => null)
      .then((r) => {
        cache.set(llave, r);
        enCurso.delete(llave);
        avisar();
      });
  }
  return src;
}

/** Re-pinta el componente cuando termina un recoloreado. */
export function useArtesConHilos(): number {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => {
        oyentes.delete(f);
      };
    },
    () => version,
    () => 0,
  );
}
