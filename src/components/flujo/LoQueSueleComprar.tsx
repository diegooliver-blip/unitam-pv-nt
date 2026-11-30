import { useEffect } from "react";

/* «LO QUE SUELE COMPRAR» (Diego, 2026-11-30) · el renglón que la anuncia.
 * Las tarjetas NO viven aquí: son las primeras celdas de la página 1 de la
 * rejilla del catálogo (como DIGITALIZACIÓN), con la MISMA `TarjetaPrenda`.
 * Así no cuesta una fila de alto: en el iPad (1080×810) una fila aparte
 * empujaba el catálogo fuera de la pantalla (medido el 2026-11-30).
 *  · Cliente nuevo o sin compras: no existe (ni título ni texto).
 *  · El catálogo nunca espera: mientras llega, una línea de esqueleto; a los
 *    2 s sin respuesta se pliega al chip «Lo que suele comprar (n)», que las
 *    pone al tocarlo cuando ya llegaron.
 *  · «Ver todas (n)»: la rejilla enseña sólo las habituales, paginadas.
 * La lógica vive en `src/lib/habituales.ts`. */

export const ESPERA_DEL_ESQUELETO_MS = 2000;

export function LoQueSueleComprar({
  n,
  enRejilla,
  cargando,
  plegada,
  todas,
  origen,
  onPlegar,
  onDesplegar,
  onTodas,
}: {
  n: number;
  /** Cuántas van en la página 1 (hasta 8). */
  enRejilla: number;
  cargando: boolean;
  plegada: boolean;
  todas: boolean;
  origen: "prendas" | "resumenes" | null;
  onPlegar: () => void;
  onDesplegar: () => void;
  onTodas: (todas: boolean) => void;
}) {
  /* ≤ 2 s de esqueleto: si no llegó, se pliega y el catálogo sigue. */
  useEffect(() => {
    if (!cargando || plegada) return;
    const t = window.setTimeout(onPlegar, ESPERA_DEL_ESQUELETO_MS);
    return () => window.clearTimeout(t);
  }, [cargando, plegada, onPlegar]);

  if (!cargando && n === 0) return null;

  if (plegada)
    return (
      <div className="mt-1 flex min-h-9 items-center" data-testid="habituales-plegada">
        <button
          type="button"
          className="prendas-genero"
          aria-expanded={false}
          disabled={cargando}
          onClick={onDesplegar}
          data-testid="habituales-chip"
        >
          <span>Lo que suele comprar ({cargando ? "…" : n})</span>
        </button>
      </div>
    );

  if (cargando)
    return (
      <div
        className="mt-1 flex min-h-9 items-center gap-3"
        aria-busy="true"
        data-testid="habituales-esqueleto"
      >
        <span className="text-sm font-semibold text-[var(--tela-tinta)]">Lo que suele comprar</span>
        <span className="esqueleto__renglon" style={{ width: "12rem" }} />
      </div>
    );

  return (
    <div
      className="mt-1 flex min-h-9 flex-wrap items-center gap-2"
      role="group"
      aria-label="Lo que suele comprar"
      data-testid="habituales"
      data-origen={origen ?? undefined}
    >
      <span className="text-sm font-semibold text-[var(--tela-tinta)]">Lo que suele comprar</span>
      <span className="text-xs text-[var(--tela-texto-2)]">
        {todas ? `${n} en total` : `primeras ${Math.min(n, enRejilla)} del catálogo`}
      </span>
      {(n > enRejilla || todas) && (
        <button
          type="button"
          className="prendas-genero"
          aria-pressed={todas}
          onClick={() => onTodas(!todas)}
          data-testid="habituales-ver-todas"
        >
          <span>{todas ? "Volver al catálogo" : `Ver todas (${n})`}</span>
        </button>
      )}
      <button
        type="button"
        className="prendas-genero"
        onClick={onPlegar}
        data-testid="habituales-plegar"
      >
        <span>Ocultar</span>
      </button>
    </div>
  );
}
