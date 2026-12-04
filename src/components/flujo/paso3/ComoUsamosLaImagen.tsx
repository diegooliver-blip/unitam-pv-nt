import { useEffect, useRef } from "react";
import { ImageUp, Sparkles } from "lucide-react";

/* «¿CÓMO USAMOS ESTA IMAGEN?», EN LA PANTALLA DE LA COLABORADORA (Diego,
 * 2026-12-04: «ese botón lo quiero en la pantalla de la colaboradora, no
 * quiero que el cliente lo tenga que hacer desde su celular»).
 *
 * La pregunta del 2026-11-06 vivía en la página del celular. Ahora el cliente
 * sólo elige su foto; al llegar a la tablet se pregunta aquí, con la imagen a
 * la vista: que UNITAM la limpie y recorte (el camino automático de siempre) o
 * usarla así, como llegó. Ninguna va marcada: nada se decide en silencio. */
export function ComoUsamosLaImagen({
  imagen,
  enCola,
  onAutomatico,
  onTalCual,
}: {
  imagen: string;
  /** Cuántas más llegaron del celular y esperan su turno. */
  enCola: number;
  onAutomatico: () => void;
  onTalCual: () => void;
}) {
  /* El foco va a la tarjeta, no a un botón: enfocar uno lo marcaría. */
  const caja = useRef<HTMLElement | null>(null);
  useEffect(() => {
    caja.current?.focus({ preventScroll: true });
  }, []);
  const boton =
    "touch press flex min-h-16 w-full items-center gap-3 rounded-xl border-2 border-border bg-background px-4 py-2 text-left text-[15px] font-semibold text-foreground hover:border-primary";
  return (
    <section
      ref={caja}
      tabIndex={-1}
      className="estudio-desliza mx-auto grid w-full max-w-3xl gap-3 rounded-2xl border border-border bg-card p-3 outline-none sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:p-4"
      data-testid="como-usamos-la-imagen"
      aria-labelledby="como-usamos-la-imagen-titulo"
    >
      <div className="grid min-h-0 w-full place-items-center rounded-xl border border-border bg-white p-2">
        <img
          src={imagen}
          alt="La imagen que llegó del celular"
          className="max-h-[24vh] w-auto max-w-full object-contain sm:max-h-[34vh]"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-2.5">
        <h3
          id="como-usamos-la-imagen-titulo"
          className="font-[family-name:var(--tela-letra-trabajo)] text-[1.25rem] leading-snug font-semibold text-foreground"
        >
          Llegó del celular. ¿Cómo usamos esta imagen?
        </h3>
        <button
          type="button"
          data-testid="tratamiento-automatico"
          className={boton}
          onClick={onAutomatico}
        >
          <Sparkles className="size-5 shrink-0 text-primary" aria-hidden />
          <span>
            Que UNITAM la limpie y recorte
            <span className="block text-xs font-normal text-muted-foreground">
              Le quitamos el fondo y la dejamos lista para bordar.
            </span>
          </span>
        </button>
        <button
          type="button"
          data-testid="tratamiento-tal-cual"
          className={boton}
          onClick={onTalCual}
        >
          <ImageUp className="size-5 shrink-0 text-primary" aria-hidden />
          <span>
            Usarla así, como la subió
            <span className="block text-xs font-normal text-muted-foreground">
              No le cambiamos nada.
            </span>
          </span>
        </button>
        {enCola > 0 && (
          <p className="text-[12px] text-muted-foreground" data-testid="como-usamos-en-cola">
            {enCola === 1 ? "Llegó 1 imagen más" : `Llegaron ${enCola} imágenes más`}: se pregunta
            por cada una en su turno.
          </p>
        )}
      </div>
    </section>
  );
}
