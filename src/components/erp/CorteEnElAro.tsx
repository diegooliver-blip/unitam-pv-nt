import {
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Check, Minus, Plus, RotateCcw, TriangleAlert } from "lucide-react";
import {
  aplicarArrastre,
  aplicarZoom,
  cabeEnElAro,
  confirmarCorte,
  encuadreInicial,
  escalaMaximaQueCabe,
  medidaDelEncuadre,
  motivoNoCabe,
  pxPorCm,
  type Encuadre,
  type EncuadreConfirmado,
  type TamanoArte,
} from "@/lib/corte-en-el-aro";

/* EL ESLABÓN QUE FALTABA: confirmar el corte dentro del bastidor.
 *
 * Hasta aquí el pipeline (`ajustarLogotipo`) entrega el arte ya recortado, sin
 * fondo, y su medida real en centímetros. Lo que no existía es el paso donde
 * una persona —con el dedo, en la tablet del mostrador— decide cómo queda ESE
 * arte dentro del círculo del aro: cuánto zoom, en qué posición, y un gesto
 * explícito que diga "así se corta". De aquí en adelante, esa imagen y ese
 * encuadre son los que alimentan el estilo de bordado y la previsualización
 * en la prenda — por eso `onConfirmar` es el único contrato que le importa a
 * quien use este componente.
 *
 * TODA LA ARITMÉTICA VIVE EN `corte-en-el-aro.ts`. Este archivo solo escucha
 * el dedo (arrastre con un toque, pellizco con dos, los botones +/−) y pinta
 * el resultado; no decide si algo cabe ni cuánto mide — eso ya lo dijo el
 * módulo puro, para poderlo probar sin abrir una pantalla.
 *
 * EL LIENZO ES UN CUADRADO SIN RECORTAR. El damero de transparencia cubre
 * todo el cuadrado y el círculo del aro es solo un trazo discontinuo encima:
 * si el logotipo se agranda o se corre más allá del aro —o incluso del
 * cuadrado—, se ve completo, saliéndose. Recortarlo a la fuerza escondería
 * justo lo que esta pantalla existe para enseñar. */

/** El damero de "esto es transparencia", igual al de `AjustarLogotipo.tsx`:
 *  mismos tokens, mismo tamaño de cuadro. Se repite aquí porque ese archivo
 *  no lo exporta y esta tarea no lo toca. */
const DAMERO_TRANSPARENCIA: CSSProperties = {
  backgroundColor: "var(--card)",
  backgroundImage:
    "linear-gradient(45deg, var(--border) 25%, transparent 25%), " +
    "linear-gradient(-45deg, var(--border) 25%, transparent 25%), " +
    "linear-gradient(45deg, transparent 75%, var(--border) 75%), " +
    "linear-gradient(-45deg, transparent 75%, var(--border) 75%)",
  backgroundSize: "16px 16px",
  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
};

/** El lado del lienzo cuadrado, en píxeles. Suficiente para pellizcar con
 *  precisión en una tablet sin ocupar la pantalla entera. */
const LADO_LIENZO = 240;

/** Cuánto agranda o achica cada toque de los botones +/−. Mismo orden de
 *  magnitud que `PASO_RUEDA` en `PreviaDelAro` (1.04): notorio de un
 *  empujón, chico para no pasarse de largo. */
const PASO_BOTON = 1.06;

type Puntero = { x: number; y: number };

/** Lo que se recuerda al empezar un gesto (uno o dos dedos), para calcular
 *  todo el arrastre y el pellizco como un desplazamiento ABSOLUTO desde ahí
 *  — no acumulando delta a delta, que es como se cuelan los errores de
 *  redondeo en un gesto largo. */
type AnclaGesto = {
  encuadre: Encuadre;
  centro: Puntero;
  distanciaPx: number | null;
};

export type { EncuadreConfirmado } from "@/lib/corte-en-el-aro";

type Props = {
  /** El arte YA recortado (`Resultado.lista.png`) y su medida real a escala
   *  1 (`Resultado.anchoCm` / `Resultado.altoCm`) — la que ya calculó el
   *  pipeline con `holguraDeAro`. No se vuelve a medir aquí. */
  arte: TamanoArte & { src: string };
  /** El aro en el que se va a montar (`Resultado.aro`). */
  aroCm: number;
  /** El encuadre con el que arranca esta pantalla. Por defecto, el tamaño tal
   *  como lo dejó el pipeline: escala 1, sin desplazamiento. */
  encuadreInicial?: Encuadre;
  /** El gesto explícito de confirmación: entrega escala, desplazamiento y
   *  medida final. Nunca se llama con un encuadre que no cabe en el aro. */
  onConfirmar: (resultado: EncuadreConfirmado) => void;
  /** Se dispara con cada cambio de encuadre — zoom, arrastre, botones o
   *  "centrar" — para quien quiera reflejarlo en vivo en otro lado. */
  onCambiar?: (encuadre: Encuadre) => void;
};

export function CorteEnElAro({
  arte,
  aroCm,
  encuadreInicial: encuadreInicialProp,
  onConfirmar,
  onCambiar,
}: Props) {
  const [encuadre, setEncuadre] = useState<Encuadre>(encuadreInicialProp ?? encuadreInicial());
  const [cargada, setCargada] = useState(false);

  const cambiarEncuadre = (siguiente: Encuadre) => {
    setEncuadre(siguiente);
    onCambiar?.(siguiente);
  };

  /* ── El dedo: un toque arrastra, dos pellizcan ────────────────────────── */
  const punteros = useRef<Map<number, Puntero>>(new Map());
  const ancla = useRef<AnclaGesto | null>(null);
  const lienzo = useRef<HTMLDivElement | null>(null);

  const pxPorCmValor = pxPorCm(aroCm, LADO_LIENZO);

  const centroDeDosPunteros = (a: Puntero, b: Puntero): Puntero => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });
  const distanciaDeDosPunteros = (a: Puntero, b: Puntero): number =>
    Math.hypot(a.x - b.x, a.y - b.y);

  /** Reinicia el ancla del gesto con los punteros que queden activos AHORA:
   *  se llama al iniciar un toque nuevo y al soltar uno, para que el gesto
   *  que sigue arranque limpio desde el encuadre actual y no desde uno
   *  viejo. */
  const reancianEnGestoActual = () => {
    const activos = [...punteros.current.values()];
    if (activos.length === 0) {
      ancla.current = null;
    } else if (activos.length === 1) {
      ancla.current = { encuadre, centro: activos[0]!, distanciaPx: null };
    } else {
      const [p1, p2] = activos as [Puntero, Puntero];
      ancla.current = {
        encuadre,
        centro: centroDeDosPunteros(p1, p2),
        distanciaPx: distanciaDeDosPunteros(p1, p2),
      };
    }
  };

  const alBajarPuntero = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    reancianEnGestoActual();
  };

  const alMoverPuntero = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!punteros.current.has(e.pointerId)) return;
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const inicio = ancla.current;
    if (!inicio || pxPorCmValor <= 0) return;
    const activos = [...punteros.current.values()];

    if (activos.length === 1) {
      // UN DEDO: arrastre puro. El desplazamiento es absoluto desde el punto
      // donde empezó ESTE toque, medido en centímetros reales — no en
      // píxeles, que cambiarían de significado si el aro se dibujara a otro
      // tamaño.
      const actual = activos[0]!;
      const deltaXCm = (actual.x - inicio.centro.x) / pxPorCmValor;
      const deltaYCm = (actual.y - inicio.centro.y) / pxPorCmValor;
      cambiarEncuadre(aplicarArrastre(inicio.encuadre, deltaXCm, deltaYCm));
    } else if (activos.length === 2 && inicio.distanciaPx) {
      // DOS DEDOS: pellizco. Escala y arrastre juntos, los dos absolutos
      // desde el ancla del gesto: así separar o juntar los dedos mientras se
      // corren no se pisa con el arrastre.
      const [p1, p2] = activos as [Puntero, Puntero];
      const centroActual = centroDeDosPunteros(p1, p2);
      const distanciaActual = distanciaDeDosPunteros(p1, p2);
      const factor = distanciaActual / inicio.distanciaPx;
      const deltaXCm = (centroActual.x - inicio.centro.x) / pxPorCmValor;
      const deltaYCm = (centroActual.y - inicio.centro.y) / pxPorCmValor;
      const escalado = aplicarZoom(inicio.encuadre, factor);
      cambiarEncuadre(aplicarArrastre(escalado, deltaXCm, deltaYCm));
    }
  };

  const alSoltarPuntero = (e: ReactPointerEvent<HTMLDivElement>) => {
    punteros.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // El navegador ya pudo haber soltado la captura solo; no es un error.
    }
    reancianEnGestoActual();
  };

  /* ── Los botones grandes: la misma acción sin necesitar dos dedos ────── */
  const agrandar = () => cambiarEncuadre(aplicarZoom(encuadre, PASO_BOTON));
  const achicar = () => cambiarEncuadre(aplicarZoom(encuadre, 1 / PASO_BOTON));
  const centrar = () => cambiarEncuadre(encuadreInicial());

  /* ── Lo que se ve ─────────────────────────────────────────────────────── */
  const medida = medidaDelEncuadre(arte, encuadre);
  const cabe = cabeEnElAro(arte, aroCm, encuadre);
  const motivo = motivoNoCabe(arte, aroCm, encuadre);
  const escalaMaxima = escalaMaximaQueCabe(arte, aroCm, encuadre);

  const dAro = aroCm * pxPorCmValor;
  const anchoImgPx = arte.anchoCm * encuadre.escala * pxPorCmValor;
  const altoImgPx = arte.altoCm * encuadre.escala * pxPorCmValor;
  const offsetXPx = encuadre.desplazamientoXCm * pxPorCmValor;
  const offsetYPx = encuadre.desplazamientoYCm * pxPorCmValor;

  const alConfirmar = () => {
    const resultado = confirmarCorte(arte, aroCm, encuadre);
    if (resultado.ok) onConfirmar(resultado.encuadre);
  };

  return (
    <div
      className="hoja flex flex-col gap-3 rounded-2xl p-3.5 sm:p-5"
      data-testid="corte-en-el-aro"
    >
      {/* TÍTULO DE APARTADO EN font-marca (Playfair Display, peso 600): mismo
       * contraste que ya usa Paso3Bordado.tsx, para que se distinga de la
       * medida y de las herramientas de abajo sin depender solo del tamaño.
       * El texto de apoyo se resume a una línea: bastaba decir QUÉ hace cada
       * gesto, no repetir en prosa lo que el círculo ya enseña. */}
      <div>
        <p className="font-marca text-xl font-semibold text-foreground">
          Confirma el corte en el aro
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Arrastra o pellizca para ajustar el tamaño y la posición dentro del bastidor de {aroCm}{" "}
          cm.
        </p>
      </div>

      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
        <div className="flex shrink-0 flex-col items-center gap-2">
          <div
            ref={lienzo}
            className="relative touch-none overflow-hidden rounded-xl border border-border"
            style={{ width: LADO_LIENZO, height: LADO_LIENZO, ...DAMERO_TRANSPARENCIA }}
            role="group"
            aria-label={`Logotipo de ${medida.anchoCm.toFixed(1)} por ${medida.altoCm.toFixed(1)} centímetros dentro del bastidor de ${aroCm} centímetros`}
            data-testid="lienzo-corte-aro"
            onPointerDown={alBajarPuntero}
            onPointerMove={alMoverPuntero}
            onPointerUp={alSoltarPuntero}
            onPointerCancel={alSoltarPuntero}
          >
            {!cargada && <div className="skeleton absolute inset-0" aria-hidden />}

            <span
              aria-hidden
              className={`pointer-events-none absolute rounded-full border-2 border-dashed ${
                cabe ? "border-primary/60" : "border-destructive"
              }`}
              style={{
                width: dAro,
                height: dAro,
                left: (LADO_LIENZO - dAro) / 2,
                top: (LADO_LIENZO - dAro) / 2,
              }}
            />

            <img
              src={arte.src}
              alt=""
              aria-hidden
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              onLoad={() => setCargada(true)}
              data-testid="logo-en-corte"
              className={`pointer-events-none absolute object-contain ${
                cabe ? "" : "ring-2 ring-destructive"
              }`}
              style={{
                width: anchoImgPx,
                height: altoImgPx,
                left: (LADO_LIENZO - anchoImgPx) / 2 + offsetXPx,
                top: (LADO_LIENZO - altoImgPx) / 2 + offsetYPx,
              }}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={achicar}
              data-testid="achicar-logo-corte"
              aria-label="Achicar el logotipo"
              className="touch press flex items-center justify-center rounded-lg border border-border bg-background text-muted-foreground"
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={agrandar}
              data-testid="agrandar-logo-corte"
              aria-label="Agrandar el logotipo"
              className="touch press flex items-center justify-center rounded-lg border border-border bg-background text-muted-foreground"
            >
              <Plus className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={centrar}
              data-testid="centrar-logo-corte"
              aria-label="Volver al tamaño y posición con la que llegó"
              className="press flex items-center justify-center gap-1 rounded-lg border border-border bg-background px-2 text-[11px] font-semibold text-muted-foreground"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Centrar
            </button>
          </div>
        </div>

        <div className="min-w-0 flex-1 text-xs">
          {/* LA MEDIDA ES EL DATO PROTAGONISTA: es lo único de esta pantalla
           * que decide si el bordado se acepta o no (ver `cabe` más abajo),
           * así que se lee como tal — grande, con su propio rótulo — y no
           * como un renglón más entre el zoom y el bastidor. */}
          <span className="block text-[11px] font-bold tracking-wide text-primary uppercase">
            Medida
          </span>
          <p
            className="font-mono text-3xl font-bold tabular-nums text-foreground"
            data-testid="medida-del-corte"
          >
            {medida.anchoCm.toFixed(1)} × {medida.altoCm.toFixed(1)} cm
          </p>
          {/* Zoom, tope y bastidor en una sola línea: son tres números de
           * apoyo, no tres ideas distintas — antes ocupaban dos renglones
           * completos compitiendo con la medida de arriba. */}
          <p className="mt-1.5 text-muted-foreground">
            Zoom {Math.round(encuadre.escala * 100)}% · cabe hasta {Math.round(escalaMaxima * 100)}%
            · bastidor {aroCm} cm
          </p>

          <div className="disclose mt-2" data-abierto={!cabe}>
            {motivo && (
              <p
                className="flex gap-1.5 rounded-lg border border-destructive/50 bg-destructive/10 p-2 text-[11px] text-destructive"
                data-testid="alerta-corte-aro"
              >
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>{motivo}</span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={alConfirmar}
            disabled={!cabe}
            aria-disabled={!cabe}
            data-testid="confirmar-corte"
            className="touch press cta-primario mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
          >
            <Check className="size-4" aria-hidden />
            Confirmar corte
          </button>
        </div>
      </div>
    </div>
  );
}
