import { useEffect, useRef } from "react";
import { SUCURSALES } from "@/lib/catalogo";
import { usePedido } from "@/lib/pedido-store";
import bataMedica from "@/assets/bata-medica.jpg";

export function Paso1Cliente({ onContinuar }: { onContinuar: () => void }) {
  const { pedido, set } = usePedido();
  const nombreRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nombreRef.current?.focus();
  }, []);

  const listo =
    pedido.nombre.trim().length >= 3 &&
    pedido.whatsapp.replace(/\D/g, "").length >= 10 &&
    pedido.consentimiento;

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="animate-rise py-2">
        <p className="text-xs font-bold text-primary uppercase">
          Paso 1 de 4
        </p>
        <h1 className="mt-4 max-w-xl text-4xl leading-tight font-medium sm:text-5xl">Comencemos su pedido</h1>
        <p className="mt-4 max-w-lg text-base leading-relaxed text-muted-foreground">
          Compártanos dos datos para preparar su selección de uniformes.
        </p>

        <form
          className="mt-10 max-w-xl space-y-7"
          onSubmit={(e) => {
            e.preventDefault();
            if (listo) onContinuar();
          }}
        >
          <label className="block">
            <span className="text-sm font-bold text-foreground">Su nombre</span>
            <input
              ref={nombreRef}
              value={pedido.nombre}
              onChange={(e) => set({ nombre: e.target.value })}
              placeholder="María Hernández"
              autoComplete="name"
              className="touch mt-2 w-full rounded-lg border border-input bg-card px-5 text-lg font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
            />
          </label>

          <label className="block">
            <span className="text-sm font-bold text-foreground">WhatsApp</span>
            <input
              value={pedido.whatsapp}
              onChange={(e) => set({ whatsapp: e.target.value })}
              inputMode="tel"
              placeholder="55 1234 5678"
              autoComplete="tel"
              className="touch mt-2 w-full rounded-lg border border-input bg-card px-5 text-lg font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
            />
            <span className="mt-2 block text-sm text-muted-foreground">
              Ahí le avisamos cuando su pedido esté listo.
            </span>
          </label>

          <button
            type="button"
            onClick={() => set({ consentimiento: !pedido.consentimiento })}
            aria-pressed={pedido.consentimiento}
            className={[
               "touch flex w-full items-start gap-4 rounded-lg border p-5 text-left",
              pedido.consentimiento
                 ? "border-primary bg-primary/5"
                 : "border-border bg-card",
            ].join(" ")}
          >
            <span
              className={[
                "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 text-lg font-black",
                pedido.consentimiento
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-muted-foreground/60",
              ].join(" ")}
            >
              {pedido.consentimiento ? "✓" : ""}
            </span>
            <span className="min-w-0 text-base leading-snug">
              Acepto que UNITAM use mis datos para procesar y entregar este pedido, y
              autorizo recibir avisos por WhatsApp.
            </span>
          </button>

          <button
            type="submit"
            disabled={!listo}
            className="touch btn-hero w-full rounded-full px-8 text-base disabled:opacity-40 disabled:shadow-none"
          >
            Continuar →
          </button>
        </form>
      </section>

      <aside className="space-y-5">
        <figure className="animate-rise overflow-hidden rounded-xl" style={{ animationDelay: "80ms" }}>
          <img src={bataMedica} alt="Uniforme médico UNITAM" className="aspect-[4/5] w-full object-cover" />
          <figcaption className="border-x border-b border-border bg-card px-5 py-4 text-xs font-semibold text-muted-foreground">
            Uniformes hechos para su equipo
          </figcaption>
        </figure>
        <div className="animate-rise border-t border-border pt-5" style={{ animationDelay: "120ms" }}>
          <p className="text-xs font-bold text-muted-foreground uppercase">
            Tablet detectada en
          </p>
          <p className="mt-2 font-display text-lg">{pedido.sucursal}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {SUCURSALES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => set({ sucursal: s })}
                className={[
                  "touch rounded-lg border px-4 text-sm font-semibold",
                  s === pedido.sucursal
                    ? "border-primary bg-primary/15"
                    : "border-border text-muted-foreground",
                ].join(" ")}
              >
                {s.replace("Sucursal ", "")}
              </button>
            ))}
          </div>
        </div>

      </aside>
    </div>
  );
}
