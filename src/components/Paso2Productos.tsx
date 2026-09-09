import { useMemo, useState } from "react";
import {
  PRODUCTOS,
  SOBREPRECIO_TALLA,
  TALLAS,
  formatoMXN,
  type Producto,
  type Talla,
} from "@/lib/catalogo";
import { usePedido } from "@/lib/pedido-store";

export function Paso2Productos({
  onContinuar,
  onAtras,
}: {
  onContinuar: () => void;
  onAtras: () => void;
}) {
  const { pedido, agregarPiezas, quitarRenglon, totalPiezas, desglose } = usePedido();
  const [busqueda, setBusqueda] = useState("");
  const [abierto, setAbierto] = useState<Producto | null>(null);
  const [color, setColor] = useState<string>("");

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return PRODUCTOS;
    return PRODUCTOS.filter((p) =>
      `${p.nombre} ${p.categoria} ${p.sku}`.toLowerCase().includes(q),
    );
  }, [busqueda]);

  const abrir = (p: Producto) => {
    setAbierto(p);
    setColor(p.colores[0]!);
  };

  const piezasDe = (sku: string, colorSel: string, talla: Talla) =>
    pedido.renglones.find((r) => r.sku === sku && r.color === colorSel)?.tallas[talla] ?? 0;

  return (
    <div className="space-y-6">
      <header className="animate-rise grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 border-b border-border pb-7 sm:flex sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-[0.18em] text-primary uppercase">
            Paso 2 de 4
          </p>
          <h1 className="mt-3 truncate text-3xl font-medium sm:text-4xl">Elija sus prendas</h1>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-3xl">{totalPiezas}</p>
          <p className="text-xs text-muted-foreground">piezas</p>
        </div>
      </header>

      <input
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        placeholder="Buscar prenda… (camisa, bata, mandil)"
        className="touch w-full rounded-lg border border-input bg-card px-6 text-lg font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
        {filtrados.map((p, i) => {
          const enPedido = pedido.renglones
            .filter((r) => r.sku === p.sku)
            .reduce(
              (a, r) => a + Object.values(r.tallas).reduce((x, y) => x + (y ?? 0), 0),
              0,
            );
          return (
            <button
              key={p.sku}
              type="button"
              onClick={() => abrir(p)}
              style={{ ["--i" as string]: i }}
              className="stagger touch group overflow-hidden rounded-xl border border-border bg-card p-0 text-left hover:border-primary"
            >
              <div className="relative aspect-square overflow-hidden bg-brand-50">
                <img
                  src={p.foto}
                  alt={p.nombre}
                  loading="lazy"
                  width={800}
                  height={800}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                {p.fotoGenerica && (
                  <span className="absolute top-3 left-3 rounded-full bg-warning px-3 py-1 text-[11px] font-bold text-warning-foreground">
                    Foto genérica
                  </span>
                )}
                {enPedido > 0 && (
                  <span className="animate-pop absolute right-3 bottom-3 grid h-11 w-11 place-items-center rounded-full btn-hero text-base">
                    {enPedido}
                  </span>
                )}
              </div>
              <div className="p-4">
                <p className="text-[11px] font-bold tracking-widest text-muted-foreground uppercase">
                  {p.categoria}
                </p>
                <p className="mt-1 line-clamp-2 text-base font-bold">{p.nombre}</p>
                <p className="mt-2 font-display text-xl font-semibold">
                  {formatoMXN(p.precio)}
                  {p.precioEstimado && (
                    <span className="ml-2 align-middle text-[11px] font-semibold text-warning">
                      precio estimado
                    </span>
                  )}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {pedido.renglones.length > 0 && (
        <section className="border-t border-border pt-6">
          <h2 className="font-display text-xl">Su selección</h2>
          <ul className="mt-4 space-y-2">
            {desglose.linea.map((l) => (
              <li key={l.etiqueta} className="flex items-center justify-between gap-4 text-sm">
                <span className="min-w-0 truncate">
                  {l.piezas} × {l.etiqueta}
                </span>
                <span className="shrink-0 font-bold">{formatoMXN(l.importe)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            {pedido.renglones.map((r) => (
              <button
                key={`${r.sku}-${r.color}`}
                type="button"
                onClick={() => quitarRenglon(r.sku, r.color)}
                className="touch rounded-xl border border-border px-4 text-sm font-semibold text-muted-foreground"
              >
                Quitar {PRODUCTOS.find((p) => p.sku === r.sku)?.nombre.split(" ")[0]} ·{" "}
                {r.color} ✕
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="sticky bottom-4 z-20 flex gap-3">
        <button
          type="button"
          onClick={onAtras}
          className="touch rounded-full border border-border bg-card px-6 font-semibold"
        >
          ← Atrás
        </button>
        <button
          type="button"
          disabled={totalPiezas === 0}
          onClick={onContinuar}
          className="touch btn-hero flex-1 rounded-full px-8 text-lg disabled:opacity-40 disabled:shadow-none"
        >
          Continuar con {totalPiezas} pieza{totalPiezas === 1 ? "" : "s"} →
        </button>
      </div>

      {abierto && (
        <div className="animate-fade fixed inset-0 z-50 flex items-end justify-center bg-foreground/55 p-0 sm:items-center sm:p-6">
          <div className="animate-rise max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] sm:rounded-xl sm:p-8">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
              <div className="min-w-0">
                <h2 className="text-2xl sm:text-3xl">{abierto.nombre}</h2>
                <p className="mt-1 font-display text-2xl text-primary">
                  {formatoMXN(abierto.precio)}
                </p>
                {abierto.precioEstimado && (
                  <p className="mt-1 text-sm font-semibold text-warning">
                    Precio estimado: se confirma en sucursal.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setAbierto(null)}
                className="touch shrink-0 rounded-2xl border border-border px-5 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="mt-6">
              <p className="text-sm font-bold">Color</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {abierto.colores.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={[
                      "touch rounded-2xl border px-6 text-base font-semibold",
                      c === color ? "border-primary bg-primary/15" : "border-border",
                    ].join(" ")}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
                <div>
                  <p className="text-sm font-bold">Tallas y cantidad</p>
                  <p className="mt-1 text-sm text-muted-foreground">Use − y + para indicar cuántas necesita.</p>
                </div>
                <span className="shrink-0 text-xs font-bold text-muted-foreground uppercase">Piezas</span>
              </div>
              <div className="divide-y divide-border">
                {TALLAS.map((t) => {
                  const cant = piezasDe(abierto.sku, color, t);
                  const extra = SOBREPRECIO_TALLA[t] ?? 0;
                  return (
                    <div
                      key={t}
                      className={[
                        "flex min-h-20 items-center justify-between gap-4 px-2 py-3 transition-colors",
                        cant > 0 ? "bg-primary/5" : "bg-card",
                      ].join(" ")}
                    >
                      <div className="min-w-0">
                        <span className="font-display text-lg font-semibold">Talla {t}</span>
                        {extra > 0 && (
                          <p className="mt-1 text-xs font-semibold text-warning">
                            +{formatoMXN(extra)} por pieza
                          </p>
                        )}
                      </div>
                      <div className="grid shrink-0 grid-cols-[56px_64px_56px] items-center overflow-hidden rounded-full border border-border bg-card">
                        <button
                          type="button"
                          onClick={() => agregarPiezas(abierto.sku, color, t, -1)}
                          disabled={cant === 0}
                          aria-label={`Quitar una pieza talla ${t}`}
                          className="touch border-r border-border text-xl font-bold text-foreground disabled:text-muted-foreground disabled:opacity-35"
                        >
                          −
                        </button>
                        <output
                          aria-label={`${cant} piezas talla ${t}`}
                          className="text-center font-display text-xl font-semibold tabular-nums"
                        >
                          {cant}
                        </output>
                        <button
                          type="button"
                          onClick={() => agregarPiezas(abierto.sku, color, t, 1)}
                          aria-label={`Agregar una pieza talla ${t}`}
                          className="touch border-l border-border text-xl font-bold text-primary"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAbierto(null)}
                className="touch btn-hero mt-6 w-full rounded-full text-lg"
            >
              Listo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
