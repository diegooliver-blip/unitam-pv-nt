import { useEffect, useRef, useState, type ReactNode } from "react";
import { dpiPara } from "@/lib/puntadas/desde-arte";
import { pedirTrueView, type TrueViewListo } from "@/lib/puntadas/trueview-en-worker";

/* ── El logotipo ya bordado sobre la prenda (TrueView del motor de puntadas) ─
 *
 * Diego, 2026-10-28: «sigo viendo los logotipos exactamente igual», y quiere
 * verlos «PEGADOS o PLASMADOS» en la prenda, como el TrueView de Wilcom. Esto
 * pinta la lista REAL de puntadas del motor propio (`src/lib/puntadas/`): cada
 * puntada como hilo, con sombra entre filas, sombra de contacto sobre la tela
 * y relieve de conjunto.
 *
 * REEMPLAZA LA CAPA DEL ARTE, NO LA COLOCACIÓN. `children` es la vista de
 * siempre (el bordado realista o el arte): se queda montada debajo, fija el
 * tamaño de la caja y se ve mientras el worker calcula. Al llegar el TrueView
 * se pinta encima, en el lugar exacto de la tinta del arte (`colocacion`), y
 * la vista de siempre se desvanece (fundido corto; sin animación con
 * `prefers-reduced-motion`). Si el worker falla o tarda más de 8 s, se queda
 * la vista de siempre (`data-estado="fallo"`).
 *
 * SÓLO VISUAL. La imagen que viaja al NT (`arteAlNtDe`), el PDF y los montos
 * no pasan por aquí. */

function pintar(lienzo: HTMLCanvasElement, r: TrueViewListo) {
  lienzo.width = r.width;
  lienzo.height = r.height;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return;
  const datos = ctx.createImageData(r.width, r.height);
  datos.data.set(new Uint8ClampedArray(r.data));
  ctx.putImageData(datos, 0, 0);
}

export function TrueViewPuntadas({
  src,
  anchoDeLaImagenMm,
  quitarFondo,
  hilos = "",
  resolucion = 480,
  children,
}: {
  src: string;
  /** Lo que mide en la prenda el ancho de la imagen del arte, en mm (la
   *  misma cuenta que da el ancho de la caja). */
  anchoDeLaImagenMm: number;
  /** El arte trae fondo opaco y hay que quitarlo antes de trazar (logotipo
   *  del catálogo del ERP). */
  quitarFondo: boolean;
  hilos?: string;
  /** Px aproximados que ocupa el arte en pantalla (más = más resolución). */
  resolucion?: number;
  /** La vista de siempre: se ve mientras calcula y si falla. */
  children: ReactNode;
}) {
  const [r, setR] = useState<TrueViewListo | null>(null);
  const [estado, setEstado] = useState<"calculando" | "listo" | "fallo">("calculando");
  const lienzo = useRef<HTMLCanvasElement>(null);
  const dpi = dpiPara(resolucion, anchoDeLaImagenMm);

  useEffect(() => {
    let vivo = true;
    setEstado("calculando");
    setR(null);
    pedirTrueView({ src, anchoDeLaImagenMm, quitarFondo, dpi, hilos }).then(
      (x) => {
        if (!vivo) return;
        setR(x);
        setEstado("listo");
      },
      () => vivo && setEstado("fallo"),
    );
    return () => {
      vivo = false;
    };
  }, [src, anchoDeLaImagenMm, quitarFondo, dpi, hilos]);

  useEffect(() => {
    if (r && lienzo.current) pintar(lienzo.current, r);
  }, [r]);

  const c = r?.colocacion;
  return (
    <div
      className="relative"
      data-testid="trueview-puntadas"
      data-estado={estado}
      {...(r
        ? {
            "data-puntadas": r.resumen.puntadas,
            "data-cortes": r.resumen.trims,
            "data-ms": Math.round(r.msTotal),
          }
        : {})}
    >
      <div
        className={`motion-safe:transition-opacity motion-safe:duration-300 ${
          estado === "listo" ? "opacity-0" : "opacity-100"
        }`}
      >
        {children}
      </div>
      {c && (
        <canvas
          ref={lienzo}
          aria-hidden
          data-testid="trueview-puntadas-lienzo"
          className="pointer-events-none absolute max-w-none motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
          style={{
            left: `${c.izquierdaPct}%`,
            top: `${c.arribaPct}%`,
            width: `${c.anchoPct}%`,
            height: `${c.altoPct}%`,
          }}
        />
      )}
    </div>
  );
}
