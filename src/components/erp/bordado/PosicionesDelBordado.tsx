import { Copy } from "lucide-react";
import type { TamanoBordado } from "@/lib/bordado";

/* LAS POSICIONES MARCADAS, CADA UNA CON SU TAMAÑO.
 *
 * REPORTADO: con dos, tres o cuatro posiciones marcadas no había forma de
 * decir qué tamaño lleva cada una. El paso «¿De qué tamaño?» sólo hablaba de
 * la posición enfocada, así que la espalda heredaba en silencio lo que se
 * hubiera elegido para el pecho —o se quedaba en chico sin que nadie lo
 * decidiera—. Cada `Eleccion` ya traía su `tamano` y su medida; faltaba dónde
 * elegirlos.
 *
 * Aquí va una fila por posición: sus tamaños reales (cm y precio, los mismos
 * que los botones del paso 4) y una regla para afinar la medida en cm dentro
 * del máximo de esa posición en esa talla. Arriba, el interruptor de «mismo
 * logotipo en todas»: copia QUÉ va, nunca DÓNDE ni DE QUÉ TAMAÑO.
 *
 * NO GENERA NI FIRMA NADA. Cambiar un tamaño o encender el interruptor
 * cambia lo que el cliente va a ver, y por eso el pedido tira la vista previa
 * y la firma solo (`cambioLoQueSeVio`). Los seis toques siguen siendo seis. */

export type OpcionDeTamano = {
  valor: TamanoBordado;
  etiqueta: string;
  cm: number | null;
  /** El precio ya formateado, o «sin precio» cuando el catálogo no lo trae. */
  precio: string;
};

export type FilaDePosicion = {
  clave: string;
  nombre: string;
  enfocada: boolean;
  tamano: TamanoBordado;
  /** Lado mayor del bordado en esta posición, en cm. */
  medidaCm: number | null;
  /** Máximo de la posición en la talla, en cm. `null`: sin medida capturada. */
  topeCm: number | null;
  /** `false` si el máximo no es de esta talla (la talla no tiene captura). */
  topeDeLaTalla: boolean;
  opciones: readonly OpcionDeTamano[];
  /** Qué lleva, en palabras de mostrador: «IMSS», «Texto: “UNITAM”», «vacía». */
  queLleva: string;
};

export function PosicionesDelBordado({
  talla,
  filas,
  mismoLogo,
  onMismoLogo,
  onEnfocar,
  onTamano,
  onCm,
}: {
  talla: string;
  filas: readonly FilaDePosicion[];
  mismoLogo: boolean;
  onMismoLogo: (encendido: boolean) => void;
  onEnfocar: (clave: string) => void;
  onTamano: (clave: string, t: TamanoBordado) => void;
  onCm: (clave: string, cm: number) => void;
}) {
  const origen = filas.find((f) => f.enfocada) ?? filas[0];
  return (
    <section
      data-testid="posiciones-del-bordado"
      className="mb-4 rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-soft)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
          {filas.length} posiciones · talla {talla}
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={mismoLogo}
          data-testid="mismo-logo-en-todas"
          onClick={() => onMismoLogo(!mismoLogo)}
          className={`press inline-flex min-h-11 items-center gap-2.5 rounded-xl border-2 px-3 text-[13px] font-bold ${
            mismoLogo
              ? "border-primary bg-brand-50 text-primary"
              : "border-border bg-card text-foreground"
          }`}
        >
          <Copy className="size-4" aria-hidden />
          Mismo logotipo en todas las posiciones
          <span
            aria-hidden
            className={`relative inline-block h-6 w-10 shrink-0 rounded-full transition-colors ${
              mismoLogo ? "bg-primary" : "bg-muted-foreground/30"
            }`}
          >
            <span
              className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${
                mismoLogo ? "left-[1.125rem]" : "left-0.5"
              }`}
            />
          </span>
        </button>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
        {mismoLogo && origen
          ? `Lo de ${origen.nombre.toLowerCase()} va en todas. Cada posición conserva su tamaño.`
          : "Cada posición lleva su propio logotipo y su propio tamaño."}
      </p>

      <ul className="mt-2.5 grid gap-2">
        {filas.map((f) => {
          const min = f.opciones.find((o) => o.cm != null)?.cm ?? null;
          const puedeRegla = f.topeCm != null && min != null && f.topeCm > min;
          return (
            <li
              key={f.clave}
              data-testid={`posicion-${f.nombre.replace(/\s+/g, "-")}`}
              data-tamano={f.tamano}
              data-cm={f.medidaCm ?? ""}
              className={`rounded-xl border px-3 py-2.5 ${
                f.enfocada ? "border-primary bg-brand-50/60" : "border-border"
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <button
                  type="button"
                  onClick={() => onEnfocar(f.clave)}
                  aria-pressed={f.enfocada}
                  className="press min-h-11 text-left"
                >
                  <span className="block text-[13px] font-bold text-foreground">{f.nombre}</span>
                  <span className="block text-[11px] text-muted-foreground">{f.queLleva}</span>
                </button>
                <span className="text-[12px] font-bold tabular-nums text-primary">
                  {f.medidaCm != null ? `${f.medidaCm.toFixed(1)} cm` : "sin medida"}
                  {f.topeCm != null && (
                    <span className="font-semibold text-muted-foreground">
                      {" "}
                      · máx {f.topeCm} cm{f.topeDeLaTalla ? "" : " (sin captura de esta talla)"}
                    </span>
                  )}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label={`Tamaño en ${f.nombre}`}
                className="mt-1.5 grid grid-cols-3 gap-1.5"
              >
                {f.opciones.map((o) => (
                  <button
                    key={o.valor}
                    type="button"
                    role="radio"
                    aria-checked={f.tamano === o.valor}
                    onClick={() => onTamano(f.clave, o.valor)}
                    className={`press min-h-11 rounded-lg border px-1 py-1.5 text-center ${
                      f.tamano === o.valor ? "border-primary bg-brand-50" : "border-border bg-card"
                    }`}
                  >
                    <span className="block text-[12px] font-bold text-foreground">
                      {o.etiqueta}
                    </span>
                    <span className="block text-[11px] tabular-nums text-muted-foreground">
                      {o.cm != null ? `${o.cm} cm` : "sin medida"} · {o.precio}
                    </span>
                  </button>
                ))}
              </div>

              {puedeRegla && (
                <label className="mt-2 flex items-center gap-2.5">
                  <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                    {min} cm
                  </span>
                  <input
                    type="range"
                    min={min!}
                    max={f.topeCm!}
                    step={0.5}
                    value={Math.min(f.topeCm!, Math.max(min!, f.medidaCm ?? min!))}
                    onChange={(ev) => onCm(f.clave, Number(ev.target.value))}
                    aria-label={`Medida en ${f.nombre}, en centímetros`}
                    data-testid={`regla-${f.nombre.replace(/\s+/g, "-")}`}
                    className="h-11 flex-1 accent-[var(--primary)]"
                  />
                  <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                    {f.topeCm} cm
                  </span>
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
