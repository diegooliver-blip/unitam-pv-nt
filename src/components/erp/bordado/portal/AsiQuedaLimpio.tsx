/* PARADA 3 · «ASÍ QUEDA LIMPIO»
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * EL VECTOR, SOBRE EL LIENZO, CON REGLA. Aquí es donde el portal deja de
 * enseñar imágenes y empieza a enseñar una MEDIDA: la caja del vector es lo que
 * se declara, lo que Wilcom va a leer y lo que se le cobra al cliente
 * (`medida.ts`). Si la pantalla dijera un número y el SVG trajera otro,
 * habría dos medidas del mismo logotipo, que es el error que este proyecto
 * viene a quitar.
 *
 * LA REGLA ESTÁ A ESCALA Y SE DICE. Nadie puede prometer milímetros físicos en
 * una pantalla sin calibrar —ni el navegador sabe cuántas pulgadas mide el
 * iPad—, así que se dibuja el lienzo completo, se marca cada centímetro y se
 * escribe el factor. Una regla honesta a escala vale más que una regla que
 * miente en tamaño real.
 *
 * LAS ADVERTENCIAS VAN CON SU NÚMERO. `post-proceso.ts` ya las escribe con la
 * medida que las disparó; aquí no se reescriben, se enseñan.
 */

import { Check, Loader2, Ruler, Shapes, X } from "lucide-react";
import type { Advertencia, CapaDeColor, Fidelidad, Lienzo } from "@/lib/arte-vectorial";
import {
  Advertencias,
  BotonGrande,
  MarcaDePropuesta,
  Rotulo,
  SelloDeFidelidad,
  Titulo,
} from "./piezas";
import { aDataUrl, DAMERO, resaltar } from "./estilos";
import {
  NOMBRE_DEL_ARTE,
  type ArteElegido,
  type EstadoDeLaConfianza,
  type VeredictoDeConfianza,
} from "@/lib/eleccion-del-arte";

/** Una marca por centímetro a lo largo del lienzo. Diez milímetros es el paso
 *  con el que se habla de bordado en mostrador ("de ocho centímetros"), no el
 *  milímetro suelto, que llenaría la regla de rayas ilegibles. */
function ReglaEnMilimetros({ largoMm, vertical = false }: { largoMm: number; vertical?: boolean }) {
  const marcas = [];
  /* La última marca se salta cuando cae pegada al final: su número se saldría
   * del lienzo y quedaría encima del rótulo de la unidad, que es exactamente
   * cómo se vuelve ilegible una regla. */
  for (let mm = 0; mm <= Math.floor(largoMm); mm += 10) {
    if (mm / largoMm <= 0.97) marcas.push(mm);
  }

  return (
    <div
      data-testid={vertical ? "regla-vertical" : "regla-horizontal"}
      className={`relative ${vertical ? "h-full w-7" : "h-7 w-full"}`}
      aria-hidden
    >
      {marcas.map((mm) => (
        <div
          key={mm}
          className="absolute flex items-center gap-1"
          style={
            vertical
              ? { top: `${(mm / largoMm) * 100}%`, right: 0 }
              : { left: `${(mm / largoMm) * 100}%`, bottom: 0 }
          }
        >
          <span
            className={`block bg-muted-foreground ${vertical ? "h-px w-2" : "h-2 w-px"}`}
            style={vertical ? { order: 2 } : undefined}
          />
          <span className="font-mono text-[9px] leading-none tabular-nums text-muted-foreground">
            {mm === 0 ? "0 cm" : mm / 10}
          </span>
        </div>
      ))}
    </div>
  );
}

export type Vectorizado = {
  svg: string;
  anchoMm: number;
  altoMm: number;
  nodos: number;
  capas: readonly CapaDeColor[];
  advertencias: readonly Advertencia[];
  lienzo: Lienzo;
  desplazamientoXMm: number;
  desplazamientoYMm: number;
  motivo: string;
};

/** Las dos alternas al vector, con la imagen que viajaría si se eligen. */
export type Alternas = {
  /** El recorte del paso 1, con su fondo: los píxeles del original. */
  recorteOriginal: string;
  /** El logotipo como quedó en el paso 2, con la decisión de fondo aplicada. */
  pasoDos: string;
  /** Qué se decidió en el paso 2, para decirlo junto a la miniatura. */
  fondoDelPasoDos: "quitado" | "conservado";
};

export type Alterna = Extract<ArteElegido, "recorte-original" | "logotipo-paso-2">;

export function AsiQuedaLimpio({
  vector,
  fidelidad,
  capaResaltada,
  confianza,
  alternas,
  confirmado,
  rechazado,
  elegida,
  alConfirmar,
  alRechazar,
  alElegirAlterna,
}: {
  vector: Vectorizado;
  fidelidad: Fidelidad | null;
  capaResaltada: string | null;
  confianza: EstadoDeLaConfianza;
  alternas: Alternas;
  confirmado: boolean;
  rechazado: boolean;
  /** La alterna que ya se eligió, si se eligió. */
  elegida: Alterna | null;
  alConfirmar: () => void;
  alRechazar: () => void;
  alElegirAlterna: (a: Alterna) => void;
}) {
  const decidido = confirmado || elegida !== null;
  const maxAncho = vector.lienzo.maxAnchoMm ?? vector.anchoMm;
  const maxAlto = vector.lienzo.maxAltoMm ?? vector.altoMm;

  return (
    <section data-testid="parada-vector" className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Titulo>Así queda limpio</Titulo>
        <MarcaDePropuesta
          confianza={confianza.estado === "medida" ? confianza.valor.confianza : null}
        />
      </header>

      {/* EL LIENZO NO CRECE SIN LÍMITE. Dejarlo al ancho de la columna lo volvía
       * más alto que la tablet, y entonces la medida, el sello de fidelidad y
       * las advertencias —que son el motivo de esta parada— quedaban debajo del
       * doblez. Con tope, la respuesta completa cabe en una pantalla. La regla
       * va DENTRO del mismo tope, para que siga midiendo lo que se ve. */}
      <div className="mx-auto flex max-w-md gap-1">
        <div className="flex-1">
          <ReglaEnMilimetros largoMm={maxAncho} />
          {/* EL LIENZO ES EL MÁXIMO DE ESA POSICIÓN, y el vector va dentro,
           * centrado, con su desplazamiento real. Lo que se ve alrededor del
           * arte es el espacio que sobra en la prenda, no relleno de la
           * pantalla. */}
          <div
            data-testid="lienzo-del-vector"
            data-ancho-mm={vector.anchoMm.toFixed(2)}
            data-alto-mm={vector.altoMm.toFixed(2)}
            className="relative w-full overflow-hidden rounded-xl border-2 border-dashed border-border bg-card"
            style={{ aspectRatio: `${maxAncho} / ${maxAlto}` }}
          >
            <img
              src={aDataUrl(resaltar(vector.svg, capaResaltada))}
              alt="El logotipo ya en vectores, a la medida final"
              data-testid="vector-en-el-lienzo"
              className="absolute"
              style={{
                left: `${(vector.desplazamientoXMm / maxAncho) * 100}%`,
                top: `${(vector.desplazamientoYMm / maxAlto) * 100}%`,
                width: `${(vector.anchoMm / maxAncho) * 100}%`,
                height: `${(vector.altoMm / maxAlto) * 100}%`,
              }}
            />
          </div>
        </div>
        <div style={{ height: "auto" }} className="flex items-stretch">
          <ReglaEnMilimetros largoMm={maxAlto} vertical />
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2" data-testid="cifras-del-vector">
        {[
          {
            k: "medida",
            t: "Mide",
            v: `${(vector.anchoMm / 10).toFixed(1)} × ${(vector.altoMm / 10).toFixed(1)} cm`,
          },
          { k: "colores", t: "Colores", v: `${vector.capas.length}` },
          { k: "nodos", t: "Nodos", v: `${vector.nodos}` },
        ].map((c) => (
          <div
            key={c.k}
            data-testid={`cifra-${c.k}`}
            className="rounded-2xl border border-border bg-card p-2.5"
          >
            <dt className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
              {c.t}
              {/* LA MARCA VA PEGADA AL NÚMERO, no al pie de la pantalla: quien
               * lee «80.0 × 71.0 mm» tiene que enterarse ahí mismo de que ese
               * máximo no está capturado en el ERP. */}
              {c.k === "medida" && !vector.lienzo.validado && (
                <span
                  data-testid="lienzo-sin-validar"
                  className="rounded-full border border-warning/60 px-1.5 py-0.5 text-[9px] text-warning-foreground normal-case"
                >
                  sin validar
                </span>
              )}
            </dt>
            <dd className="mt-0.5 font-mono text-[16px] font-bold tabular-nums text-foreground">
              {c.v}
            </dd>
          </div>
        ))}
      </dl>

      {/* EL MOTIVO DE LA MEDIDA, UNA SOLA VEZ. Cuando el lienzo no está validado,
       * `post-proceso.ts` ya emite esa advertencia aquí abajo con su medida:
       * repetirla arriba dejaba la misma frase tres veces en la misma pantalla,
       * y una frase repetida tres veces se deja de leer. Arriba queda sólo lo
       * que la advertencia NO dice: cómo se escaló y qué es esta regla. */}
      <p className="flex items-start gap-1.5 text-[12px] leading-snug text-muted-foreground">
        <Ruler className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span data-testid="motivo-de-la-medida">
          {vector.lienzo.validado ? `${vector.motivo} ` : ""}
          <span className="font-bold">
            La regla está a escala del lienzo, no en tamaño físico: esta pantalla no está calibrada
            en pulgadas.
          </span>
        </span>
      </p>

      <SelloDeFidelidad fidelidad={fidelidad} />
      <Advertencias lista={vector.advertencias} />

      <IndicadorDeConfianza confianza={confianza} />

      {/* LA DECISIÓN, DOS BOTONES Y NINGUNO PUESTO. Aprobar es la vía
       * recomendada y por eso va primero y en azul; rechazar se ve igual de
       * grande, porque esconderlo sería decidir por quien atiende. Sin una de
       * las dos no sale nada del portal: no hay decisión por omisión. */}
      <div
        data-testid="decision-del-vector"
        data-estado={
          confirmado ? "aprobado" : elegida ? elegida : rechazado ? "rechazado" : "sin-decidir"
        }
        className="space-y-3 rounded-2xl border-2 border-border bg-card p-3"
      >
        <Rotulo>¿Este es el arte que se va a bordar?</Rotulo>
        {confianza.estado === "medida" && confianza.valor.veredicto === "baja" && !decidido && (
          <p
            data-testid="sugerencia-confianza-baja"
            className="rounded-xl border border-warning/60 bg-background p-2.5 text-[12px] leading-snug text-foreground"
          >
            La confianza del vector es baja. Si no se parece al original, puede rechazarlo y mandar
            el recorte. Aun así, el vector es lo recomendado: Diseño trabaja mucho más rápido con
            él.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <BotonGrande onClick={alConfirmar} testid="confirmar-vector" disabled={decidido}>
            {confirmado ? (
              <>
                <Check className="size-5" aria-hidden />
                Vector aprobado
              </>
            ) : (
              <>
                <Shapes className="size-5" aria-hidden />
                Aprobar vector
              </>
            )}
          </BotonGrande>
          <BotonGrande
            onClick={alRechazar}
            tono="segundo"
            testid="rechazar-vector"
            disabled={decidido || rechazado}
          >
            <X className="size-5" aria-hidden />
            {rechazado ? "Vector rechazado" : "Rechazar vector"}
          </BotonGrande>
          <span className="text-[11px] font-bold text-muted-foreground">
            Lo recomendado: aprobar el vector
          </span>
        </div>

        {rechazado && (
          <div data-testid="alternas-del-arte" className="space-y-2">
            <p className="text-[12px] leading-snug text-foreground">
              <span className="font-bold">¿Qué arte se manda entonces?</span> Lo que elija viaja
              marcado <span className="font-mono">sin-vectorizar</span>: no es un vector aprobado y
              así se declara.
              {!decidido && " Si cambia de opinión, todavía puede aprobar el vector."}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: "recorte-original",
                    img: alternas.recorteOriginal,
                    boton: "Usar el recorte original",
                    nota: "Como quedó en el paso 1, con su fondo.",
                  },
                  {
                    id: "logotipo-paso-2",
                    img: alternas.pasoDos,
                    boton: "Usar el logotipo del paso 2",
                    nota:
                      alternas.fondoDelPasoDos === "quitado"
                        ? "Como quedó en el paso 2, sin fondo."
                        : "Como quedó en el paso 2: ahí se dejó el fondo.",
                  },
                ] as const
              ).map((a) => (
                <div
                  key={a.id}
                  data-testid={`alterna-${a.id}`}
                  data-elegida={elegida === a.id ? "si" : "no"}
                  className={`flex flex-col gap-2 rounded-2xl border-2 p-2 ${
                    elegida === a.id ? "border-azure bg-azure-soft" : "border-border bg-background"
                  }`}
                >
                  <div
                    className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl border border-border p-2"
                    style={DAMERO}
                  >
                    <img
                      src={a.img}
                      alt={a.nota}
                      data-testid={`miniatura-${a.id}`}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <p className="text-[11px] leading-snug text-muted-foreground">{a.nota}</p>
                  <BotonGrande
                    onClick={() => alElegirAlterna(a.id)}
                    tono={elegida === a.id ? "principal" : "segundo"}
                    testid={`usar-${a.id}`}
                    disabled={decidido}
                  >
                    {elegida === a.id ? <Check className="size-5" aria-hidden /> : null}
                    {a.boton}
                  </BotonGrande>
                </div>
              ))}
            </div>
            {elegida && (
              <p
                data-testid="arte-elegido"
                className="rounded-xl border-2 border-warning/60 bg-background p-2.5 text-[12px] font-bold text-foreground"
              >
                Viaja: {NOMBRE_DEL_ARTE[elegida]}. No es un vector aprobado.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const VEREDICTO_DE_CONFIANZA: Readonly<
  Record<VeredictoDeConfianza, { texto: string; clase: string }>
> = {
  alta: { texto: "Confianza alta", clase: "border-success/50 text-success" },
  media: { texto: "Confianza media", clase: "border-warning/60 text-warning-foreground" },
  baja: { texto: "Confianza baja", clase: "border-destructive/50 text-destructive" },
};

/** QUÉ TAN SEGURO ESTÁ EL SISTEMA DE ESTE VECTOR. Con número sólo cuando hay
 *  medición; sin ella dice «sin medir» y por qué, en vez de un porcentaje. */
function IndicadorDeConfianza({ confianza }: { confianza: EstadoDeLaConfianza }) {
  if (confianza.estado === "midiendo") {
    return (
      <div
        data-testid="confianza-del-vector"
        data-estado="midiendo"
        aria-live="polite"
        className="rounded-2xl border-2 border-dashed border-border bg-card p-3"
      >
        <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-foreground">
          Confianza del vector
          <span className="font-mono tabular-nums text-muted-foreground">midiendo…</span>
        </p>
        <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
          Se está comparando el vector contra el recorte. Mientras tanto no hay número.
        </p>
      </div>
    );
  }
  if (confianza.estado === "pendiente") {
    return (
      <div
        data-testid="confianza-del-vector"
        data-estado="pendiente"
        className="rounded-2xl border-2 border-dashed border-warning/60 bg-card p-3"
      >
        <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-foreground">
          Confianza del vector
          <span className="font-mono tabular-nums text-muted-foreground">sin medir</span>
          <span className="rounded-full border border-warning/60 px-1.5 py-0.5 text-[10px] text-warning-foreground">
            pendiente
          </span>
        </p>
        <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{confianza.motivo}</p>
      </div>
    );
  }
  const c = confianza.valor;
  const v = VEREDICTO_DE_CONFIANZA[c.veredicto];
  const componentes = Object.entries(c.desglose);
  return (
    <div
      data-testid="confianza-del-vector"
      data-estado="medida"
      data-veredicto={c.veredicto}
      data-confianza={String(Math.round(c.confianza * 100))}
      className={`rounded-2xl border-2 bg-card p-3 ${v.clase}`}
    >
      <p className="flex flex-wrap items-baseline gap-2 text-[13px] font-bold">
        Confianza del vector
        <span className="font-mono text-[22px] tabular-nums text-foreground">
          {Math.round(c.confianza * 100)} %
        </span>
        <span>· {v.texto}</span>
      </p>
      {c.motivos.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] leading-snug text-foreground">
          {c.motivos.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {componentes.length > 0 && (
        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {componentes.map(([k, n]) => (
            <div key={k} className="flex gap-1">
              <dt>{k}</dt>
              <dd className="font-mono font-bold tabular-nums text-foreground">
                {Math.round(n * 100)} %
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Lo que se ve mientras el trazo corre. No es un velo encima de la pantalla:
 *  es una tarjeta en el sitio donde va a aparecer el vector, para que el resto
 *  del portal siga tocándose. */
export function Trazando({ motivo }: { motivo: string }) {
  return (
    <section
      data-testid="trazando"
      className="rounded-2xl border border-border bg-card p-4 text-center"
    >
      <Loader2 className="mx-auto size-6 animate-spin text-azure" aria-hidden />
      <p className="mt-2 text-[14px] font-bold text-foreground">Trazando el vector…</p>
      <p className="mt-1 text-[12px] text-muted-foreground">{motivo}</p>
    </section>
  );
}

/** LA RUTA DE ESCAPE. Si el trazo no salió, el pedido no se detiene: se sigue
 *  con el recorte plano, marcado, y Diseño lo recibe con esa marca. Cerrar el
 *  mostrador por un trazo fallido sería peor que entregar un PNG honesto. */
export function SinVectorizar({
  motivo,
  recorte,
  alSeguir,
  seguido,
}: {
  motivo: string;
  recorte: string;
  alSeguir: () => void;
  seguido: boolean;
}) {
  return (
    <section data-testid="sin-vectorizar" className="space-y-3">
      <Titulo>No se pudo vectorizar</Titulo>
      <p className="rounded-2xl border-2 border-warning/60 bg-card p-3 text-[13px] leading-snug text-foreground">
        {motivo}
      </p>
      {/* Con tope de alto: es una miniatura de lo que va a viajar, no la
       * pantalla principal, y sin tope se comía toda la tablet. */}
      <div className="grid max-h-64 aspect-[4/3] place-items-center overflow-hidden rounded-2xl border border-border bg-secondary p-3">
        <img
          src={recorte}
          alt="El recorte plano"
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <Rotulo>Qué se puede hacer</Rotulo>
      <p className="text-[12px] leading-snug text-muted-foreground">
        Se puede seguir con el recorte plano. El arte viaja marcado{" "}
        <span className="font-mono font-bold text-foreground">sin-vectorizar</span> y Diseño lo
        recibe con esa marca, así que nadie va a creer que es un vector.
      </p>
      <BotonGrande onClick={alSeguir} testid="seguir-sin-vectorizar" disabled={seguido}>
        {seguido ? "Sigue marcado sin vectorizar" : "Seguir con el recorte plano"}
      </BotonGrande>
    </section>
  );
}
