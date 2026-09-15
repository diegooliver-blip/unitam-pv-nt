import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Palette, Pencil, Ruler, Search, TriangleAlert, X } from "lucide-react";
import { leerColoresDelArte } from "@/lib/leer-colores";
import {
  areasHuerfanas,
  asignarHilo,
  buscarHilo,
  confirmarMapa,
  type MapaDeHilos as Mapa,
} from "@/lib/hilos-mapa";
import { CATALOGO_PARA_BUSCAR } from "@/lib/catalogo-hilos";
import { AVISO_SUGERENCIA } from "@/lib/catalogo-hilos";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";

/* Lo primero que se ve cuando entra el arte del cliente.
 *
 * QUÉ CAMBIA. Antes el arte entraba en silencio y la colaboradora tenía que ir
 * a buscar el panel de hilos y tocar "leer los colores" para que el sistema
 * hiciera lo que ya sabía hacer. Aquí el sistema **llega con el trabajo hecho**:
 * abre diciendo que recibió el logotipo, lo enseña, y enseña los colores que
 * encontró. Lo único que queda es lo que de verdad es de la persona —confirmar
 * que esos son, o entrar a corregirlos—.
 *
 * Es una pantalla de confirmación, no de captura. Por eso tiene un solo camino
 * principal y los otros dos están abajo, en tamaño de escape.
 */

type Props = {
  /** El arte como llegó, en data URL. */
  src: string;
  /** Se avisa en cuanto el sistema termina de leer, ANTES de que nadie
   *  confirme. Lo que ya se leyó no se tira porque la pantalla se cierre: el
   *  trabajo está hecho y el estudio abre con él puesto. */
  onLeido?: (mapa: Mapa) => void;
  onConfirmar: (mapa: Mapa) => void;
  onAjustarHilos: (mapa: Mapa) => void;
  onAjustarMedidas: () => void;
  onCerrar: () => void;
};

export function RecibimosTuLogo({
  src,
  onLeido,
  onConfirmar,
  onAjustarHilos,
  onAjustarMedidas,
  onCerrar,
}: Props) {
  const [mapa, setMapa] = useState<Mapa | null>(null);
  const [fallo, setFallo] = useState(false);
  /* Qué hilo se está cambiando, y con qué se está buscando. Cambiar un hilo
   * aquí mismo evita el viaje al estudio, que era el camino largo para la
   * corrección más común: "ese rojo no, el otro". */
  const [cambiando, setCambiando] = useState<string | null>(null);
  const [termino, setTermino] = useState("");

  /* Corre solo. Es la diferencia entre un sistema que ayuda y uno que espera
   * que le pidan ayuda. */
  useEffect(() => {
    let vivo = true;
    setMapa(null);
    setFallo(false);
    void leerColoresDelArte(src).then((m) => {
      if (!vivo) return;
      if (m) {
        setMapa(m);
        onLeido?.(m);
      } else setFallo(true);
    });
    return () => {
      vivo = false;
    };
  }, [src]);

  const resultados = useMemo(
    () => (termino.trim() === "" ? [] : buscarHilo(CATALOGO_PARA_BUSCAR, termino).slice(0, 6)),
    [termino],
  );

  const areas = mapa?.areas ?? [];
  const huerfanas = mapa ? areasHuerfanas(mapa).length : 0;
  const cuantos = areas.length;

  return (
    <SobreLaPantalla>
      <div
        className="fixed inset-0 z-50 flex flex-col bg-background"
        data-testid="recibimos-tu-logo"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="font-display text-lg font-semibold text-foreground">
            ¡Recibimos tu logo!
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            className="press rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-muted-foreground"
          >
            Cerrar
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <div className="mx-auto grid max-w-5xl gap-5 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
            {/* ── Así llegó ─────────────────────────────────────────── */}
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Así lo subió el cliente
              </p>
              <img
                src={src}
                alt="Logotipo que subió el cliente"
                data-testid="previa-recibida"
                className="mt-1.5 w-full rounded-xl border border-border bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)_50%/16px_16px]"
              />
            </div>

            {/* ── Lo que el sistema encontró ────────────────────────── */}
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Los hilos que trae
              </p>

              {!mapa && !fallo && (
                <p
                  className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"
                  data-testid="leyendo-colores"
                >
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Leyendo los colores del logotipo…
                </p>
              )}

              {fallo && (
                <p className="mt-2 flex gap-2 rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-xs text-destructive">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    No se pudieron leer los colores de este archivo. Ábrelo en el ajuste de hilos
                    para elegirlos a mano.
                  </span>
                </p>
              )}

              {mapa && (
                <>
                  <p className="mt-1 text-sm text-foreground" data-testid="cuantos-hilos">
                    El sistema encontró{" "}
                    <b>
                      {cuantos} {cuantos === 1 ? "color" : "colores"}
                    </b>{" "}
                    en el logotipo.
                  </p>
                  <ul className="mt-2 grid gap-1.5" data-testid="hilos-detectados">
                    {areas.map((a) => (
                      <li
                        key={a.id}
                        data-testid={`detectado-${a.id}`}
                        data-origen={a.origen}
                        className="rounded-xl border border-border bg-background"
                      >
                        {/* El renglón entero cambia el hilo. Un botón aparte
                         * habría sido un blanco más chico y un toque igual de
                         * necesario. */}
                        <button
                          type="button"
                          onClick={() => {
                            setCambiando(cambiando === a.id ? null : a.id);
                            setTermino("");
                          }}
                          data-testid={`cambiar-${a.id}`}
                          aria-expanded={cambiando === a.id}
                          className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left"
                        >
                          <span
                            className="size-7 shrink-0 rounded-md border border-border"
                            style={{ background: `rgb(${a.color.r},${a.color.g},${a.color.b})` }}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 text-sm">
                            <span className="block truncate font-semibold text-foreground">
                              {a.hiloNombre ?? "Falta elegir el hilo"}
                              {a.hiloClave && (
                                <span className="ml-1 font-mono text-xs text-muted-foreground">
                                  {a.hiloClave}
                                </span>
                              )}
                            </span>
                            <span className="block text-[11px] text-muted-foreground">
                              {a.origen === "manual"
                                ? "elegido a mano"
                                : a.confianza
                                  ? `confianza ${a.confianza}`
                                  : "sin hilo"}
                            </span>
                          </span>
                          {a.hiloRgb && (
                            <span
                              className="size-7 shrink-0 rounded-md border border-border"
                              style={{ background: a.hiloRgb }}
                              aria-hidden
                            />
                          )}
                          {cambiando === a.id ? (
                            <X className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          ) : (
                            <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          )}
                        </button>

                        {cambiando === a.id && (
                          <div className="border-t border-border p-2">
                            <label className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5">
                              <Search className="size-3.5 text-muted-foreground" aria-hidden />
                              <input
                                autoFocus
                                value={termino}
                                onChange={(e) => setTermino(e.target.value)}
                                placeholder="Otro hilo: 1018, rojo…"
                                aria-label={`Cambiar el hilo de ${a.id}`}
                                data-testid={`buscar-${a.id}`}
                                className="w-full bg-transparent text-sm outline-none"
                              />
                            </label>
                            <ul className="mt-1 grid gap-0.5">
                              {resultados.map((h) => (
                                <li key={h.clave}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!mapa) return;
                                      const nuevo = asignarHilo(mapa, a.id, h);
                                      setMapa(nuevo);
                                      onLeido?.(nuevo);
                                      setCambiando(null);
                                      setTermino("");
                                    }}
                                    data-testid={`elegir-${h.clave}`}
                                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-secondary"
                                  >
                                    {h.rgb ? (
                                      <span
                                        className="size-5 shrink-0 rounded border border-border"
                                        style={{ background: h.rgb }}
                                        aria-hidden
                                      />
                                    ) : (
                                      <span className="w-10 shrink-0 text-[9px] leading-tight text-muted-foreground">
                                        {h.pantone ?? "sin Pantone"}
                                      </span>
                                    )}
                                    <span className="truncate">{h.nombre}</span>
                                    <span className="ml-auto font-mono text-xs text-muted-foreground">
                                      {h.clave}
                                    </span>
                                  </button>
                                </li>
                              ))}
                              {termino.trim() !== "" && resultados.length === 0 && (
                                <li className="px-2 py-1 text-xs text-muted-foreground">
                                  Ningún hilo con eso.
                                </li>
                              )}
                            </ul>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>

                  {huerfanas > 0 && (
                    <p className="mt-2 text-xs text-destructive" data-testid="faltan-hilos">
                      {huerfanas} {huerfanas === 1 ? "color" : "colores"} sin hilo asignado. Entra a
                      ajustar los hilos antes de continuar.
                    </p>
                  )}

                  {AVISO_SUGERENCIA !== "" && (
                    <p
                      className="mt-2 flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200"
                      data-testid="aviso-demo-recepcion"
                    >
                      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span>{AVISO_SUGERENCIA}</span>
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Lo que se puede hacer ──────────────────────────────────── */}
        <footer className="shrink-0 border-t border-border px-4 py-3">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!mapa || huerfanas > 0}
              onClick={() => mapa && onConfirmar(confirmarMapa(mapa))}
              data-testid="confirmar-hilos-recepcion"
              className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-primary-foreground disabled:opacity-40"
            >
              <Check className="size-4" />
              SÍ, SON ESOS HILOS
            </button>
            <button
              type="button"
              onClick={() => mapa && onAjustarHilos(mapa)}
              data-testid="ir-a-ajustar-hilos"
              className="touch press inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-xs font-bold text-foreground"
            >
              <Palette className="size-4" />
              AJUSTAR HILOS
            </button>
            <button
              type="button"
              onClick={onAjustarMedidas}
              data-testid="ir-a-ajustar-medidas"
              className="touch press inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-xs font-bold text-foreground"
            >
              <Ruler className="size-4" />
              AJUSTAR MEDIDAS
            </button>
          </div>
        </footer>
      </div>
    </SobreLaPantalla>
  );
}
