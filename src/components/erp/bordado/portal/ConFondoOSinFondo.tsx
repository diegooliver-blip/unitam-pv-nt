/* PARADA 2 · «¿CON FONDO O SIN FONDO?»
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ESTA ES LA DECISIÓN QUE EL SISTEMA NO PUEDE TOMAR, y no por falta de código:
 * por falta de información. Un cuadro azul detrás de unas letras puede ser la
 * cartulina sobre la que estaba pegado el logotipo o puede ser el emblema
 * entero. Desde los píxeles no se distingue, y equivocarse cuesta caro en las
 * dos direcciones: quitarle el fondo a un escudo lo destruye, dejárselo a un
 * logotipo sobre papel lo convierte en un rectángulo bordado de 8 cm.
 *
 * Así que el sistema genera SIEMPRE LAS DOS VERSIONES —está en
 * `DecisionDeFondo`: se generan las dos, se propone una— las pone lado a lado,
 * escribe su razón en palabras y se calla. Decide la persona.
 *
 * QUÉ SE GUARDA. La decisión, la propuesta, la razón y si una siguió a la otra.
 * Eso viaja a la ficha y se imprime, porque quien reciba el arte tiene derecho
 * a saber que el fondo se quitó a propósito.
 */

import { Check } from "lucide-react";
import { MarcaDePropuesta, Rotulo, Titulo } from "./piezas";
import { DAMERO } from "./estilos";
import type { PropuestaDeFondo } from "./propuesta";

export function ConFondoOSinFondo({
  conFondo,
  sinFondo,
  propuesta,
  decision,
  alDecidir,
}: {
  conFondo: string;
  sinFondo: string;
  propuesta: PropuestaDeFondo;
  decision: "quitado" | "conservado" | null;
  alDecidir: (d: "quitado" | "conservado") => void;
}) {
  const caras = [
    {
      id: "conservado" as const,
      rotulo: "Con fondo",
      img: conFondo,
      damero: false,
      esPropuesta: propuesta.propuesta === "dejar",
      pie: "El logotipo se borda tal como está, fondo incluido.",
    },
    {
      id: "quitado" as const,
      rotulo: "Sin fondo",
      img: sinFondo,
      damero: true,
      esPropuesta: propuesta.propuesta === "quitar",
      pie: "Sólo las formas del logotipo; los cuadros son el vacío.",
    },
  ];

  return (
    <section data-testid="parada-fondo" className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Titulo>¿Con fondo o sin fondo?</Titulo>
        <MarcaDePropuesta confianza={propuesta.confianza} />
      </header>

      {/* LA RAZÓN, ESCRITA, ARRIBA DE LOS BOTONES. No en un signo de
       * interrogación que haya que tocar: quien atiende está de pie frente a un
       * cliente y necesita poder leerla en voz alta. */}
      <p
        data-testid="razon-del-fondo"
        className="rounded-2xl border border-border bg-card p-3 text-[13px] leading-snug text-foreground"
      >
        <span className="font-bold">
          El sistema propone {propuesta.propuesta === "quitar" ? "quitarlo" : "dejarlo"}.{" "}
        </span>
        {propuesta.razon}
      </p>

      <div className="grid grid-cols-2 gap-3">
        {caras.map((c) => {
          const elegida = decision === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => alDecidir(c.id)}
              data-testid={`elegir-fondo-${c.id}`}
              data-elegida={elegida ? "si" : "no"}
              className={`press min-h-11 rounded-2xl border-2 p-2.5 text-left transition-colors duration-200 ${
                elegida ? "border-azure bg-azure-soft" : "border-border bg-card"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-bold text-foreground">{c.rotulo}</span>
                {c.esPropuesta && (
                  <span className="rounded-full border border-azure px-2 py-0.5 text-[10px] font-bold tracking-wide text-azure uppercase">
                    Propuesta
                  </span>
                )}
                {elegida && <Check className="size-5 shrink-0 text-azure" aria-hidden />}
              </div>
              <div
                className="mt-2 grid aspect-[4/3] place-items-center overflow-hidden rounded-xl border border-border p-2"
                style={c.damero ? DAMERO : { backgroundColor: "var(--secondary)" }}
              >
                <img
                  src={c.img}
                  alt={c.rotulo}
                  data-testid={`version-${c.id}`}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{c.pie}</p>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border bg-background p-3">
        <Rotulo>Cómo se separó</Rotulo>
        <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
          {propuesta.metodo === "alfa"
            ? "El archivo traía transparencia propia: no hubo que adivinar nada."
            : propuesta.metodo === "inundacion-desde-el-borde"
              ? "Se caminó desde las orillas de la foto: todo lo que se alcanzó desde el marco es fondo."
              : "Se tomó el color de las esquinas como fondo."}{" "}
          El fondo toca el{" "}
          <span className="font-mono font-bold tabular-nums text-foreground">
            {Math.round(propuesta.perimetro * 100)} %
          </span>{" "}
          del borde de la foto.
        </p>
      </div>
    </section>
  );
}
