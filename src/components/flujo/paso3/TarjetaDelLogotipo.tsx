import { Check, Plus, SlidersHorizontal } from "lucide-react";
import type { MapaDeHilos } from "@/lib/hilos-mapa";

/* UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche: bajar el pedido
 * industrial a < 5 min). Sustituye la cadena «¿Así está bien?» del QR →
 * «Arreglo del logotipo · ¿Así está bien?» → «Estudio de hilos». Al llegar el
 * logotipo (QR o archivo de esta tablet) se ve sólo esto: el arte recortado,
 * los hilos leídos en chips y el cargo de digitalización, con [Usar] (directo
 * al estudio, con el logotipo listo para arrastrar) y [Corregir] (abre el
 * arreglo: recorte, fondo e hilos, como antes). Nada se borra aquí. */
export function TarjetaDelLogotipo({
  imagen,
  mapa,
  cargo,
  enCola,
  onUsar,
  onCorregir,
  onAgregarOtro,
}: {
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
}) {
  const n = mapa?.areas.length ?? null;
  const titulo =
    n === null ? "Así quedó · leyendo hilos…" : `Así quedó · ${n} ${n === 1 ? "hilo" : "hilos"}`;
  return (
    <section
      className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-2xl border border-border bg-card p-5"
      data-testid="tarjeta-del-logotipo"
      aria-labelledby="tarjeta-del-logotipo-titulo"
    >
      <h3
        id="tarjeta-del-logotipo-titulo"
        className="font-[family-name:var(--tela-letra-trabajo)] text-[1.375rem] leading-snug font-semibold text-foreground"
      >
        {titulo}
      </h3>
      <div className="grid w-full place-items-center rounded-xl border border-border bg-white p-4">
        <img
          src={imagen}
          alt="Logotipo recortado"
          className="max-h-[36vh] w-auto max-w-full object-contain"
          data-testid="tarjeta-del-logotipo-imagen"
        />
      </div>
      {mapa && mapa.areas.length > 0 && (
        <ul className="flex flex-wrap gap-2" data-testid="tarjeta-del-logotipo-hilos">
          {mapa.areas.map((a) => (
            <li
              key={a.id}
              className="flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[13px] text-foreground"
            >
              <span
                aria-hidden
                className="size-3.5 rounded-full border border-border"
                /* El color del arte: es el que se ve en la imagen de arriba. */
                style={{ background: `rgb(${a.color.r},${a.color.g},${a.color.b})` }}
              />
              {a.hiloClave
                ? `${a.hiloClave}${a.hiloNombre ? ` · ${a.hiloNombre}` : ""}`
                : "Sin hilo"}
            </li>
          ))}
        </ul>
      )}
      {mapa?.catalogoDemo && (
        <p className="text-[12px] text-muted-foreground" data-testid="tarjeta-hilos-demo">
          Hilos de un catálogo de prueba: se confirman en el estudio.
        </p>
      )}
      {cargo && (
        <p className="text-[13px] font-semibold text-foreground" data-testid="tarjeta-cargo">
          {cargo}
        </p>
      )}
      {enCola > 0 && (
        <p
          className="text-[13px] font-semibold text-muted-foreground"
          data-testid="cola-del-celular"
        >
          {enCola === 1
            ? "Llegó 1 logotipo más del celular: su tarjeta sale con «Ver el siguiente logotipo»."
            : `Llegaron ${enCola} logotipos más del celular: sus tarjetas salen con «Ver el siguiente logotipo».`}
        </p>
      )}
      {onAgregarOtro && (
        <span data-testid="otro-logotipo" className="self-start">
          <button
            type="button"
            data-testid="agregar-otro-logotipo"
            aria-label="Agregar otro logotipo"
            className="press flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-primary underline underline-offset-2"
            onClick={onAgregarOtro}
          >
            <Plus className="size-4" aria-hidden />
            {enCola > 0 ? "Ver el siguiente logotipo" : "Agregar otro logotipo"}
          </button>
        </span>
      )}
      <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-[1fr_2fr]">
        <button
          type="button"
          className="press flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-border bg-card px-4 text-[15px] font-semibold text-foreground"
          data-testid="tarjeta-corregir"
          onClick={onCorregir}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          Corregir
        </button>
        <button
          type="button"
          className="press flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[15px] font-semibold text-primary-foreground"
          data-testid="tarjeta-usar"
          onClick={onUsar}
        >
          <Check className="size-4" aria-hidden />
          Usar
        </button>
      </div>
    </section>
  );
}
