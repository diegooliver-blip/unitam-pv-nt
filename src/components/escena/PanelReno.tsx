import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import type { Hueco } from "@/lib/momentos";
import { narrar, noEntendi, proponer, useEscucha, useNarrador } from "@/lib/voz";
import { Propuesta } from "@/components/ficha";
import { OrbeReno } from "@/components/escena/OrbeReno";

/* RENO EN ESCENA · la pregunta deja de ser un renglón y pasa a ser el centro.
 *
 * QUÉ CAMBIÓ Y POR QUÉ.
 *
 * Antes esto era una barra de 3.5 rem: el orbe en 32 px, la pregunta en el
 * mismo tamaño que el resto del texto de la pantalla, y debajo seis tarjetas
 * blancas compitiendo por la misma atención. Técnicamente ya se preguntaba de
 * una en una; visualmente no se notaba, porque nada en la pantalla decía cuál
 * era la pregunta.
 *
 * Aquí la pregunta ocupa el tamaño que le corresponde —hasta 2.75 rem, una
 * sola línea de peso en toda la escena— y todo lo demás baja de jerarquía a
 * propósito: el acuse de lo anterior arriba en verde y pequeño, el motivo
 * abajo en tenue. Los tres tiempos siguen siendo los mismos que ya componía
 * `narracion.ts`; lo único que cambió es cuánto pesa cada uno.
 *
 * EL ORBE MARCA EL TURNO. Cuando la pregunta cambia, el orbe suelta una onda:
 * es el gesto que dice "acabo de hablar" sin escribir "acabo de hablar". Y
 * mientras escucha, late más rápido. Ninguna de las dos cosas lleva
 * información que no esté también escrita.
 *
 * LO QUE NO CAMBIÓ, Y NO PODÍA CAMBIAR.
 *
 * R4 · Lo que se oye NO entra al pedido: entra como propuesta escrita, en el
 * lugar donde va a quedar guardada, y espera un toque. El reconocimiento de
 * voz falla con nombres y con números, y un teléfono mal capturado rompe la
 * autorización del logotipo.
 *
 * R7 · Micrófono negado o ausente: una línea, y se sigue trabajando al tacto.
 * Sin modal de disculpa.
 */

export function PanelReno({
  huecos,
  cambio,
  onProponer,
  /* CUÁNTO PESA EL ORBE EN ESTA PANTALLA. En una mesa de trabajo —catálogo,
   * estudio de bordado— es una firma pequeña: lo que se mira es la prenda. En
   * el primer momento de la atención, cuando todavía no hay nada más que un
   * campo, vuelve al tamaño con el que saludó en el inicio. Mismo componente,
   * mismo azure; solo cambia la escala. */
  orbe = "normal",
  /** Lo que se contesta con el dedo, montado bajo la pregunta. */
  children,
}: {
  huecos: Hueco[];
  cambio?: { titulo: string; valor: string } | undefined;
  onProponer: (campos: { id: string; titulo: string; valor: string }[]) => void;
  orbe?: "normal" | "grande";
  children?: React.ReactNode;
}) {
  const [propuesta, setPropuesta] = useState<
    { id: string; titulo: string; valor: string }[] | null
  >(null);
  const [sinEntender, setSinEntender] = useState<string | null>(null);
  const narracion = narrar(huecos, cambio);
  const narrador = useNarrador();

  const escucha = useEscucha({
    onDicho: (texto) => {
      const p = proponer(texto, huecos.find((h) => h.estado === "pendiente")?.id);
      if (p.campos.length === 0) {
        setSinEntender(noEntendi(texto));
        setPropuesta(null);
        return;
      }
      setSinEntender(null);
      setPropuesta(p.campos);
    },
  });

  /* La narración se dice UNA vez por cambio, no en cada render. */
  const dicha = useRef("");
  useEffect(() => {
    const linea = `${narracion.acuse ? narracion.acuse + " " : ""}${narracion.peticion}`;
    if (!narrador.encendido || linea === dicha.current) return;
    dicha.current = linea;
    narrador.decir(linea);
  }, [narracion.acuse, narracion.peticion, narrador]);

  return (
    <section aria-label="RENO" className="relative">
      <div className="flex items-start gap-4 sm:gap-6">
        <OrbeReno
          estado={escucha.estado === "escuchando" ? "escuchando" : "quieto"}
          pulso={narracion.peticion}
          tam={orbe === "grande" ? 104 : 64}
          className="mt-1 sm:hidden"
        />
        <OrbeReno
          estado={escucha.estado === "escuchando" ? "escuchando" : "quieto"}
          pulso={narracion.peticion}
          tam={orbe === "grande" ? 168 : 88}
          className="mt-1 hidden sm:inline-grid"
        />

        <div className="min-w-0 flex-1">
          {/* El acuse de lo que se acaba de contestar. Es lo que hace que la
           * siguiente pregunta se sienta como una conversación y no como el
           * siguiente campo de un formulario. */}
          {narracion.acuse && (
            <p
              key={narracion.acuse}
              className="entra-escena text-sm font-semibold text-[color-mix(in_oklab,var(--success)_45%,white)]"
            >
              {narracion.acuse}
            </p>
          )}

          <p className="mt-0.5 text-sm text-[var(--escena-tenue)]">{narracion.estado}</p>

          {/* LA PREGUNTA. La pieza con más peso de toda la pantalla, y remonta
           * con cada cambio para que entre animada de verdad.
           *
           * ESCALA: eran 1.7rem/2.35rem/2.75rem sueltos, tres decimales que no
           * salían de ningún paso de la escala tipográfica del proyecto.
           * text-3xl/4xl/5xl son los pasos reales más cercanos (30/36/48px) y
           * conservan la misma jerarquía creciente en 834 px y en 1440 px. */}
          <h2
            key={narracion.peticion}
            className="entra-escena mt-1.5 max-w-[22ch] font-display text-3xl leading-[1.12] font-semibold text-balance text-[var(--escena-texto)] sm:text-4xl lg:text-5xl"
          >
            {narracion.peticion}
          </h2>

          {/* EL PORQUÉ. No es adorno: es lo que convierte "llenar un campo" en
           * "me están atendiendo". */}
          {narracion.motivo && (
            <p
              key={narracion.motivo}
              className="entra-escena mt-2.5 max-w-prose text-sm leading-relaxed text-[var(--escena-suave)] sm:text-base"
              style={{ "--i": 1 } as React.CSSProperties}
            >
              {narracion.motivo}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-center gap-2">
          {/* La voz arranca apagada y se recuerda: encenderla es decisión de
           * quien atiende, no del sistema. Un mostrador con gente alrededor y
           * una tablet hablando sola es un problema. */}
          <BotonEscena
            activo={narrador.encendido}
            onClick={narrador.alternar}
            titulo={narrador.encendido ? "Dejar de leer en voz alta" : "Leer en voz alta"}
          >
            {narrador.encendido ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
          </BotonEscena>
          {escucha.disponible && (
            <BotonEscena
              activo={escucha.estado === "escuchando"}
              onClick={escucha.alternar}
              titulo="Dictar"
            >
              {escucha.estado === "negada" ? (
                <MicOff className="size-5" />
              ) : (
                <Mic className="size-5" />
              )}
            </BotonEscena>
          )}
        </div>
      </div>

      {escucha.estado === "negada" && (
        <p className="mt-3 max-w-prose text-xs text-[var(--escena-tenue)]">
          El micrófono está bloqueado en este navegador. Todo se puede escribir y tocar igual.
        </p>
      )}
      {sinEntender && (
        <p className="mt-3 max-w-prose text-xs text-[var(--escena-tenue)]">{sinEntender}</p>
      )}

      {/* R4 · Lo entendido, escrito, esperando un toque. */}
      {propuesta && (
        <div className="entra-escena mt-4 max-w-xl">
          <Propuesta
            campos={propuesta}
            onConfirmar={() => {
              onProponer(propuesta);
              setPropuesta(null);
            }}
            onCorregir={() => setPropuesta(null)}
          />
        </div>
      )}

      {children && <div className="mt-6">{children}</div>}
    </section>
  );
}

/** Control redondo sobre la escena: vidrio apagado, azure encendido. */
function BotonEscena({
  activo,
  onClick,
  titulo,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      title={titulo}
      className={`press grid size-12 place-items-center rounded-full border transition-colors ${
        activo
          ? "border-[color-mix(in_oklab,var(--escena-azure)_70%,white)] bg-[color-mix(in_oklab,var(--escena-azure)_38%,transparent)] text-white"
          : "vidrio-tocable text-[var(--escena-suave)]"
      }`}
    >
      {children}
      <span className="sr-only">{titulo}</span>
    </button>
  );
}
