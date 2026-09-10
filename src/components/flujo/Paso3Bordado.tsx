import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, BadgeCheck, Check, CopyPlus, History, Image as IconoImagen,
  ImageOff, Loader2, Maximize2, PenLine, QrCode, Search, Smartphone, Sparkles, Trash2,
  Type, Upload, Wand2, X, Zap,
} from "lucide-react";
import QRCode from "qrcode";
import { TIPOS_LOGO, servicioLogo } from "@/lib/catalogo-oficial";
import { formatoMXN, listaValida, type Lista } from "@/lib/precios";
import { fotoDe } from "@/lib/fotos";
import {
  anchoPreviaPct, CARGO_DIGITALIZACION, CARGO_EXPRESS, cmDeTamano, FUENTES_TEXTO,
  guardarReciente, leerRecientes, MAX_CARACTERES_TEXTO, OPCIONES_TAMANO,
  POSICION_DEFAULT, POSICIONES_PREVIA, precioBordado,
} from "@/lib/bordado";
import {
  bordadosDe, bordadosDeRenglon, cargosDe, ELECCION_INICIAL, usePedido,
  type Eleccion, type Partida,
} from "@/lib/pedido-erp";
import { consultarLogo, nuevaSesion } from "@/lib/relay-logo";
import { urlArteLogo } from "@/lib/logos-norte-url";
import {
  PASOS_GENERANDO, useContador, useLlaveDeCambio, useTextoRotando,
} from "@/lib/motion";
import { EstudioLogo } from "@/components/erp/EstudioLogo";
import { FirmaCliente } from "@/components/FirmaCliente";
import type { FilaLogo } from "@/lib/logos-norte";

/* Estructura: todas las opciones a la izquierda, la prenda grande a la
 * derecha. El bordado se elige TALLA POR TALLA: las 5 M pueden llevar IMSS,
 * PEMEX y TELCEL, y las 8 XL del mismo modelo Alpura, CFE y Telmex. */

export function Paso3Bordado({
  onContinuar,
  onAtras,
}: {
  onContinuar: () => void;
  onAtras: () => void;
}) {
  const { partidas, opciones, toggle, firma, setFirma, marcarGenerado } = usePedido();
  const [activa, setActiva] = useState(partidas[0]?.id ?? "");
  const [vista, setVista] = useState<"editor" | "modelado" | "resumen">("editor");
  const [generando, setGenerando] = useState(false);
  const textoGenerando = useTextoRotando(generando, PASOS_GENERANDO);
  const partida = partidas.find((p) => p.id === activa) ?? partidas[0];

  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const listos = conBordado.length > 0 && bordadosDe(partida ?? partidas[0]!).length > 0;

  if (!partida) return null;

  /* Repaso completo antes de firmar. Es una pantalla propia a proposito: el
   * cliente aprueba mirando el desglose entero, no un renglon suelto. */
  if (vista === "modelado") {
    return (
      <Modelado
        onVolver={() => setVista("editor")}
        onContinuar={() => {
          setVista("resumen");
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (vista === "resumen") {
    return (
      <Resumen
        firma={firma}
        onFirma={setFirma}
        onVolver={() => setVista("modelado")}
        onConfirmar={onContinuar}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">
            Paso 3 de 4
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
            Personaliza el bordado
          </h2>
          <p className="mt-1.5 max-w-lg text-sm text-muted-foreground">
            Sigue los cuatro puntos de la izquierda. La prenda de la derecha te muestra cómo va
            quedando.
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5">
          <input
            type="checkbox"
            checked={opciones.incluirLogo}
            onChange={() => toggle("incluirLogo")}
            className="size-4 accent-[var(--primary)]"
          />
          <span className="text-xs font-bold text-foreground">Este pedido lleva bordado</span>
        </label>
      </header>

      {!opciones.incluirLogo ? (
        <>
          <p className="surface mt-6 rounded-2xl px-5 py-10 text-center text-sm text-muted-foreground">
            Sin bordado. El pedido pasa directo a revisión.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onAtras}
              className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
            >
              <ArrowLeft className="size-4" />
              Atrás
            </button>
            <button
              type="button"
              onClick={onContinuar}
              className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]"
            >
              Revisar y cerrar
              <ArrowRight className="flecha size-5" strokeWidth={2.5} />
            </button>
          </div>
        </>
      ) : (
        <>
          {partidas.length > 1 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {partidas.map((p) => {
                const n = bordadosDe(p).length;
                const f = fotoDe(p.modelo);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActiva(p.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border py-1.5 pr-3 pl-1.5 text-xs font-bold ${
                      p.id === partida.id
                        ? "border-primary bg-brand-50 text-primary"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {f ? (
                      <img src={f.principal} alt="" className="size-7 rounded-lg object-cover" />
                    ) : (
                      <span className="grid size-7 place-items-center rounded-lg bg-secondary">
                        <ImageOff className="size-3.5" />
                      </span>
                    )}
                    <span className="max-w-[9rem] truncate">{p.descripcion}</span>
                    {n > 0 && (
                      <span className="rounded-full bg-success px-1.5 text-[10px] text-white">
                        {n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <Editor key={partida.id} partida={partida} generando={generando} />

          <div className="mt-6">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onAtras}
                className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
              >
                <ArrowLeft className="size-4" />
                Atrás
              </button>
              <button
                type="button"
                disabled={!listos || generando}
                onClick={() => {
                  // Componer el bordado toma su tiempo y se dice en voz alta:
                  // un spinner solo no explica que esta pasando.
                  setGenerando(true);
                  window.setTimeout(() => {
                    marcarGenerado();
                    setGenerando(false);
                    setVista("modelado");
                    window.scrollTo({ top: 0 });
                  }, 1500);
                }}
                className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none"
              >
                <Sparkles className={`size-5 ${generando ? "animate-spin" : ""}`} />
                {generando ? textoGenerando : "GENERAR MI BORDADO PERSONALIZADO"}
              </button>
            </div>
            {!listos && (
              <p role="status" className="mt-2 text-center text-xs font-semibold text-muted-foreground">
                Elige al menos un logotipo o escribe un texto para continuar.
              </p>
            )}
            {listos && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Vas a ver la prenda ya bordada, vista por vista, antes de firmar.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ── Modelado: la prenda ya bordada, vista por vista ──────────────────────
 *
 * El bordado se compone en el navegador sobre la foto real, en las mismas
 * coordenadas y con la misma escala que usa el editor. El acabado de hilo se
 * consigue con capas CSS (relieve, saturación y trama de puntada) en vez de
 * tocar los píxeles: el arte vive en otro dominio y leerlo desde un canvas lo
 * contaminaría. Es 2D con coordenadas fijas, la misma técnica ya aprobada.
 */

const VISTAS_ORDEN = ["Frente", "Espalda", "Lateral derecho", "Lateral izquierdo"] as const;

function vistaDePosicion(nombre: string): string {
  if (nombre === "Espalda") return "Espalda";
  if (nombre === "Manga") return "Lateral derecho";
  return "Frente";
}

function BordadoCompuesto({
  foto, vista, renglon, escala = 1,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: { elecciones: Record<string, Eleccion> };
  escala?: number;
}) {
  const src = foto
    ? (foto.vistas.find((v) => v[0] === vista)?.[1] ?? foto.principal)
    : "";
  const enEstaVista = POSICIONES_PREVIA.filter(
    (p) => renglon.elecciones[p.clave] && vistaDePosicion(p.nombre) === vista,
  );

  return (
    <div className="reveal-y relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-border bg-secondary">
      {src ? (
        <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <div className="absolute inset-0 grid place-items-center px-4 text-center">
          <p className="text-[11px] text-muted-foreground">Foto real pendiente</p>
        </div>
      )}

      {enEstaVista.map((pos) => {
        const e = renglon.elecciones[pos.clave]!;
        const arte =
          e.modo === "imagen" && e.logo
            ? e.arteDelCliente
              ? e.logoNombre.startsWith("data:")
                ? e.logoNombre
                : null
              : urlArteLogo(e.logo)
            : null;
        return (
          <div
            key={pos.clave}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${pos.xPct}%`,
              top: `${pos.yPct}%`,
              width: `${anchoPreviaPct(pos, e.tamano) * escala}%`,
            }}
          >
            <div className="relative">
              {arte ? (
                <img
                  src={arte}
                  alt=""
                  onError={(ev) => {
                    (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                  }}
                  className="w-full"
                  style={{
                    // Relieve de puntada: sombra interior clara arriba y oscura
                    // abajo, más saturación, como el hilo sobre la tela.
                    filter:
                      "saturate(1.25) contrast(1.08) drop-shadow(0 1px 0 rgba(255,255,255,0.55)) drop-shadow(0 -1px 0 rgba(0,0,0,0.35)) drop-shadow(0 2px 3px rgba(0,0,0,0.35))",
                  }}
                />
              ) : e.modo === "texto" && e.texto.texto ? (
                <span
                  className="block text-center leading-none font-bold break-words"
                  style={{
                    color: e.texto.colorHex,
                    fontFamily: e.texto.fuente === "Cursiva" ? "cursive" : "inherit",
                    fontSize: "clamp(8px, 2.2vw, 24px)",
                    filter:
                      "drop-shadow(0 1px 0 rgba(255,255,255,0.45)) drop-shadow(0 -1px 0 rgba(0,0,0,0.35))",
                  }}
                >
                  {e.texto.texto}
                </span>
              ) : (
                <span className="grid aspect-square w-full place-items-center rounded border-2 border-dashed border-white/80 bg-navy/20 text-[9px] font-bold text-white">
                  sin arte
                </span>
              )}

              {/* Trama de puntada sobre el arte */}
              {arte && (
                <span
                  aria-hidden
                  className="absolute inset-0 mix-blend-overlay opacity-40"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(52deg, rgba(255,255,255,0.55) 0 1px, rgba(0,0,0,0.35) 1px 2px)",
                    backgroundSize: "3px 3px",
                  }}
                />
              )}
            </div>
          </div>
        );
      })}

      {enEstaVista.length === 0 && (
        <span className="absolute right-2 bottom-2 rounded-full bg-navy/70 px-2 py-0.5 text-[9px] font-bold text-white">
          sin bordado en esta vista
        </span>
      )}
    </div>
  );
}

function Modelado({
  onVolver, onContinuar,
}: {
  onVolver: () => void; onContinuar: () => void;
}) {
  const { partidas } = usePedido();
  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const [zoom, setZoom] = useState<{ foto: ReturnType<typeof fotoDe>; vista: string; renglon: { elecciones: Record<string, Eleccion> } } | null>(
    null,
  );

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="text-center">
        <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">
          Tu bordado, generado
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
          Así van a quedar tus prendas
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
          Cada vista muestra los bordados que le tocan. Enséñaselo al cliente antes de seguir.
        </p>
      </header>

      {conBordado.map((p) => {
        const foto = fotoDe(p.modelo);
        const vistas = foto && foto.vistas.length > 0
          ? VISTAS_ORDEN.filter((v) => foto.vistas.some((x) => x[0] === v))
          : (["Frente"] as const);
        return (
          <section key={p.id} className="mt-6">
            <h3 className="text-sm font-bold text-foreground">{p.descripcion}</h3>
            <p className="text-xs text-muted-foreground">
              {p.color || "—"} · {p.material || "—"}
            </p>

            {p.renglones
              .filter((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0)
              .map((r) => (
                <div key={r.sku} className="mt-3">
                  <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-navy px-3 py-1 text-[11px] font-bold text-white">
                    {r.cantidad} piezas · talla {r.talla}
                    {r.recorte && " · manga recortada"}
                  </p>
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {vistas.map((v, iV) => (
                      <li key={v} className="stagger" style={{ ["--i" as string]: String(iV) }}>
                        <button
                          type="button"
                          onClick={() => setZoom({ foto, vista: v, renglon: r })}
                          className="press block w-full text-left"
                          aria-label={`Ver de cerca ${v}`}
                        >
                          <BordadoCompuesto foto={foto} vista={v} renglon={r} />
                          <span className="mt-1 block text-center text-[11px] font-semibold text-muted-foreground">
                            {v}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {foto && foto.vistas.length <= 1 && (
                    <p className="mt-1.5 text-[11px] leading-snug text-warning-foreground">
                      De este modelo solo hay una vista fotográfica. Las demás quedan pendientes
                      de recibir, así que no se simulan.
                    </p>
                  )}
                </div>
              ))}
          </section>
        );
      })}

      <p className="mt-6 rounded-xl border border-warning bg-warning/12 px-4 py-3 text-[11px] leading-snug text-warning-foreground">
        Esta previsualización compone el arte real sobre la foto real, en la posición y el
        tamaño que se van a bordar. El acabado de hilo es una simulación: la puntada definitiva
        la produce el taller.
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onVolver}
          className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <ArrowLeft className="size-4" />
          Cambiar algo
        </button>
        <button
          type="button"
          onClick={onContinuar}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]"
        >
          Ver desglose y firmar
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
      </div>

      {zoom && (
        <button
          type="button"
          onClick={() => setZoom(null)}
          aria-label="Cerrar"
          className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
        >
          <span className="w-full max-w-md">
            <BordadoCompuesto foto={zoom.foto} vista={zoom.vista} renglon={zoom.renglon} />
            <span className="mt-2 block text-center text-sm font-bold text-white">
              {zoom.vista}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}

/* ── Resumen antes de firmar ─────────────────────────────────────────────── */

function Resumen({
  firma, onFirma, onVolver, onConfirmar,
}: {
  firma: string | null;
  onFirma: (v: string | null) => void;
  onVolver: () => void;
  onConfirmar: () => void;
}) {
  const { partidas, totales, encabezado } = usePedido();
  const lista = listaValida(encabezado.lista);
  const [firmando, setFirmando] = useState(false);
  const [trazoIniciado, setTrazoIniciado] = useState(false);
  const totalContado = useContador(totales.total);
  const llaveFirma = useLlaveDeCambio(Boolean(firma));
  const cajaFirma = useRef<HTMLDivElement | null>(null);

  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="text-center">
        <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">
          Antes de firmar
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
          Revisa tu bordado
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Esto es exactamente lo que se va a bordar. Revísalo con el cliente antes de firmar.
        </p>
      </header>

      {conBordado.map((p) => {
        const foto = fotoDe(p.modelo);
        return (
          <section key={p.id} className="surface mt-5 overflow-hidden rounded-2xl">
            <div className="flex items-center gap-3 border-b border-border bg-secondary/50 px-4 py-3">
              {foto ? (
                <img
                  src={foto.principal}
                  alt=""
                  className="size-12 shrink-0 rounded-lg border border-border object-cover"
                />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-border bg-card">
                  <ImageOff className="size-4 text-muted-foreground" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-1 text-sm font-bold text-foreground">{p.descripcion}</p>
                <p className="text-xs text-muted-foreground">
                  {p.color || "—"} · {p.material || "—"} · lista {p.lista}
                </p>
              </div>
            </div>

            {p.renglones
              .filter((r) => r.cantidad > 0)
              .map((r) => {
                const bs = POSICIONES_PREVIA.filter((x) => r.elecciones[x.clave]);
                const bordadoTalla = bordadosDeRenglon(r).reduce(
                  (a, e) => a + precioBordado(e.tipo, e.tamano, lista) * r.cantidad,
                  0,
                );
                return (
                  <div key={r.sku} className="border-b border-border px-4 py-3 last:border-b-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-bold text-foreground">
                        {r.cantidad} piezas talla {r.talla}
                        {r.recorte && (
                          <span className="ml-2 rounded bg-warning/25 px-1.5 py-0.5 text-[10px] font-bold text-warning-foreground">
                            manga recortada
                          </span>
                        )}
                      </p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        Prendas {formatoMXN(r.cantidad * r.precio)}
                      </p>
                    </div>

                    {bs.length === 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">Sin bordado.</p>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {bs.map((pos) => {
                          const e = r.elecciones[pos.clave]!;
                          const cm = cmDeTamano(pos, e.tamano);
                          const unit = precioBordado(e.tipo, e.tamano, lista);
                          const arte =
                            e.modo === "imagen" && e.logo && !e.arteDelCliente
                              ? urlArteLogo(e.logo)
                              : e.arteDelCliente && e.logoNombre.startsWith("data:")
                                ? e.logoNombre
                                : null;
                          return (
                            <li
                              key={pos.clave}
                              className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2"
                            >
                              {arte ? (
                                <img
                                  src={arte}
                                  alt=""
                                  onError={(ev) => {
                                    (ev.currentTarget as HTMLImageElement).style.visibility =
                                      "hidden";
                                  }}
                                  className="size-11 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
                                />
                              ) : (
                                <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-secondary text-center text-[9px] font-bold text-muted-foreground">
                                  {e.modo === "texto" ? "texto" : "sin arte"}
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-foreground">
                                  {pos.nombre} ·{" "}
                                  {e.modo === "texto"
                                    ? `“${e.texto.texto}”`
                                    : e.arteDelCliente
                                      ? "arte del cliente"
                                      : e.logo}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {e.tipo} · tamaño {e.tamano}
                                  {cm != null ? ` · ${cm} cm` : " · medida pendiente"}
                                  {e.modo === "texto" && ` · ${e.texto.fuente}`}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-[11px] text-muted-foreground tabular-nums">
                                  {formatoMXN(unit)} × {r.cantidad}
                                </p>
                                <p className="text-sm font-bold tabular-nums text-foreground">
                                  {formatoMXN(unit * r.cantidad)}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {bordadoTalla > 0 && (
                      <p className="mt-2 flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          Bordado de las {r.talla}
                        </span>
                        <span className="font-bold tabular-nums text-foreground">
                          {formatoMXN(bordadoTalla)}
                        </span>
                      </p>
                    )}
                  </div>
                );
              })}

            {cargosDe(p).length > 0 && (
              <ul className="space-y-1 border-t border-border bg-warning/8 px-4 py-2.5 text-xs">
                {cargosDe(p).map((c) => (
                  <li key={c.concepto} className="flex justify-between text-warning-foreground">
                    <span>{c.concepto}</span>
                    <span className="font-bold tabular-nums">{formatoMXN(c.monto)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {/* Desglose de precios */}
      <section className="surface mt-5 rounded-2xl px-4 py-4">
        <h3 className="mb-2 text-sm font-bold text-foreground">Desglose de precios</h3>
        <dl className="space-y-1.5 text-sm">
          {(
            [
              ["Prendas", formatoMXN(totales.subtotalPrendas)],
              ["Bordados", formatoMXN(totales.subtotalBordados)],
              ["Cargos y mano de obra", formatoMXN(totales.cargos)],
              ["Sub Total", formatoMXN(totales.subtotal)],
              [`IVA ${(totales.tasaIva * 100).toFixed(0)} %`, formatoMXN(totales.iva)],
            ] as ReadonlyArray<readonly [string, string]>
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-semibold tabular-nums text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-border pt-3">
          <p className="text-sm font-bold text-foreground">Total</p>
          <p className="font-display text-3xl font-bold tabular-nums text-foreground">
            {formatoMXN(totalContado)}
          </p>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
          {totales.prendas} piezas · {totales.totalLogotipos} bordados. El bordado no escala con
          la talla: el máximo de cada posición es el mismo en todas.
        </p>
      </section>

      {/* Firma */}
      <section ref={cajaFirma} className="surface mt-5 rounded-2xl px-4 py-4">
        {!firmando ? (
          <div className="text-center">
            <h3 className="font-display text-base font-semibold text-foreground">
              ¿Todo correcto?
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Al firmar, el cliente aprueba este diseño y este desglose. Si algo cambia después,
              hay que volver a firmar.
            </p>
            <button
              type="button"
              onClick={() => {
                setFirmando(true);
                requestAnimationFrame(() =>
                  cajaFirma.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
                );
              }}
              className="touch press sheen-once mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-6 text-base font-bold text-white"
            >
              <PenLine className="size-5" />
              FIRMAR TU PEDIDO
            </button>
          </div>
        ) : (
          <>
            <h3 className="font-display text-base font-semibold text-foreground">
              Firma de conformidad
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Pásale la tablet al cliente para que firme.
            </p>
            {/* La guia va en una capa aparte y desaparece al primer touch.
              * Nunca dibuja en el canvas real de la firma. */}
            <div className="relative mt-3" onPointerDown={() => setTrazoIniciado(true)}>
              <FirmaCliente onFirma={onFirma} />
              {!trazoIniciado && !firma && (
                <svg
                  aria-hidden
                  viewBox="0 0 300 60"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-x-6 top-1/2 h-10 -translate-y-1/2 opacity-30"
                >
                  <path
                    d="M6 44c26-30 44 6 66-8s30-26 52-14 30 30 54 16 34-30 56-22"
                    fill="none"
                    stroke="var(--muted-foreground)"
                    strokeWidth={3}
                    strokeLinecap="round"
                    className="draw-stroke-slow"
                    style={{ ["--largo" as string]: "300" }}
                  />
                </svg>
              )}
            </div>
            {firma && (
              <p
                key={llaveFirma}
                className="pop-in mt-2 flex items-center justify-center gap-1.5 text-xs font-bold text-success"
              >
                <Check className="size-3.5" strokeWidth={3} />
                Diseño firmado
              </p>
            )}
          </>
        )}
      </section>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onVolver}
          className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <ArrowLeft className="size-4" />
          Corregir el bordado
        </button>
        <button
          type="button"
          onClick={onConfirmar}
          disabled={!firma}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none"
        >
          Confirmar mi bordado
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
      </div>
      {!firma && (
        <p role="status" className="mt-2 text-center text-xs font-semibold text-muted-foreground">
          Falta la firma del cliente.
        </p>
      )}
    </div>
  );
}

/* ── Editor ──────────────────────────────────────────────────────────────── */

function Editor({ partida, generando }: { partida: Partida; generando: boolean }) {
  const { encabezado, setEleccion, quitarPosicion, actualizarPartida, copiarBordadosA } =
    usePedido();
  const lista = listaValida(encabezado.lista);
  const renglones = partida.renglones.filter((r) => r.cantidad > 0);
  const [sku, setSku] = useState(renglones[0]?.sku ?? "");
  const renglon = renglones.find((r) => r.sku === sku) ?? renglones[0];

  const [enfocada, setEnfocada] = useState<string>(
    () =>
      (renglon && POSICIONES_PREVIA.find((p) => renglon.elecciones[p.clave])?.clave) ??
      POSICION_DEFAULT.clave,
  );
  const [zoom, setZoom] = useState(false);
  const pos = POSICIONES_PREVIA.find((p) => p.clave === enfocada) ?? POSICION_DEFAULT;
  const el = renglon?.elecciones[enfocada];
  const foto = fotoDe(partida.modelo);

  /* Al entrar, la primera posición ya viene puesta y el menú desplegado: en
   * mostrador nadie debería tener que adivinar que hay que tocar algo para
   * que aparezcan las opciones. El pecho derecho es el que siempre piden. */
  useEffect(() => {
    if (!renglon) return;
    if (Object.keys(renglon.elecciones).length === 0) {
      setEnfocada(POSICION_DEFAULT.clave);
      setEleccion(partida.id, renglon.sku, POSICION_DEFAULT.clave, { ...ELECCION_INICIAL });
    }
  }, [partida.id, renglon, setEleccion]);

  /* Si el bordado lo puso RENO por voz mientras esta pantalla ya estaba
   * abierta, el foco se mueve a la posición que acaba de recibir el logotipo.
   * Sin esto la vendedora sigue viendo el pecho derecho vacío y cree que el
   * dictado no se aplicó. Solo se mueve cuando el número de logotipos crece,
   * nunca cuando ella misma abre una posición vacía para poner el siguiente. */
  const clavesConLogo = POSICIONES_PREVIA.filter((x) => renglon?.elecciones[x.clave]?.logo)
    .map((x) => x.clave)
    .join("|");
  const antesConLogo = useRef(clavesConLogo);
  useEffect(() => {
    const ahora = clavesConLogo ? clavesConLogo.split("|") : [];
    const antes = antesConLogo.current ? antesConLogo.current.split("|") : [];
    if (ahora.length > antes.length) {
      const ultima = ahora[ahora.length - 1];
      if (ultima) setEnfocada(ultima);
    }
    antesConLogo.current = clavesConLogo;
  }, [clavesConLogo]);

  const vistaFoto = useMemo(() => {
    if (!foto) return "";
    const quiere =
      pos.nombre === "Espalda" ? "Espalda" : pos.nombre === "Manga" ? "Lateral derecho" : "Frente";
    return foto.vistas.find((v) => v[0] === quiere)?.[1] ?? foto.principal;
  }, [foto, pos.nombre]);

  const arte =
    el && el.modo === "imagen" && el.logo
      ? el.arteDelCliente
        ? el.logoNombre.startsWith("data:")
          ? el.logoNombre
          : null
        : urlArteLogo(el.logo)
      : null;

  if (!renglon) return null;

  return (
    <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_600px]">
      {/* ═══ IZQUIERDA · todas las opciones ═══ */}
      <div className="space-y-3.5 [&>section]:stagger">
        <Bloque n={1} titulo="¿Para qué talla?" ayuda="Cada talla puede llevar logotipos distintos.">
          <div className="flex flex-wrap gap-1.5">
            {renglones.map((r) => {
              const n = bordadosDeRenglon(r).length;
              const act = r.sku === renglon.sku;
              return (
                <button
                  key={r.sku}
                  type="button"
                  onClick={() => {
                    setSku(r.sku);
                    const prim = POSICIONES_PREVIA.find((p) => r.elecciones[p.clave]);
                    setEnfocada(prim?.clave ?? POSICION_DEFAULT.clave);
                  }}
                  className={`press rounded-xl border px-3 py-2 text-left ${
                    act
                      ? "border-primary bg-primary text-primary-foreground"
                      : n > 0
                        ? "border-success bg-success/10 text-success"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  <span className="block text-sm leading-none font-bold">
                    {r.cantidad} × {r.talla}
                  </span>
                  <span className="block text-[10px] leading-tight opacity-80">
                    {n > 0 ? `${n} logotipo${n > 1 ? "s" : ""}` : "sin logotipos"}
                    {r.recorte && " · recortada"}
                  </span>
                </button>
              );
            })}
          </div>
          {renglones.length > 1 && bordadosDeRenglon(renglon).length > 0 && (
            <button
              type="button"
              onClick={() =>
                copiarBordadosA(
                  partida.id,
                  renglon.sku,
                  renglones.filter((r) => r.sku !== renglon.sku).map((r) => r.sku),
                )
              }
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-bold text-foreground"
            >
              <CopyPlus className="size-3.5" />
              Poner lo mismo en las demás tallas
            </button>
          )}
        </Bloque>

        <Bloque
          n={2}
          titulo={`¿En qué parte de la prenda?`}
          ayuda={`Toca una parte. Puedes poner varios logotipos en las ${renglon.talla}.`}
        >
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {POSICIONES_PREVIA.map((p) => {
              const act = p.clave === enfocada;
              const puesta = Boolean(renglon.elecciones[p.clave]);
              return (
                <button
                  key={p.clave}
                  type="button"
                  onClick={() => {
                    setEnfocada(p.clave);
                    if (!puesta) {
                      setEleccion(partida.id, renglon.sku, p.clave, { ...ELECCION_INICIAL });
                    }
                  }}
                  className={`press flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2.5 text-left text-xs font-bold ${
                    act
                      ? "border-primary bg-primary text-primary-foreground"
                      : puesta
                        ? "border-success bg-success/10 text-success"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  <span className="truncate">{p.nombre}</span>
                  {puesta && !act && <Check className="size-3.5 shrink-0" strokeWidth={3} />}
                </button>
              );
            })}
          </div>
          {el && (
            <button
              type="button"
              onClick={() => {
                quitarPosicion(partida.id, renglon.sku, enfocada);
                const resto = POSICIONES_PREVIA.filter(
                  (p) => p.clave !== enfocada && renglon.elecciones[p.clave],
                );
                setEnfocada(resto[0]?.clave ?? POSICION_DEFAULT.clave);
              }}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-destructive"
            >
              <Trash2 className="size-3" />
              Quitar el bordado de {pos.nombre.toLowerCase()}
            </button>
          )}
        </Bloque>

        {el && (
          <>
            <Bloque
              n={3}
              titulo={`¿Qué va en ${pos.nombre.toLowerCase()}?`}
              ayuda="Un logotipo del catálogo, el arte del cliente, o un texto bordado."
            >
              <div className="flex gap-1.5">
                {(
                  [
                    ["imagen", "Un logotipo", IconoImagen],
                    ["texto", "Un texto", Type],
                  ] as const
                ).map(([modo, etiqueta, Icono]) => (
                  <button
                    key={modo}
                    type="button"
                    onClick={() => setEleccion(partida.id, renglon.sku, enfocada, { modo })}
                    className={`press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
                      el.modo === modo
                        ? "border-primary bg-brand-50 text-primary"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    <Icono className="size-3.5" />
                    {etiqueta}
                  </button>
                ))}
              </div>
              {el.modo === "imagen" && (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-secondary/70 px-2.5 py-2 text-[10px] leading-snug text-muted-foreground">
                  <Wand2 className="mt-0.5 size-3 shrink-0 text-primary" />
                  Si el cliente trae su arte y viene con fondo, chueco o borroso, el estudio de
                  diseño lo limpia aquí mismo y genera el logotipo final.
                </p>
              )}
              <div className="mt-3">
                {el.modo === "imagen" ? (
                  <Logo
                    el={el}
                    cliente={encabezado.cliente}
                    registrado={encabezado.registrado}
                    cmDestino={cmDeTamano(pos, el.tamano)}
                    onElegir={(logo, logoNombre, arteDelCliente) =>
                      setEleccion(partida.id, renglon.sku, enfocada, {
                        logo,
                        logoNombre,
                        arteDelCliente,
                      })
                    }
                  />
                ) : (
                  <Texto
                    el={el}
                    onCambiar={(texto) =>
                      setEleccion(partida.id, renglon.sku, enfocada, { texto })
                    }
                  />
                )}
              </div>
            </Bloque>

            <Bloque
              n={4}
              titulo="¿De qué tamaño y con qué técnica?"
              ayuda="El tamaño en centímetros es el real de esa parte de la prenda."
            >
              <p className="mb-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                Tamaño
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {OPCIONES_TAMANO.map((t) => {
                  const cm = cmDeTamano(pos, t.valor);
                  return (
                    <button
                      key={t.valor}
                      type="button"
                      onClick={() =>
                        setEleccion(partida.id, renglon.sku, enfocada, { tamano: t.valor })
                      }
                      className={`press rounded-xl border px-1.5 py-2 text-center ${
                        el.tamano === t.valor
                          ? "border-primary bg-brand-50"
                          : "border-border bg-card"
                      }`}
                    >
                      <span className="block text-xs font-bold text-foreground">{t.etiqueta}</span>
                      <span className="block text-[10px] tabular-nums text-muted-foreground">
                        {cm != null ? `${cm} cm` : "—"}
                      </span>
                      <span className="block text-[10px] font-bold tabular-nums text-primary">
                        {formatoMXN(precioBordado(el.tipo, t.valor, lista))}
                      </span>
                      <span className="block font-mono text-[9px] text-muted-foreground">
                        {servicioLogo(el.tipo, t.etiqueta)?.sku ?? "—"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="mt-3 mb-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                Técnica
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TIPOS_LOGO.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEleccion(partida.id, renglon.sku, enfocada, { tipo: t })}
                    className={`press rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                      el.tipo === t
                        ? "border-navy bg-navy text-white"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <label className="mt-3 flex cursor-pointer items-start gap-2.5 border-t border-border pt-3">
                <input
                  type="checkbox"
                  checked={partida.express}
                  onChange={() => actualizarPartida(partida.id, { express: !partida.express })}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                />
                <span>
                  <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <Zap className="size-3.5 text-warning" />
                    Producción prioritaria · {formatoMXN(CARGO_EXPRESS)}
                  </span>
                  <span className="block text-[11px] leading-snug text-muted-foreground">
                    Una vez por partida. Da prioridad en el taller; no promete un plazo.
                  </span>
                </span>
              </label>
            </Bloque>

            <div className="rounded-2xl border border-border bg-secondary/60 px-4 py-3">
              <p className="mb-2 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                Cómo va quedando
              </p>
              <ul className="space-y-2 text-xs">
                {renglones.map((r) => {
                  const bs = bordadosDeRenglon(r);
                  return (
                    <li key={r.sku}>
                      <button
                        type="button"
                        onClick={() => setSku(r.sku)}
                        className="flex w-full items-center justify-between gap-2 text-left"
                      >
                        <span className="font-bold text-foreground">
                          {r.cantidad} × {r.talla}
                        </span>
                        <span className="font-bold tabular-nums">
                          {formatoMXN(
                            bs.reduce(
                              (a, e) => a + precioBordado(e.tipo, e.tamano, lista) * r.cantidad,
                              0,
                            ),
                          )}
                        </span>
                      </button>
                      {bs.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground">Sin logotipos</p>
                      ) : (
                        <ul className="mt-0.5 space-y-0.5">
                          {POSICIONES_PREVIA.filter((p) => r.elecciones[p.clave]).map((p) => {
                            const e = r.elecciones[p.clave]!;
                            const listo = Boolean(e.logo || e.texto.texto.trim());
                            return (
                              <li
                                key={p.clave}
                                className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
                              >
                                {listo ? (
                                  <Check className="size-3 shrink-0 text-success" strokeWidth={3} />
                                ) : (
                                  <span className="size-3 shrink-0 rounded-full border-2 border-warning" />
                                )}
                                <span className="truncate">
                                  {p.nombre} ·{" "}
                                  {e.modo === "texto"
                                    ? `“${e.texto.texto || "falta el texto"}”`
                                    : e.arteDelCliente
                                      ? "arte del cliente"
                                      : e.logo || "falta el logotipo"}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
      </div>

      {/* ═══ DERECHA · la prenda, en chico y pegajosa ═══ */}
      <div className="lg:sticky lg:top-[6.5rem] lg:self-start">
        <div
          className={`surface relative mx-auto max-w-[520px] overflow-hidden rounded-2xl bg-secondary lg:max-w-none ${
            generando ? "skeleton" : ""
          }`}
        >
          <div className="relative aspect-[3/4] w-full">
            {foto ? (
              <img
                src={vistaFoto}
                alt={`${partida.descripcion} — ${pos.nombre}`}
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center px-5 text-center">
                <div>
                  <ImageOff className="mx-auto size-7 text-muted-foreground/60" strokeWidth={1.2} />
                  <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                    Foto real pendiente. La posición y el tamaño sí son los reales.
                  </p>
                </div>
              </div>
            )}

            {el && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-[transform,width] duration-[420ms] ease-[cubic-bezier(0.76,0,0.24,1)]"
                style={{
                  left: `${pos.xPct}%`,
                  top: `${pos.yPct}%`,
                  width: `${anchoPreviaPct(pos, el.tamano)}%`,
                }}
              >
                {arte ? (
                  <img
                    key={arte}
                    src={arte}
                    alt=""
                    className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                  />
                ) : el.modo === "texto" && el.texto.texto ? (
                  <span
                    className="block text-center leading-none font-bold break-words drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]"
                    style={{
                      color: el.texto.colorHex,
                      fontFamily: el.texto.fuente === "Cursiva" ? "cursive" : "inherit",
                      fontSize: "clamp(9px, 2.4vw, 26px)",
                    }}
                  >
                    {el.texto.texto}
                  </span>
                ) : (
                  <span className="pulse-ring grid aspect-square w-full place-items-center rounded-md border-2 border-dashed border-white/85 bg-navy/25 px-1 text-center text-[11px] leading-tight font-bold text-white backdrop-blur-[1px]">
                    aquí
                  </span>
                )}
              </div>
            )}

            {POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave] && p.clave !== enfocada).map(
              (p) => (
                <button
                  key={p.clave}
                  type="button"
                  onClick={() => setEnfocada(p.clave)}
                  aria-label={`Ver ${p.nombre}`}
                  className="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-success shadow-md"
                  style={{ left: `${p.xPct}%`, top: `${p.yPct}%` }}
                />
              ),
            )}

            <span
              key={`${renglon.talla}-${pos.clave}`}
              className="animate-fade absolute top-2.5 left-2.5 rounded-full bg-navy/85 px-2.5 py-1 text-[11px] font-bold text-white"
            >
              {renglon.talla} · {pos.nombre}
            </span>
            {foto && (
              <button
                type="button"
                onClick={() => setZoom(true)}
                aria-label="Ver de cerca"
                className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-white/90 text-navy shadow-md"
              >
                <Maximize2 className="size-4" />
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
          Así se va a ver el bordado en las {renglon.talla}.
        </p>
      </div>

      {zoom && foto && (
        <button
          type="button"
          onClick={() => setZoom(false)}
          className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
          aria-label="Cerrar"
        >
          <img src={vistaFoto} alt="" className="pop-in max-h-full max-w-full rounded-xl object-contain" />
        </button>
      )}
    </div>
  );
}

function Bloque({
  n, titulo, ayuda, children,
}: {
  n: number; titulo: string; ayuda?: string; children: React.ReactNode;
}) {
  return (
    <section className="surface rounded-2xl px-4 py-3.5">
      <div className="mb-2.5 flex items-start gap-2.5">
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-navy text-[11px] font-bold text-white">
          {n}
        </span>
        <div className="min-w-0">
          <h3 className="text-sm leading-tight font-bold text-foreground">{titulo}</h3>
          {ayuda && (
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{ayuda}</p>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

/* ── Logotipo: dos caminos ──────────────────────────────────────────────────
 * 1. Cliente registrado: sus logotipos ya están digitalizados, se listan.
 * 2. Cliente nuevo: busca en el índice o trae su arte (celular o tablet).
 */

function Logo({
  el, cliente, registrado, cmDestino, onElegir,
}: {
  el: Eleccion; cliente: string; registrado: boolean; cmDestino: number | null;
  onElegir: (clave: string, nombre: string, arteDelCliente: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<FilaLogo[]>([]);
  const [suyos, setSuyos] = useState<FilaLogo[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [recientes, setRecientes] = useState<string[]>([]);
  const [qr, setQr] = useState(false);
  const [estudio, setEstudio] = useState(false);
  const archivo = useRef<HTMLInputElement | null>(null);

  useEffect(() => setRecientes(leerRecientes()), []);

  /* Camino 1: los logotipos que este cliente ya tiene digitalizados. */
  useEffect(() => {
    if (!registrado || cliente.trim().length < 3) {
      setSuyos(null);
      return;
    }
    let vivo = true;
    import("@/lib/logos-norte").then((m) => {
      if (vivo) setSuyos(m.logosDeCliente(cliente));
    });
    return () => {
      vivo = false;
    };
  }, [registrado, cliente]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setFilas([]);
      return;
    }
    let vivo = true;
    setCargando(true);
    const id = setTimeout(() => {
      import("@/lib/logos-norte")
        .then((m) => vivo && setFilas(m.buscarLogos(q, 30)))
        .finally(() => vivo && setCargando(false));
    }, 170);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [q]);

  function elegirCatalogo(clave: string, nombre: string) {
    setRecientes(guardarReciente(clave));
    onElegir(clave, nombre, false);
  }

  function desdeArchivo(f: File | undefined) {
    if (!f) return;
    const lector = new FileReader();
    lector.onload = () => {
      onElegir("ARTE-CLIENTE", String(lector.result), true);
      // Recién subido es justo cuando conviene auditarlo y limpiarlo.
      setEstudio(true);
    };
    lector.readAsDataURL(f);
  }

  if (el.logo) {
    const src = el.arteDelCliente
      ? el.logoNombre.startsWith("data:")
        ? el.logoNombre
        : ""
      : urlArteLogo(el.logo);
    return (
      <div>
        <div className="pop-in flex items-center gap-2.5 rounded-xl border border-success bg-success/10 px-3 py-2.5">
        {src ? (
          <img
            src={src}
            alt=""
            onError={(ev) => {
              (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
            }}
            className="size-11 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
          />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-white">
            <IconoImagen className="size-4 text-muted-foreground" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] font-bold text-foreground">
            {el.arteDelCliente ? "Arte del cliente" : el.logo}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {el.arteDelCliente
              ? `Digitalización ${formatoMXN(CARGO_DIGITALIZACION)}`
              : el.logoNombre || "Sin descripción"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onElegir("", "", false)}
          aria-label="Cambiar logotipo"
          className="press grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
        >
          <X className="size-4" />
        </button>
        </div>

        {/* El estudio trabaja el arte del cliente. El del catálogo ya está
          * digitalizado y aprobado, y ahí lo dice en vez de fallar. */}
        <button
          type="button"
          onClick={() => setEstudio(true)}
          className="press mt-1.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/50 bg-brand-50 py-2.5 text-[11px] font-bold text-primary"
        >
          <Wand2 className="size-3.5" />
          {el.arteDelCliente ? "Abrir el estudio de diseño" : "Ver por qué no se puede retocar"}
        </button>
        {el.arteDelCliente && (
          <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
            Quita el fondo, recorta, pásalo a un solo hilo o pídelo en el chat. Lo que salga
            del estudio reemplaza este arte.
          </p>
        )}

        {estudio && (
          <EstudioLogo
            src={src || urlArteLogo(el.logo)}
            nombre={el.arteDelCliente ? "Arte del cliente" : el.logo}
            cmDestino={cmDestino}
            onCerrar={() => setEstudio(false)}
            onAplicar={(dataUrl) => {
              onElegir("ARTE-CLIENTE", dataUrl, true);
              setEstudio(false);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div>
      {/* Camino 1 */}
      {registrado && (
        <div className="mb-2.5 rounded-xl border border-success/40 bg-success/8 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-success">
            <BadgeCheck className="size-3.5" />
            {suyos === null
              ? "Buscando sus logotipos…"
              : suyos.length > 0
                ? `${cliente} ya tiene ${suyos.length} logotipo${suyos.length > 1 ? "s" : ""} digitalizado${suyos.length > 1 ? "s" : ""}`
                : "Este cliente aún no tiene logotipos digitalizados"}
          </p>
          {suyos && suyos.length > 0 && (
            <ul className="mt-2 grid grid-cols-3 gap-1.5">
              {suyos.slice(0, 9).map((f) => (
                <li key={f[0]}>
                  <button
                    type="button"
                    onClick={() => elegirCatalogo(f[0], f[1])}
                    title={`${f[0]} · ${f[1]}`}
                    className="press w-full rounded-lg border border-border bg-card p-1 active:border-primary"
                  >
                    {f[3] ? (
                      <img
                        src={urlArteLogo(f[0])}
                        alt={f[1]}
                        loading="lazy"
                        onError={(ev) => {
                          (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                        }}
                        className="aspect-square w-full rounded bg-white object-contain"
                      />
                    ) : (
                      <span className="grid aspect-square w-full place-items-center rounded bg-secondary">
                        <ImageOff className="size-3.5 text-muted-foreground" />
                      </span>
                    )}
                    <span className="mt-0.5 block truncate font-mono text-[9px] font-bold text-primary">
                      {f[0]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {suyos && suyos.length === 0 && (
            <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
              Búscalo abajo o pídele su arte: se digitaliza una vez y queda guardado.
            </p>
          )}
        </div>
      )}

      {/* Camino 2 */}
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="IMSS, PEMEX, TELCEL, clave…"
          className="w-full rounded-xl border border-input bg-card py-2.5 pr-3 pl-9 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
        />
      </label>

      {recientes.length > 0 && q.trim().length < 2 && (
        <div className="mt-2">
          <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
            <History className="size-3" />
            Recientes en esta tablet
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recientes.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => elegirCatalogo(c, "")}
                className="rounded-lg border border-border bg-card px-2 py-1.5 font-mono text-[10px] font-bold text-foreground"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {cargando && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Buscando…
        </p>
      )}

      {filas.length > 0 && (
        <ul className="mt-2 max-h-56 divide-y divide-border overflow-y-auto rounded-xl border border-border">
          {filas.map((f, iF) => (
            <li
              key={f[0]}
              className="stagger"
              style={{ ["--i" as string]: String(Math.min(iF, 8)) }}
            >
              <button
                type="button"
                onClick={() => elegirCatalogo(f[0], f[1])}
                className="press flex w-full items-center gap-2.5 px-2.5 py-2 text-left active:bg-brand-50"
              >
                {f[3] ? (
                  <img
                    src={urlArteLogo(f[0])}
                    alt=""
                    loading="lazy"
                    onError={(ev) => {
                      (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                    }}
                    className="size-9 shrink-0 rounded border border-border bg-white object-contain p-0.5"
                  />
                ) : (
                  <span
                    title="Este logotipo aún no tiene arte publicado"
                    className="grid size-9 shrink-0 place-items-center rounded border border-dashed border-border bg-secondary"
                  >
                    <ImageOff className="size-3.5 text-muted-foreground" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[10px] font-bold text-primary">{f[0]}</span>
                  <span className="line-clamp-1 block text-[11px] font-semibold text-foreground">
                    {f[1] || "—"}
                  </span>
                  {f[2] && (
                    <span className="line-clamp-1 block text-[10px] text-muted-foreground">
                      {f[2]}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {q.trim().length >= 2 && !cargando && filas.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">Sin resultados en el índice.</p>
      )}

      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setQr(true)}
          className="inline-flex flex-col items-center gap-1 rounded-xl border-2 border-dashed border-primary/50 bg-brand-50 px-2 py-3 text-[11px] font-bold text-primary"
        >
          <Smartphone className="size-4" />
          Desde el celular
        </button>
        <button
          type="button"
          onClick={() => archivo.current?.click()}
          className="inline-flex flex-col items-center gap-1 rounded-xl border border-border bg-card px-2 py-3 text-[11px] font-bold text-foreground"
        >
          <Upload className="size-4" />
          Desde esta tablet
        </button>
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
        Si el cliente trae su arte se cobran {formatoMXN(CARGO_DIGITALIZACION)} de digitalización,
        una sola vez por partida.
      </p>
      <input
        ref={archivo}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => desdeArchivo(e.target.files?.[0])}
      />

      {qr && (
        <SubirPorQR
          onCerrar={() => setQr(false)}
          onRecibido={(dataUrl) => {
            onElegir("ARTE-CLIENTE", dataUrl, true);
            setQr(false);
            setEstudio(true);
          }}
        />
      )}
    </div>
  );
}

function SubirPorQR({
  onCerrar, onRecibido,
}: {
  onCerrar: () => void; onRecibido: (dataUrl: string) => void;
}) {
  const [sesion] = useState(() => nuevaSesion());
  const [png, setPng] = useState<string | null>(null);
  const [url, setUrl] = useState("");

  useEffect(() => {
    const u = `${window.location.origin}/subir/${sesion}`;
    setUrl(u);
    QRCode.toDataURL(u, { width: 340, margin: 1, color: { dark: "#081d3e", light: "#ffffff" } })
      .then(setPng)
      .catch(() => setPng(null));
  }, [sesion]);

  useEffect(() => {
    let vivo = true;
    const id = setInterval(() => {
      consultarLogo({ data: { sesion } })
        .then((r) => {
          if (vivo && r.listo) {
            clearInterval(id);
            onRecibido(r.dataUrl);
          }
        })
        .catch(() => {
          /* red intermitente: se vuelve a preguntar en el siguiente ciclo */
        });
    }, 2000);
    return () => {
      vivo = false;
      clearInterval(id);
    };
  }, [sesion, onRecibido]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/55 p-4 backdrop-blur-sm">
      <div className="animate-fade w-full max-w-sm rounded-2xl bg-card p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
            <QrCode className="size-4 text-primary" />
            Sube tu logotipo
          </h3>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Pídele al cliente que apunte la cámara de su celular a este código.
        </p>

        <div className="mx-auto mt-4 grid size-52 place-items-center rounded-xl border border-border bg-white p-2">
          {png ? (
            <img src={png} alt={`Código para subir el logotipo: ${url}`} className="size-full" />
          ) : (
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          )}
        </div>

        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Esperando la imagen…
        </p>
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
          El enlace vence en 10 minutos y solo sirve para este pedido. En cuanto suba la foto, el
          logotipo aparece solo en la prenda.
        </p>
      </div>
    </div>
  );
}

function Texto({
  el, onCambiar,
}: {
  el: Eleccion; onCambiar: (t: Eleccion["texto"]) => void;
}) {
  const t = el.texto;
  return (
    <div>
      <input
        value={t.texto}
        maxLength={MAX_CARACTERES_TEXTO}
        onChange={(e) => onCambiar({ ...t, texto: e.target.value })}
        placeholder="Nombre, puesto o frase"
        className="w-full rounded-xl border border-input bg-card px-3 py-2.5 text-base font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
      />
      <p className="mt-1 text-right text-[10px] tabular-nums text-muted-foreground">
        {t.texto.length}/{MAX_CARACTERES_TEXTO}
      </p>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div className="flex gap-1.5">
          {FUENTES_TEXTO.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onCambiar({ ...t, fuente: f })}
              className={`flex-1 rounded-lg border py-2 text-xs font-bold ${
                t.fuente === f
                  ? "border-primary bg-brand-50 text-primary"
                  : "border-border bg-card text-muted-foreground"
              }`}
              style={f === "Cursiva" ? { fontFamily: "cursive" } : undefined}
            >
              {f}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2">
          <span className="text-[10px] font-bold text-muted-foreground uppercase">Hilo</span>
          <input
            type="color"
            value={t.colorHex}
            onChange={(e) => onCambiar({ ...t, colorHex: e.target.value })}
            aria-label="Color de hilo"
            className="size-7 cursor-pointer rounded border-0 bg-transparent p-0"
          />
        </label>
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-warning-foreground">
        Las dos fuentes son las reales del contrato de la API. El catálogo de colores de hilo de
        fábrica sigue pendiente de confirmar.
      </p>
    </div>
  );
}
