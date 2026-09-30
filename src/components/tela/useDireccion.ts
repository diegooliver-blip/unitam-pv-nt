import { useRef } from "react";

/* useDireccion · hacia dónde va la Escena.
 *
 *   const dir = useDireccion(ORDEN[paso]);
 *   <Escena clave={paso} direccion={dir}>…</Escena>
 *
 * Compara el índice del paso con el del render anterior: si sube, se avanza
 * (la pregunta vieja se va a la izquierda); si baja, se vuelve. Mientras no
 * cambie, conserva la última dirección. Idempotente en el doble render de
 * StrictMode: la segunda pasada ya ve el índice guardado. */
export function useDireccion(indice: number): "adelante" | "atras" {
  const previo = useRef(indice);
  const dir = useRef<"adelante" | "atras">("adelante");
  if (previo.current !== indice) {
    dir.current = indice > previo.current ? "adelante" : "atras";
    previo.current = indice;
  }
  return dir.current;
}
