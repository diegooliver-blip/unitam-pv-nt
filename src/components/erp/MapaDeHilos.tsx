import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, RotateCcw, Search, TriangleAlert } from "lucide-react";
import { paletaColorThief } from "@/lib/colorthief";
import { distanciaRgb, type Hilo, type Rgb } from "@/lib/logo-compilador";
import {
  agruparTonos,
  areasHuerfanas,
  asignarHilo,
  buscarHilo,
  conPaso,
  confirmarMapa,
  deshacer,
  faltaParaConfirmar,
  hayQueDeshacer,
  historialNuevo,
  mapaActual,
  mapaDesdeSugerencias,
  sugerirHilos,
  sePuedeConfirmar,
  UMBRAL_AGRUPACION_DE_TONOS,
  type AreaDelLogo,
  type HistorialDeMapa,
  type MapaDeHilos as Mapa,
} from "@/lib/hilos-mapa";
import {
  CATALOGO_PARA_BUSCAR,
  CATALOGO_SUGERENCIA,
  AVISO_BUSQUEDA,
  AVISO_SUGERENCIA,
  CUANTOS_DISPONIBLES,
  SE_PUEDE_EMPAREJAR,
} from "@/lib/catalogo-hilos";

/* El mapa de hilos: lo que el sistema propone y lo que la trabajadora corrige.
 *
 * Hoy el ERP propone UN color, le atina mal, y hay que pelear con la sugerencia
 * antes de poder decir lo que ya se sabía. Aquí conviven las dos cosas: el
 * sistema lee los colores del arte y propone un hilo por cada uno —con su clave
 * y qué tan seguro está—, y la herramienta manual invierte la carga: ella busca
 * el hilo y toca las áreas que lo llevan.
 *
 * QUÉ ES UN ÁREA. El logotipo se guarda como PNG plano, sin capas ni trazos, así
 * que un área es una región de color de la cuantización. Se toca sobre el
 * dibujo y se selecciona el tono que hay debajo. No se construyó un segundo modo
 * para un formato que la plataforma no maneja.
 *
 * CONFIRMAR EL MAPA NO CONFIRMA EL BORDADO. Los seis taps del flujo con bordado
 * siguen intactos y este no es ninguno de ellos.
 */

type Props = {
  /** El logotipo ya ajustado, como data URL. */
  src: string | null;
  onMapa?: (mapa: Mapa) => void;
  /** `true` cuando el panel tiene la pantalla entera para él.
   *
   * No se deduce del viewport a propósito. Dentro del paso 3 este panel abre a
   * pantalla completa, pero en `/logotipo` vive en una columna de 768 px con el
   * mismo viewport: un `lg:` habría metido tres columnas en el ancho de dos y
   * las habría encimado. Quien monta el panel es el único que sabe cuánto
   * espacio le está dando. */
  amplio?: boolean;
  /** El mapa que ya se leyó al recibir el arte.
   *
   * Existe para no repetir trabajo ni pedirlo dos veces: cuando el cliente sube
   * el logotipo el sistema YA leyó sus colores, así que el estudio abre con el
   * mapa puesto. Tocar "leer los colores" aquí vuelve a ser lo que debe ser —un
   * rehacer, no un empezar—. */
  inicial?: Mapa | null;
};

export function MapaDeHilos({ src, onMapa, amplio = false, inicial = null }: Props) {
  const [historial, setHistorial] = useState<HistorialDeMapa | null>(null);
  const [termino, setTermino] = useState("");
  const [hiloElegido, setHiloElegido] = useState<Hilo | null>(null);
  const [areaElegida, setAreaElegida] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const imagen = useRef<HTMLImageElement>(null);

  const mapa = historial ? mapaActual(historial) : null;

  useEffect(() => {
    if (onMapa && mapa) onMapa(mapa);
  }, [mapa, onMapa]);

  /* ── Leer los colores del arte ─────────────────────────────────────────── */
  const leerColores = useCallback(async () => {
    if (!src) return;
    setLeyendo(true);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const datos = ctx.getImageData(0, 0, c.width, c.height);
      const paleta = paletaColorThief(datos.data, c.width, c.height);
      const tonos = agruparTonos(paleta);
      const sugerencias = sugerirHilos(tonos, CATALOGO_SUGERENCIA);
      setHistorial(historialNuevo(mapaDesdeSugerencias(sugerencias, !SE_PUEDE_EMPAREJAR)));
      setAreaElegida(null);
    } finally {
      setLeyendo(false);
    }
  }, [src]);

  useEffect(() => {
    setHistorial(inicial ? historialNuevo(inicial) : null);
    setAreaElegida(null);
  }, [src, inicial]);

  /* La búsqueda SÍ corre sobre el catálogo real: la carta IRIS trae clave y
   * nombre de los 301 hilos. Lo único que le falta es el color. */
  const resultados = useMemo(
    () => buscarHilo(CATALOGO_PARA_BUSCAR, termino).slice(0, 8),
    [termino],
  );

  /* ── Tocar el dibujo para elegir un área ───────────────────────────────── */
  function tocarElLogo(e: React.MouseEvent<HTMLButtonElement>) {
    if (!mapa || !imagen.current) return;
    const el = imagen.current;
    const r = el.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * el.naturalWidth);
    const y = Math.floor(((e.clientY - r.top) / r.height) * el.naturalHeight);
    const c = document.createElement("canvas");
    c.width = el.naturalWidth;
    c.height = el.naturalHeight;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(el, 0, 0);
    const p = ctx.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data;
    const color: Rgb = { r: p[0]!, g: p[1]!, b: p[2]! };
    const area = masCercana(mapa.areas, color);
    if (!area) return;
    elegirArea(area.id);
  }

  function elegirArea(id: string) {
    setAreaElegida(id);
    if (hiloElegido && historial) {
      setHistorial(conPaso(historial, asignarHilo(mapaActual(historial), id, hiloElegido)));
    }
  }

  function usarHilo(h: Hilo) {
    setHiloElegido(h);
    if (areaElegida && historial) {
      setHistorial(conPaso(historial, asignarHilo(mapaActual(historial), areaElegida, h)));
    }
  }

  const huerfanas = mapa ? areasHuerfanas(mapa) : [];
  const faltas = mapa ? faltaParaConfirmar(mapa) : [];

  return (
    <section
      className="mt-6 rounded-2xl border border-border bg-card p-4"
      data-testid="mapa-de-hilos"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-foreground">
            Un hilo por cada área
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            El sistema propone; tú corriges. Toca un área del dibujo para cambiarle el hilo.
          </p>
        </div>
        <button
          type="button"
          onClick={leerColores}
          disabled={!src || leyendo}
          className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold disabled:opacity-40"
          data-testid="leer-colores"
        >
          {leyendo ? "Leyendo…" : "Leer los colores del logotipo"}
        </button>
      </header>

      <p
        className="mt-3 rounded-xl border border-border bg-background p-3 text-xs text-muted-foreground"
        data-testid="aviso-catalogo-real"
      >
        {AVISO_BUSQUEDA}
      </p>

      {AVISO_SUGERENCIA !== "" && (
        <p
          className="mt-2 flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
          data-testid="aviso-catalogo-demo"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{AVISO_SUGERENCIA}</span>
        </p>
      )}

      {mapa && (
        <div
          className={`mt-4 grid gap-4 ${
            amplio
              ? "sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,340px)]"
              : "sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)]"
          }`}
        >
          {/* ── El dibujo, tocable ────────────────────────────────────── */}
          <div className="min-w-0">
            {src && (
              <button
                type="button"
                onClick={tocarElLogo}
                aria-label="Logotipo. Toca el área que lleva el hilo elegido."
                className="block w-full cursor-crosshair rounded-xl border border-border bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)_50%/16px_16px]"
                data-testid="logo-tocable"
              >
                <img ref={imagen} src={src} alt="" className="w-full" />
              </button>
            )}
            <p className="mt-2 text-[11px] text-muted-foreground">
              Toca sobre el logotipo el área que lleva el hilo elegido. Se agrupan los tonos que
              difieren menos de {UMBRAL_AGRUPACION_DE_TONOS} para no producir un hilo por cada pixel
              del borde.
            </p>
          </div>

          {/* ── Las áreas ─────────────────────────────────────────────── */}
          <div className="min-w-0">
            <ul className="grid gap-2" data-testid="areas">
              {mapa.areas.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => elegirArea(a.id)}
                    data-testid={`area-${a.id}`}
                    data-origen={a.origen}
                    data-huerfana={a.hiloClave == null ? "si" : "no"}
                    className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left ${
                      areaElegida === a.id ? "border-primary ring-1 ring-primary" : "border-border"
                    } ${a.hiloClave == null ? "bg-destructive/10" : "bg-background"}`}
                  >
                    <span
                      className="size-7 shrink-0 rounded-md border border-border"
                      style={{ background: `rgb(${a.color.r},${a.color.g},${a.color.b})` }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {a.hiloNombre ?? "Sin hilo asignado"}
                        {a.hiloClave && (
                          <span className="ml-1 font-mono text-xs text-muted-foreground">
                            {a.hiloClave}
                          </span>
                        )}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {a.origen === "manual" ? (
                          <b className="text-foreground">Elegido a mano</b>
                        ) : (
                          <>Propuesto por el sistema · confianza {a.confianza ?? "—"}</>
                        )}
                      </span>
                    </span>
                    {a.hiloRgb && (
                      <span
                        className="size-7 shrink-0 rounded-md border border-border"
                        style={{ background: a.hiloRgb }}
                        aria-hidden
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* ── Buscador ──────────────────────────────────────────────────
           * Con dos columnas el buscador cruza las dos y queda abajo, a lo
           * ancho: es una lista larga y leerla en una columna de 240 px la
           * vuelve inservible. Con tres columnas se para al lado, que es lo
           * que permite buscar el hilo y tocar el área sin perder de vista
           * ninguna de las dos. */}
          <div className={`min-w-0 sm:col-span-2 ${amplio ? "lg:col-span-1" : ""}`}>
            <div className={amplio ? "lg:mt-0" : ""}>
              <label className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
                <Search className="size-4 text-muted-foreground" aria-hidden />
                <input
                  value={termino}
                  onChange={(e) => setTermino(e.target.value)}
                  placeholder="Busca el hilo por clave o por nombre: 1018, rojo…"
                  aria-label="Buscar hilo"
                  data-testid="buscar-hilo"
                  className="w-full bg-transparent text-sm outline-none"
                />
              </label>
              {termino.trim() !== "" && (
                <ul className="mt-2 grid gap-1" data-testid="resultados-hilo">
                  {resultados.map((h) => (
                    <li key={h.clave}>
                      <button
                        type="button"
                        onClick={() => usarHilo(h)}
                        data-testid={`hilo-${h.clave}`}
                        className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm ${
                          hiloElegido?.clave === h.clave
                            ? "border-primary ring-1 ring-primary"
                            : "border-border"
                        }`}
                      >
                        {h.rgb ? (
                          <span
                            className="size-5 shrink-0 rounded border border-border"
                            style={{ background: h.rgb }}
                            aria-hidden
                          />
                        ) : (
                          /* Sin RGB no se dibuja un cuadrito de color inventado:
                           * se enseña el Pantone impreso, que es el dato real. */
                          <span className="w-12 shrink-0 text-[9px] leading-tight text-muted-foreground">
                            {h.pantone ?? "sin Pantone"}
                          </span>
                        )}
                        <span className="truncate">{h.nombre}</span>
                        {!h.disponible && (
                          <span className="shrink-0 text-[9px] font-bold text-destructive">
                            NO HAY
                          </span>
                        )}
                        <span className="ml-auto font-mono text-xs text-muted-foreground">
                          {h.clave}
                        </span>
                      </button>
                    </li>
                  ))}
                  {resultados.length === 0 && (
                    <li className="px-2 py-1.5 text-xs text-muted-foreground">
                      Ningún hilo con eso entre los {CUANTOS_DISPONIBLES} disponibles.
                    </li>
                  )}
                </ul>
              )}
              {hiloElegido && (
                <p className="mt-2 text-xs text-muted-foreground" data-testid="hilo-elegido">
                  Hilo elegido: <b className="text-foreground">{hiloElegido.nombre}</b>. Toca las
                  áreas del logotipo que lo llevan.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {mapa && (
        <footer className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <button
            type="button"
            onClick={() => historial && setHistorial(deshacer(historial))}
            disabled={!historial || !hayQueDeshacer(historial)}
            className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40"
            data-testid="deshacer"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Deshacer
          </button>
          <button
            type="button"
            onClick={() =>
              historial && setHistorial(conPaso(historial, confirmarMapa(mapaActual(historial))))
            }
            disabled={!sePuedeConfirmar(mapa) || mapa.confirmado}
            className="rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40"
            data-testid="confirmar-mapa"
          >
            {mapa.confirmado ? "Mapa de hilos confirmado" : "Confirmar el mapa de hilos"}
          </button>
          {mapa.confirmado && (
            <span
              className="flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
              data-testid="mapa-confirmado"
            >
              <Check className="size-3.5" aria-hidden />
              Confirmado
            </span>
          )}
          {huerfanas.length > 0 && (
            <span className="text-xs text-destructive" data-testid="huerfanas">
              Falta el hilo de {huerfanas.length} área(s): {huerfanas.map((a) => a.id).join(", ")}
            </span>
          )}
          {faltas.map((f) => (
            <span key={f.id} className="text-xs text-destructive" data-testid={`falta-${f.id}`}>
              {f.que}
            </span>
          ))}
        </footer>
      )}
    </section>
  );
}

function masCercana(areas: readonly AreaDelLogo[], color: Rgb): AreaDelLogo | null {
  let mejor: AreaDelLogo | null = null;
  let mejorD = Infinity;
  for (const a of areas) {
    const d = distanciaRgb(a.color, color);
    if (d < mejorD) {
      mejorD = d;
      mejor = a;
    }
  }
  return mejor;
}
