import type { ComponentType, ReactNode, SVGProps } from "react";
import { Image as IconoImagen, Type } from "lucide-react";
import "./que-va.css";

/* «¿QUÉ LLEVA?» · LOGOTIPO · TEXTO · CINTA (Diego, 2026-10-28).
 *
 * La primera pregunta de la pantalla donde se decide de dónde sale el
 * logotipo (QR, base de datos o esta tablet): tres opciones grandes que entran
 * escalonadas. «Logotipo» deja el camino de siempre —los tres orígenes en el
 * orden de Diego, intactos—; «Texto» abre ahí mismo el editor del texto con
 * las reglas del ERP; «Cinta» abre las cintas reflejantes, y sólo sale si la
 * prenda admite alguna (`admiteCinta` en `lib/cintas.ts`).
 *
 * Elegir aquí es el tap 3 de la cadena (elegir logo/texto): no se
 * preselecciona nada nuevo —el modo de la posición sigue siendo el que ya
 * tenía— y la cinta no se fusiona con él: es un artículo aparte de la partida. */

export type QueVa = "imagen" | "texto" | "cinta";

/** Una banda reflejante: icono propio, no hay uno en Lucide. */
function IconoCinta(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
      <rect x="3" y="9" width="18" height="6" rx="1" />
      <path d="M7 9l-2 6M12 9l-2 6M17 9l-2 6M21 10l-1.5 5" strokeWidth={1.4} />
    </svg>
  );
}

type Icono = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

export function QueVaEnLaPosicion({
  valor,
  conCinta,
  onElegir,
}: {
  /** `null` = todavía no se elige: la compuerta está cerrada y no se enseña
   *  nada más que estas opciones (Diego, 2026-10-28). */
  valor: QueVa | null;
  /** La prenda admite cinta reflejante (si no, la opción no se ofrece). */
  conCinta: boolean;
  onElegir: (q: QueVa) => void;
}) {
  /* El nombre accesible conserva el de siempre («Un logotipo», «Un texto»):
   * así lo buscan quien usa lector de pantalla y la batería e2e. */
  const opciones: [QueVa, string, string, Icono, string][] = [
    ["imagen", "Logotipo", "QR, base de datos o esta tablet", IconoImagen, "Un logotipo"],
    ["texto", "Texto", "Nombre, departamento o leyenda", Type, "Un texto"],
    ...(conCinta
      ? ([["cinta", "Cinta", "Reflejante, por posición", IconoCinta, "Una cinta"]] as [
          QueVa,
          string,
          string,
          Icono,
          string,
        ][])
      : []),
  ];
  return (
    <div
      className="estudio-que-va que-va"
      role="group"
      aria-label="¿Qué lleva?"
      data-testid="que-va-en-la-posicion"
      data-pendiente={valor === null ? "si" : "no"}
    >
      {opciones.map(([q, etiqueta, sub, Icono, nombre], i) => (
        <button
          key={q}
          type="button"
          aria-label={nombre}
          data-testid={`que-va-${q === "imagen" ? "logotipo" : q}`}
          aria-pressed={valor === q}
          onClick={() => onElegir(q)}
          className="press estudio-que-va__burbuja que-va__opcion"
          style={{ ["--i" as string]: i }}
        >
          <Icono className="size-6 shrink-0" aria-hidden />
          <span className="que-va__textos">
            <span className="que-va__etiqueta">{etiqueta}</span>
            <span className="que-va__sub">{sub}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Envoltura que anima la entrada de lo elegido (el editor del texto, el de
 *  la cinta o los orígenes del logotipo) al cambiar de opción. */
export function PanelDeQueVa({
  que,
  oculto = false,
  children,
}: {
  que: QueVa;
  /** Oculto sin desmontarse (el logotipo mientras se ve la cinta). */
  oculto?: boolean;
  children: ReactNode;
}) {
  return (
    <div key={que} className="que-va__panel" data-que={que} hidden={oculto}>
      {children}
    </div>
  );
}
