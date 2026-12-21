import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { BuscadorDeLista, type PropsDelBuscador } from "@/components/BuscadorDeLista";

/* ELEGIR DE UNA LISTA LARGA · el sustituto de la lista nativa (C4, 2026-12-21).
 *
 * Plegado enseña lo elegido en un renglón; al tocarlo aparece el buscador único
 * con el campo ya enfocado. Elegir un renglón lo pliega de nuevo. Mismas reglas
 * de búsqueda que toda la plataforma (`BuscadorDeLista`). */
export function ElegirDeLista<T>({
  valor,
  etiquetaDelCampo,
  quitar,
  disabled = false,
  testidDelBoton,
  testidDelPanel,
  claseDelBoton = "",
  className = "",
  onElegir,
  ...buscador
}: Omit<PropsDelBuscador<T>, "autoFocus" | "className"> & {
  /** Lo que se lee plegado: lo elegido, o la invitación a elegir. */
  valor: ReactNode;
  /** Nombre accesible del renglón plegado («Color del renglón 1»). */
  etiquetaDelCampo: string;
  /** Renglón fijo arriba de la lista para dejarlo sin elegir («Igual que el hilo»). */
  quitar?: { etiqueta: string; onClick: () => void } | undefined;
  disabled?: boolean | undefined;
  testidDelBoton?: string | undefined;
  testidDelPanel?: string | undefined;
  claseDelBoton?: string | undefined;
  className?: string | undefined;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div
      className={`min-w-0 ${abierto ? "w-full basis-full" : "flex-1"} ${className}`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && abierto) {
          e.stopPropagation();
          setAbierto(false);
        }
      }}
    >
      <button
        type="button"
        aria-label={etiquetaDelCampo}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        disabled={disabled}
        data-testid={testidDelBoton}
        onClick={() => setAbierto((v) => !v)}
        className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-border bg-card px-3 text-left text-[13px] text-foreground disabled:opacity-60 ${claseDelBoton}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">{valor}</span>
        <ChevronDown
          className={`size-4 shrink-0 text-muted-foreground transition-transform ${abierto ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {abierto && (
        <div
          className="mt-1 rounded-xl border border-border bg-secondary p-2"
          data-testid={testidDelPanel}
        >
          {quitar && (
            <button
              type="button"
              onClick={() => {
                quitar.onClick();
                setAbierto(false);
              }}
              className="press mb-2 min-h-11 w-full rounded-lg border border-border bg-card px-3 text-left text-[13px] font-semibold text-azure hover:bg-azure-soft"
            >
              {quitar.etiqueta}
            </button>
          )}
          <BuscadorDeLista
            {...buscador}
            autoFocus
            onElegir={(item) => {
              onElegir(item);
              setAbierto(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
