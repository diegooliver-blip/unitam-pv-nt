import { useEffect, useRef, useState } from "react";
import { Minus, Plus, TriangleAlert } from "lucide-react";
import {
  aroParaLaPosicion,
  arosQueAdmite,
  topeDeLaPosicionElegida,
  noCabeEnLaPosicion,
} from "@/lib/aro-posicion";
import { AROS_CONOCIDOS } from "@/lib/medidas-aro";
import type { Tope } from "@/lib/posicion-talla";
import type { Maximo } from "@/lib/ajuste-logo";
import type { Encaje } from "@/lib/encajar";
import { conTexturaDeBordado } from "@/lib/logo-imagen";

/* EL BASTIDOR, CLARO DE UN VISTAZO (2026-09-29).
 *
 * Reemplazo directo de `PreviaDelAro`: acepta sus mismas props y agrega dos
 * (`maximo`, `origen`). Se escribió en el portal porque `PreviaDelAro.tsx` y
 * `AjusteDelBordado.tsx` son de otro dominio; el enganche es cambiar el nombre
 * del componente y pasarle `maximo={ajuste.maximo}` y el `origen`.
 *
 * LO QUE SE VE, DE AFUERA HACIA ADENTRO, TODO A LA MISMA ESCALA:
 *   · el ARO, anillo grueso, con su nombre y medida («Aro 13 cm»);
 *   · el ÁREA MÁXIMA de esa posición en esa talla, discontinua, con su medida
 *     en cm. Sale de `Maximo` (`ajuste-logo.ts`, tabulado talla por talla en el
 *     catálogo del ERP) cuando llega; si no, del tope de la posición
 *     (`topeDeLaPosicionElegida`), y el renglón de origen dice que no es de
 *     una talla;
 *   · el LOGOTIPO con cotas de ancho y alto en cm y el margen que le queda, o
 *     en rojo con cuánto se pasa y a qué medida bajarlo.
 * Arriba, un renglón chico dice de dónde sale cada medida. Si la prenda no está
 * en el catálogo de posiciones, «medida sin verificar» se enseña, no se esconde.
 *
 * LA REGLA. Con aro manda la DIAGONAL contra el diámetro (`aroParaLaPosicion`);
 * con área de ancho × alto, cada lado contra el suyo. La rueda y los botones
 * cambian el TAMAÑO REAL del logotipo, no el zoom del dibujo.
 *
 * CÓMO QUEDA BORDADO (2026-10-02). Dentro del aro no va el arte plano ni un
 * rectángulo: va el recorte sin fondo con la textura de puntada de
 * `bordado-render.ts` (vía `conTexturaDeBordado`, la única vista con puntada
 * del proyecto) y un contorno que sigue la silueta del alfa, al tamaño final.
 * Es una VISTA: el archivo que viaja al ERP es el recorte limpio, y la
 * pantalla lo dice debajo del aro. Si la textura no se puede calcular, se
 * enseña el recorte plano y también se dice.
 */

const PASO_RUEDA = 1.04;

export type OrigenDeLaMedida = {
  prenda?: string | null;
  talla?: string | null;
  posicion?: string | null;
  tamano?: string | null;
  medidaSinVerificar?: boolean;
};

/** Lo que el bastidor lee del encaje (`encajar.ts`): cuánto se escaló, contra
 *  qué tope, si agrandó y el aviso de baja resolución del arte de origen. */
type EncajeVisto = Pick<Encaje, "factor" | "tope" | "agrandado" | "avisoDeResolucion">;

function avisoDeResolucion(e: EncajeVisto | null): string | null {
  return e?.avisoDeResolucion ?? null;
}

/** El recorte con puntada, calculado en el navegador. `null` mientras se
 *  calcula o si falló (entonces `fallo` es true). */
function useConPuntada(src: string | null): { src: string | null; fallo: boolean } {
  const [estado, setEstado] = useState<{ de: string; src: string | null; fallo: boolean } | null>(
    null,
  );
  useEffect(() => {
    if (!src) return;
    let cancelado = false;
    const img = new Image();
    img.onload = async () => {
      const r = await conTexturaDeBordado({
        png: src,
        ancho: img.naturalWidth,
        alto: img.naturalHeight,
      });
      if (!cancelado) setEstado({ de: src, src: r?.png ?? null, fallo: !r });
    };
    img.onerror = () => {
      if (!cancelado) setEstado({ de: src, src: null, fallo: true });
    };
    img.src = src;
    return () => {
      cancelado = true;
    };
  }, [src]);
  if (!src || estado?.de !== src) return { src: null, fallo: false };
  return { src: estado.src, fallo: estado.fallo };
}

/** Contorno que sigue la silueta del logotipo (no su caja): sombras sin
 *  desenfoque en cuatro direcciones, del color de texto de los tokens. */
const CONTORNO_BORDADO = [
  "drop-shadow(0.75px 0 0 color-mix(in oklab, var(--foreground) 55%, transparent))",
  "drop-shadow(-0.75px 0 0 color-mix(in oklab, var(--foreground) 55%, transparent))",
  "drop-shadow(0 0.75px 0 color-mix(in oklab, var(--foreground) 55%, transparent))",
  "drop-shadow(0 -0.75px 0 color-mix(in oklab, var(--foreground) 55%, transparent))",
  "drop-shadow(0 1.5px 1.5px color-mix(in oklab, var(--foreground) 30%, transparent))",
].join(" ");

export type PropsBastidorClaro = {
  posicion: string;
  anchoCm: number;
  altoCm: number;
  src?: string | null;
  srcOriginal?: string | null;
  onEscalar?: (factor: number) => void;
  aroDecidido?: number | null;
  encaje?: EncajeVisto | null;
  maximo?: Pick<Maximo, "modo" | "aroCm" | "anchoCm" | "altoCm"> | null;
  origen?: OrigenDeLaMedida | null;
  /** LA IMAGEN ELEGIDA, TAL CUAL (Diego, 2026-10-07): `false` cuando `src` ya
   *  es la imagen elegida con el circulito («Así lo dejamos» o «Así se va a
   *  bordar»). Entonces no se le pinta puntada encima: «dejamos» se ve como
   *  quedó y «bordar» ya trae su puntada. Ausente = como antes. */
  pintarPuntada?: boolean;
};

type Area =
  | { forma: "circulo"; diametro: number }
  | { forma: "rect"; ancho: number | null; alto: number | null };

function areaDe(maximo: PropsBastidorClaro["maximo"], tope: Tope | null): Area | null {
  if (maximo) {
    if (maximo.modo === "diametro" && maximo.aroCm != null)
      return { forma: "circulo", diametro: maximo.aroCm };
    if (maximo.anchoCm != null || maximo.altoCm != null)
      return { forma: "rect", ancho: maximo.anchoCm, alto: maximo.altoCm };
    return null;
  }
  if (!tope) return null;
  if (tope.modo === "ancho-y-alto")
    return { forma: "rect", ancho: tope.anchoCm, alto: tope.altoCm };
  return { forma: "circulo", diametro: tope.aroCm };
}

const cm1 = (n: number) => `${n.toFixed(1)} cm`;
/** Al décimo hacia abajo: la medida sugerida tiene que caber de verdad. */
const truncar = (n: number) => Math.floor(n * 10 + 1e-9) / 10;

function textoDelArea(a: Area): string {
  if (a.forma === "circulo") return `Ø ${cm1(a.diametro)}`;
  if (a.ancho != null && a.alto != null) return `${a.ancho.toFixed(1)} × ${cm1(a.alto)}`;
  if (a.ancho != null) return `ancho ${cm1(a.ancho)}`;
  return `alto ${cm1(a.alto!)}`;
}

type Revision = { cabe: boolean; factor: number; texto: string };

function revisarArea(a: Area | null, ancho: number, alto: number, diag: number): Revision | null {
  if (!a) return null;
  if (a.forma === "circulo") {
    const d = diag - a.diametro;
    return {
      cabe: d <= 0,
      factor: a.diametro / diag,
      texto: d <= 0 ? `${cm1(-d)} de diagonal` : `su diagonal excede ${cm1(d)}`,
    };
  }
  const partes: string[] = [];
  const fs: number[] = [];
  let cabe = true;
  for (const [lim, med, eje] of [
    [a.ancho, ancho, "ancho"],
    [a.alto, alto, "alto"],
  ] as const) {
    if (lim == null) continue;
    const m = lim - med;
    fs.push(lim / med);
    if (m < 0) cabe = false;
    partes.push(m >= 0 ? `${cm1(m)} de ${eje}` : `excede ${cm1(-m)} de ${eje}`);
  }
  return { cabe, factor: Math.min(...fs), texto: partes.join(" y ") };
}

export function BastidorClaro({
  posicion,
  anchoCm,
  altoCm,
  src = null,
  srcOriginal = null,
  onEscalar,
  aroDecidido = null,
  encaje = null,
  maximo = null,
  origen = null,
  pintarPuntada = true,
}: PropsBastidorClaro) {
  const tope = topeDeLaPosicionElegida(posicion);
  const diagonal = Math.hypot(anchoCm, altoCm);
  const propio = aroParaLaPosicion(tope, diagonal);
  const aro = aroDecidido ?? propio.aro;
  const motivo = aroDecidido != null ? null : propio.motivo;
  const noCabe = noCabeEnLaPosicion(tope, anchoCm, altoCm);

  const hayDosVersiones = Boolean(src && srcOriginal && srcOriginal !== src);
  const [verOriginal, setVerOriginal] = useState(false);
  const viendoAntes = hayDosVersiones && verOriginal;
  const puntada = useConPuntada(pintarPuntada ? src : null);
  const alAro = viendoAntes ? srcOriginal : (puntada.src ?? src);
  const bordadoVisible = !viendoAntes && puntada.src != null;

  const lienzo = useRef<HTMLDivElement | null>(null);
  const escalar = useRef(onEscalar);
  escalar.current = onEscalar;
  useEffect(() => {
    const el = lienzo.current;
    if (!el) return;
    const alRodar = (e: WheelEvent) => {
      if (!escalar.current || e.deltaY === 0) return;
      e.preventDefault();
      escalar.current(e.deltaY < 0 ? PASO_RUEDA : 1 / PASO_RUEDA);
    };
    el.addEventListener("wheel", alRodar, { passive: false });
    return () => el.removeEventListener("wheel", alRodar);
  }, []);

  const area = areaDe(maximo, tope);
  const revision = revisarArea(area, anchoCm, altoCm, diagonal);
  const seSale = aro != null && diagonal > aro;
  const excedeArea = revision != null && !revision.cabe;
  const excede = seSale || excedeArea;

  const f = Math.min(revision?.factor ?? Infinity, aro != null ? aro / diagonal : Infinity);
  const reducirA =
    excede && Number.isFinite(f) && f < 1
      ? { ancho: truncar(anchoCm * f), alto: truncar(altoCm * f) }
      : null;
  const admitidos = tope ? arosQueAdmite(tope) : [...AROS_CONOCIDOS].sort((x, y) => x - y);
  const otroAro =
    seSale && aro != null ? (admitidos.find((a) => a > aro && a >= diagonal) ?? null) : null;

  const LADO = 340;
  const ladoArea =
    area?.forma === "circulo"
      ? area.diametro
      : area
        ? Math.hypot(area.ancho ?? 0, area.alto ?? 0)
        : 0;
  const mayor = Math.max(aro ?? 0, diagonal, ladoArea, 1);
  const k = (LADO * 0.74) / mayor;
  const c = LADO / 2;
  const wLogo = anchoCm * k;
  const hLogo = altoCm * k;
  const x0 = c - wLogo / 2;
  const y0 = c - hLogo / 2;
  const trazoArea = excedeArea ? "stroke-destructive" : "stroke-azure";
  const rectAncho = area?.forma === "rect" ? (area.ancho ?? mayor) * k : 0;
  const rectAlto = area?.forma === "rect" ? (area.alto ?? mayor) * k : 0;

  const renglonOrigen = [
    origen?.prenda ?? null,
    origen?.talla ? `talla ${origen.talla}` : "sin talla (máximo de la posición)",
    origen?.posicion ?? `posición ${posicion}`,
    aro != null ? `aro ${aro} cm` : "sin aro posible",
    origen?.tamano ?? null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="tela-tarjeta grid gap-2.5" data-testid="previa-del-aro">
      <p
        className="text-[12px] leading-snug font-medium text-muted-foreground tabular-nums"
        data-testid="de-donde-sale-la-medida"
      >
        {renglonOrigen}
      </p>
      {origen?.medidaSinVerificar && (
        <p
          className="flex gap-1.5 rounded-lg border border-warning/60 bg-warning/10 px-2.5 py-1.5 text-[12px] font-medium text-warning-foreground"
          data-testid="medida-sin-verificar-en-el-aro"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Medida sin verificar contra el catálogo de esta prenda: confírmala antes de cerrar.
          </span>
        </p>
      )}

      <div className="flex flex-wrap items-start gap-4">
        <div className="mx-auto shrink-0">
          <div
            ref={lienzo}
            className={`relative overflow-hidden rounded-2xl border-2 bg-background ${
              excede ? "border-destructive" : "border-border"
            } ${onEscalar ? "lienzo-vivo" : ""}`}
            style={{ width: LADO, height: LADO, overscrollBehavior: "contain" }}
            role="group"
            aria-label={`Logotipo de ${anchoCm.toFixed(1)} por ${altoCm.toFixed(1)} centímetros dentro del bastidor`}
            data-testid="lienzo-del-aro"
          >
            <svg
              width={LADO}
              height={LADO}
              viewBox={`0 0 ${LADO} ${LADO}`}
              className="absolute inset-0"
              aria-hidden
            >
              {aro != null && (
                <circle
                  cx={c}
                  cy={c}
                  r={(aro * k) / 2 + 4}
                  className={`fill-none ${seSale ? "stroke-destructive" : "stroke-foreground/30"}`}
                  strokeWidth={8}
                />
              )}
              {area?.forma === "circulo" && (
                <circle
                  cx={c}
                  cy={c}
                  r={(area.diametro * k) / 2}
                  className={`fill-azure/5 ${trazoArea}`}
                  strokeWidth={2}
                  strokeDasharray="7 5"
                  data-testid="dibujo-area-maxima"
                />
              )}
              {area?.forma === "rect" && (
                <rect
                  x={c - rectAncho / 2}
                  y={c - rectAlto / 2}
                  width={rectAncho}
                  height={rectAlto}
                  className={`fill-azure/5 ${trazoArea}`}
                  strokeWidth={2}
                  strokeDasharray="7 5"
                  data-testid="dibujo-area-maxima"
                />
              )}
              {/* La caja del logotipo solo se dibuja cuando se pasa: si cabe,
                  lo que se ve es el bordado, no un rectángulo. */}
              {(excede || !alAro) && (
                <rect
                  x={x0}
                  y={y0}
                  width={wLogo}
                  height={hLogo}
                  className={`fill-none ${excede ? "stroke-destructive" : "stroke-foreground/45"}`}
                  strokeWidth={excede ? 2 : 1}
                />
              )}
              <Cota x1={x0} y1={y0 + hLogo + 12} x2={x0 + wLogo} y2={y0 + hLogo + 12} />
              <Cota x1={x0 + wLogo + 12} y1={y0} x2={x0 + wLogo + 12} y2={y0 + hLogo} />
            </svg>

            {alAro ? (
              <img
                src={alAro}
                alt=""
                aria-hidden
                data-testid="logo-en-el-aro"
                data-version={viendoAntes ? "antes" : "despues"}
                data-bordado={bordadoVisible ? "si" : "no"}
                className="aterriza absolute object-contain"
                style={{
                  width: wLogo,
                  height: hLogo,
                  left: x0,
                  top: y0,
                  filter: viendoAntes ? undefined : CONTORNO_BORDADO,
                }}
              />
            ) : (
              <span
                aria-hidden
                className={`absolute rounded-sm ${excede ? "bg-destructive/40" : "bg-primary/30"}`}
                style={{ width: wLogo, height: hLogo, left: x0, top: y0 }}
              />
            )}

            <EtiquetaCota
              testid="cota-ancho"
              x={c}
              y={Math.min(y0 + hLogo + 12, LADO - 14)}
              texto={cm1(anchoCm)}
              alerta={excede}
            />
            <EtiquetaCota
              testid="cota-alto"
              x={Math.min(x0 + wLogo + 12, LADO - 30)}
              y={c}
              texto={cm1(altoCm)}
              alerta={excede}
            />
            <span
              className={`absolute top-2 left-2 rounded-md px-2 py-1 text-[13px] font-bold tabular-nums ${
                seSale
                  ? "bg-destructive text-destructive-foreground"
                  : "bg-foreground text-background"
              }`}
              data-testid="nombre-del-aro"
            >
              {aro != null ? `Aro ${aro} cm` : "Sin aro posible"}
            </span>
            {area && (
              <span
                className={`absolute top-2 right-2 rounded-md border-2 border-dashed bg-card px-2 py-0.5 text-[12px] font-semibold tabular-nums ${
                  excedeArea
                    ? "border-destructive text-destructive"
                    : "border-azure text-foreground"
                }`}
                data-testid="area-maxima"
              >
                Área máx. {textoDelArea(area)}
              </span>
            )}
          </div>

          {alAro && (
            <p
              className="mt-1.5 max-w-[340px] text-[12px] leading-snug text-muted-foreground"
              data-testid="es-una-vista"
            >
              {viendoAntes
                ? "Así llegó el arte, antes de recortarlo."
                : !pintarPuntada
                  ? "Es la imagen que elegiste, tal cual se manda al sistema."
                  : bordadoVisible
                    ? "Vista de cómo quedará bordado. No es el archivo que se manda al sistema: ese va limpio, sin esta textura."
                    : puntada.fallo
                      ? "No se pudo pintar la puntada: se enseña el recorte plano. Al sistema se manda el recorte limpio."
                      : "Preparando la vista bordada…"}
            </p>
          )}

          {onEscalar && (
            <div className="mt-1.5 flex items-center gap-1.5" data-testid="escalar-en-el-aro">
              <button
                type="button"
                onClick={() => onEscalar(1 / PASO_RUEDA)}
                data-testid="achicar-logo"
                aria-label="Achicar el logotipo"
                className="press grid size-11 place-items-center rounded-xl border-2 border-border bg-card text-foreground active:border-azure"
              >
                <Minus className="size-4.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => onEscalar(PASO_RUEDA)}
                data-testid="agrandar-logo"
                aria-label="Agrandar el logotipo"
                className="press grid size-11 place-items-center rounded-xl border-2 border-border bg-card text-foreground active:border-azure"
              >
                <Plus className="size-4.5" aria-hidden />
              </button>
              <span className="text-[10px] leading-tight text-muted-foreground">
                o rueda el mouse
                <br />
                sobre el logotipo
              </span>
            </div>
          )}

          {hayDosVersiones && (
            <div className="mt-1.5 flex gap-1" data-testid="antes-y-despues">
              {(
                [
                  [false, "ver-despues", "Después"],
                  [true, "ver-antes", "Antes"],
                ] as const
              ).map(([v, t, texto]) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setVerOriginal(v)}
                  data-testid={t}
                  aria-pressed={verOriginal === v}
                  className={`press min-h-11 flex-1 rounded-xl border-2 px-2 text-[12px] font-bold ${
                    verOriginal === v
                      ? "border-azure bg-azure-soft text-foreground"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {texto}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-[13rem] flex-1 text-[13px]">
          <p className="font-semibold text-foreground" data-testid="aro-elegido">
            {aro != null ? `Bastidor de ${aro} cm` : "Sin bastidor posible"}
          </p>
          <p
            className="mt-1 text-[15px] font-bold text-foreground tabular-nums"
            data-testid="medida-final"
          >
            Queda de {anchoCm.toFixed(1)} × {altoCm.toFixed(1)} cm
          </p>
          <p className="mt-0.5 text-muted-foreground tabular-nums" data-testid="aro-de-la-posicion">
            {aro != null
              ? `Aro de esta posición: ${aro} cm de diámetro`
              : "Esta posición no admite aro"}{" "}
            · diagonal del logotipo {diagonal.toFixed(1)} cm
          </p>
          {encaje && (
            <p
              className="mt-1 font-medium text-foreground tabular-nums"
              data-testid="encaje-del-aro"
              data-sentido={encaje.agrandado ? "agrando" : encaje.factor < 1 ? "achico" : "igual"}
            >
              {encaje.agrandado
                ? `El sistema lo agrandó al ${Math.round(encaje.factor * 100)}% para llevarlo al máximo.`
                : encaje.factor < 1
                  ? `El sistema lo achicó al ${Math.round(encaje.factor * 100)}% para que cupiera${
                      encaje.tope === "aro" ? ` en el aro de ${aro ?? "—"} cm` : ""
                    }.`
                  : "Quedó a su tamaño: no hizo falta agrandarlo ni achicarlo."}
            </p>
          )}
          {avisoDeResolucion(encaje) && (
            <p
              className="mt-1.5 flex gap-1.5 rounded-lg border border-warning/60 bg-warning/10 px-2.5 py-1.5 text-[12px] font-medium text-warning-foreground"
              data-testid="baja-resolucion-en-el-aro"
            >
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{avisoDeResolucion(encaje)}</span>
            </p>
          )}
          <p className="mt-0.5 text-muted-foreground tabular-nums">
            {area
              ? `Área máxima ${origen?.talla ? `en talla ${origen.talla}` : "de la posición"}: ${textoDelArea(area)}`
              : "Esta posición no trae área máxima en el catálogo: no se puede prometer que quepa."}
          </p>

          {revision && (
            <div
              className={`mt-2 rounded-lg px-2.5 py-2 font-semibold tabular-nums ${
                excede
                  ? "border border-destructive/50 bg-destructive/10 text-destructive"
                  : "bg-success/10 text-foreground"
              }`}
              data-testid={excede ? "excede-en-el-aro" : "margen-en-el-aro"}
            >
              {!excede
                ? `Cabe. Le sobran ${revision.texto}.`
                : excedeArea
                  ? `Se pasa del área máxima: ${revision.texto}.`
                  : `Cabe en el área, pero su diagonal se pasa ${cm1(diagonal - (aro ?? 0))} del aro de ${aro} cm.`}
              {reducirA && (
                <span className="mt-1 block font-normal" data-testid="que-hacer-en-el-aro">
                  Redúcelo a {reducirA.ancho.toFixed(1)} × {reducirA.alto.toFixed(1)} cm
                  {otroAro != null
                    ? ` o cámbialo al aro de ${otroAro} cm.`
                    : " o cámbialo a una posición con más espacio."}
                </span>
              )}
            </div>
          )}

          {(motivo || noCabe) && (
            <p
              className="mt-2 flex gap-1.5 rounded-lg border border-destructive/50 bg-destructive/10 p-2 text-[12px] text-destructive"
              data-testid="alerta-aro"
            >
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{motivo ?? noCabe}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Cota({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const t = 5;
  const h = y1 === y2;
  return (
    <g className="stroke-foreground" strokeWidth={1.25}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <line x1={h ? x1 : x1 - t} y1={h ? y1 - t : y1} x2={h ? x1 : x1 + t} y2={h ? y1 + t : y1} />
      <line x1={h ? x2 : x2 - t} y1={h ? y2 - t : y2} x2={h ? x2 : x2 + t} y2={h ? y2 + t : y2} />
    </g>
  );
}

function EtiquetaCota(p: { testid: string; x: number; y: number; texto: string; alerta: boolean }) {
  return (
    <span
      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[13px] leading-none font-bold whitespace-nowrap tabular-nums shadow-sm ${
        p.alerta ? "bg-destructive text-destructive-foreground" : "bg-card text-foreground"
      }`}
      style={{ left: p.x, top: p.y }}
      data-testid={p.testid}
    >
      {p.texto}
    </span>
  );
}
