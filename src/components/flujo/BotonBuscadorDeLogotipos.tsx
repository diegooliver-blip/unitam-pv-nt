import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Library, X } from "lucide-react";
import { BuscadorDeLogotipos } from "@/components/erp/bordado/BuscadorDeLogotipos";
import { usePedido } from "@/lib/pedido-erp";
import { AVISO_SIN_PEDIDO, ETIQUETA_SIN_PEDIDO } from "@/lib/erp/vista-previa-del-logotipo";

/* BUSCADOR DE LOGOTIPOS DESDE EL CATÁLOGO (comentario 11 de sucursal, 2026-12-21).
 * Sólo la entrada: abre en ventana el mismo buscador y la misma vista previa,
 * SIN pedido. Aquí el botón de la vista dice «Editar / Recodificar» y, mientras
 * Sistemas no instale el procedimiento de solicitud de logotipo, sólo lo dice:
 * no se manda ni se simula nada. */
export function BotonBuscadorDeLogotipos() {
  const { encabezado } = usePedido();
  const [abierta, setAbierta] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const cerrar = () => {
    setAbierta(false);
    setAviso(null);
  };
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && cerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierta]);

  return (
    <>
      <button
        type="button"
        data-testid="abrir-buscador-de-logotipos"
        onClick={() => setAbierta(true)}
        className="press inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-3 text-[13px] font-semibold text-foreground"
      >
        <Library className="size-4" aria-hidden />
        Buscador de logotipos
      </button>
      {abierta &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Buscador de logotipos"
            data-testid="ventana-buscador-de-logotipos"
            className="fixed inset-0 z-[60] grid place-items-center bg-foreground/40 p-3"
          >
            <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-xl">
              <header className="flex items-center gap-3 border-b border-border bg-card px-4 py-2.5">
                <h2 className="min-w-0 flex-1 text-[15px] font-bold text-foreground">
                  Buscador de logotipos
                </h2>
                <button
                  type="button"
                  aria-label="Cerrar el buscador de logotipos"
                  data-testid="cerrar-buscador-de-logotipos"
                  onClick={cerrar}
                  className="press grid size-11 place-items-center rounded-xl border border-border bg-card"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {aviso && (
                  <p
                    role="status"
                    data-testid="aviso-ajuste-sin-pedido"
                    className="mb-3 rounded-xl border border-warning/60 bg-card px-3.5 py-2.5 text-[13px] font-semibold text-foreground"
                  >
                    {aviso}
                  </p>
                )}
                <BuscadorDeLogotipos
                  sucursal={encabezado.sucursal}
                  autoFocus
                  etiquetaDeAccion={ETIQUETA_SIN_PEDIDO}
                  onUtilizar={(clave) => setAviso(`${clave} · ${AVISO_SIN_PEDIDO}`)}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
