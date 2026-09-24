/* PARADA 2 · «EL ARTE LLEGA SIN FONDO»
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ESTA ES LA DECISIÓN QUE EL SISTEMA NO PUEDE TOMAR, y no por falta de código:
 * por falta de información. Un cuadro azul detrás de unas letras puede ser la
 * cartulina sobre la que estaba pegado el logotipo o puede ser el emblema
 * entero. Desde los píxeles no se distingue, y equivocarse cuesta caro en las
 * dos direcciones: quitarle el fondo a un escudo lo destruye, dejárselo a un
 * logotipo sobre papel lo convierte en un rectángulo bordado de 8 cm.
 *
 * EL FONDO SE QUITA POR OMISIÓN (decisión de producto, 2026-09-23). La pantalla
 * ya no arranca en blanco esperando: el arte llega SIN FONDO y el botón visible
 * dice «Dejar fondo». Lo que cambió es el ESTADO INICIAL, no quién decide:
 *
 *  · La propuesta del sistema ya NO elige el estado inicial. Sigue calculada,
 *    sigue escrita en palabras —ahora para explicar por qué PODRÍA convenir
 *    dejarlo— y sigue viajando a la ficha.
 *  · Las dos versiones se siguen enseñando lado a lado: quien decide tiene que
 *    poder ver la que no está puesta.
 *  · La decisión sigue siendo de una persona y sigue teniendo su tap propio.
 *    `data-elegida` significa LO QUE TOCÓ UNA PERSONA; `data-estado` significa
 *    lo que se va a bordar si nadie toca nada. No son lo mismo y no se
 *    fusionan: uno es evidencia, el otro es el valor por omisión.
 *
 * QUÉ SE GUARDA. La decisión, la propuesta, la razón y si una coincidió con la
 * otra. Eso viaja a la ficha y se imprime, porque quien reciba el arte tiene
 * derecho a saber que el fondo se quitó a propósito.
 */

import { Check, Undo2 } from "lucide-react";
import { MarcaDePropuesta, Rotulo, Titulo } from "./piezas";
import { DAMERO } from "./estilos";
import type { PropuestaDeFondo } from "./propuesta";

/** Con fondo o sin fondo, mientras nadie toque nada. No es una preferencia de
 *  la pantalla: es la política del mostrador, y por eso está escrita una sola
 *  vez y exportada —el portal la usa para armar la `DecisionDeFondo` cuando la
 *  persona no cambió nada—. */
export const FONDO_POR_OMISION = "quitado" as const;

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
  /** `null` = nadie ha tocado todavía. El arte va SIN FONDO mientras tanto. */
  decision: "quitado" | "conservado" | null;
  alDecidir: (d: "quitado" | "conservado") => void;
}) {
  /* Lo que se borda ahora mismo. Con `decision` en `null` es el valor por
   * omisión, que es justo lo que hay que enseñar en grande. */
  const estado = decision ?? FONDO_POR_OMISION;
  const proponeDejar = propuesta.propuesta === "dejar";

  const caras = [
    {
      id: "quitado" as const,
      rotulo: "Sin fondo",
      img: sinFondo,
      damero: true,
      esPropuesta: !proponeDejar,
      accion: "Seguir sin fondo",
      pie: "Sólo las formas del logotipo; los cuadros son el vacío.",
    },
    {
      id: "conservado" as const,
      rotulo: "Con fondo",
      img: conFondo,
      damero: false,
      esPropuesta: proponeDejar,
      /* EL BOTÓN VISIBLE DE ESTA PANTALLA. Dice lo que pasa al tocarlo, no lo
       * que sería cierto después: el fondo se regresa con un toque. */
      accion: "Dejar fondo",
      pie: "El logotipo se borda tal como está, fondo incluido.",
    },
  ];

  return (
    <section data-testid="parada-fondo" data-estado={estado} className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Titulo>El arte llega sin fondo</Titulo>
        <MarcaDePropuesta confianza={propuesta.confianza} />
      </header>

      {/* LA RAZÓN, ESCRITA, ARRIBA DE LOS BOTONES. No en un signo de
       * interrogación que haya que tocar: quien atiende está de pie frente a un
       * cliente y necesita poder leerla en voz alta. Cuando el sistema sí vería
       * motivo para dejarlo, eso se dice primero: es el único caso en el que la
       * omisión puede estar destruyendo un emblema. */}
      <p
        data-testid="razon-del-fondo"
        data-propuesta={propuesta.propuesta}
        className={`rounded-2xl border p-3 text-[13px] leading-snug text-foreground ${
          proponeDejar ? "border-warning/60 bg-card" : "border-border bg-card"
        }`}
      >
        <span className="font-bold">
          {proponeDejar
            ? "Ojo: aquí podría convenir dejarlo. "
            : "El fondo se quita siempre; así llega el arte. "}
        </span>
        {propuesta.razon}
        {proponeDejar
          ? " Está quitado de todos modos: si es parte del emblema, regréselo con «Dejar fondo»."
          : " Si estorba haberlo quitado, un toque lo regresa."}
      </p>

      <div className="grid grid-cols-2 gap-3">
        {caras.map((c) => {
          const elegida = decision === c.id;
          const puesta = estado === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => alDecidir(c.id)}
              data-testid={`elegir-fondo-${c.id}`}
              /* TOCADA POR UNA PERSONA. Es la evidencia, y por eso no se marca
               * sola: el valor por omisión vive en `data-estado`, aparte. */
              data-elegida={elegida ? "si" : "no"}
              data-estado={puesta ? "si" : "no"}
              className={`press min-h-11 rounded-2xl border-2 p-2.5 text-left transition-colors duration-200 ${
                elegida
                  ? "border-azure bg-azure-soft"
                  : puesta
                    ? "border-azure/45 bg-card"
                    : "border-border bg-card"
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

              {/* LO QUE PASA AL TOCAR, EN PALABRAS DE MOSTRADOR. «Así llega»
               * cuando ya es lo que está puesto y nadie lo ha confirmado;
               * «Dejar fondo» en el otro, que es el toque que lo regresa. */}
              <span
                data-testid={`accion-fondo-${c.id}`}
                className={`mt-2 flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-center text-[13px] font-bold ${
                  elegida
                    ? "bg-azure text-white"
                    : puesta
                      ? "border border-azure/45 text-azure"
                      : "border border-border text-foreground"
                }`}
              >
                {c.id === "conservado" && !elegida && (
                  <Undo2 className="size-4 shrink-0" aria-hidden />
                )}
                {elegida ? "Así queda" : puesta ? "Así llega · seguir así" : c.accion}
              </span>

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
