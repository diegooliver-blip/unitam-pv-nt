import { useState } from "react";
import { Crop, ImageUp, Save, X } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import type { MapaDeHilos } from "@/lib/hilos-mapa";

/* ESTUDIO DE ARREGLO DE BORDADO (Diego, 2026-10-23).
 *
 * Es lo que ve la colaboradora cuando el logotipo YA está subido y regresa a
 * él —con la flecha de atrás desde 4.2 o con «Corregir algo»—. Antes caía en
 * «¿Qué logotipo lleva?» con una miniatura de 44 px, un «Un logotipo / Un
 * texto» que ya estaba contestado y el ajuste completo del bordado: muchas
 * cosas que ni a ella ni al cliente le sirven para arreglar el logo.
 *
 * Una sola pantalla, sin scroll en 1920×1080: a la izquierda el logotipo en
 * GRANDE; a la derecha, en este orden, el FONDO (lo primero que se quiere
 * cambiar), el recorte y giro, la medida y los hilos leídos. Nada se escribe
 * en el pedido hasta «Guardar cambios»; salir con cambios sin guardar se
 * pregunta (ConfirmarAccion).
 *
 * NO HAY PIPELINE AQUÍ. El fondo lo compone `Logo` con la misma función de
 * siempre (`componerSobreFondo`), el recorte es el `EstudioLogo` de siempre y
 * el contorno lo vuelve a trazar `ajustarLogotipo` de `logo-imagen.ts` al
 * guardar. Esta pantalla sólo junta la decisión. */

export type FondoDelArreglo = "transparente" | "claro" | "oscuro";

export type ArregloGuardado = {
  fondo: FondoDelArreglo;
  anchoCm: number | null;
  altoCm: number | null;
};

const FONDOS: readonly { id: FondoDelArreglo; titulo: string; nota: string }[] = [
  { id: "transparente", titulo: "Sin fondo", nota: "Transparente: sólo se borda el logo" },
  { id: "claro", titulo: "Con fondo blanco", nota: "El logo va sobre un recuadro blanco" },
  { id: "oscuro", titulo: "Con fondo oscuro", nota: "El logo va sobre un recuadro azul marino" },
];

/** El fondo de la vista previa: los mismos tokens que usa `componerSobreFondo`. */
const fondoDeVista = (f: FondoDelArreglo): React.CSSProperties =>
  f === "claro"
    ? { background: "var(--color-neutral-0)" }
    : f === "oscuro"
      ? { background: "var(--color-unitam-navy)" }
      : {
          /* Cuadrícula de transparencia con los neutros del sistema. */
          backgroundColor: "var(--color-neutral-0)",
          backgroundImage:
            "linear-gradient(45deg, var(--color-neutral-100) 25%, transparent 25%), linear-gradient(-45deg, var(--color-neutral-100) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--color-neutral-100) 75%), linear-gradient(-45deg, transparent 75%, var(--color-neutral-100) 75%)",
          backgroundSize: "24px 24px",
          backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0",
        };

const aNumero = (s: string): number | null => {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
};

export function EstudioDeArreglo({
  base,
  nombre,
  lugar,
  fondoInicial,
  anchoCm,
  altoCm,
  mapa,
  guardando,
  onGuardar,
  onRecortar,
  onSubirOtro,
  onSalir,
}: {
  /** El PNG sin fondo: la vista previa le pone el fondo elegido por CSS. */
  base: string;
  nombre: string;
  /** Dónde va, si ya se eligió («Lado izquierdo»…). */
  lugar: string;
  fondoInicial: FondoDelArreglo;
  anchoCm: number | null;
  altoCm: number | null;
  mapa: MapaDeHilos | null;
  guardando: boolean;
  onGuardar: (a: ArregloGuardado) => void;
  /** Abre el recorte y giro de siempre (`EstudioLogo`). */
  onRecortar: () => void;
  onSubirOtro: () => void;
  /** Sale sin escribir nada (ya se preguntó si había cambios). */
  onSalir: () => void;
}) {
  const [fondo, setFondo] = useState<FondoDelArreglo>(fondoInicial);
  const [ancho, setAncho] = useState(anchoCm != null ? String(anchoCm) : "");
  const [alto, setAlto] = useState(altoCm != null ? String(altoCm) : "");
  const [preguntar, setPreguntar] = useState<null | "salir" | "recortar">(null);

  const anchoNuevo = aNumero(ancho);
  const altoNuevo = aNumero(alto);
  const proporcion = anchoCm && altoCm ? altoCm / anchoCm : null;
  const hayCambios =
    fondo !== fondoInicial ||
    (anchoNuevo != null && anchoNuevo !== anchoCm) ||
    (altoNuevo != null && altoNuevo !== altoCm);

  /* La medida guarda la proporción del arte: escribir el ancho mueve el alto.
   * Un logo no se estira; si se quiere otra forma, es otro arte. */
  const cambiarAncho = (s: string) => {
    setAncho(s);
    const n = aNumero(s);
    if (n != null && proporcion) setAlto(String(Math.round(n * proporcion * 10) / 10));
  };
  const cambiarAlto = (s: string) => {
    setAlto(s);
    const n = aNumero(s);
    if (n != null && proporcion) setAncho(String(Math.round((n / proporcion) * 10) / 10));
  };

  const guardar = () =>
    onGuardar({
      fondo,
      anchoCm: anchoNuevo ?? anchoCm,
      altoCm: altoNuevo ?? altoCm,
    });

  const areas = mapa?.areas ?? [];

  return (
    <section
      className="entra-escena grid gap-4 rounded-2xl border-2 border-azure/45 bg-card p-4 shadow-[var(--shadow-soft)] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
      data-testid="estudio-de-arreglo"
      aria-label="Estudio de arreglo de bordado"
    >
      {preguntar && (
        <ConfirmarAccion
          titulo="¿Salir sin guardar? Se pierden los cambios que hiciste al logotipo."
          detalle="El logotipo se queda como estaba antes de entrar aquí."
          seguro="Seguir arreglando"
          destruir="Salir sin guardar"
          onCancelar={() => setPreguntar(null)}
          onConfirmar={() => {
            const que = preguntar;
            setPreguntar(null);
            if (que === "recortar") onRecortar();
            else onSalir();
          }}
          testId="confirmar-salir-arreglo"
          seguroTestId="seguir-arreglando"
          destruirTestId="salir-sin-guardar"
        />
      )}

      {/* ── LA VISTA GRANDE ───────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-marca text-[19px] font-semibold text-foreground">
            Estudio de arreglo de bordado
          </h3>
          {lugar && <p className="truncate text-[13px] text-muted-foreground">Va en: {lugar}</p>}
        </div>
        <div
          className="grid h-[min(36vh,400px)] place-items-center overflow-hidden rounded-2xl border border-border p-6 transition-colors"
          style={fondoDeVista(fondo)}
          data-testid="arreglo-vista"
          data-fondo={fondo}
        >
          <img
            src={base}
            alt={`Logotipo: ${nombre}`}
            className="h-full w-full object-contain drop-shadow-sm [image-rendering:auto]"
          />
        </div>
        <p className="text-[13px] text-muted-foreground">
          {nombre}
          {anchoNuevo && altoNuevo ? ` · ${anchoNuevo} × ${altoNuevo} cm` : ""}
        </p>
      </div>

      {/* ── LAS HERRAMIENTAS, en orden de uso ─────────────────────────── */}
      <div className="flex min-h-0 flex-col gap-3">
        <fieldset className="rounded-2xl border-2 border-primary/40 bg-primary/5 p-3">
          <legend className="px-1 text-[15px] font-bold text-foreground">Fondo</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Fondo del logotipo">
            {FONDOS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={fondo === f.id}
                onClick={() => setFondo(f.id)}
                data-testid={`arreglo-fondo-${f.id}`}
                className={`touch press flex min-h-[88px] flex-col items-center justify-center gap-1.5 rounded-xl border-2 p-2 text-center ${
                  fondo === f.id
                    ? "border-primary bg-card text-foreground shadow-[var(--shadow-soft)]"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                <span
                  className="size-8 rounded-lg border border-border"
                  style={fondoDeVista(f.id)}
                  aria-hidden
                />
                <span className="text-[14px] font-bold leading-tight">{f.titulo}</span>
                <span className="text-[11px] leading-tight">{f.nota}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => (hayCambios ? setPreguntar("recortar") : onRecortar())}
            data-testid="arreglo-recortar"
            className="touch press flex min-h-[64px] items-center gap-2 rounded-xl border border-border bg-card px-3 text-left text-[14px] font-bold text-foreground"
          >
            <Crop className="size-5 shrink-0 text-primary" aria-hidden />
            <span>
              Recortar o girar
              <span className="block text-[11px] font-normal text-muted-foreground">
                Quita orillas o endereza el logo
              </span>
            </span>
          </button>

          <div className="rounded-xl border border-border bg-card p-2.5">
            <p className="text-[13px] font-bold text-foreground">Medida en la prenda</p>
            <div className="mt-1 flex items-center gap-1.5 text-[13px]">
              <label className="flex items-center gap-1">
                <span className="sr-only">Ancho</span>
                <input
                  inputMode="decimal"
                  value={ancho}
                  onChange={(e) => cambiarAncho(e.target.value)}
                  data-testid="arreglo-ancho"
                  aria-label="Ancho en centímetros"
                  className="h-10 w-16 rounded-lg border border-border bg-background px-2 text-center font-mono"
                />
              </label>
              ×
              <label className="flex items-center gap-1">
                <span className="sr-only">Alto</span>
                <input
                  inputMode="decimal"
                  value={alto}
                  onChange={(e) => cambiarAlto(e.target.value)}
                  data-testid="arreglo-alto"
                  aria-label="Alto en centímetros"
                  className="h-10 w-16 rounded-lg border border-border bg-background px-2 text-center font-mono"
                />
              </label>
              cm
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-2.5" data-testid="arreglo-hilos">
          <p className="text-[13px] font-bold text-foreground">
            Colores del bordado{" "}
            <span className="font-normal text-muted-foreground">
              {areas.length
                ? `· ${areas.length} ${areas.length === 1 ? "hilo" : "hilos"}`
                : "· todavía no se leen"}
            </span>
          </p>
          {areas.length > 0 && (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {areas.slice(0, 10).map((a) => (
                <li
                  key={a.id}
                  className="flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-[11px]"
                >
                  <span
                    className="size-4 rounded-full border border-border"
                    style={{
                      background: a.hiloRgb ?? `rgb(${a.color.r},${a.color.g},${a.color.b})`,
                    }}
                    aria-hidden
                  />
                  {a.hiloNombre ?? "sin hilo"}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-auto grid gap-2">
          <button
            type="button"
            onClick={guardar}
            disabled={guardando}
            data-testid="arreglo-guardar"
            className="touch press inline-flex min-h-14 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[16px] font-bold text-primary-foreground disabled:opacity-60"
          >
            <Save className="size-5" aria-hidden />
            {guardando ? "Guardando…" : "Guardar cambios y volver al estudio"}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSubirOtro}
              data-testid="arreglo-subir-otro"
              className="touch press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-[14px] font-bold text-foreground"
            >
              <ImageUp className="size-4" aria-hidden />
              Subir otro logotipo
            </button>
            <button
              type="button"
              onClick={() => (hayCambios ? setPreguntar("salir") : onSalir())}
              data-testid="arreglo-salir"
              className="touch press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-[14px] font-bold text-muted-foreground"
            >
              <X className="size-4" aria-hidden />
              Salir sin cambios
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
