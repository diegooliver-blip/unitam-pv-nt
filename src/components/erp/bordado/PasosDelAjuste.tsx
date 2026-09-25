import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import type { Resultado } from "@/lib/logo-imagen";

/* LO QUE EL SISTEMA HIZO, EN IMÁGENES · los tres bloques que abren el ajuste.
 *
 * ── POR QUÉ EXISTE ESTE ARCHIVO ────────────────────────────────────────────
 *
 * El acto 1 del estudio abría con «¿De qué tamaño lo quieres?» —una pregunta—
 * y dejaba lo que el sistema YA había hecho abajo, en una lista de seis
 * renglones de texto: «Imagen recibida, 300 × 100 px», «se le quitó el fondo
 * siguiéndolo desde las orillas», «contorno trazado con 4 puntos»…
 *
 * Todo cierto, y todo ilegible para quien está de pie frente a un cliente.
 * Nadie lee seis renglones para convencerse de que un recorte salió bien: se
 * convence VIÉNDOLO. Y el cliente, que está del otro lado del mostrador,
 * menos todavía.
 *
 * Estos tres bloques son la misma cadena contada con las imágenes que el
 * compilador ya produce en cada paso. No se calcula nada nuevo: `Resultado`
 * trae `original`, `ajustado`, `lista` y `bordado` desde siempre, y hasta hoy
 * solo se usaban dos. El texto que queda es el nombre del paso —dos palabras—,
 * no su explicación; la explicación sigue en `Resultado.bitacora` para quien la
 * necesite.
 */

/** El damero de «esto es transparencia», con los tokens de siempre. Mismo
 *  patron que usa `AjustarLogotipo`: si el PNG de verdad se quedo sin fondo,
 *  aqui se ve a cuadros; si no, se ve liso. Esa diferencia es la unica prueba
 *  honesta de que el fondo se fue, y por eso el recorte va sobre damero y el
 *  original no. */
const DAMERO: CSSProperties = {
  backgroundColor: "var(--card)",
  backgroundImage:
    "linear-gradient(45deg, var(--border) 25%, transparent 25%), " +
    "linear-gradient(-45deg, var(--border) 25%, transparent 25%), " +
    "linear-gradient(45deg, transparent 75%, var(--border) 75%), " +
    "linear-gradient(-45deg, transparent 75%, var(--border) 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
};

/** Encabezado de bloque. Repite el de `AjusteDelBordado` a propósito en vez de
 *  importarlo: ese archivo importa este, y cruzar los dos sentidos por un
 *  `<h3>` de dos líneas no vale una dependencia circular. */
function Titulo({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-marca text-[19px] leading-tight font-semibold text-foreground">
      {children}
    </h3>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 1 · EL RECORTE — lo primero que se ve, y se ve sin leerlo
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Dos imágenes, una al lado de la otra. Así llegó, así quedó. No hay nada que
 * interpretar: el fondo se fue y el margen también, y eso se ve de un golpe.
 */
export function ElRecorte({
  original,
  recortado,
}: {
  original: string | null;
  recortado: string | null;
}) {
  if (!original || !recortado) return null;
  const caras = [
    { id: "antes", rotulo: "Así llegó", img: original, damero: false, ok: false },
    { id: "despues", rotulo: "Así quedó", img: recortado, damero: true, ok: true },
  ] as const;

  return (
    <section data-testid="el-recorte">
      <div className="grid grid-cols-2 gap-3">
        {caras.map((c, i) => (
          <figure key={c.id} style={{ ["--i" as string]: String(i) }} className="brota min-w-0">
            <div
              className={`grid aspect-[4/3] place-items-center overflow-hidden rounded-2xl border-2 p-3 ${
                c.ok ? "border-success/50" : "border-border bg-secondary"
              }`}
              style={c.damero ? DAMERO : undefined}
            >
              <img
                src={c.img}
                alt=""
                className="max-h-full max-w-full object-contain"
                data-testid={`recorte-${c.id}`}
              />
            </div>
            <figcaption
              className={`mt-1.5 text-center text-[11px] font-bold tracking-[0.1em] uppercase ${
                c.ok ? "text-success" : "text-muted-foreground"
              }`}
            >
              {c.rotulo}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 2 · EN LA PRENDA — el logotipo ya preparado, donde va a ir
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Lo que aquí se comprueba es el CONTRASTE: si ese logotipo, con ese tamaño,
 * se va a ver sobre esa prenda. Por eso el arte que se dibuja es el que lleva
 * textura de puntada (`Resultado.bordado`) y no el recorte plano — un logotipo
 * plano sobre tela oscura miente sobre cómo se va a ver bordado de verdad.
 *
 * NO ES UNA MUESTRA DE LA CAMISA, y se pidió así: es el logotipo a escala con
 * zoom a la zona donde cae. La foto real se usa cuando existe, porque es el
 * dato verdadero; cuando no —251 de 512 modelos no tienen fotografía— el fondo
 * es neutro Y SE DICE, en vez de inventar un color de tela que nadie midió.
 * El catálogo de telas de muestra trae clave y descripción, no color: no hay
 * de dónde sacar un fondo honesto por ese lado.
 */
export function EnLaPrenda({
  bordado,
  recorte,
  foto,
  nombreDeLaPosicion,
  anchoCm,
  maxCm = null,
  anchoMaxPct,
  xPct,
  yPct,
}: {
  bordado: string | null;
  recorte: string | null;
  foto: { principal: string } | null;
  nombreDeLaPosicion: string;
  anchoCm: number | null;
  /** El máximo de la posición en esta talla, en cm: es lo que mide
   *  `anchoMaxPct` sobre la foto. Con él, el logotipo se dibuja a la
   *  proporción de su medida real; sin él, ocupa el máximo y se dice. */
  maxCm?: number | null;
  anchoMaxPct: number;
  xPct: number;
  yPct: number;
}) {
  const arte = bordado ?? recorte;
  if (!arte) return null;

  /* EL ZOOM. Se encuadra la zona del bordado, no la prenda entera: lo que se
   * juzga es el logotipo, y a tamaño de prenda completa mide ocho milímetros
   * en pantalla. 2.6 deja ver el logotipo grande con suficiente tela alrededor
   * para leer el contraste. */
  const ZOOM = 2.6;

  return (
    <section data-testid="en-la-prenda">
      <div className="flex items-baseline justify-between gap-3">
        <Titulo>Así va a quedar</Titulo>
        <span
          className="shrink-0 text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase"
          data-testid="posicion-de-la-previa"
        >
          {nombreDeLaPosicion}
        </span>
      </div>

      {/* SIN FOTO NO SE PINTA EL DAMERO, Y ESA FUE UNA EQUIVOCACIÓN MÍA.
       *
       * El damero significa UNA cosa en todo este sistema: «esto es
       * transparente». Usarlo aquí como si fuera tela decía justo lo
       * contrario de lo que este bloque comprueba —el contraste del logotipo
       * contra la prenda— y además dejaba un vacío enorme en el que no había
       * nada que mirar.
       *
       * Sin fotografía, el fondo es un gris de tela, liso, y se dice que es
       * neutro. Un gris no promete ser el color de la prenda; un damero
       * promete que no hay prenda. */}
      <div
        className={`relative mt-3 overflow-hidden rounded-2xl border border-border bg-secondary ${
          foto ? "aspect-[4/3]" : "aspect-[16/7]"
        }`}
      >
        {foto && (
          /* La prenda, ampliada y centrada en el punto donde cae el bordado.
           * `transform-origin` en ese mismo punto para que el zoom no lo
           * desplace fuera del encuadre. */
          <img
            src={foto.principal}
            alt=""
            aria-hidden
            className="absolute inset-0 size-full object-cover"
            style={{ transform: `scale(${ZOOM})`, transformOrigin: `${xPct}% ${yPct}%` }}
          />
        )}

        {/* EL LOGOTIPO, a la escala que de verdad va a quedar. El encuadre de
         * la posición mide su MÁXIMO sobre la foto; el logotipo ocupa de ese
         * máximo la parte que su medida ocupa del máximo en centímetros. Antes
         * ocupaba siempre el máximo entero, y el dial movía el número de abajo
         * pero no el dibujo: 13 cm y 4 cm se veían iguales.
         *
         * Y VA DONDE ESTÁ LA POSICIÓN, no al centro del recuadro. El zoom se
         * hace con origen en ese punto, así que ese punto se queda donde
         * estaba en la foto: ahí se dibuja el logotipo. Sin foto no hay punto
         * de referencia y se centra. */}
        <img
          src={arte}
          alt=""
          data-testid="logo-en-la-prenda"
          data-ancho-cm={anchoCm ?? ""}
          className="absolute -translate-x-1/2 -translate-y-1/2 transition-[width,left,top] duration-200 ease-out"
          style={{
            left: `${foto ? xPct : 50}%`,
            top: `${foto ? yPct : 50}%`,
            width: `${Math.max(
              3,
              anchoMaxPct *
                ZOOM *
                (anchoCm != null && maxCm != null && maxCm > 0 ? Math.min(1, anchoCm / maxCm) : 1),
            )}%`,
          }}
        />
      </div>

      <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
        {anchoCm != null && (
          <span className="font-mono font-bold text-foreground">{anchoCm.toFixed(1)} cm</span>
        )}
        {anchoCm != null && maxCm == null && (
          <span>sin máximo capturado: se dibuja al ancho de la posición, no a escala</span>
        )}
        {!foto && <span>fondo neutro: este modelo todavía no tiene fotografía</span>}
      </p>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * 3 · EL PROCESO — la cadena completa, en miniaturas
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Recibida → sin fondo → recortada → con puntada. Cada paso es una imagen que
 * el compilador ya generó; ninguna se calcula aquí. Un paso que no se pudo
 * producir simplemente no se dibuja, en vez de dejar un hueco gris que parezca
 * un error.
 */
export function ProcesoEnImagenes({ resultado }: { resultado: Resultado }) {
  const pasos = (
    [
      { id: "recibida", rotulo: "Recibida", img: resultado.original, damero: false },
      { id: "sin-fondo", rotulo: "Sin fondo", img: resultado.ajustado, damero: true },
      { id: "recortada", rotulo: "Recortada", img: resultado.lista?.png ?? null, damero: true },
      { id: "bordada", rotulo: "Con puntada", img: resultado.bordado?.png ?? null, damero: true },
    ] as const
  ).filter((p): p is typeof p & { img: string } => Boolean(p.img));

  /* Con menos de dos no hay cadena que contar: una sola imagen suelta no
   * explica nada que el bloque del recorte no diga ya mejor. */
  if (pasos.length < 2) return null;

  return (
    <section className="rounded-2xl border border-border bg-background p-4">
      <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        Qué hizo el sistema
      </p>
      <ol className="mt-3 flex items-start gap-1.5" data-testid="proceso-en-imagenes">
        {pasos.map((p, i) => (
          <li
            key={p.id}
            style={{ ["--i" as string]: String(i) }}
            className="brota flex min-w-0 flex-1 items-start gap-1.5"
          >
            <figure className="min-w-0 flex-1">
              <div
                className="grid aspect-square place-items-center overflow-hidden rounded-xl border border-border bg-secondary p-1.5"
                style={p.damero ? DAMERO : undefined}
              >
                <img
                  src={p.img}
                  alt=""
                  className="max-h-full max-w-full object-contain"
                  data-testid={`paso-${p.id}`}
                />
              </div>
              <figcaption className="mt-1 truncate text-center text-[10px] font-semibold text-muted-foreground">
                {p.rotulo}
              </figcaption>
            </figure>
            {i < pasos.length - 1 && (
              <ChevronRight
                className="mt-[22%] size-3.5 shrink-0 text-muted-foreground/60"
                aria-hidden
              />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
