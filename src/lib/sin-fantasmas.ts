/**
 * Sin fotos fantasma pegadas en la esquina (2026-11-27).
 *
 * Diego lo vio dos veces en el estudio: una copia de la foto de la prenda, a
 * 150 px y medio transparente, se queda encimada arriba a la izquierda. Es un
 * clon de `img.prenda-foto` colgado directo del `<body>`; ni la app ni sus
 * librerías lo crean: nace del arrastre NATIVO de la imagen (el navegador o una
 * extensión arma su «imagen de arrastre» con un clon y no lo quita).
 *
 * La app no usa el arrastre nativo en ningún lado (sus arrastres son con
 * pointer events), así que:
 *  1. ninguna imagen arranca un arrastre nativo, y
 *  2. si aun así aparece un clon de una foto de la app colgado del `<body>`,
 *     se quita en cuanto aparece.
 */

const CLASES_DE_LA_APP = ["prenda-foto"];

/** Lo que React pinta lleva su fibra colgada (`__reactFiber$…`). Una ventana
 *  de la app abierta en portal sobre el `<body>` —p. ej. el estudio de UNA
 *  prenda desde la hoja, cuya primera imagen es la foto de la prenda— NO es un
 *  clon suelto: quitarla dejaba el botón «Personalizar logotipo» sin hacer
 *  nada (React la creía montada y ya no estaba en la página). */
function esDeReact(n: Node): boolean {
  return Object.keys(n).some((k) => k.startsWith("__reactFiber$"));
}

function esClonSuelto(n: Node): n is HTMLElement {
  if (!(n instanceof HTMLElement) || n.parentElement !== document.body) return false;
  if (esDeReact(n)) return false;
  const img = n.tagName === "IMG" ? n : n.querySelector("img");
  return !!img && CLASES_DE_LA_APP.some((c) => img.classList.contains(c));
}

function barrer(): void {
  for (const n of Array.from(document.body.children)) if (esClonSuelto(n)) n.remove();
}

export function instalarSinFantasmas(): () => void {
  const alArrastrar = (ev: DragEvent) => {
    const t = ev.target;
    if (t instanceof HTMLImageElement || (t instanceof Element && t.closest("img"))) {
      ev.preventDefault();
    }
  };
  const tarde = () => setTimeout(barrer, 0);
  document.addEventListener("dragstart", alArrastrar, true);
  document.addEventListener("dragend", tarde, true);
  document.addEventListener("pointerup", tarde, true);
  const obs = new MutationObserver((cambios) => {
    for (const c of cambios)
      for (const n of Array.from(c.addedNodes)) if (esClonSuelto(n)) n.remove();
  });
  obs.observe(document.body, { childList: true });
  barrer();
  return () => {
    document.removeEventListener("dragstart", alArrastrar, true);
    document.removeEventListener("dragend", tarde, true);
    document.removeEventListener("pointerup", tarde, true);
    obs.disconnect();
  };
}
