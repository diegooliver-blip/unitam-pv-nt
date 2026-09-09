import { useMemo, useState } from "react";
import { Search, X, Check, Plus, Minus, ImageOff, Save } from "lucide-react";
import {
  LISTAS_PRECIOS,
  MODELOS,
  SKUS,
  TALLAS,
  formatoMXN,
  type Modelo,
} from "@/lib/datos-reales";
import { usePedidoErp, type RenglonTalla } from "@/lib/pedido-erp";

type Genero = "Todos" | "Caballero" | "Dama" | "NA";

const GENEROS: Genero[] = ["Todos", "Caballero", "Dama", "NA"];
const ORDEN_TALLA = new Map(TALLAS.map((t) => [t.codigo, t.orden]));
const ETIQUETA_TALLA = new Map(TALLAS.map((t) => [t.codigo, t.etiqueta]));

/** Columnas de inventario del ERP. La semántica exacta está pendiente de
 * confirmar con el negocio y no hay fuente de existencias en vivo todavía:
 * se muestran declaradas, nunca con números inventados. */
const COLS_INVENTARIO = [
  { k: "exiAlm", t: "Exi.Alm.", d: "Existencia en almacén" },
  { k: "trasp", t: "Trasp.", d: "Traspaso — semántica pendiente" },
  { k: "ctdAlm", t: "Ctd.Alm.", d: "Cantidad en almacén" },
  { k: "exiTda", t: "Exi.Tda.", d: "Existencia en tienda" },
  { k: "ctdTda", t: "Ctd.Tda.", d: "Cantidad en tienda" },
  { k: "progr", t: "Progr.", d: "Programado — semántica pendiente" },
  { k: "max", t: "Máx", d: "Máximo — semántica pendiente" },
  { k: "trans", t: "Trans", d: "En tránsito — semántica pendiente" },
  { k: "planea", t: "Planea.", d: "Planeado — semántica pendiente" },
] as const;

export function SelectorProductos({ onCerrar }: { onCerrar: () => void }) {
  const { encabezado, agregarPartida } = usePedidoErp();
  const [busqueda, setBusqueda] = useState("");
  const [genero, setGenero] = useState<Genero>("Todos");
  const [color, setColor] = useState("Todos");
  const [lista, setLista] = useState(encabezado.lista);
  const [descontinuados, setDescontinuados] = useState(false);
  const [modelo, setModelo] = useState<Modelo | null>(null);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});

  const colores = useMemo(
    () => ["Todos", ...Array.from(new Set(MODELOS.map((m) => m.color).filter(Boolean))).sort()],
    [],
  );

  const resultados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return MODELOS.filter((m) => {
      if (genero !== "Todos" && (m.genero || "NA") !== genero) return false;
      if (color !== "Todos" && m.color !== color) return false;
      if (!q) return true;
      return (
        m.modelo.toLowerCase().includes(q) ||
        m.descripcion.toLowerCase().includes(q) ||
        m.color.toLowerCase().includes(q)
      );
    }).slice(0, 120);
  }, [busqueda, genero, color]);

  const renglones = useMemo(() => {
    if (!modelo) return [];
    return SKUS.filter((s) => s.modelo === modelo.modelo)
      .slice()
      .sort((a, b) => (ORDEN_TALLA.get(a.talla) ?? 99) - (ORDEN_TALLA.get(b.talla) ?? 99));
  }, [modelo]);

  const tasaIva = encabezado.sucursal ? 0.16 : 0.16;
  const marcadas = renglones.filter((r) => (cantidades[r.sku] ?? 0) > 0);
  const piezas = marcadas.reduce((a, r) => a + (cantidades[r.sku] ?? 0), 0);
  const importe = marcadas.reduce((a, r) => a + (cantidades[r.sku] ?? 0) * r.precio, 0);

  function set(sku: string, v: number) {
    setCantidades((c) => ({ ...c, [sku]: Math.max(0, Math.min(99, v)) }));
  }

  function aceptar() {
    if (!modelo || marcadas.length === 0) return;
    const rs: RenglonTalla[] = marcadas.map((r) => ({
      sku: r.sku,
      talla: r.talla,
      cantidad: cantidades[r.sku] ?? 0,
      precio: r.precio,
    }));
    agregarPartida({
      modelo: modelo.modelo,
      descripcion: modelo.descripcion,
      color: modelo.color,
      genero: modelo.genero || "NA",
      lista,
      mc: false,
      renglones: rs,
      costoBordado: 0,
      costoCintas: 0,
    });
    setCantidades({});
    onCerrar();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-navy/45 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="animate-fade flex h-full w-full flex-col overflow-hidden bg-card shadow-2xl sm:h-[min(92vh,860px)] sm:max-w-[1400px] sm:rounded-2xl">
        {/* Encabezado del modal */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-secondary px-4 py-3 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">Productos</h2>
            <p className="text-xs text-muted-foreground">
              {MODELOS.length} modelos · {SKUS.length} SKUs con precio real
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={aceptar}
              disabled={marcadas.length === 0}
              className="touch inline-flex items-center gap-2 rounded-lg bg-success px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              <Check className="size-4" strokeWidth={3} />
              Aceptar
              {piezas > 0 && <span className="tabular-nums">({piezas})</span>}
            </button>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="touch grid place-items-center rounded-lg border border-border bg-card text-destructive"
            >
              <X className="size-5" strokeWidth={2.5} />
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[300px_minmax(0,1fr)_260px]">
          {/* Filtros + resultados */}
          <aside className="flex min-h-0 flex-col border-b border-border lg:border-r lg:border-b-0">
            <div className="shrink-0 space-y-3 px-4 py-3">
              <label className="relative block">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  autoFocus
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar por modelo, descripción o color"
                  className="w-full rounded-lg border border-input bg-background py-2.5 pr-3 pl-9 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                />
              </label>

              <div>
                <p className="mb-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Género
                </p>
                <div className="flex flex-wrap gap-1">
                  {GENEROS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGenero(g)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                        genero === g
                          ? "bg-navy text-white"
                          : "border border-border bg-card text-muted-foreground"
                      }`}
                    >
                      {g === "NA" ? "Unisex" : g}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Color
                </span>
                <select
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary"
                >
                  {colores.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Lista de precios
                </span>
                <div className="flex gap-1.5">
                  <select
                    value={lista}
                    onChange={(e) => setLista(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary"
                  >
                    {LISTAS_PRECIOS.map((l) => (
                      <option key={l.valor} value={l.valor}>
                        {l.valor}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    title="Guardar como lista predeterminada"
                    className="grid w-10 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
                  >
                    <Save className="size-4" />
                  </button>
                </div>
                {lista !== "MENUDEO" && (
                  <p className="mt-1.5 rounded-md border border-warning bg-warning/12 px-2 py-1.5 text-[11px] leading-snug text-warning-foreground">
                    Solo hay precios reales cargados para <strong>MENUDEO</strong>. Los de{" "}
                    {lista} están pendientes de recibir.
                  </p>
                )}
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-muted-foreground">
                <input
                  type="checkbox"
                  checked={descontinuados}
                  onChange={(e) => setDescontinuados(e.target.checked)}
                  className="size-4 accent-[var(--primary)]"
                />
                Incluir descontinuados
              </label>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto border-t border-border">
              {resultados.length === 0 && (
                <p className="px-4 py-6 text-sm text-muted-foreground">Sin resultados.</p>
              )}
              <ul>
                {resultados.map((m) => (
                  <li key={m.modelo}>
                    <button
                      type="button"
                      onClick={() => {
                        setModelo(m);
                        setCantidades({});
                      }}
                      className={`w-full border-b border-border px-4 py-2.5 text-left ${
                        modelo?.modelo === m.modelo ? "bg-brand-50" : "hover:bg-secondary"
                      }`}
                    >
                      <p className="font-mono text-[11px] font-bold text-primary">{m.modelo}</p>
                      <p className="line-clamp-2 text-xs leading-snug text-foreground">
                        {m.descripcion}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {m.color || "—"} · {m.genero || "Unisex"} ·{" "}
                        <span className="font-semibold tabular-nums">
                          {formatoMXN(m.precioMin)}
                          {m.precioMax > m.precioMin && ` – ${formatoMXN(m.precioMax)}`}
                        </span>
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* Tabla de tallas */}
          <section className="flex min-h-0 flex-col">
            {!modelo ? (
              <div className="grid flex-1 place-items-center px-6 text-center">
                <div>
                  <p className="font-display text-base font-semibold text-foreground">
                    Elige un producto
                  </p>
                  <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                    Busca por modelo o descripción y captura las cantidades por talla.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="shrink-0 border-b border-border px-4 py-3 sm:px-5">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-4">
                    {(
                      [
                        ["SKU / Modelo", modelo.modelo],
                        ["Color", modelo.color || "—"],
                        ["Género", modelo.genero || "Unisex"],
                        ["Material", modelo.material || "—"],
                      ] as const
                    ).map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                          {k}
                        </dt>
                        <dd className="truncate font-semibold text-foreground">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 line-clamp-1 text-xs text-muted-foreground">
                    {modelo.descripcion}
                  </p>
                </div>

                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-secondary">
                      <tr>
                        <th className="px-3 py-2 text-left font-bold whitespace-nowrap">Talla</th>
                        <th className="px-2 py-2 text-right font-bold whitespace-nowrap">
                          $ s/IVA
                        </th>
                        <th className="px-2 py-2 text-right font-bold whitespace-nowrap">
                          $ c/IVA
                        </th>
                        {COLS_INVENTARIO.map((c) => (
                          <th
                            key={c.k}
                            title={c.d}
                            className="px-2 py-2 text-right font-bold whitespace-nowrap text-muted-foreground"
                          >
                            {c.t}
                          </th>
                        ))}
                        <th className="px-3 py-2 text-center font-bold whitespace-nowrap">Vta.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {renglones.map((r) => {
                        const cant = cantidades[r.sku] ?? 0;
                        return (
                          <tr
                            key={r.sku}
                            className={`border-b border-border ${cant > 0 ? "bg-brand-50" : ""}`}
                          >
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span className="font-bold text-foreground">{r.talla}</span>
                              <span className="ml-1.5 text-[11px] text-muted-foreground">
                                {ETIQUETA_TALLA.get(r.talla) ?? ""}
                              </span>
                            </td>
                            <td className="px-2 py-2 text-right tabular-nums">
                              {formatoMXN(r.precio)}
                            </td>
                            <td className="px-2 py-2 text-right font-semibold tabular-nums">
                              {formatoMXN(r.precio * (1 + tasaIva))}
                            </td>
                            {COLS_INVENTARIO.map((c) => (
                              <td
                                key={c.k}
                                className="px-2 py-2 text-right text-muted-foreground"
                                title="Inventario en vivo pendiente de conexión al ERP"
                              >
                                —
                              </td>
                            ))}
                            <td className="px-3 py-1.5">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  aria-label={`Quitar una pieza de talla ${r.talla}`}
                                  onClick={() => set(r.sku, cant - 1)}
                                  className="grid size-8 place-items-center rounded-md border border-border bg-card text-muted-foreground"
                                >
                                  <Minus className="size-3.5" strokeWidth={3} />
                                </button>
                                <input
                                  inputMode="numeric"
                                  value={cant || ""}
                                  placeholder="0"
                                  onChange={(e) =>
                                    set(r.sku, Number(e.target.value.replace(/\D/g, "")) || 0)
                                  }
                                  aria-label={`Cantidad de talla ${r.talla}`}
                                  className="w-12 rounded-md border border-input bg-background py-1.5 text-center text-sm font-bold tabular-nums outline-none focus:border-primary"
                                />
                                <button
                                  type="button"
                                  aria-label={`Agregar una pieza de talla ${r.talla}`}
                                  onClick={() => set(r.sku, cant + 1)}
                                  className="grid size-8 place-items-center rounded-md border border-primary bg-primary text-primary-foreground"
                                >
                                  <Plus className="size-3.5" strokeWidth={3} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <p className="border-b border-border bg-warning/10 px-3 py-2 text-[11px] leading-snug text-warning-foreground">
                    Las columnas de inventario (Exi.Alm., Trasp., Progr., Máx, Trans, Planea.)
                    quedan en «—» a propósito: no hay fuente de existencias en vivo conectada
                    todavía y su semántica exacta está pendiente de confirmar.
                  </p>
                </div>

                {/* Atajos de curva */}
                <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border px-4 py-2.5">
                  <span className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                    Curva rápida
                  </span>
                  {[
                    { t: "+1 a todas", n: 1 },
                    { t: "+6 a todas", n: 6 },
                    { t: "Docena", n: 12 },
                  ].map((a) => (
                    <button
                      key={a.t}
                      type="button"
                      onClick={() =>
                        setCantidades((c) => {
                          const n = { ...c };
                          for (const r of renglones) n[r.sku] = (n[r.sku] ?? 0) + a.n;
                          return n;
                        })
                      }
                      className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
                    >
                      {a.t}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCantidades({})}
                    className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-muted-foreground"
                  >
                    Limpiar
                  </button>
                </div>
              </>
            )}
          </section>

          {/* Imagen + resumen */}
          <aside className="hidden border-l border-border bg-secondary/50 px-4 py-4 lg:block">
            <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Imagen
            </p>
            <div className="mt-2 grid aspect-[3/4] place-items-center rounded-xl border border-dashed border-border bg-card">
              <div className="px-3 text-center">
                <ImageOff className="mx-auto size-7 text-muted-foreground" strokeWidth={1.5} />
                <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                  Fotos reales pendientes de cargar
                </p>
              </div>
            </div>

            {modelo && (
              <dl className="mt-4 space-y-2 border-t border-border pt-4 text-xs">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Tallas marcadas</dt>
                  <dd className="font-bold tabular-nums">{marcadas.length}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Piezas</dt>
                  <dd className="font-bold tabular-nums">{piezas}</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-2">
                  <dt className="text-muted-foreground">Importe s/IVA</dt>
                  <dd className="font-bold tabular-nums">{formatoMXN(importe)}</dd>
                </div>
              </dl>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
