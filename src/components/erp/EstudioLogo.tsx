import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Bot,
  Check,
  CircleAlert,
  CircleCheck,
  Crop,
  Eraser,
  FlipHorizontal2,
  Info,
  Loader2,
  Palette,
  RotateCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
  Wand2,
  X,
  ZoomIn,
} from "lucide-react";
import {
  AJUSTES_INICIALES,
  auditar,
  calibrar,
  componer,
  interpretar,
  SUGERENCIAS_CHAT,
  type Ajustes,
  type Auditoria,
  type Calibracion,
} from "@/lib/estudio-logo";

/* Estudio de diseño de logotipos. Vive dentro del punto 3 del bordado para
 * que el cliente no tenga que salir a otra herramienta: sube su arte, se
 * audita, se retoca y el resultado entra como el logotipo final de esa
 * posición. Lo que sale de aquí es el PNG que se va a bordar.
 */

const HILOS = [
  ["#081D3E", "Navy"],
  ["#1979C3", "Azure"],
  ["#111111", "Negro"],
  ["#FFFFFF", "Blanco"],
  ["#B3122B", "Rojo"],
  ["#C8A24A", "Oro"],
] as const;

type Mensaje = { de: "cliente" | "estudio"; texto: string };

export function EstudioLogo({
  src,
  nombre,
  cmDestino,
  onAplicar,
  onCerrar,
}: {
  src: string;
  nombre: string;
  cmDestino: number | null;
  onAplicar: (dataUrl: string) => void;
  onCerrar: () => void;
}) {
  /* Tres momentos, en este orden a propósito:
   *  entrada    · un solo botón que lo deja listo
   *  resultado  · el antes y después, con lo que se hizo
   *  manual     · la mesa de edición completa, para el caso que la pida
   */
  const [modo, setModo] = useState<"entrada" | "resultado" | "manual">("entrada");
  const [cal, setCal] = useState<Calibracion | null>(null);
  const [calibrando, setCalibrando] = useState(false);
  const [ajustes, setAjustes] = useState<Ajustes>(AJUSTES_INICIALES);
  const [previa, setPrevia] = useState<string>(src);
  const [medidas, setMedidas] = useState<{ ancho: number; alto: number } | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [auditoria, setAuditoria] = useState<Auditoria | null>(null);
  const [sobreTela, setSobreTela] = useState(true);
  const [zoom, setZoom] = useState(false);
  const [chat, setChat] = useState<Mensaje[]>([
    {
      de: "estudio",
      texto:
        "Soy el estudio de logotipos. Dime qué quieres cambiar en palabras normales y lo aplico sobre tu arte: quitar el fondo, recortar, dejarlo en un solo hilo, contraste, giro. Cuando te guste, toca GENERAR CAMBIOS.",
    },
  ]);
  const [entrada, setEntrada] = useState("");
  const finChat = useRef<HTMLDivElement | null>(null);

  const editable = src.startsWith("data:");

  /* Auditoría una sola vez, sobre el arte original. */
  useEffect(() => {
    if (!editable) return;
    auditar(src, cmDestino)
      .then(setAuditoria)
      .catch(() => setAuditoria(null));
  }, [src, cmDestino, editable]);

  /* Cada cambio de ajustes recompone el PNG de verdad. */
  useEffect(() => {
    if (!editable) return;
    let vivo = true;
    setTrabajando(true);
    setError(null);
    const id = setTimeout(() => {
      componer(src, ajustes)
        .then((r) => {
          if (!vivo) return;
          setPrevia(r.dataUrl);
          setMedidas({ ancho: r.ancho, alto: r.alto });
        })
        .catch(() => vivo && setError("No se pudo procesar la imagen."))
        .finally(() => vivo && setTrabajando(false));
    }, 90);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [src, ajustes, editable]);

  useEffect(() => {
    finChat.current?.scrollIntoView({ block: "nearest" });
  }, [chat]);

  /* Un clic. Audita el arte y aplica lo que el taller necesita: fondo fuera,
   * márgenes recortados y, si hace falta, enfoque y contraste. */
  async function ajustarDeUnClic() {
    setCalibrando(true);
    try {
      const c = await calibrar(src, cmDestino);
      setCal(c);
      setAjustes(c.ajustes);
      setModo("resultado");
    } catch {
      setError("No se pudo calibrar la imagen.");
    } finally {
      setCalibrando(false);
    }
  }

  function enviar(texto: string) {
    const t = texto.trim();
    if (!t) return;
    const r = interpretar(t, ajustes);
    setChat((c) => [...c, { de: "cliente", texto: t }, { de: "estudio", texto: r.respuesta }]);
    if ("parche" in r) setAjustes((a) => ({ ...a, ...r.parche }));
    setEntrada("");
  }

  const alto = auditoria?.hallazgos.filter((h) => h.nivel === "alto").length ?? 0;
  const avisos = auditoria?.hallazgos.filter((h) => h.nivel === "aviso").length ?? 0;

  /* El body no debe correr por debajo mientras el estudio está abierto. */
  useEffect(() => {
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previo;
    };
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="backdrop-in fixed inset-0 z-[70] flex items-stretch justify-center bg-navy/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="sheet-up flex h-full w-full flex-col overflow-hidden bg-card shadow-2xl sm:h-[min(94vh,880px)] sm:max-w-[1240px] sm:rounded-2xl">
        {/* ── Encabezado ── */}
        <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-secondary/60 px-4 py-3 sm:px-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-navy text-white">
            <Wand2 className="size-4" />
          </span>
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="font-display text-base leading-tight font-semibold text-foreground">
              Estudio de logotipos
            </h2>
            <p className="truncate text-[11px] text-muted-foreground">
              {modo === "entrada"
                ? "Un clic lo deja listo para bordar"
                : modo === "resultado"
                  ? "Listo. Revísalo y úsalo, o afínalo a mano."
                  : "Mesa de edición · retoque, auditoría y asistente"}
            </p>
          </div>
          {modo !== "entrada" && (
            <button
              type="button"
              onClick={() => onAplicar(previa)}
              disabled={!editable || trabajando}
              className="touch press sheen-once inline-flex items-center gap-2 rounded-md bg-success px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {trabajando ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Check className="size-4" strokeWidth={3} />
              )}
              Usar este logotipo
            </button>
          )}
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar el estudio"
            className="touch press grid shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
          >
            <X className="size-5" />
          </button>
        </header>

        {!editable ? (
          <div className="grid flex-1 place-items-center px-6 text-center">
            <div className="max-w-sm">
              <CircleAlert className="mx-auto size-8 text-warning" strokeWidth={1.6} />
              <p className="mt-3 text-sm font-bold text-foreground">
                Este logotipo es del catálogo de UNITAM
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                El arte del catálogo ya está digitalizado y aprobado, y vive en el servidor de
                logotipos: no se retoca desde aquí. El estudio trabaja el arte que sube el cliente,
                desde su celular o desde esta tablet.
              </p>
            </div>
          </div>
        ) : modo !== "manual" ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="mx-auto w-full max-w-2xl px-5 py-6">
              {/* El antes y el después, del mismo tamaño, para comparar. */}
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["Como lo subió el cliente", src, false],
                    ["Listo para bordar", previa, true],
                  ] as const
                ).map(([etiqueta, imagen, esFinal]) => (
                  <figure key={etiqueta}>
                    <figcaption
                      className={`mb-1.5 text-[10px] font-medium tracking-wide uppercase ${
                        esFinal && modo === "resultado" ? "text-success" : "text-muted-foreground"
                      }`}
                    >
                      {etiqueta}
                    </figcaption>
                    <div
                      className={`grid aspect-square place-items-center overflow-hidden rounded-lg border p-4 ${
                        esFinal && modo === "resultado" ? "border-success/50" : "border-border"
                      } ${trabajando && esFinal ? "skeleton" : ""}`}
                      style={{
                        backgroundImage: esFinal
                          ? "repeating-conic-gradient(var(--muted) 0% 25%, var(--card) 0% 50%)"
                          : undefined,
                        backgroundSize: esFinal ? "16px 16px" : undefined,
                        backgroundColor: esFinal ? undefined : "oklch(0.945 0.007 258)",
                      }}
                    >
                      <img
                        key={imagen}
                        src={imagen}
                        alt={etiqueta}
                        className="animate-fade max-h-full max-w-full object-contain"
                      />
                    </div>
                  </figure>
                ))}
              </div>

              {modo === "entrada" ? (
                <>
                  {/* Por qué un solo botón y no la mesa de edición de entrada */}
                  <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-border bg-secondary/60 px-4 py-3">
                    <Info className="mt-0.5 size-4 shrink-0 text-azure" />
                    <p className="text-[12px] leading-snug text-muted-foreground">
                      <strong className="font-semibold text-foreground">
                        Deja que el sistema lo ajuste.
                      </strong>{" "}
                      Un logotipo bien bordado necesita el fondo fuera, los márgenes recortados y el
                      contorno definido. Son siempre los mismos tres ajustes, y el sistema los
                      aplica en un clic con la medida de esta posición
                      {cmDestino ? ` (${cmDestino} cm)` : ""}. Afinarlo a mano frente al cliente
                      cuesta minutos y casi nunca cambia el resultado.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={ajustarDeUnClic}
                    disabled={calibrando}
                    className="touch press cta-primario mt-4 inline-flex w-full items-center justify-center gap-2.5 rounded-lg px-6 py-4 text-base font-semibold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                  >
                    {calibrando ? (
                      <>
                        <Loader2 className="size-5 animate-spin" />
                        Calibrando el logotipo…
                      </>
                    ) : (
                      <>
                        <Wand2 className="size-5" />
                        AJUSTAR LOGOTIPO
                      </>
                    )}
                  </button>
                  <p className="mt-2 text-center text-[11px] text-muted-foreground">
                    Quita el fondo, recorta los márgenes y calibra el formato para el taller.
                  </p>

                  <div className="mt-5 border-t border-border pt-4 text-center">
                    <button
                      type="button"
                      onClick={() => setModo("manual")}
                      className="press inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2.5 text-xs font-semibold text-foreground"
                    >
                      <SlidersHorizontal className="size-3.5" />
                      Prefiero ajustarlo a mano
                    </button>
                    <p className="mx-auto mt-1.5 max-w-md text-[11px] leading-snug text-muted-foreground">
                      Abre la mesa de edición completa: fondo, encuadre, hilo, contraste y el
                      asistente. Úsala cuando el logotipo traiga algo raro, no de rutina.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  {/* Lo que se hizo, dicho en voz alta */}
                  <div className="mt-5 rounded-lg border border-success/45 bg-success/8 px-4 py-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                      <CircleCheck className="size-4" />
                      Logotipo calibrado
                      {medidas && (
                        <span className="ml-1 font-mono text-[11px] font-normal text-muted-foreground">
                          {medidas.ancho}×{medidas.alto} px
                        </span>
                      )}
                    </p>
                    <ul className="mt-2 space-y-1">
                      {cal?.hecho.map((h, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-[12px] leading-snug text-muted-foreground"
                        >
                          <Check className="mt-0.5 size-3 shrink-0 text-success" strokeWidth={3} />
                          {h}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {cal && cal.pendiente.length > 0 && (
                    <div className="mt-2.5 rounded-lg border border-warning/50 bg-warning/10 px-4 py-3">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-warning-foreground">
                        <TriangleAlert className="size-4" />
                        Vale la pena saberlo
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {cal.pendiente.map((h, i) => (
                          <li key={i} className="text-[12px] leading-snug text-muted-foreground">
                            {h}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onAplicar(previa)}
                    disabled={trabajando}
                    className="touch press cta-primario mt-4 inline-flex w-full items-center justify-center gap-2.5 rounded-lg px-6 py-4 text-base font-semibold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                  >
                    <Check className="size-5" strokeWidth={3} />
                    Usar este logotipo
                    <ArrowRight className="flecha size-5" strokeWidth={2.5} />
                  </button>

                  <div className="mt-4 flex flex-wrap justify-center gap-2 border-t border-border pt-4">
                    <button
                      type="button"
                      onClick={() => setModo("manual")}
                      className="press inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2.5 text-xs font-semibold text-foreground"
                    >
                      <SlidersHorizontal className="size-3.5" />
                      Afinar a mano
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAjustes({ ...AJUSTES_INICIALES });
                        setCal(null);
                        setModo("entrada");
                      }}
                      className="press rounded-md px-4 py-2.5 text-xs font-semibold text-muted-foreground"
                    >
                      Volver al original
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-[300px_minmax(0,1fr)_360px] lg:overflow-hidden">
            {/* ══ IZQUIERDA · mesa de edición ══ */}
            <aside className="order-2 shrink-0 space-y-3 border-b border-border px-4 py-3.5 lg:order-none lg:min-h-0 lg:overflow-y-auto lg:border-r lg:border-b-0">
              <Grupo titulo="Fondo" ayuda="El fondo sólido se borda como un recuadro. Quítalo.">
                <Palanca
                  activa={ajustes.quitarFondo}
                  icono={Eraser}
                  etiqueta="Quitar el fondo"
                  onClick={() => setAjustes((a) => ({ ...a, quitarFondo: !a.quitarFondo }))}
                />
                {ajustes.quitarFondo && (
                  <Deslizador
                    etiqueta="Tolerancia"
                    valor={ajustes.toleranciaFondo}
                    min={6}
                    max={90}
                    sufijo=""
                    ayuda="Si queda borde, súbela. Si se come el logotipo, bájala."
                    onChange={(v) => setAjustes((a) => ({ ...a, toleranciaFondo: v }))}
                  />
                )}
              </Grupo>

              <Grupo
                titulo="Encuadre"
                ayuda="Recortado al contenido, el arte llena la medida bordada."
              >
                <Palanca
                  activa={ajustes.recortar}
                  icono={Crop}
                  etiqueta="Recortar márgenes"
                  onClick={() => setAjustes((a) => ({ ...a, recortar: !a.recortar }))}
                />
                <div className="mt-1.5 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAjustes((a) => ({ ...a, giro: a.giro + 90 }))}
                    className="press inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-card py-2 text-[11px] font-bold text-foreground"
                  >
                    <RotateCw className="size-3.5" />
                    Girar 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setAjustes((a) => ({ ...a, espejo: !a.espejo }))}
                    className={`press inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-[11px] font-bold ${
                      ajustes.espejo
                        ? "border-primary bg-brand-50 text-primary"
                        : "border-border bg-card text-foreground"
                    }`}
                  >
                    <FlipHorizontal2 className="size-3.5" />
                    Espejo
                  </button>
                </div>
              </Grupo>

              <Grupo
                titulo="Hilo"
                ayuda="Cada color es un cambio de hilo. Un solo hilo sale más limpio y más barato."
              >
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAjustes((a) => ({ ...a, monocromo: null }))}
                    className={`press rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                      ajustes.monocromo === null
                        ? "border-primary bg-brand-50 text-primary"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    <Palette className="mr-1 inline size-3" />
                    Original
                  </button>
                  {HILOS.map(([hex, n]) => (
                    <button
                      key={hex}
                      type="button"
                      title={`Un solo hilo · ${n}`}
                      onClick={() => setAjustes((a) => ({ ...a, monocromo: hex }))}
                      className={`press grid size-11 place-items-center rounded-lg border-2 ${
                        ajustes.monocromo === hex ? "border-primary" : "border-border"
                      }`}
                    >
                      <span
                        className="size-4 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    </button>
                  ))}
                </div>
              </Grupo>

              <Grupo
                titulo="Ajuste fino"
                ayuda="En bordado, más contraste define mejor el contorno."
              >
                <Deslizador
                  etiqueta="Contraste"
                  valor={ajustes.contraste}
                  min={-60}
                  max={80}
                  onChange={(v) => setAjustes((a) => ({ ...a, contraste: v }))}
                />
                <Deslizador
                  etiqueta="Brillo"
                  valor={ajustes.brillo}
                  min={-80}
                  max={80}
                  onChange={(v) => setAjustes((a) => ({ ...a, brillo: v }))}
                />
                <Deslizador
                  etiqueta="Saturación"
                  valor={ajustes.saturacion}
                  min={-100}
                  max={100}
                  onChange={(v) => setAjustes((a) => ({ ...a, saturacion: v }))}
                />
                <Palanca
                  activa={ajustes.nitidez}
                  icono={Sparkles}
                  etiqueta="Enfocar bordes"
                  onClick={() => setAjustes((a) => ({ ...a, nitidez: !a.nitidez }))}
                />
              </Grupo>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={ajustarDeUnClic}
                  className="press inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-azure bg-azure-soft py-2.5 text-[11px] font-semibold text-foreground"
                >
                  <Wand2 className="size-3.5" />
                  Dejarlo en manos del sistema
                </button>
                <button
                  type="button"
                  onClick={() => setAjustes({ ...AJUSTES_INICIALES })}
                  className="press w-full rounded-md border border-border bg-card py-2 text-[11px] font-semibold text-muted-foreground"
                >
                  Volver al arte original
                </button>
              </div>
            </aside>

            {/* ══ CENTRO · previa y auditoría ══ */}
            <section className="order-1 flex shrink-0 flex-col border-b border-border px-4 py-3.5 lg:order-none lg:min-h-0 lg:overflow-y-auto lg:border-b-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Cómo va quedando
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSobreTela((v) => !v)}
                    className="press rounded-lg border border-border bg-card px-2.5 py-1.5 text-[10px] font-bold text-foreground"
                  >
                    {sobreTela ? "Ver en cuadros" : "Ver sobre tela"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(true)}
                    aria-label="Ver de cerca"
                    className="press grid size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
                  >
                    <ZoomIn className="size-4" />
                  </button>
                </div>
              </div>

              <div
                className={`relative mt-2 grid max-h-[42vh] min-h-52 place-items-center overflow-hidden rounded-2xl border border-border p-4 sm:aspect-square sm:max-h-none sm:p-6 ${
                  trabajando ? "skeleton" : ""
                }`}
                style={
                  sobreTela
                    ? { backgroundColor: "oklch(0.93 0.008 90)" }
                    : {
                        backgroundImage:
                          "repeating-conic-gradient(var(--muted) 0% 25%, var(--card) 0% 50%)",
                        backgroundSize: "18px 18px",
                      }
                }
              >
                <img
                  key={previa}
                  src={previa}
                  alt="Arte retocado"
                  className="animate-fade max-h-full max-w-full object-contain"
                />
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                {medidas && (
                  <span className="font-mono">
                    {medidas.ancho} × {medidas.alto} px
                  </span>
                )}
                {cmDestino && <span>Se bordará a {cmDestino} cm</span>}
                {error && <span className="font-bold text-destructive">{error}</span>}
              </div>

              {/* Auditoría */}
              <div className="mt-4">
                <p className="mb-2 flex items-center gap-2 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Auditoría del arte
                  {alto > 0 && (
                    <span className="rounded-full bg-destructive/15 px-1.5 py-0.5 text-destructive">
                      {alto} por resolver
                    </span>
                  )}
                  {alto === 0 && avisos > 0 && (
                    <span className="rounded-full bg-warning/25 px-1.5 py-0.5 text-warning-foreground">
                      {avisos} por revisar
                    </span>
                  )}
                  {alto === 0 && avisos === 0 && auditoria && (
                    <span className="rounded-full bg-success/15 px-1.5 py-0.5 text-success">
                      listo para bordar
                    </span>
                  )}
                </p>
                {!auditoria ? (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" />
                    Revisando el arte…
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {auditoria.hallazgos.map((h, i) => {
                      const Icono =
                        h.nivel === "ok"
                          ? CircleCheck
                          : h.nivel === "aviso"
                            ? TriangleAlert
                            : CircleAlert;
                      const tono =
                        h.nivel === "ok"
                          ? "border-success/35 bg-success/8 text-success"
                          : h.nivel === "aviso"
                            ? "border-warning/45 bg-warning/10 text-warning-foreground"
                            : "border-destructive/40 bg-destructive/8 text-destructive";
                      return (
                        <li
                          key={i}
                          className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 ${tono}`}
                        >
                          <Icono className="mt-0.5 size-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold">{h.titulo}</p>
                            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                              {h.detalle}
                            </p>
                          </div>
                          {h.arregla === "quitarFondo" && !ajustes.quitarFondo && (
                            <button
                              type="button"
                              onClick={() => setAjustes((a) => ({ ...a, quitarFondo: true }))}
                              className="press shrink-0 rounded-lg bg-navy px-2 py-1 text-[10px] font-bold text-white"
                            >
                              Arreglar
                            </button>
                          )}
                          {h.arregla === "recortar" && !ajustes.recortar && (
                            <button
                              type="button"
                              onClick={() => setAjustes((a) => ({ ...a, recortar: true }))}
                              className="press shrink-0 rounded-lg bg-navy px-2 py-1 text-[10px] font-bold text-white"
                            >
                              Arreglar
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>

            {/* ══ DERECHA · asistente ══ */}
            <aside className="order-3 flex shrink-0 flex-col bg-secondary/40 lg:order-none lg:min-h-0 lg:border-l">
              <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2.5">
                <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
                  <Bot className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground">Asistente de logotipos</p>
                  <p className="text-[10px] text-muted-foreground">Pídeselo en palabras normales</p>
                </div>
              </div>

              <div className="max-h-64 min-h-40 space-y-2.5 overflow-y-auto px-4 py-3 lg:max-h-none lg:min-h-0 lg:flex-1">
                {chat.map((m, i) => (
                  <div
                    key={i}
                    className={`animate-rise max-w-[92%] rounded-2xl px-3 py-2 text-[12px] leading-snug ${
                      m.de === "cliente"
                        ? "ml-auto bg-primary text-primary-foreground"
                        : "border border-border bg-card text-foreground"
                    }`}
                  >
                    {m.texto}
                  </div>
                ))}
                <div ref={finChat} />
              </div>

              <div className="shrink-0 border-t border-border px-3 py-2.5">
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {SUGERENCIAS_CHAT.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => enviar(sug)}
                      className="press rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-semibold text-muted-foreground"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    enviar(entrada);
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    value={entrada}
                    onChange={(ev) => setEntrada(ev.target.value)}
                    placeholder="Quítale el fondo blanco…"
                    className="min-w-0 flex-1 rounded-xl border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
                  />
                  <button
                    type="submit"
                    aria-label="Enviar"
                    className="press grid w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"
                  >
                    <Send className="size-4" />
                  </button>
                </form>
                <p className="mt-2 text-[10px] leading-snug text-warning-foreground">
                  El asistente retoca el arte que subiste — no dibuja logotipos nuevos. Para arte
                  desde cero hace falta un diseñador.
                </p>
              </div>
            </aside>
          </div>
        )}

        {zoom && (
          <button
            type="button"
            onClick={() => setZoom(false)}
            aria-label="Cerrar"
            className="backdrop-in fixed inset-0 z-[80] grid place-items-center bg-navy/90 p-6"
          >
            <img
              src={previa}
              alt=""
              className="pop-in max-h-full max-w-full rounded-xl bg-white object-contain p-4"
            />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ── Piezas de la mesa de edición ─────────────────────────────────────────── */

function Grupo({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card px-3 py-2.5">
      <p className="text-[11px] font-bold text-foreground">{titulo}</p>
      <p className="mt-0.5 mb-2 text-[10px] leading-snug text-muted-foreground">{ayuda}</p>
      {children}
    </section>
  );
}

function Palanca({
  activa,
  icono: Icono,
  etiqueta,
  onClick,
}: {
  activa: boolean;
  icono: React.ComponentType<{ className?: string }>;
  etiqueta: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`press flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-bold ${
        activa
          ? "border-primary bg-brand-50 text-primary"
          : "border-border bg-card text-muted-foreground"
      }`}
    >
      <Icono className="size-3.5 shrink-0" />
      <span className="flex-1 text-left">{etiqueta}</span>
      {activa && <Check className="size-3.5 shrink-0" />}
    </button>
  );
}

function Deslizador({
  etiqueta,
  valor,
  min,
  max,
  sufijo = "",
  ayuda,
  onChange,
}: {
  etiqueta: string;
  valor: number;
  min: number;
  max: number;
  sufijo?: string;
  ayuda?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="mt-2 block">
      <span className="flex items-baseline justify-between text-[10px] font-bold text-muted-foreground">
        <span className="uppercase">{etiqueta}</span>
        <span className="tabular-nums">
          {valor > 0 && min < 0 ? "+" : ""}
          {valor}
          {sufijo}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={valor}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-[var(--primary)]"
      />
      {ayuda && (
        <span className="block text-[10px] leading-snug text-muted-foreground">{ayuda}</span>
      )}
    </label>
  );
}
