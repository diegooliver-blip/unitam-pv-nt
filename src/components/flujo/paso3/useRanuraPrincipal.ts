import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** UNA SOLA BARRA ABAJO (DEFINIDO 2026-12-01 noche): el botón principal del paso
 *  se pinta en la ranura `[data-ranura-principal]` de la barra de «Atrás»
 *  (Paso3Bordado), que siempre está a la vista. Se busca tras cada render porque
 *  la barra se monta y desmonta sola; sin ranura, el botón se queda donde está.
 *  Con la ventana «Subir nuevo bordado» abierta (`[data-ventana="si"]`) la
 *  barra queda detrás del velo y no se puede tocar: el botón se queda en la
 *  ventana (v46, 1-dic: «Usar este logotipo» quedaba inalcanzable). */
export function useRanuraPrincipal(): (nodo: ReactNode) => ReactNode {
  const [ranura, setRanura] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const ventana = document.querySelector('[data-ventana="si"]');
    const r = ventana ? null : document.querySelector<HTMLElement>("[data-ranura-principal]");
    if (r !== ranura) setRanura(r);
  });
  return (nodo) => (ranura && ranura.isConnected ? createPortal(nodo, ranura) : nodo);
}
