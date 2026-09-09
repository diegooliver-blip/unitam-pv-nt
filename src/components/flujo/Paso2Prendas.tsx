import { useMemo, useState } from "react";
import {
  ArrowLeft, ArrowRight, Check, Minus, Plus, Search, Shirt, ShoppingCart, Trash2, X,
} from "lucide-react";
import { MODELOS, SKUS, TALLAS, formatoMXN, type Modelo } from "@/lib/datos-reales";
import { piezasDe, usePedido, type RenglonTalla } from "@/lib/pedido-erp";

const ORDEN = new Map(TALLAS.map((t) => [t.codigo, t.orden]));
const ETIQUETA = new Map(TALLAS.map((t) => [t.codigo, t.etiqueta]));
const GENEROS = ["Todos", "Caballero", "Dama", "Unisex"] as const;

export function Paso2Prendas({
  onContinuar,
  onAtras,
}: {
  onContinuar: () => void;
  onAtras: () => void;
}) {
  const { encabezado, partidas, agregarPartida, eliminarPartida, opciones } = usePedido();
  const [q, setQ] = useState("");
  const [genero, setGenero] = useState<(typeof GENEROS)[number]>("Todos");
  const [abierto, setAbierto] = useState<Modelo | null>(null);

  const resultados = useMemo(() => {
    const t = q.trim().toLowerCase();
    return MODELOS.filter((m) => {
      const g = m.genero || "Unisex";
      if (genero !== "Todos" && g !== (genero === "Unisex" ? "NA" : genero) && g !== genero) {
        return false;
      }
      if (!t) return true;
      return (
        m.modelo.toLowerCase().includes(t) ||
        m.descripcion.toLowerCase().includes(t) ||
        m.color.toLowerCase().includes(t) ||
        m.material.toLowerCase().includes(t)
      );
    });
  }, [q, genero]);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">
            Paso 2 de 4
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
            ¿Qué lleva {encabezado.cliente.split(" ")[0] || "el cliente"}?
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          {MODELOS.length} modelos · {SKUS.length} SKUs con precio real
        </p>
      </header>

      <div className="sticky top-0 z-20 -mx-1 mt-5 bg-background/95 px-1 py-2 backdrop-blur">
        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar prenda: playera, bata, modelo, color…"
            className="w-full rounded-xl border border-input bg-card py-4 pr-4 pl-12 text-base font-medium outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
          />
        </label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {GENEROS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenero(g)}
              className={`rounded-full px-3.5 py-2 text-xs font-bold ${
                genero === g
                  ? "bg-navy text-white"
                  : "border border-border bg-card text-muted-foreground"
              }`}
            >
              {g}
            </button>
          ))}
          <span className="ml-auto self-center text-xs text-muted-foreground tabular-nums">
            {resultados.length} resultados
          </span>
        </div>
      </div>

      {/* Carrito */}
      {partidas.length > 0 && (
        <section className="mt-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-foreground">
            <ShoppingCart className="size-4 text-primary" />
            Carrito
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground tabular-nums">
              {partidas.length}
            </span>
          </h3>
        <ul className="space-y-2">
          {partidas.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-success/40 bg-success/8 px-4 py-3"
            >
              <Check className="size-4 shrink-0 text-success" strokeWidth={3} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-foreground">{p.descripcion}</p>
                <p className="text-xs text-muted-foreground">
                  {p.modelo} · {piezasDe(p)} pzas ·{" "}
                  {p.renglones
                    .filter((r) => r.cantidad > 0)
                    .map((r) => `${r.cantidad}×${r.talla}`)
                    .join("  ")}
                </p>
              </div>
              <p className="font-display text-base font-bold tabular-nums text-foreground">
                {formatoMXN(p.renglones.reduce((a, r) => a + r.cantidad * r.precio, 0))}
              </p>
              <button
                type="button"
                onClick={() => eliminarPartida(p.id)}
                aria-label={`Quitar ${p.modelo}`}
                className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-card text-destructive"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        </section>
      )}

      {/* Rejilla de modelos */}
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {resultados.slice(0, 90).map((m, i) => (
          <li key={m.modelo} className="stagger" style={{ ["--i" as string]: String(i % 12) }}>
            <button
              type="button"
              onClick={() => setAbierto(m)}
              className="surface flex h-full w-full items-start gap-3 rounded-xl px-3.5 py-3 text-left transition-transform active:scale-[0.98]"
            >
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-primary">
                <Shirt className="size-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-[13px] leading-snug font-semibold text-foreground">
                  {m.descripcion}
                </span>
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  {m.color || "—"} · {m.genero || "Unisex"} · {m.tallas.length} tallas
                </span>
                <span className="mt-0.5 block text-xs font-bold tabular-nums text-primary">
                  {formatoMXN(m.precioMin)}
                  {m.precioMax > m.precioMin && ` – ${formatoMXN(m.precioMax)}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {resultados.length > 90 && (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Mostrando 90 de {resultados.length}. Escribe más para acotar.
        </p>
      )}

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
          disabled={partidas.length === 0}
          className="touch inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
        >
          {opciones.incluirLogo ? "Personalizar el bordado" : "Continuar"}
          <ArrowRight className="size-5" strokeWidth={2.5} />
        </button>
      </div>

      {abierto && (
        <PanelTallas
          modelo={abierto}
          lista={encabezado.lista}
          onCerrar={() => setAbierto(null)}
          onAgregar={(renglones) => {
            agregarPartida({
              modelo: abierto.modelo,
              descripcion: abierto.descripcion,
              color: abierto.color,
              genero: abierto.genero || "NA",
              lista: encabezado.lista,
              mc: false,
              renglones,
              costoCintas: 0,
            });
            setAbierto(null);
          }}
        />
      )}
    </div>
  );
}

/** Captura de la curva de tallas: tile «+1» para 1–6 piezas (correcto en
 * tablet, de pie y con el dedo) más teclado numérico y atajos de curva para
 * cantidades mayores. Los atajos son aditivos, nunca reemplazan el «+1». */
function PanelTallas({
  modelo,
  lista,
  onCerrar,
  onAgregar,
}: {
  modelo: Modelo;
  lista: string;
  onCerrar: () => void;
  onAgregar: (r: RenglonTalla[]) => void;
}) {
  const skus = useMemo(
    () =>
      SKUS.filter((s) => s.modelo === modelo.modelo)
        .slice()
        .sort((a, b) => (ORDEN.get(a.talla) ?? 99) - (ORDEN.get(b.talla) ?? 99)),
    [modelo],
  );
  const [cant, setCant] = useState<Record<string, number>>({});
  const set = (sku: string, v: number) =>
    setCant((c) => ({ ...c, [sku]: Math.max(0, Math.min(99, v)) }));

  const marcadas = skus.filter((s) => (cant[s.sku] ?? 0) > 0);
  const piezas = marcadas.reduce((a, s) => a + (cant[s.sku] ?? 0), 0);
  const importe = marcadas.reduce((a, s) => a + (cant[s.sku] ?? 0) * s.precio, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/50 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="animate-fade flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-card shadow-2xl sm:max-w-2xl sm:rounded-2xl">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-bold text-primary">{modelo.modelo}</p>
            <h3 className="font-display text-base leading-snug font-semibold text-foreground">
              {modelo.descripcion}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {modelo.color || "—"} · {modelo.material || "—"} · lista {lista}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="touch grid shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <p className="mb-2 text-xs font-bold text-foreground">Cantidad por talla</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {skus.map((s) => {
              const n = cant[s.sku] ?? 0;
              return (
                <li
                  key={s.sku}
                  className={`rounded-xl border px-3 py-2.5 ${
                    n > 0 ? "border-primary bg-brand-50" : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-bold text-foreground">
                      {s.talla}
                      <span className="ml-1 text-[10px] font-medium text-muted-foreground">
                        {ETIQUETA.get(s.talla)}
                      </span>
                    </p>
                    <p className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                      {formatoMXN(s.precio)}
                    </p>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => set(s.sku, n - 1)}
                      aria-label={`Quitar pieza talla ${s.talla}`}
                      disabled={n === 0}
                      className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground disabled:opacity-40"
                    >
                      <Minus className="size-4" strokeWidth={3} />
                    </button>
                    <input
                      inputMode="numeric"
                      value={n || ""}
                      placeholder="0"
                      onChange={(e) => set(s.sku, Number(e.target.value.replace(/\D/g, "")) || 0)}
                      aria-label={`Piezas talla ${s.talla}`}
                      className="min-w-0 flex-1 rounded-lg border border-input bg-background py-2 text-center text-base font-bold tabular-nums outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => set(s.sku, n + 1)}
                      aria-label={`Agregar pieza talla ${s.talla}`}
                      className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"
                    >
                      <Plus className="size-4" strokeWidth={3} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Curva rápida
            </span>
            {[
              ["+1 a todas", 1],
              ["+6 a todas", 6],
              ["Docena", 12],
            ].map(([t, n]) => (
              <button
                key={t as string}
                type="button"
                onClick={() =>
                  setCant((c) => {
                    const out = { ...c };
                    for (const s of skus) out[s.sku] = Math.min(99, (out[s.sku] ?? 0) + (n as number));
                    return out;
                  })
                }
                className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-bold text-foreground"
              >
                {t as string}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCant({})}
              className="px-2 py-2 text-xs font-bold text-muted-foreground"
            >
              Limpiar
            </button>
          </div>

          <p className="mt-3 rounded-lg border border-warning bg-warning/12 px-3 py-2 text-[11px] leading-snug text-warning-foreground">
            Existencias en vivo pendientes de conectar al ERP: no se muestra
            disponibilidad porque no hay fuente real todavía.
          </p>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              {piezas} piezas en {marcadas.length} tallas
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-foreground">
              {formatoMXN(importe)}
            </p>
          </div>
          <button
            type="button"
            disabled={piezas === 0}
            onClick={() =>
              onAgregar(
                marcadas.map((s) => ({
                  sku: s.sku,
                  talla: s.talla,
                  cantidad: cant[s.sku] ?? 0,
                  precio: s.precio,
                })),
              )
            }
            className="touch inline-flex items-center gap-2 rounded-xl bg-primary px-5 text-base font-bold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            <ShoppingCart className="size-5" strokeWidth={2.5} />
            Agregar al carrito
          </button>
        </footer>
      </div>
    </div>
  );
}
