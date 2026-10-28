import { TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import type { Partida } from "@/lib/calculo";
import { logoDe } from "@/lib/hoja-del-pedido";
import { usePedido } from "@/lib/pedido-erp";
import {
  ofrecePersonalizaciones,
  personalizacionDe,
  personalizadaAMano,
  type Personalizacion,
} from "@/lib/personalizaciones-del-pedido";

/* «APLICAR PERSONALIZACIÓN 1 / 2…» EN LA FICHA DE CADA PRENDA (Diego,
 * 2026-10-23).
 *
 * Una prenda personalizada a mano enseña su etiqueta «Personalización N» y no
 * se toca. Una prenda SIN personalización propia enseña un interruptor por
 * personalización del pedido, con la miniatura de sus logotipos; son
 * excluyentes: prender uno aplica ESE juego con las reglas de familia
 * (`aplicarPersonalizacionEn`), prender otro lo cambia, apagarlo lo quita. Los
 * cargos, la digitalización y el JSON al NT se recalculan solos de las
 * elecciones; la firma se tira (`aplicarPersonalizacion` del store). Ningún
 * toque de los 6 se toca. */

function Miniatura({ per }: { per: Personalizacion }) {
  return (
    <span className="hoja-perso__minis" aria-hidden>
      {per.disenos.slice(0, 3).map((e, i) => {
        const l = logoDe(e);
        return l.arteSrc ? (
          <img key={i} src={l.arteSrc} alt="" className="hoja-perso__mini" />
        ) : (
          <span key={i} className="hoja-perso__mini hoja-perso__mini--texto">
            {e.modo === "texto" && e.texto.texto.trim() ? (
              /* El texto dibujado con su letra y su color (2026-10-28). */
              <TextoEnLaPrenda texto={e.texto} relieve="suave" />
            ) : (
              e.texto.texto.trim().slice(0, 4) || "Aa"
            )}
          </span>
        );
      })}
    </span>
  );
}

export function PersonalizacionesDeLaPrenda({
  partida,
  lista,
  editable,
}: {
  partida: Partida;
  lista: readonly Personalizacion[];
  editable: boolean;
}) {
  const { aplicarPersonalizacion } = usePedido();
  if (lista.length === 0) return null;
  const actual = personalizacionDe(partida, lista);

  if (personalizadaAMano(partida))
    return actual ? (
      <p className="hoja-perso__etiqueta" data-testid="personalizacion-propia">
        Personalización {actual.numero}
      </p>
    ) : null;

  if (!editable || !ofrecePersonalizaciones(partida)) return null;

  return (
    <div
      className="hoja-perso"
      role="group"
      aria-label="Aplicar una personalización a esta prenda"
      data-testid="personalizaciones-de-la-prenda"
      data-aplicada-de={partida.aplicada?.origenId ?? ""}
    >
      {lista.map((per) => {
        const prendido = actual?.numero === per.numero;
        return (
          <button
            key={per.numero}
            type="button"
            role="switch"
            aria-checked={prendido}
            data-testid={`aplicar-personalizacion-${per.numero}`}
            onClick={() => aplicarPersonalizacion(partida.id, prendido ? null : per.origenId)}
            className="touch press hoja-perso__boton"
          >
            <span
              aria-hidden
              className={`relative inline-flex h-6 w-10 shrink-0 rounded-full transition-colors ${
                prendido ? "bg-primary" : "bg-muted"
              }`}
            >
              <span
                className={`absolute top-0.5 size-5 rounded-full bg-card shadow-sm transition-transform ${
                  prendido ? "translate-x-[18px]" : "translate-x-0.5"
                }`}
              />
            </span>
            <Miniatura per={per} />
            Aplicar personalización {per.numero}
          </button>
        );
      })}
    </div>
  );
}
