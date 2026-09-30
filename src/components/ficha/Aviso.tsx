import type { ReactNode } from "react";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";

/* P8 · La validación, redactada como la diría una persona.
 *
 * POR QUÉ NO DICE "CAMPO INVÁLIDO".
 *
 * El ERP actual contesta con el nombre de su propia variable, y la vendedora
 * tiene que traducir el regaño antes de poder arreglarlo. "Ese teléfono va con
 * 10 dígitos — te faltan dos" dice las dos cosas que hacen falta: qué pasó y
 * cómo se arregla. El texto lo escribe quien conoce la regla; este componente
 * solo se encarga de que se lea como una frase de mostrador y no como un log.
 *
 * SIN DISCULPAS Y SIN ADMIRACIONES.
 *
 * "¡Ups! Lo sentimos" convierte un dato que falta en un incidente, y el
 * cliente que está enfrente lo nota. Falta un dato: se dice y se sigue.
 *
 * TRES TONOS, TRES SILUETAS.
 *
 * El color solo confirma lo que ya dice la forma: el error trae el borde
 * sólido y el círculo, el aviso el triángulo y la puntada punteada (la misma
 * del pie «sin confirmar», --tela-aviso), la nota el borde azul. Sin franja
 * lateral: el borde completo de 1 px. A un metro se distinguen sin leer.
 */

export type TonoAviso = "aviso" | "error" | "nota";

const TONOS: Record<TonoAviso, { caja: string; texto: string; icono: typeof Info }> = {
  /* Algo se puede seguir, pero alguien tiene que saberlo: precio estimado,
   * foto genérica, existencia sin verificar. */
  aviso: {
    caja: "border-dashed border-[color:var(--tela-aviso)] bg-warning/10",
    texto: "text-warning-foreground",
    icono: TriangleAlert,
  },
  /* Esto no avanza hasta que se arregle. */
  error: {
    caja: "border-destructive bg-destructive/10",
    texto: "text-destructive",
    icono: CircleAlert,
  },
  /* Ni falla ni frena: contexto que evita una pregunta. */
  nota: {
    caja: "border-azure/40 bg-azure-soft",
    texto: "text-foreground",
    icono: Info,
  },
};

export function Aviso({
  tono = "nota",
  children,
  accion,
}: {
  tono?: TonoAviso;
  /** Qué pasó y cómo se arregla, en ese orden y en una o dos frases. */
  children: ReactNode;
  /** Cuando arreglarlo es un toque, el toque va aquí: decirle a alguien qué
   * hacer y no dárselo hecho es la mitad del trabajo. */
  accion?: { etiqueta: string; onAccion: () => void };
}) {
  const t = TONOS[tono];
  const Icono = t.icono;

  return (
    <div
      role={tono === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 ${t.caja}`}
    >
      <Icono className={`mt-px size-4 shrink-0 ${t.texto}`} strokeWidth={2.2} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className={`max-w-[52ch] text-[13px] leading-relaxed font-medium ${t.texto}`}>
          {children}
        </p>
        {accion && (
          <button
            type="button"
            onClick={accion.onAccion}
            className={`press mt-1.5 rounded-lg border-2 bg-card px-3 text-[13px] font-bold ${
              tono === "error"
                ? "border-destructive text-destructive"
                : "border-input text-foreground"
            }`}
          >
            {accion.etiqueta}
          </button>
        )}
      </div>
    </div>
  );
}
