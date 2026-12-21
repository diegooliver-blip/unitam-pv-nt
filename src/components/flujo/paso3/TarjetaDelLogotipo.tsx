import { Check, CheckCheck, Plus, SlidersHorizontal, Trash2, Type } from "lucide-react";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { useRanuraPrincipal } from "./useRanuraPrincipal";

/* UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche: bajar el pedido
 * industrial a < 5 min). Sustituye la cadena «¿Así está bien?» del QR →
 * «Arreglo del logotipo · ¿Así está bien?» → «Estudio de hilos». Al llegar el
 * logotipo (QR o archivo de esta tablet) se ve sólo esto: el arte recortado,
 * los hilos leídos en chips y el cargo de digitalización, con [Usar] (directo
 * al estudio, con el logotipo listo para arrastrar) y [Corregir] (abre el
 * arreglo: recorte, fondo e hilos, como antes). Nada se borra de un toque.
 *
 * COMPACTA (v46, medido a 1536×698, 1366×650 y 390×844): la tarjeta entera,
 * con [Usar] y [Corregir], cabe sin desplazar. La imagen tiene alto máximo
 * relativo al viewport, los hilos van en una fila (se desliza si no caben) y
 * el cargo en una línea. En pantalla ancha, imagen a la izquierda y todo lo
 * demás a la derecha. «Quitar este arte» es una acción secundaria pequeña que
 * PREGUNTA (`pedirQuitarArte` → «¿Quitar el logotipo…?», 2026-10-16). */
export function TarjetaDelLogotipo({
  imagen,
  mapa,
  cargo,
  enCola,
  onUsar,
  onCorregir,
  onAgregarOtro,
  onAgregarTexto,
  onQuitar,
  textoUsar,
}: {
  /** C44 (2026-12-21): en el lote la tarjeta lista ya no se usa sola; su
   *  botón dice «Continuar con el siguiente» o «Continuar al estudio». */
  textoUsar?: string | undefined;
  imagen: string;
  /** Lo que leyó el pipeline; `null` mientras se lee. */
  mapa: MapaDeHilos | null;
  /** «Digitalización $X con IVA», o `null` si no aplica. */
  cargo: string | null;
  /** Cuántos más llegaron del celular y esperan su tarjeta. */
  enCola: number;
  onUsar: () => void;
  onCorregir: () => void;
  /** «Agregar otro logotipo»: con la tarjeta a la vista, el «+» del estudio
   *  no se dibuja; vive aquí (un solo lugar). Trae la siguiente de la cola. */
  onAgregarOtro?: (() => void) | undefined;
  /** «+ Texto» (v51, Diego 2026-12-02: «ya no me dio opción de agregar un
   *  TEXTO u otro logo»): con el logotipo listo, el paso sigue ofreciendo las
   *  dos cosas aquí mismo; sólo [Usar] pasa al estudio. */
  onAgregarTexto?: (() => void) | undefined;
  /** «Quitar este arte»: pide confirmación antes de borrar. */
  onQuitar?: (() => void) | undefined;
}) {
  const n = mapa?.areas.length ?? null;
  const titulo =
    n === null ? "Así quedó · leyendo hilos…" : `Así quedó · ${n} ${n === 1 ? "hilo" : "hilos"}`;
  const enLaBarra = useRanuraPrincipal();
  return (
    <section
      className="mx-auto grid w-full max-w-3xl gap-3 rounded-2xl border border-border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:p-4"
      data-testid="tarjeta-del-logotipo"
      aria-labelledby="tarjeta-del-logotipo-titulo"
    >
      <div className="grid min-h-0 w-full place-items-center rounded-xl border border-border bg-white p-2">
        <img
          src={imagen}
          alt="Logotipo recortado"
          className="max-h-[24vh] w-auto max-w-full object-contain sm:max-h-[34vh]"
          data-testid="tarjeta-del-logotipo-imagen"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-2.5">
        <h3
          id="tarjeta-del-logotipo-titulo"
          className="font-[family-name:var(--tela-letra-trabajo)] text-[1.25rem] leading-snug font-semibold text-foreground"
        >
          {titulo}
        </h3>
        <FilaDeHilos mapa={mapa} />
        {mapa?.catalogoDemo && (
          <p
            className="truncate text-[12px] text-muted-foreground"
            data-testid="tarjeta-hilos-demo"
          >
            Hilos de un catálogo de prueba: se confirman en el estudio.
          </p>
        )}
        {cargo && (
          <p
            className="truncate text-[13px] font-semibold text-foreground"
            data-testid="tarjeta-cargo"
          >
            {cargo}
          </p>
        )}
        {enCola > 0 && (
          <p
            className="text-[13px] font-semibold text-muted-foreground"
            data-testid="cola-del-celular"
          >
            {enCola === 1
              ? "Llegó 1 logotipo más del celular."
              : `Llegaron ${enCola} logotipos más del celular.`}
          </p>
        )}
        <div className="mt-auto flex w-full flex-wrap gap-2">
          <button
            type="button"
            className="press flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-border bg-card px-3 text-[15px] font-semibold text-foreground"
            data-testid="tarjeta-corregir"
            onClick={onCorregir}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Corregir
          </button>
          {enLaBarra(
            <button
              type="button"
              className="press tela-boton-hilo estudio-siguiente-grande flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground"
              data-testid="tarjeta-usar"
              data-avanza="si"
              onClick={onUsar}
            >
              <Check className="size-4" aria-hidden />
              {textoUsar ?? "Usar este logotipo"}
            </button>,
          )}
        </div>
        {(onAgregarOtro || onAgregarTexto || onQuitar) && (
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <span className="flex flex-wrap items-center gap-x-4">
              {onAgregarOtro && (
                <span data-testid="otro-logotipo">
                  <button
                    type="button"
                    data-testid="agregar-otro-logotipo"
                    aria-label="Agregar otro logotipo"
                    className="press flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-primary underline underline-offset-2"
                    onClick={onAgregarOtro}
                  >
                    <Plus className="size-4" aria-hidden />
                    {enCola > 0 ? "Ver el siguiente logotipo" : "Agregar otro logotipo"}
                  </button>
                </span>
              )}
              {onAgregarTexto && (
                <span data-testid="texto-junto-al-logotipo">
                  <button
                    type="button"
                    data-testid="agregar-texto"
                    className="press flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-primary underline underline-offset-2"
                    onClick={onAgregarTexto}
                  >
                    <Type className="size-4" aria-hidden />
                    Agregar texto
                  </button>
                </span>
              )}
            </span>
            {onQuitar && (
              <button
                type="button"
                data-testid="quitar-arte"
                className="press flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-muted-foreground underline underline-offset-2"
                onClick={onQuitar}
              >
                <Trash2 className="size-3.5" aria-hidden />
                Quitar este arte
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** Los hilos en UNA fila: si no caben, se desliza de lado (no crece hacia abajo). */
function FilaDeHilos({ mapa }: { mapa: MapaDeHilos | null }) {
  if (!mapa || mapa.areas.length === 0) return null;
  return (
    <ul
      className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
      data-testid="tarjeta-del-logotipo-hilos"
    >
      {mapa.areas.map((a) => (
        <li
          key={a.id}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-2 py-0.5 text-[12px] whitespace-nowrap text-foreground"
        >
          <span
            aria-hidden
            className="size-3 rounded-full border border-border"
            /* El color del arte: es el que se ve en la imagen. */
            style={{ background: `rgb(${a.color.r},${a.color.g},${a.color.b})` }}
          />
          {a.hiloClave ? `${a.hiloClave}${a.hiloNombre ? ` · ${a.hiloNombre}` : ""}` : "Sin hilo"}
        </li>
      ))}
    </ul>
  );
}

/** Una tarjeta del lote que todavía espera en la cola: aún no se lee. */
export type EnEspera = { dataUrl: string; nombre: string; revisar: boolean };

/* LOGOTIPOS EN LOTE (v46, Diego 2026-12-01 noche). Si llegan 2 o más a la vez
 * (QR con varias imágenes, o varios archivos de esta tablet), se ven TODOS en
 * una rejilla compacta con un solo [Usar todos] y [Corregir] por tarjeta. El
 * primero ya está leído (sus hilos); los demás se leen al usarlos, uno tras
 * otro, sin volver a preguntar: [Usar todos] lleva al estudio con todos en la
 * tira. [Corregir] en uno que espera lo marca: el lote se detiene en su
 * tarjeta para corregirlo. Nada se borra aquí. */
export function LoteDeLogotipos({
  primero,
  mapa,
  cargo,
  enEspera,
  onUsarTodos,
  onCorregirPrimero,
  onCorregirEnEspera,
  onQuitar,
}: {
  primero: string;
  mapa: MapaDeHilos | null;
  cargo: string | null;
  enEspera: readonly EnEspera[];
  onUsarTodos: () => void;
  onCorregirPrimero: () => void;
  onCorregirEnEspera: (dataUrl: string) => void;
  onQuitar?: (() => void) | undefined;
}) {
  const total = enEspera.length + 1;
  const n = mapa?.areas.length ?? null;
  const enLaBarra = useRanuraPrincipal();
  return (
    <section
      className="mx-auto flex w-full max-w-5xl flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4"
      data-testid="lote-de-logotipos"
      aria-label={`${total} logotipos`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-[family-name:var(--tela-letra-trabajo)] text-[1.25rem] leading-snug font-semibold text-foreground">
          Llegaron {total} logotipos
        </h3>
        {cargo && (
          <p
            className="truncate text-[13px] font-semibold text-foreground"
            data-testid="tarjeta-cargo"
          >
            {cargo} c/u
          </p>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <li
          className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-border p-2"
          data-testid="tarjeta-del-lote"
        >
          <div className="grid place-items-center rounded-lg border border-border bg-white p-1.5">
            <img
              src={primero}
              alt="Logotipo 1"
              className="h-[16vh] max-h-40 w-auto max-w-full object-contain"
            />
          </div>
          <p className="truncate text-[13px] font-semibold text-foreground">
            {n === null ? "Leyendo hilos…" : `${n} ${n === 1 ? "hilo" : "hilos"}`}
          </p>
          <FilaDeHilos mapa={mapa} />
          <button
            type="button"
            data-testid="lote-corregir"
            className="press flex min-h-11 items-center justify-center gap-1.5 rounded-lg border-2 border-border bg-card px-2 text-[13px] font-semibold text-foreground"
            onClick={onCorregirPrimero}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden />
            Corregir
          </button>
        </li>
        {enEspera.map((x, i) => (
          <li
            key={x.dataUrl}
            className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-border p-2"
            data-testid="tarjeta-del-lote"
            data-revisar={x.revisar ? "si" : undefined}
          >
            <div className="grid place-items-center rounded-lg border border-border bg-white p-1.5">
              <img
                src={x.dataUrl}
                alt={`Logotipo ${i + 2}`}
                className="h-[16vh] max-h-40 w-auto max-w-full object-contain"
              />
            </div>
            <p className="truncate text-[13px] text-muted-foreground">
              {x.revisar
                ? "Se corrige antes de usarlo"
                : "Se recorta y se leen sus hilos al usarlo"}
            </p>
            <button
              type="button"
              data-testid="lote-corregir"
              aria-pressed={x.revisar}
              className="press flex min-h-11 items-center justify-center gap-1.5 rounded-lg border-2 border-border bg-card px-2 text-[13px] font-semibold text-foreground aria-pressed:border-primary aria-pressed:text-primary"
              onClick={() => onCorregirEnEspera(x.dataUrl)}
            >
              <SlidersHorizontal className="size-3.5" aria-hidden />
              {x.revisar ? "Lo corrijo" : "Corregir"}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onQuitar ? (
          <button
            type="button"
            data-testid="quitar-arte"
            className="press flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-muted-foreground underline underline-offset-2"
            onClick={onQuitar}
          >
            <Trash2 className="size-3.5" aria-hidden />
            Quitar el primero
          </button>
        ) : (
          <span />
        )}
        {enLaBarra(
          <button
            type="button"
            data-testid="lote-usar-todos"
            data-avanza="si"
            className="press tela-boton-hilo estudio-siguiente-grande flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground"
            onClick={onUsarTodos}
          >
            <CheckCheck className="size-4" aria-hidden />
            Usar todos ({total})
          </button>,
        )}
      </div>
    </section>
  );
}
