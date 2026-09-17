import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import type { Hueco } from "@/lib/momentos";
import { narrar, noEntendi, proponer, useEscucha, useNarrador } from "@/lib/voz";
import { Propuesta } from "@/components/ficha";

/* RENO narrando: voz y texto a la vez.
 *
 * Lo que RENO dice, se lee. Lo que se lee, se puede oír. El texto es el canal
 * principal y la voz es opcional, no al revés: en un mostrador con gente
 * alrededor una tablet que habla sola es un problema, y la narración escrita
 * se puede releer mientras el cliente decide.
 *
 * LO QUE SE OYE, SE VE ESCRITO. Todo dato que RENO entiende por voz aparece
 * como texto, en el lugar donde va a quedar guardado, y NO ENTRA AL ESTADO DEL
 * PEDIDO HASTA QUE ALGUIEN LO CONFIRMA CON UN TOQUE. El reconocimiento falla
 * con nombres, con números y con acentos regionales, y un teléfono mal
 * capturado rompe la autorización del logotipo. Escuchar es una propuesta, no
 * un hecho.
 *
 * R7 · Micrófono negado, ruidoso o no concedido: la experiencia completa sigue
 * disponible al tacto y no sale un modal de disculpa. Solo se dice, en una
 * línea, que por ahí no se puede y que se escriba.
 */
export function PresenciaReno({
  huecos,
  cambio,
  onProponer,
}: {
  huecos: Hueco[];
  /** Lo último que cambió en la ficha, para el acuse. */
  cambio?: { titulo: string; valor: string } | undefined;
  /** Confirmar una propuesta es lo único que la deja entrar al pedido. */
  onProponer: (campos: { id: string; titulo: string; valor: string }[]) => void;
}) {
  const [propuesta, setPropuesta] = useState<
    { id: string; titulo: string; valor: string }[] | null
  >(null);
  const [sinEntender, setSinEntender] = useState<string | null>(null);
  const narracion = narrar(huecos, cambio);
  const narrador = useNarrador();
  const dicho = useRef("");

  const escucha = useEscucha({
    onDicho: (texto) => {
      dicho.current = texto;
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
    <section
      aria-label="RENO"
      className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-[var(--shadow-soft)]"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-[11px] font-bold tracking-tight text-primary"
        >
          RN
        </span>

        <div className="min-w-0 flex-1">
          {/* Los tres tiempos: acuse, estado, petición con motivo. El motivo no
           * es adorno — es lo que convierte "llenar un campo" en "me están
           * atendiendo". */}
          {narracion.acuse && (
            <p className="text-sm font-semibold text-success">{narracion.acuse}</p>
          )}
          <p className="mt-0.5 max-w-prose text-sm text-muted-foreground">{narracion.estado}</p>
          <p className="mt-1 max-w-prose font-display text-base font-semibold text-foreground">
            {narracion.peticion}
          </p>
          {narracion.motivo && (
            <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">{narracion.motivo}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* La voz arranca apagada y se recuerda. Encenderla es una decisión
           * de quien atiende, no del sistema. */}
          <button
            type="button"
            onClick={narrador.alternar}
            aria-pressed={narrador.encendido}
            title={narrador.encendido ? "Dejar de leer en voz alta" : "Leer en voz alta"}
            className={`press grid size-11 place-items-center rounded-lg border ${
              narrador.encendido
                ? "border-azure bg-azure-soft text-foreground"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            {narrador.encendido ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            <span className="sr-only">Leer en voz alta</span>
          </button>
          {escucha.disponible && (
            <button
              type="button"
              onClick={escucha.alternar}
              aria-pressed={escucha.estado === "escuchando"}
              title="Dictar"
              className={`press grid size-11 place-items-center rounded-lg border ${
                escucha.estado === "escuchando"
                  ? "border-azure bg-azure-soft text-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {escucha.estado === "negada" ? (
                <MicOff className="size-4" />
              ) : (
                <Mic className={`size-4 ${escucha.estado === "escuchando" ? "pulse-ring" : ""}`} />
              )}
              <span className="sr-only">Dictar</span>
            </button>
          )}
        </div>
      </div>

      {/* Sin modal de disculpa: una línea y se sigue trabajando al tacto. */}
      {escucha.estado === "negada" && (
        <p className="mt-2.5 max-w-prose text-xs text-muted-foreground">
          El micrófono está bloqueado en este navegador. Todo se puede escribir y tocar igual.
        </p>
      )}
      {sinEntender && (
        <p className="mt-2.5 max-w-prose text-xs text-muted-foreground">{sinEntender}</p>
      )}

      {/* Lo entendido, escrito, esperando un toque. */}
      {propuesta && (
        <div className="mt-3">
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
    </section>
  );
}
