import { useEffect, type RefObject } from "react";

/* LAS BARRAS DE ABAJO SE MIDEN, NO SE ADIVINAN (v46, diagnóstico 1-dic,
 * hallazgo 12). La barra «Atrás · ayuda · Generar» y la de «Siguiente: dónde
 * va» van pegadas (sticky) al pie del momento; su alto cambia con la pantalla,
 * con la letra raíz (ver «SISTEMA ADAPTATIVO» en styles-armazon.css) y con lo
 * que traen dentro (una ayuda de dos renglones, un aviso). Con un alto fijo
 * en CSS (58 px, 160 px) tapaban la liga del QR, «¿Así está bien?», los
 * resultados de la búsqueda y la previa del texto en 1536×730.
 *
 * Aquí se miden de verdad y se publican en el contenedor que desplaza:
 *   --alto-barra-atras   alto de la barra de «Atrás» (0 si no hay)
 *   --alto-barras-abajo  lo que tapan las dos juntas
 * El CSS los usa para `scroll-padding-bottom`, `scroll-margin-bottom` y para
 * pegar «Siguiente» justo encima de «Atrás». */
export const SELECTOR_BARRA_ATRAS = ".estudio-acciones";
export const SELECTOR_BARRAS_ABAJO = [
  SELECTOR_BARRA_ATRAS,
  '.estudio-subpasos__acciones:has([data-testid="siguiente-al-tamano"])',
  "[data-barra-abajo]",
].join(", ");

function altoVisible(el: Element | null): number {
  if (!(el instanceof HTMLElement) || el.offsetParent === null) return 0;
  return Math.round(el.getBoundingClientRect().height);
}

export function useBarrasDeAbajo(lienzo: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const raiz = lienzo.current;
    if (!raiz || typeof ResizeObserver === "undefined") return;
    let cuadro = 0;
    const observadas = new Set<Element>();
    const medir = () => {
      cuadro = 0;
      const barras = Array.from(raiz.querySelectorAll(SELECTOR_BARRAS_ABAJO));
      for (const b of observadas) {
        if (!b.isConnected) {
          observadas.delete(b);
          alTamano.unobserve(b);
        }
      }
      for (const b of barras) {
        if (!observadas.has(b)) {
          observadas.add(b);
          alTamano.observe(b);
        }
      }
      const atras = altoVisible(raiz.querySelector(SELECTOR_BARRA_ATRAS));
      const total = barras.reduce((s, b) => s + altoVisible(b), 0);
      raiz.style.setProperty("--alto-barra-atras", `${atras}px`);
      raiz.style.setProperty("--alto-barras-abajo", `${total}px`);
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };
    const alTamano = new ResizeObserver(pedir);
    const alCambio = new MutationObserver(pedir);
    alCambio.observe(raiz, { childList: true, subtree: true });
    alTamano.observe(raiz);
    medir();
    return () => {
      cancelAnimationFrame(cuadro);
      alTamano.disconnect();
      alCambio.disconnect();
    };
  }, [lienzo]);
}
