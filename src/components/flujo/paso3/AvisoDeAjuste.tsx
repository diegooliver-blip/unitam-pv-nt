/* MINI VENTANA DEL AJUSTE AUTOMÁTICO (Diego, 2026-11-24, vuelta 3).
 *
 * «Cuando el cliente ponga una medida incorrecta: primero una mini pestañita
 * que explique por qué salió esa alarma y proponga nuevas medidas; sólo cuando
 * pongan cosas que no acepte el ERP; botón ACEPTAR para cerrarla».
 *
 * Popover junto al campo (no modal: no tapa la pantalla ni detiene la edición).
 * Flota sobre el panel (posición absoluta) para no empujar «Tamaño y ajustes»,
 * que a 1536×730 cabe justo. Foco en «Aceptar» al abrir; Escape cierra.
 * La lógica vive en `lib/propuesta-de-medida.ts`. */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./aviso-de-ajuste.css";

export function AvisoDeAjuste({
  titulo = "Ajustamos la medida",
  razon,
  pidio,
  quedo,
  onAceptar,
  extra,
  testid = "aviso-de-ajuste",
  arriba = false,
  ancla,
}: {
  titulo?: string;
  razon: string;
  /** «20 × 10 cm». */
  pidio: string;
  /** «13 × 6.5 cm»; null = no hubo ajuste posible (sólo se explica). */
  quedo: string | null;
  onAceptar: () => void;
  /** Un botón secundario (p. ej. «Partir en 2 renglones»). */
  extra?: ReactNode;
  testid?: string;
  /** true = se abre hacia arriba del campo. */
  arriba?: boolean;
  /** Selector del campo junto al que se abre (p. ej. la medida del renglón que
   * se ajustó); con varios gana el primero que exista. Sin él, el ancla es el
   * contenedor donde se monta. */
  ancla?: string | readonly string[] | undefined;
}) {
  const id = useId();
  const selectores = ancla == null ? [] : typeof ancla === "string" ? [ancla] : ancla;
  const claveAncla = selectores.join("|");
  const campo = () => {
    for (const q of selectores) {
      const e = document.querySelector<HTMLElement>(q);
      if (e) return e;
    }
    return null;
  };
  const boton = useRef<HTMLButtonElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  /* Marca en el lugar del campo: su padre es el ancla; la ventana va en un
   * portal a <body> (el panel recorta y tiene contexto propio). */
  const marca = useRef<HTMLSpanElement>(null);
  /* FIJA A LA PANTALLA (1536×730): el panel «Tamaño y ajustes» recorta lo que
   * sale de él, así que se coloca con `position: fixed` junto a su ancla (el
   * contenedor del campo) y se acota a la ventana. */
  const [lugar, setLugar] = useState<{ top: number; left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const colocar = () => {
      const elAncla = campo() ?? marca.current?.parentElement;
      const yo = caja.current;
      if (!elAncla || !yo) return;
      const r = elAncla.getBoundingClientRect();
      const h = yo.offsetHeight;
      const width = Math.min(360, Math.max(240, r.width));
      const deseado = arriba ? r.top - h - 8 : r.bottom + 8;
      const top = Math.max(8, Math.min(deseado, window.innerHeight - h - 8));
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      setLugar({ top, left, width });
    };
    /* El campo puede estar fuera de la vista (los renglones desplazan por
     * dentro): se trae antes de colocar la ventana junto a él. */
    campo()?.scrollIntoView({ block: "nearest" });
    colocar();
    window.addEventListener("resize", colocar);
    window.addEventListener("scroll", colocar, true);
    return () => {
      window.removeEventListener("resize", colocar);
      window.removeEventListener("scroll", colocar, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arriba, razon, claveAncla]);
  const colocada = lugar != null;
  useEffect(() => {
    if (colocada) boton.current?.focus({ preventScroll: true });
  }, [razon, colocada]);
  const ventana = (
    <div
      ref={caja}
      style={
        lugar
          ? {
              position: "fixed",
              top: lugar.top,
              left: lugar.left,
              width: lugar.width,
              right: "auto",
              bottom: "auto",
            }
          : { visibility: "hidden" }
      }
      role="dialog"
      aria-modal="false"
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-r`}
      data-testid={testid}
      className={`aviso-ajuste${arriba ? " aviso-ajuste--arriba" : ""}`}
      onKeyDown={(ev) => {
        if (ev.key === "Escape") {
          ev.stopPropagation();
          onAceptar();
        }
      }}
    >
      <p id={`${id}-t`} className="aviso-ajuste__titulo">
        {titulo}
      </p>
      <p id={`${id}-r`} className="aviso-ajuste__razon" data-testid={`${testid}-razon`}>
        {razon}
      </p>
      <dl className={`aviso-ajuste__cambio${quedo ? "" : " aviso-ajuste__cambio--solo"}`}>
        <div>
          <dt>Pediste</dt>
          <dd data-testid={`${testid}-pidio`}>{pidio}</dd>
        </div>
        {quedo && (
          <div className="aviso-ajuste__quedo">
            <dt>Quedó</dt>
            <dd data-testid={`${testid}-quedo`}>{quedo}</dd>
          </div>
        )}
      </dl>
      <div className="aviso-ajuste__acciones">
        {extra}
        <button
          ref={boton}
          type="button"
          className="aviso-ajuste__aceptar"
          data-testid={`${testid}-aceptar`}
          onClick={onAceptar}
        >
          Aceptar
        </button>
      </div>
    </div>
  );
  return (
    <>
      <span ref={marca} aria-hidden style={{ display: "none" }} />
      {typeof document !== "undefined" ? createPortal(ventana, document.body) : null}
    </>
  );
}
