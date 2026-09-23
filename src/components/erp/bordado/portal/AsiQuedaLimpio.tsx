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

import { Loader2, Ruler, Shapes } from "lucide-react";
import type { Advertencia, CapaDeColor, Fidelidad, Lienzo } from "@/lib/arte-vectorial";
import {
  Advertencias,
  BotonGrande,
  MarcaDePropuesta,
  Rotulo,
  SelloDeFidelidad,
  Titulo,
} from "./piezas";
import { aDataUrl, resaltar } from "./estilos";
import { Check } from "lucide-react";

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

export function AsiQuedaLimpio({
  vector,
  fidelidad,
  capaResaltada,
  confirmado,
  alConfirmar,
}: {
  vector: Vectorizado;
  fidelidad: Fidelidad | null;
  capaResaltada: string | null;
  confirmado: boolean;
  alConfirmar: () => void;
}) {
  const maxAncho = vector.lienzo.maxAnchoMm ?? vector.anchoMm;
  const maxAlto = vector.lienzo.maxAltoMm ?? vector.altoMm;

  return (
    <section data-testid="parada-vector" className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Titulo>Así queda limpio</Titulo>
        <MarcaDePropuesta confianza={null} />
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
            v: `${vector.anchoMm.toFixed(1)} × ${vector.altoMm.toFixed(1)} mm`,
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

      <div className="flex flex-wrap items-center gap-2">
        <BotonGrande onClick={alConfirmar} testid="confirmar-vector" disabled={confirmado}>
          {confirmado ? (
            <>
              <Check className="size-5" aria-hidden />
              Vector confirmado
            </>
          ) : (
            <>
              <Shapes className="size-5" aria-hidden />
              Sí, este es el arte
            </>
          )}
        </BotonGrande>
      </div>
    </section>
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
