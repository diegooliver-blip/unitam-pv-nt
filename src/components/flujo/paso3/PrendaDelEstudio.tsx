import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { Partida } from "@/lib/calculo";
import { fotoDe } from "@/lib/fotos";
import { logoDe } from "@/lib/hoja-del-pedido";
import {
  personalizacionesDelPedido,
  type Personalizacion,
} from "@/lib/personalizaciones-del-pedido";
import {
  opcionesDePersonalizacion,
  prendasDelEstudio,
  sustituyeLoPropio,
  type OpcionDePersonalizacion,
} from "@/lib/personalizacion/prenda-en-el-estudio";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";

/* «PRENDA: … ▾» Y «LLEVA: … ▾» DENTRO DEL ESTUDIO (orden de Diego, 2026-12-14).
 *
 * Dos listas desplegables en el renglón de arriba del estudio:
 *   · PRENDA — todas las del pedido, con miniatura, piezas y qué
 *     personalización lleva cada una; elegir otra la pone en la previa con SU
 *     personalización, sin borrar nada.
 *   · LLEVA — a qué personalización pertenece la prenda que se ve: igual que
 *     una de las del pedido (Personalización 1, 2…) o la suya propia.
 * La lógica es de `lib/personalizacion/prenda-en-el-estudio.ts`; aquí sólo se
 * pinta. Ningún toque de los 6 se toca: esto no firma, ni genera, ni confirma. */

const BOTON =
  "flex h-8 max-w-[22rem] shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground";
const PANEL =
  "absolute top-9 left-0 z-40 max-h-[60vh] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-lg";
const FILA =
  "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] text-foreground hover:bg-muted aria-selected:bg-primary/10 aria-checked:bg-primary/10";

function MiniaturasDe({ per }: { per: Personalizacion | undefined }) {
  if (!per) return null;
  return (
    <span className="flex shrink-0 items-center gap-1" aria-hidden>
      {per.disenos.slice(0, 2).map((e, i) => {
        const src = logoDe(e).arteSrc;
        return src ? (
          <img
            key={i}
            src={src}
            alt=""
            className="size-7 rounded border border-border bg-background object-contain"
          />
        ) : (
          <span
            key={i}
            className="grid size-7 place-items-center rounded border border-border bg-background text-[10px] font-bold text-muted-foreground"
          >
            {e.texto.texto.trim().slice(0, 2) || "Aa"}
          </span>
        );
      })}
    </span>
  );
}

export function PrendaDelEstudio({
  partidas,
  activa,
  onPrenda,
  onIgualar,
  onPropia,
}: {
  partidas: readonly Partida[];
  activa: Partida;
  /** Ver (y editar) otra prenda en la previa. */
  onPrenda: (p: Partida) => void;
  /** «Igual que la Personalización N» para la prenda que se ve. */
  onIgualar: (origenId: string) => void;
  /** «Su propia personalización» para la prenda que se ve. */
  onPropia: () => void;
}) {
  const [abierta, setAbierta] = useState<"prenda" | "lleva" | null>(null);
  const [porSustituir, setPorSustituir] = useState<Extract<
    OpcionDePersonalizacion,
    { tipo: "igual" }
  > | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierta(null);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(null);
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierta]);

  const prendas = prendasDelEstudio(partidas, activa.id);
  const lista = personalizacionesDelPedido(partidas);
  const esta = prendas.find((p) => p.id === activa.id);
  const opciones = opcionesDePersonalizacion(partidas, activa.id);
  if (!esta) return null;

  const elegir = (o: OpcionDePersonalizacion) => {
    setAbierta(null);
    if (o.actual) return;
    if (o.tipo === "propia") return onPropia();
    if (sustituyeLoPropio(partidas, activa.id)) return setPorSustituir(o);
    onIgualar(o.origenId);
  };

  return (
    <div ref={caja} data-testid="prenda-del-estudio" className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <button
          type="button"
          data-testid="prenda-del-estudio-abrir"
          aria-haspopup="listbox"
          aria-expanded={abierta === "prenda"}
          onClick={() => setAbierta((v) => (v === "prenda" ? null : "prenda"))}
          className={BOTON}
        >
          <span className="shrink-0 text-muted-foreground">Prenda:</span>
          <span className="truncate" data-testid="prenda-del-estudio-actual">
            {esta.titulo}
          </span>
          <ChevronDown
            aria-hidden
            className={`size-3.5 shrink-0 transition-transform ${abierta === "prenda" ? "rotate-180" : ""}`}
          />
        </button>
        {abierta === "prenda" && (
          <ul role="listbox" aria-label="Prenda que se ve en el estudio" className={PANEL}>
            {prendas.map((p) => {
              const foto = fotoDe(p.modelo)?.mini;
              const sel = p.id === activa.id;
              const per = p.estado.tipo === "sin" ? undefined : lista[p.estado.numero - 1];
              return (
                <li key={p.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={sel}
                    data-testid="prenda-del-estudio-opcion"
                    data-partida={p.id}
                    data-modelo={p.modelo}
                    data-personalizacion={
                      p.estado.tipo === "sin" ? "" : `${p.estado.tipo}-${p.estado.numero}`
                    }
                    onClick={() => {
                      setAbierta(null);
                      if (!sel) {
                        const destino = partidas.find((x) => x.id === p.id);
                        if (destino) onPrenda(destino);
                      }
                    }}
                    className={FILA}
                  >
                    {foto ? (
                      <img
                        src={foto}
                        alt=""
                        className="h-11 w-9 shrink-0 rounded border border-border bg-background object-contain"
                      />
                    ) : (
                      /* Sin foto: el campo queda vacío, nunca una de relleno. */
                      <span
                        aria-hidden
                        className="h-11 w-9 shrink-0 rounded border border-dashed border-border"
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.titulo}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {p.piezas} {p.piezas === 1 ? "pieza" : "piezas"} · {p.etiqueta}
                      </span>
                    </span>
                    <MiniaturasDe per={per} />
                    {sel && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="relative">
        <button
          type="button"
          data-testid="personalizacion-de-la-prenda-abrir"
          aria-haspopup="true"
          aria-expanded={abierta === "lleva"}
          onClick={() => setAbierta((v) => (v === "lleva" ? null : "lleva"))}
          className={BOTON}
        >
          <span className="shrink-0 text-muted-foreground">Lleva:</span>
          <span className="truncate" data-testid="personalizacion-de-la-prenda-actual">
            {esta.etiqueta}
          </span>
          <ChevronDown
            aria-hidden
            className={`size-3.5 shrink-0 transition-transform ${abierta === "lleva" ? "rotate-180" : ""}`}
          />
        </button>
        {abierta === "lleva" && (
          <div role="radiogroup" aria-label={`Personalización de ${esta.titulo}`} className={PANEL}>
            {opciones.map((o) => (
              <button
                key={`${o.tipo}-${o.numero}`}
                type="button"
                role="radio"
                aria-checked={o.actual}
                data-testid={
                  o.tipo === "igual"
                    ? `personalizacion-igual-${o.numero}`
                    : "personalizacion-propia"
                }
                onClick={() => elegir(o)}
                className={FILA}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{o.rotulo}</span>
                  <span className="block text-xs text-muted-foreground">
                    {o.tipo === "igual"
                      ? "El mismo logotipo o texto, posición, tamaño e hilos."
                      : o.actual
                        ? "Lo que pongas aquí es sólo de esta prenda."
                        : "Empieza sin bordado: pon aquí su logotipo o texto, posición, tamaño e hilos."}
                  </span>
                </span>
                {o.tipo === "igual" && <MiniaturasDe per={lista[o.numero - 1]} />}
                {o.actual && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {porSustituir && (
        <ConfirmarAccion
          titulo={`¿Cambiar ${esta.titulo} a la Personalización ${porSustituir.numero}?`}
          detalle={`Hoy lleva la suya (${esta.etiqueta}) y ninguna otra prenda la tiene: al cambiarla, ese bordado se quita de esta prenda.`}
          seguro="Dejarla como está"
          destruir={`Cambiar a la Personalización ${porSustituir.numero}`}
          testId="sustituir-personalizacion"
          seguroTestId="sustituir-personalizacion-dejar"
          destruirTestId="sustituir-personalizacion-confirmar"
          onCancelar={() => setPorSustituir(null)}
          onConfirmar={() => {
            const o = porSustituir;
            setPorSustituir(null);
            onIgualar(o.origenId);
          }}
        />
      )}
    </div>
  );
}
