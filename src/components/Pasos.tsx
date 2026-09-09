const PASOS = ["Quién eres", "Qué quieres", "Tu bordado", "Confirmar"];

export function Pasos({ actual, onIr }: { actual: number; onIr: (n: number) => void }) {
  return (
    <nav aria-label="Progreso del pedido" className="w-full">
      <ol className="grid grid-cols-4 gap-2 lg:grid-cols-1 lg:gap-0">
        {PASOS.map((nombre, i) => {
          const estado = i === actual ? "activo" : i < actual ? "hecho" : "pendiente";
          return (
            <li key={nombre}>
              <button
                type="button"
                disabled={i > actual}
                onClick={() => onIr(i)}
                className={[
                  "touch relative flex w-full items-center gap-3 border-0 border-b px-2 py-4 text-left lg:px-0 lg:py-6",
                  estado === "activo"
                    ? "border-primary bg-transparent text-foreground"
                    : estado === "hecho"
                      ? "border-border bg-transparent"
                      : "border-border bg-transparent opacity-45",
                ].join(" ")}
              >
                <span
                  className={[
                    "grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold",
                    estado === "activo"
                      ? "btn-hero"
                      : estado === "hecho"
                        ? "bg-foreground text-primary-foreground"
                        : "bg-secondary text-muted-foreground",
                  ].join(" ")}
                >
                  {estado === "hecho" ? "✓" : i + 1}
                </span>
                <span className="hidden min-w-0 text-sm font-semibold lg:block">
                  {nombre}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
