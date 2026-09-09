import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Check, History, Image as IconoImagen, Search,
  Sparkles, Type, Upload, X,
} from "lucide-react";
import { formatoMXN, TIPOS_PERSONALIZACION } from "@/lib/datos-reales";
import { fotoDe } from "@/lib/fotos";
import {
  anchoPreviaPct, CARGO_DIGITALIZACION, CARGO_EXPRESS, cmDeTamano, FUENTES_TEXTO,
  guardarReciente, leerRecientes, MAX_CARACTERES_TEXTO, OPCIONES_TAMANO,
  POSICIONES_PREVIA, precioBordado, type PosicionPrevia, type TamanoBordado,
} from "@/lib/bordado";
import {
  bordadosDe, ELECCION_INICIAL, piezasDe, usePedido, type Eleccion, type Partida,
} from "@/lib/pedido-erp";
import { FirmaCliente } from "@/components/FirmaCliente";
import type { FilaLogo } from "@/lib/logos-norte";

export function Paso3Bordado({
  onContinuar,
  onAtras,
}: {
  onContinuar: () => void;
  onAtras: () => void;
}) {
  const { partidas, opciones, toggle, firma, setFirma, marcarGenerado } = usePedido();
  const [activa, setActiva] = useState(partidas[0]?.id ?? "");
  const partida = partidas.find((p) => p.id === activa) ?? partidas[0];
  const bloqueFirma = useRef<HTMLDivElement | null>(null);

  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const generadosTodos =
    conBordado.length > 0 && conBordado.every((p) => bordadosDe(p).every((e) => e.generado));

  if (!partida) return null;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header>
        <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">
          Paso 3 de 4
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
          El bordado
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Primero el logotipo, luego dónde y de qué tamaño{" "}
          <strong className="text-foreground">viéndolo puesto</strong>. El cliente ve el diseño
          antes de firmarlo.
        </p>
      </header>

      {/* El bordado se activa por elección, nunca por defecto. */}
      <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
        <input
          type="checkbox"
          checked={opciones.incluirLogo}
          onChange={() => toggle("incluirLogo")}
          className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]"
        />
        <span>
          <span className="block text-sm font-bold text-foreground">
            Este pedido lleva bordado o impresión
          </span>
          <span className="block text-xs text-muted-foreground">
            Si no lo lleva, deja la casilla vacía y continúa.
          </span>
        </span>
      </label>

      {!opciones.incluirLogo ? (
        <Navegacion onAtras={onAtras} onContinuar={onContinuar} etiqueta="Revisar y cerrar" />
      ) : (
        <>
          {/* Selector de partida */}
          {partidas.length > 1 && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {partidas.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiva(p.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-bold ${
                    p.id === partida.id
                      ? "bg-navy text-white"
                      : "border border-border bg-card text-muted-foreground"
                  }`}
                >
                  {p.modelo}
                  {bordadosDe(p).length > 0 && (
                    <span className="ml-1.5 rounded bg-success/25 px-1 text-[10px] text-success">
                      {bordadosDe(p).length}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          <EditorPartida key={partida.id} partida={partida} />

          {/* Generar → ver → firmar → confirmar. Cuatro pasos, nunca fusionados. */}
          {conBordado.length > 0 && (
            <section className="mt-6 rounded-2xl border border-border bg-card p-4 sm:p-5">
              {!generadosTodos ? (
                <>
                  <h3 className="font-display text-base font-semibold text-foreground">
                    Genera la vista previa
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    El cliente tiene que ver el diseño antes de firmarlo.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      for (const p of conBordado) marcarGenerado(p.id);
                      requestAnimationFrame(() =>
                        bloqueFirma.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
                      );
                    }}
                    className="touch mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-6 text-base font-bold text-white"
                  >
                    <Sparkles className="size-5" />
                    Generar mi bordado
                  </button>
                </>
              ) : (
                <div ref={bloqueFirma}>
                  <h3 className="font-display text-base font-semibold text-foreground">
                    Firma de conformidad
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    El cliente firma mirando su bordado. Si cambia algo del diseño, la firma se
                    cae y hay que firmar de nuevo.
                  </p>
                  <div className="mt-3">
                    <FirmaCliente onFirma={setFirma} />
                  </div>
                  {!firma && (
                    <p role="status" className="mt-2 text-center text-xs font-semibold text-muted-foreground">
                      Firma arriba para poder confirmar.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          <Navegacion
            onAtras={onAtras}
            onContinuar={onContinuar}
            etiqueta="Confirmar mi bordado"
            bloqueado={conBordado.length > 0 && (!generadosTodos || !firma)}
          />
        </>
      )}
    </div>
  );
}

function Navegacion({
  onAtras, onContinuar, etiqueta, bloqueado,
}: {
  onAtras: () => void; onContinuar: () => void; etiqueta: string; bloqueado?: boolean;
}) {
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <button
        type="button"
        onClick={onAtras}
        className="touch inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
      >
        <ArrowLeft className="size-4" />
        Atrás
      </button>
      <button
        type="button"
        onClick={onContinuar}
        disabled={bloqueado}
        className="touch inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
      >
        {etiqueta}
        <ArrowRight className="size-5" strokeWidth={2.5} />
      </button>
    </div>
  );
}

/* ── Editor de una partida ───────────────────────────────────────────────── */

function EditorPartida({ partida }: { partida: Partida }) {
  const { setEleccion, quitarPosicion, actualizarPartida } = usePedido();
  const claves = Object.keys(partida.elecciones);
  const [enfocada, setEnfocada] = useState<string>(claves[0] ?? POSICIONES_PREVIA[0]!.clave);
  const pos = POSICIONES_PREVIA.find((p) => p.clave === enfocada) ?? POSICIONES_PREVIA[0]!;
  const eleccion = partida.elecciones[enfocada];
  const piezas = piezasDe(partida);
  const foto = fotoDe(partida.modelo);
  // Cada posición se muestra sobre la vista donde de verdad se ve: si el
  // modelo no tiene esa vista fotografiada, se queda en la principal en vez
  // de poner la espalda sobre una foto de frente.
  const vistaFoto = (() => {
    if (!foto) return "";
    const quiere = pos.nombre === "Espalda" ? "Espalda" : pos.nombre === "Manga" ? "Lateral derecho" : "Frente";
    return foto.vistas.find((v) => v[0] === quiere)?.[1] ?? foto.principal;
  })();

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* Previsualización: foto real + overlay en coordenadas fijas */}
      <div>
        <div className="surface relative aspect-[3/4] overflow-hidden rounded-2xl bg-secondary">
          {foto ? (
            <img
              src={vistaFoto}
              alt={`${partida.descripcion} — vista de la prenda`}
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 grid place-items-center px-8 text-center">
              <div>
                <IconoImagen className="mx-auto size-10 text-muted-foreground/60" strokeWidth={1.2} />
                <p className="mt-2 text-xs leading-snug text-muted-foreground">
                  Foto real de {partida.modelo} pendiente de cargar.
                  <br />
                  La posición y el tamaño sí son los reales.
                </p>
              </div>
            </div>
          )}

          {/* Un overlay por posición elegida, en {xPct, yPct} */}
          {POSICIONES_PREVIA.filter((p) => partida.elecciones[p.clave]).map((p) => {
            const el = partida.elecciones[p.clave]!;
            const ancho = anchoPreviaPct(p, el.tamano);
            const esta = p.clave === enfocada;
            return (
              <button
                key={p.clave}
                type="button"
                onClick={() => setEnfocada(p.clave)}
                aria-label={`Enfocar ${p.nombre}`}
                className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-md border-2 text-center backdrop-blur-[1px] transition-all ${
                  esta ? "border-primary bg-primary/25" : "border-white/70 bg-navy/25"
                }`}
                style={{
                  left: `${p.xPct}%`,
                  top: `${p.yPct}%`,
                  width: `${ancho}%`,
                  aspectRatio: "1",
                }}
              >
                <span className="px-1 text-[9px] leading-tight font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                  {el.modo === "texto"
                    ? el.texto.texto || "texto"
                    : el.logo || "logo"}
                </span>
              </button>
            );
          })}
        </div>

        {/* Posiciones disponibles */}
        <div className="mt-3">
          <p className="mb-2 text-xs font-bold text-foreground">¿Dónde va?</p>
          <div className="flex flex-wrap gap-1.5">
            {POSICIONES_PREVIA.map((p) => {
              const puesta = Boolean(partida.elecciones[p.clave]);
              return (
                <button
                  key={p.clave}
                  type="button"
                  onClick={() => {
                    if (puesta && p.clave === enfocada) {
                      quitarPosicion(partida.id, p.clave);
                      const resto = Object.keys(partida.elecciones).filter((c) => c !== p.clave);
                      setEnfocada(resto[0] ?? POSICIONES_PREVIA[0]!.clave);
                      return;
                    }
                    setEnfocada(p.clave);
                    if (!puesta) setEleccion(partida.id, p.clave, { ...ELECCION_INICIAL });
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${
                    p.clave === enfocada
                      ? "bg-navy text-white"
                      : puesta
                        ? "border border-success bg-success/12 text-success"
                        : "border border-border bg-card text-muted-foreground"
                  }`}
                >
                  {puesta && <Check className="size-3" strokeWidth={3} />}
                  {p.nombre}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            {pos.descripcion}
            {pos.maxCm != null
              ? ` · máximo real ${pos.maxCm} cm`
              : " · esta posición no trae medida capturada"}
            . El bordado no escala con la talla.
          </p>
        </div>

        {/* Express: una vez por partida */}
        <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <input
            type="checkbox"
            checked={partida.express}
            onChange={() => actualizarPartida(partida.id, { express: !partida.express })}
            className="size-4.5 shrink-0 accent-[var(--primary)]"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-foreground">
              Producción prioritaria
            </span>
            <span className="block text-[11px] text-muted-foreground">
              {formatoMXN(CARGO_EXPRESS)} una vez por partida. Da prioridad, no promete plazo.
            </span>
          </span>
        </label>
      </div>

      {/* Panel: logo primero, luego tamaño */}
      <div className="space-y-4">
        {!eleccion ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Elige una posición para empezar.
          </p>
        ) : (
          <>
            <div className="flex gap-1.5">
              {(
                [
                  ["imagen", "Un logotipo", IconoImagen],
                  ["texto", "Mi texto", Type],
                ] as const
              ).map(([modo, etiqueta, Icono]) => (
                <button
                  key={modo}
                  type="button"
                  onClick={() => setEleccion(partida.id, enfocada, { modo })}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-3 text-sm font-bold ${
                    eleccion.modo === modo
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  <Icono className="size-4" />
                  {etiqueta}
                </button>
              ))}
            </div>

            {eleccion.modo === "imagen" ? (
              <BuscadorLogo
                eleccion={eleccion}
                onElegir={(clave, nombre, arteDelCliente) =>
                  setEleccion(partida.id, enfocada, { logo: clave, logoNombre: nombre, arteDelCliente })
                }
              />
            ) : (
              <EditorTexto
                eleccion={eleccion}
                onCambiar={(texto) => setEleccion(partida.id, enfocada, { texto })}
              />
            )}

            {/* Tipo y tamaño, con el cm real de ESTA posición */}
            <div>
              <p className="mb-1.5 text-xs font-bold text-foreground">Tipo</p>
              <select
                value={eleccion.tipo}
                onChange={(e) => setEleccion(partida.id, enfocada, { tipo: e.target.value })}
                className="w-full rounded-xl border border-input bg-card px-3 py-3 text-sm font-semibold outline-none focus:border-primary"
              >
                {TIPOS_PERSONALIZACION.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-bold text-foreground">Tamaño</p>
              <div className="grid grid-cols-3 gap-1.5">
                {OPCIONES_TAMANO.map((t) => {
                  const cm = cmDeTamano(pos, t.valor);
                  const precio = precioBordado(eleccion.tipo, t.valor);
                  return (
                    <button
                      key={t.valor}
                      type="button"
                      onClick={() => setEleccion(partida.id, enfocada, { tamano: t.valor })}
                      className={`rounded-xl border px-2 py-2.5 text-center ${
                        eleccion.tamano === t.valor
                          ? "border-primary bg-brand-50"
                          : "border-border bg-card"
                      }`}
                    >
                      <span className="block text-sm font-bold text-foreground">{t.etiqueta}</span>
                      <span className="block text-[11px] tabular-nums text-muted-foreground">
                        {cm != null ? `${cm} cm` : "—"}
                      </span>
                      <span className="block text-[11px] font-bold tabular-nums text-primary">
                        {formatoMXN(precio)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {cmDeTamano(pos, eleccion.tamano) == null && (
                <p className="mt-1.5 text-[11px] leading-snug text-warning-foreground">
                  Sin medida real capturada para esta posición: no se promete un cm.
                </p>
              )}
            </div>

            {/* Resumen del costo de esta partida */}
            <dl className="space-y-1.5 rounded-xl border border-border bg-secondary/60 px-4 py-3 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">
                  {bordadosDe(partida).length} bordado(s) × {piezas} pzas
                </dt>
                <dd className="font-bold tabular-nums">
                  {formatoMXN(
                    bordadosDe(partida).reduce(
                      (a, e) => a + precioBordado(e.tipo, e.tamano) * piezas,
                      0,
                    ),
                  )}
                </dd>
              </div>
              {eleccion.arteDelCliente && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Digitalización (1 vez)</dt>
                  <dd className="font-bold tabular-nums">{formatoMXN(CARGO_DIGITALIZACION)}</dd>
                </div>
              )}
              {partida.express && (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Express (1 vez)</dt>
                  <dd className="font-bold tabular-nums">{formatoMXN(CARGO_EXPRESS)}</dd>
                </div>
              )}
            </dl>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Buscador de logotipos: índice real de 5 085 con arte publicado ──────── */

function BuscadorLogo({
  eleccion,
  onElegir,
}: {
  eleccion: Eleccion;
  onElegir: (clave: string, nombre: string, arteDelCliente: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<FilaLogo[]>([]);
  const [cargando, setCargando] = useState(false);
  const [recientes, setRecientes] = useState<string[]>([]);
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => setRecientes(leerRecientes()), []);

  useEffect(() => {
    if (q.trim().length < 2) {
      setFilas([]);
      return;
    }
    let vivo = true;
    setCargando(true);
    const id = setTimeout(() => {
      // El índice se carga de forma diferida: 5 085 logotipos no deben pesar
      // en el primer render del mostrador.
      import("@/lib/logos-norte")
        .then((m) => {
          if (!vivo) return;
          setTotal(m.LOGOS_CON_ARTE);
          setFilas(m.buscarLogos(q));
        })
        .finally(() => vivo && setCargando(false));
    }, 180);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [q]);

  function elegir(clave: string, nombre: string) {
    setRecientes(guardarReciente(clave));
    onElegir(clave, nombre, false);
  }

  return (
    <div>
      <p className="mb-1.5 text-xs font-bold text-foreground">Logotipo</p>

      {eleccion.logo && (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-success bg-success/10 px-3 py-2.5">
          <Check className="size-4 shrink-0 text-success" strokeWidth={3} />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs font-bold text-foreground">{eleccion.logo}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {eleccion.logoNombre || "Sin descripción"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onElegir("", "", false)}
            aria-label="Quitar logotipo"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nombre de la empresa, escuela o clave"
          className="w-full rounded-xl border border-input bg-card py-3 pr-3 pl-9 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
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
                onClick={() => elegir(c, "")}
                className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-[11px] font-bold text-foreground"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {cargando && <p className="mt-2 text-xs text-muted-foreground">Buscando…</p>}

      {filas.length > 0 && (
        <ul className="mt-2 max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border">
          {filas.map((f) => (
            <li key={f[0]}>
              <button
                type="button"
                onClick={() => elegir(f[0], f[1])}
                className="w-full px-3 py-2.5 text-left hover:bg-secondary"
              >
                <p className="font-mono text-[11px] font-bold text-primary">{f[0]}</p>
                <p className="line-clamp-1 text-xs font-semibold text-foreground">{f[1] || "—"}</p>
                {f[2] && <p className="line-clamp-1 text-[11px] text-muted-foreground">{f[2]}</p>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {q.trim().length >= 2 && !cargando && filas.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Sin resultados en el índice{total != null && ` de ${total.toLocaleString("es-MX")}`}.
        </p>
      )}

      <button
        type="button"
        onClick={() => onElegir("ARTE-CLIENTE", "Arte que trae el cliente", true)}
        className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card py-3 text-xs font-bold text-foreground"
      >
        <Upload className="size-4" />
        El cliente trae su arte (+{formatoMXN(CARGO_DIGITALIZACION)} de digitalización)
      </button>
    </div>
  );
}

/* ── Bordado de texto ────────────────────────────────────────────────────── */

function EditorTexto({
  eleccion,
  onCambiar,
}: {
  eleccion: Eleccion;
  onCambiar: (t: Eleccion["texto"]) => void;
}) {
  const t = eleccion.texto;
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold text-foreground">Texto a bordar</p>
      <input
        value={t.texto}
        maxLength={MAX_CARACTERES_TEXTO}
        onChange={(e) => onCambiar({ ...t, texto: e.target.value })}
        placeholder="Nombre, puesto o frase"
        className="w-full rounded-xl border border-input bg-card px-3 py-3 text-base font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
      />
      <p className="mt-1 text-right text-[11px] tabular-nums text-muted-foreground">
        {t.texto.length}/{MAX_CARACTERES_TEXTO}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label>
          <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
            Fuente
          </span>
          <select
            value={t.fuente}
            onChange={(e) =>
              onCambiar({ ...t, fuente: e.target.value as (typeof FUENTES_TEXTO)[number] })
            }
            className="w-full rounded-lg border border-input bg-card px-2.5 py-2.5 text-sm outline-none focus:border-primary"
          >
            {FUENTES_TEXTO.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
            Color de hilo
          </span>
          <input
            type="color"
            value={t.colorHex}
            onChange={(e) => onCambiar({ ...t, colorHex: e.target.value })}
            className="h-[42px] w-full cursor-pointer rounded-lg border border-input bg-card px-1"
          />
        </label>
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-warning-foreground">
        Las dos fuentes son las reales del contrato de la API. El catálogo de colores de hilo
        de fábrica está pendiente de confirmar.
      </p>
    </div>
  );
}
