import { Check, TriangleAlert } from "lucide-react";
import { estadoDeLaEstacion, type TrabajoDeLogo } from "@/lib/trabajos-de-logo";
import "./varias.css";

/* ═══════════════════════════════════════════════════════════════════════════
 * VARIAS IMÁGENES · la fila de estaciones y las pestañas «Logo 1 · 2 · 3»
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Una estación chica por imagen, todas a la vista: la que corre late con el
 * escaneo en vivo (la grande de abajo es su `EstacionDeBordado` completa), las
 * que esperan dicen «En fila» con un escaneo tenue, y las terminadas palomean
 * y enseñan su resultado en miniatura. El pipeline va de una en una (el
 * detector es único); la pantalla enseña que se trabaja en las tres.
 */

const ROTULO = {
  "en-fila": "En fila",
  "en-vivo": "Trabajando",
  listo: "Listo",
  fallo: "Necesita otra foto",
} as const;

export function FilaDeEstaciones({
  trabajos,
  enVivo,
}: {
  trabajos: readonly TrabajoDeLogo[];
  enVivo: string | null;
}) {
  return (
    <ol className="vr-fila" data-testid="fila-de-estaciones" aria-label="Imágenes en proceso">
      {trabajos.map((t, i) => {
        const estado = estadoDeLaEstacion(t);
        const miniatura = t.resultado?.lista?.png ?? t.preparado?.imagenes.final ?? t.original;
        return (
          <li
            key={t.id}
            data-testid="estacion-mini"
            data-estado={estado}
            data-a-la-vista={t.id === enVivo}
            className="vr-estacion"
            style={{ ["--i" as string]: String(i) }}
          >
            <span className="vr-estacion__marco" aria-hidden>
              <img src={estado === "listo" ? miniatura : t.original} alt="" />
              {(estado === "en-vivo" || estado === "en-fila") && <span className="vr-escaneo" />}
            </span>
            <span className="vr-estacion__texto">
              <span className="vr-estacion__n">Logotipo {i + 1}</span>
              <span className="vr-estacion__nombre">{t.nombre}</span>
              <span className="vr-estacion__estado">
                {estado === "listo" && (
                  <Check className="vr-palomea size-3.5" strokeWidth={3} aria-hidden />
                )}
                {estado === "fallo" && <TriangleAlert className="size-3.5" aria-hidden />}
                {ROTULO[estado]}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function PestanasDeLogos({
  trabajos,
  activo,
  onElegir,
}: {
  trabajos: readonly TrabajoDeLogo[];
  activo: string | null;
  onElegir: (id: string) => void;
}) {
  return (
    <div className="vr-pestanas" role="tablist" aria-label="Logotipos">
      {trabajos.map((t, i) => {
        const estado = estadoDeLaEstacion(t);
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === activo}
            data-testid="pestana-logo"
            data-estado={estado}
            onClick={() => onElegir(t.id)}
            className="vr-pestana"
          >
            <img src={t.resultado?.lista?.png ?? t.original} alt="" aria-hidden />
            <span>Logotipo {i + 1}</span>
            {estado === "listo" && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
