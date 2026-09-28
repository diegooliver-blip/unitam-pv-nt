import { useEffect, useState } from "react";

/** Los centímetros del arte, para poder compararlo contra el máximo.
 *
 * El tamaño elegido dice cuánto debe medir el LADO MAYOR en esa posición
 * (`cmDeTamano`); la imagen dice en qué proporción. De las dos sale el
 * rectángulo real, que es lo que el aro tiene que aguantar. Sin imagen cargada
 * no se inventa una proporción: se devuelve null y quien llama lo dice. */
export function useMedidaDelArte(src: string, cmDestino: number | null) {
  const [prop, setProp] = useState<number | null>(null);
  useEffect(() => {
    let vivo = true;
    if (!src) {
      setProp(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (vivo && img.naturalHeight > 0) setProp(img.naturalWidth / img.naturalHeight);
    };
    img.src = src;
    return () => {
      vivo = false;
    };
  }, [src]);
  if (cmDestino == null || prop == null) return { anchoCm: null, altoCm: null };
  const redondear = (v: number) => Math.round(v * 10) / 10;
  return prop >= 1
    ? { anchoCm: redondear(cmDestino), altoCm: redondear(cmDestino / prop) }
    : { anchoCm: redondear(cmDestino * prop), altoCm: redondear(cmDestino) };
}
