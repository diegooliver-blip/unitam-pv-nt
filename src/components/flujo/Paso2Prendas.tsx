import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, ImageOff, Minus, Plus, Scissors,
  Search, ShoppingCart, Sparkles, Trash2, X,
} from "lucide-react";
import { TALLAS } from "@/lib/datos-reales";
import { fotoDe } from "@/lib/fotos";
import {
  clasesConPrendas, grupoCoincide, GRUPOS, precioPrenda, PRENDAS, rangoPrenda,
  type Grupo, type Lista, type Prenda,
} from "@/lib/catalogo-oficial";
import { formatoMXN } from "@/lib/precios";
import { useContador, useLlaveDeCambio, useSalida, volarAlCarrito } from "@/lib/motion";
import {
  CARGO_RECORTE_MANGA, piezasDe, usePedido, type Manga, type RenglonTalla,
} from "@/lib/pedido-erp";

const ORDEN = new Map<string, number>(TALLAS.map((t) => [t.codigo as string, t.orden]));
const ETIQUETA = new Map<string, string>(TALLAS.map((t) => [t.codigo as string, t.etiqueta as string]));
const POR_PAGINA = 9;
const CLASES = clasesConPrendas();

export function Paso2Prendas({
  onContinuar,
  onAtras,
}: {
  onContinuar: () => void;
  onAtras: () => void;
}) {
  const { encabezado, partidas, agregarPartida, eliminarPartida } = usePedido();
  const [q, setQ] = useState("");
  const [clase, setClase] = useState("Todas");
  const [pagina, setPagina] = useState(0);
  const [abierto, setAbierto] = useState<Prenda | null>(null);
  const lista = encabezado.lista as Lista;

  const resultados = useMemo(() => {
    const t = q.trim().toLowerCase();
    return GRUPOS.filter((g) => {
      if (clase !== "Todas" && g.clase !== clase) return false;
      // Solo se ofrece lo que sí tiene precio en la lista del pedido.
      if (!g.variantes.some((v) => rangoPrenda(v.sku, lista))) return false;
      return grupoCoincide(g, t);
    });
  }, [q, clase, lista]);

  useEffect(() => setPagina(0), [q, clase, lista]);

  /* Entrada por scroll de las tarjetas que caen fuera del primer pliegue.
   * Se anima una sola vez: al volver a entrar no se re-anima. */
  const observador = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    observador.current = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (e.isIntersecting) {
            (e.target as HTMLElement).dataset["visible"] = "true";
            observador.current?.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    return () => observador.current?.disconnect();
  }, []);
  const registrarRevelado = (el: HTMLElement | null) => {
    if (el && el.classList.contains("al-entrar")) observador.current?.observe(el);
  };

  const paginas = Math.max(1, Math.ceil(resultados.length / POR_PAGINA));
  const visibles = resultados.slice(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA);
  const enCarrito = partidas.reduce((a, p) => a + piezasDe(p), 0);

  /* Curva desde la tarjeta: el 90 % de los pedidos es "n de cada talla", y
   * hacerlo aquí evita abrir el panel una vez por prenda. */
  function agregarCurva(v: Prenda, n: number) {
    const renglones: RenglonTalla[] = v.tallas
      .map((talla) => ({
        sku: `${v.sku}-${talla}`,
        talla,
        cantidad: n,
        precio: precioPrenda(v.sku, talla, lista) ?? 0,
        manga: "Original" as const,
        recorte: false,
        elecciones: {},
      }))
      .filter((r) => r.precio > 0);
    if (renglones.length === 0) return;
    agregarPartida({
      modelo: v.sku,
      descripcion: v.descripcion,
      color: v.color,
      genero: v.genero || "NA",
      material: v.material,
      mangaBase: v.manga,
      lista,
      mc: false,
      renglones,
      costoCintas: 0,
    });
  }
  const prendasContadas = useContador(resultados.length);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.16em] text-primary uppercase">
            Paso 2 de 4
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
            ¿Qué lleva {encabezado.cliente.split(" ")[0] || "el cliente"}?
          </h2>
        </div>
        <p className="text-xs text-muted-foreground sm:text-sm">
          {GRUPOS.length} modelos · {PRENDAS.length} variantes · lista {lista}
        </p>
      </header>

      <div className="sticky top-[4.5rem] z-20 -mx-1 mt-5 bg-background/95 px-1 py-2 backdrop-blur">
        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar: playera, polo, filipina, color, modelo…"
            className="w-full rounded-2xl border border-input bg-card py-4 pr-4 pl-12 text-base font-medium outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
          />
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {[{ clase: "Todas", nombre: "Todas", n: GRUPOS.length }, ...CLASES].map((c) => (
            <button
              key={c.clase}
              type="button"
              onClick={() => setClase(c.clase)}
              className={`press rounded-full px-3 py-2 text-xs font-bold ${
                clase === c.clase
                  ? "bg-navy text-white"
                  : "border border-border bg-card text-muted-foreground"
              }`}
            >
              {c.nombre}
              <span className="ml-1 opacity-60 tabular-nums">{c.n}</span>
            </button>
          ))}
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {Math.round(prendasContadas)} prendas
          </span>
        </div>
      </div>

      {partidas.length > 0 && (
        <section className="mt-4 rounded-2xl border border-primary/30 bg-brand-50/70 p-3 sm:p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-foreground">
            <ShoppingCart className="size-4 text-primary" />
            Carrito
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground tabular-nums">
              {partidas.length} · {enCarrito} pzas
            </span>
          </h3>
          <ul className="space-y-2">
            {partidas.map((p) => {
              const foto = fotoDe(p.modelo);
              return (
                <li
                  key={p.id}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5"
                >
                  {foto ? (
                    <img
                      src={foto.principal}
                      alt=""
                      loading="lazy"
                      className="size-11 shrink-0 rounded-lg border border-border object-cover"
                    />
                  ) : (
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-secondary">
                      <ImageOff className="size-4 text-muted-foreground" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-sm font-bold text-foreground">
                      {p.descripcion}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {piezasDe(p)} pzas ·{" "}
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
                    className="press grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-card text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibles.map((g, i) => (
          <li
            key={g.clase + g.titulo + g.genero}
            className={i < 6 ? "stagger" : "al-entrar"}
            style={{ ["--i" as string]: String(i) }}
            ref={(el) => registrarRevelado(el)}
          >
            <TarjetaGrupo
              grupo={g}
              lista={lista}
              onDetalle={(v) => setAbierto(v)}
              onCurva={(v, n) => agregarCurva(v, n)}
            />
          </li>
        ))}
      </ul>

      {paginas > 1 && (
        <nav
          aria-label="Páginas de prendas"
          className="mt-5 flex items-center justify-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => setPagina((p) => Math.max(0, p - 1))}
            disabled={pagina === 0}
            aria-label="Página anterior"
            className="press grid size-11 place-items-center rounded-xl border border-border bg-card text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="size-5" />
          </button>
          {Array.from({ length: paginas }, (_, i) => i)
            .filter((i) => i === 0 || i === paginas - 1 || Math.abs(i - pagina) <= 1)
            .map((i, idx, arr) => (
              <span key={i} className="flex items-center gap-1.5">
                {idx > 0 && arr[idx - 1] !== i - 1 && (
                  <span className="px-1 text-muted-foreground">…</span>
                )}
                <button
                  type="button"
                  onClick={() => setPagina(i)}
                  aria-current={i === pagina ? "page" : undefined}
                  className={`press size-11 rounded-xl text-sm font-bold tabular-nums ${
                    i === pagina
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-foreground"
                  }`}
                >
                  {i + 1}
                </button>
              </span>
            ))}
          <button
            type="button"
            onClick={() => setPagina((p) => Math.min(paginas - 1, p + 1))}
            disabled={pagina === paginas - 1}
            aria-label="Página siguiente"
            className="press grid size-11 place-items-center rounded-xl border border-border bg-card text-foreground disabled:opacity-40"
          >
            <ChevronRight className="size-5" />
          </button>
        </nav>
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
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none"
        >
          Personalizar el bordado
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
      </div>

      {abierto && (
        <FichaPrenda
          prenda={abierto}
          lista={lista}
          onCerrar={() => setAbierto(null)}
          onAgregar={(renglones, irABordado, origen) => {
            volarAlCarrito(origen);
            agregarPartida({
              modelo: abierto.sku,
              descripcion: abierto.descripcion,
              color: abierto.color,
              genero: abierto.genero || "NA",
              material: abierto.material,
              mangaBase: abierto.manga,
              lista,
              mc: false,
              renglones,
              costoCintas: 0,
            });
            setAbierto(null);
            if (irABordado) onContinuar();
          }}
        />
      )}
    </div>
  );
}

/* ── Ficha de producto ───────────────────────────────────────────────────── */

function FichaPrenda({
  prenda,
  lista,
  onCerrar,
  onAgregar,
}: {
  prenda: Prenda;
  lista: Lista;
  onCerrar: () => void;
  onAgregar: (r: RenglonTalla[], irABordado: boolean, origen: HTMLElement | null) => void;
}) {
  const modelo = prenda;
  const foto = fotoDe(prenda.foto);
  const galeria = useMemo(() => {
    if (!foto) return [] as ReadonlyArray<readonly [string, string]>;
    return foto.vistas.length > 0 ? foto.vistas : ([["Frente", foto.principal]] as const);
  }, [foto]);
  const [vista, setVista] = useState(0);

  /* Un renglón por talla, con el precio del tramo que le toca en esta lista. */
  const skus = useMemo(
    () =>
      prenda.tallas
        .map((talla) => ({
          sku: `${prenda.sku}-${talla}`,
          talla,
          precio: precioPrenda(prenda.sku, talla, lista) ?? 0,
        }))
        .filter((r) => r.precio > 0)
        .sort((x, y) => (ORDEN.get(x.talla) ?? 99) - (ORDEN.get(y.talla) ?? 99)),
    [prenda, lista],
  );

  const [cant, setCant] = useState<Record<string, number>>({});
  const [manga, setManga] = useState<Record<string, Manga>>({});
  /* Salida real de la hoja: el nodo vive lo que dura la animación. */
  const [abierto, setAbierto] = useState(true);
  const { montado, saliendo } = useSalida(abierto);
  const fotoRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!montado) onCerrar();
  }, [montado, onCerrar]);
  const cerrar = () => setAbierto(false);
  const esLarga = /larga/i.test(prenda.manga);

  const set = (sku: string, v: number) =>
    setCant((c) => ({ ...c, [sku]: Math.max(0, Math.min(99, v)) }));

  const marcadas = skus.filter((s) => (cant[s.sku] ?? 0) > 0);
  const piezas = marcadas.reduce((a, s) => a + (cant[s.sku] ?? 0), 0);
  const prendas = marcadas.reduce((a, s) => a + (cant[s.sku] ?? 0) * s.precio, 0);
  const piezasRecorte = marcadas
    .filter((s) => esLarga && (manga[s.sku] ?? "Original") === "Corta")
    .reduce((a, s) => a + (cant[s.sku] ?? 0), 0);
  const costoRecorte = piezasRecorte * CARGO_RECORTE_MANGA;
  const piezasContadas = useContador(piezas);
  const importeContado = useContador(prendas + costoRecorte);
  const llaveListo = useLlaveDeCambio(piezas > 0);

  const renglones = (): RenglonTalla[] =>
    marcadas.map((s) => {
      const m = manga[s.sku] ?? "Original";
      return {
        sku: s.sku,
        talla: s.talla,
        cantidad: cant[s.sku] ?? 0,
        precio: s.precio,
        manga: m,
        recorte: esLarga && m === "Corta",
        elecciones: {},
      };
    });

  return (
    <div
      className={`fixed inset-0 z-[60] flex items-end justify-center bg-navy/55 backdrop-blur-sm sm:items-center sm:p-4 ${
        saliendo ? "backdrop-out" : "backdrop-in"
      }`}
    >
      <div
        className={`flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-2xl bg-card shadow-2xl sm:max-w-4xl sm:rounded-2xl ${
          saliendo ? "sheet-down" : "sheet-up"
        }`}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-3.5">
          <h3 className="line-clamp-2 font-display text-base leading-snug font-semibold text-foreground">
            {modelo.descripcion}
          </h3>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar"
            className="touch grid shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 overflow-y-auto sm:grid-cols-2">
          <div className="border-b border-border p-4 sm:border-r sm:border-b-0">
            <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-border bg-secondary">
              {galeria.length > 0 ? (
                <img
                  ref={fotoRef}
                  src={galeria[vista]![1]}
                  alt={`${modelo.descripcion} — ${galeria[vista]![0]}`}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center px-6 text-center">
                  <div>
                    <ImageOff
                      className="mx-auto size-8 text-muted-foreground/60"
                      strokeWidth={1.3}
                    />
                    <p className="mt-2 text-xs text-muted-foreground">Foto real pendiente</p>
                  </div>
                </div>
              )}
            </div>

            {galeria.length > 1 && (
              <div className="mt-2 flex gap-2">
                {galeria.map((v, i) => (
                  <button
                    key={v[0]}
                    type="button"
                    onClick={() => setVista(i)}
                    aria-label={v[0]}
                    className={`press aspect-[3/4] w-16 overflow-hidden rounded-lg border-2 ${
                      i === vista ? "border-primary" : "border-border"
                    }`}
                  >
                    <img src={v[1]} alt="" loading="lazy" className="size-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <dl className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border text-xs">
              {(
                [
                  ["SKU", prenda.sku],
                  ["Color", prenda.color || "Sin registrar"],
                  ["Género", prenda.genero || "Unisex"],
                  ["Material", prenda.material || "Sin registrar"],
                  ["Manga de fábrica", prenda.manga || "Sin registrar"],
                  ["Lista de precios", lista],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 px-3 py-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="truncate font-semibold text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="p-4">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="text-xs font-bold text-foreground">Cantidad por talla</p>
              {piezas > 0 && (
                <p className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                  {piezas} pzas
                </p>
              )}
            </div>

            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {skus.map((s) => {
                const n = cant[s.sku] ?? 0;
                const m = manga[s.sku] ?? "Original";
                return (
                  <li
                    key={s.sku}
                    className={`transition-colors duration-200 ${n > 0 ? "bg-brand-50/70" : "bg-card"}`}
                  >
                    <div className="flex items-center gap-3 px-3 py-2">
                      <span className="w-16 shrink-0">
                        <span className="block text-sm leading-none font-bold text-foreground">
                          {s.talla}
                        </span>
                        <span className="block text-[10px] leading-tight text-muted-foreground">
                          {ETIQUETA.get(s.talla)}
                        </span>
                      </span>
                      <span className="flex-1 text-[11px] tabular-nums text-muted-foreground">
                        {formatoMXN(s.precio)}
                      </span>
                      <span className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => set(s.sku, n - 1)}
                          disabled={n === 0}
                          aria-label={`Quitar pieza talla ${s.talla}`}
                          className="press grid size-7 place-items-center rounded-md text-muted-foreground active:bg-secondary disabled:opacity-25"
                        >
                          <Minus className="size-3.5" strokeWidth={2.5} />
                        </button>
                        <input
                          key={`${s.sku}-${n}`}
                          inputMode="numeric"
                          value={n || ""}
                          placeholder="0"
                          onChange={(e) =>
                            set(s.sku, Number(e.target.value.replace(/\D/g, "")) || 0)
                          }
                          aria-label={`Piezas talla ${s.talla}`}
                          className={`flip-num w-10 rounded-md border-0 bg-transparent py-1 text-center text-sm font-bold outline-none focus:bg-card focus:ring-1 focus:ring-primary ${
                            n > 0 ? "text-foreground" : "text-muted-foreground"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => set(s.sku, n + 1)}
                          aria-label={`Agregar pieza talla ${s.talla}`}
                          className="press grid size-7 place-items-center rounded-md text-primary active:bg-brand-100"
                        >
                          <Plus className="size-3.5" strokeWidth={2.5} />
                        </button>
                      </span>
                    </div>

                    {/* Manga por talla: aparece solo si esa talla lleva piezas */}
                    {n > 0 && esLarga && (
                      <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2">
                        <span className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                          Manga
                        </span>
                        {(["Original", "Corta"] as const).map((op) => (
                          <button
                            key={op}
                            type="button"
                            onClick={() => setManga((c) => ({ ...c, [s.sku]: op }))}
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                              m === op
                                ? "border-primary bg-brand-100 text-primary"
                                : "border-border bg-card text-muted-foreground"
                            }`}
                          >
                            {op === "Original" ? "Larga (fábrica)" : "Recortar a corta"}
                          </button>
                        ))}
                        {m === "Corta" && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-warning-foreground">
                            <Scissors className="size-3" />+{formatoMXN(CARGO_RECORTE_MANGA)} × pza
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="mt-2 flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                Curva
              </span>
              {[
                ["+1", 1],
                ["+6", 6],
                ["Docena", 12],
              ].map(([t, n]) => (
                <button
                  key={t as string}
                  type="button"
                  onClick={() =>
                    setCant((c) => {
                      const out = { ...c };
                      for (const s of skus)
                        out[s.sku] = Math.min(99, (out[s.sku] ?? 0) + (n as number));
                      return out;
                    })
                  }
                  className="press rounded-md border border-border bg-card px-2 py-1 text-[11px] font-semibold text-foreground active:border-primary active:text-primary"
                >
                  {t as string}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCant({})}
                className="ml-auto px-1 py-1 text-[11px] font-semibold text-muted-foreground"
              >
                Limpiar
              </button>
            </div>

            <div className="disclose mt-3" data-abierto={marcadas.length > 0}>
              <div className="rounded-xl border border-primary/30 bg-brand-50/70 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-foreground">
                  <Sparkles className="size-3.5 text-primary" />
                  Cada talla puede llevar sus propios logotipos
                </p>
                <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                  En el siguiente paso eliges los bordados talla por talla: las{" "}
                  {marcadas[0]?.talla ?? "primeras"} pueden llevar unos logotipos y las demás
                  otros.
                </p>
              </div>
            </div>

            {costoRecorte > 0 && (
              <dl className="mt-2 space-y-1 rounded-xl border border-border bg-secondary/60 px-3 py-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Prendas</dt>
                  <dd className="font-semibold tabular-nums">{formatoMXN(prendas)}</dd>
                </div>
                <div className="flex justify-between text-warning-foreground">
                  <dt>Recorte de manga · {piezasRecorte} pzas</dt>
                  <dd className="font-semibold tabular-nums">{formatoMXN(costoRecorte)}</dd>
                </div>
              </dl>
            )}

            <p className="mt-2 rounded-lg border border-warning bg-warning/12 px-2.5 py-2 text-[11px] leading-snug text-warning-foreground">
              Existencias en vivo pendientes de conectar al ERP.
            </p>
          </div>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center gap-2.5 border-t border-border px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase tabular-nums">
              {Math.round(piezasContadas)} piezas · {marcadas.length} tallas
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-foreground">
              {formatoMXN(importeContado)}
            </p>
          </div>
          <button
            key={`carrito${llaveListo}`}
            type="button"
            disabled={piezas === 0}
            onClick={() => {
              onAgregar(renglones(), false, fotoRef.current);
              cerrar();
            }}
            className={`touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-45 ${
              piezas > 0 ? "sheen-once" : ""
            }`}
          >
            <ShoppingCart className="size-4" />
            Al carrito
          </button>
          <button
            key={`pers${llaveListo}`}
            type="button"
            disabled={piezas === 0}
            onClick={() => onAgregar(renglones(), true, fotoRef.current)}
            className={`touch press cta-primario inline-flex items-center gap-2 rounded-xl px-5 text-base font-bold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground ${
              piezas > 0 ? "sheen-once" : ""
            }`}
          >
            <Sparkles className="size-5" />
            Personalizar
          </button>
        </footer>
      </div>
    </div>
  );
}


/* ── Tarjeta de modelo, con sus colores y sus curvas ────────────────────── */

const CURVAS = [1, 6, 12] as const;

function TarjetaGrupo({
  grupo,
  lista,
  onDetalle,
  onCurva,
}: {
  grupo: Grupo;
  lista: Lista;
  onDetalle: (v: Prenda) => void;
  onCurva: (v: Prenda, n: number) => void;
}) {
  const conPrecio = grupo.variantes.filter((v) => rangoPrenda(v.sku, lista));
  const [i, setI] = useState(0);
  const v = conPrecio[Math.min(i, conPrecio.length - 1)] ?? grupo.variantes[0]!;
  const foto = fotoDe(v.foto);
  const rango = rangoPrenda(v.sku, lista);

  return (
    <article className="surface press-card flex h-full gap-3 overflow-hidden rounded-lg p-2.5">
      <button
        type="button"
        onClick={() => onDetalle(v)}
        aria-label={`Ver ${grupo.titulo}`}
        className="relative block w-24 shrink-0 overflow-hidden rounded-md bg-secondary sm:w-28"
      >
        <span className="block aspect-[3/4]">
          {foto ? (
            <img
              src={foto.principal}
              alt={grupo.titulo}
              loading="lazy"
              onLoad={(ev) => {
                (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
              }}
              className="foto-lazy size-full object-cover"
            />
          ) : (
            <span className="grid size-full place-items-center">
              <ImageOff className="size-5 text-muted-foreground/60" strokeWidth={1.4} />
            </span>
          )}
        </span>
      </button>

      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" onClick={() => onDetalle(v)} className="text-left">
          <p className="line-clamp-2 text-[13px] leading-snug font-medium text-foreground">
            {grupo.titulo}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {grupo.genero || "Unisex"}
            {grupo.material && ` · ${grupo.material}`} · {v.tallas.length} tallas
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{v.sku}</p>
        </button>

        {/* Muestras de color: una tarjeta por modelo, no por color. */}
        {conPrecio.length > 1 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {conPrecio.slice(0, 8).map((c, k) => (
              <button
                key={c.sku}
                type="button"
                title={c.color || c.sku}
                onClick={() => setI(k)}
                className={`press size-5 rounded-full border-2 ${
                  k === i ? "border-azure" : "border-border"
                }`}
                style={{ backgroundColor: colorCss(c.color) }}
              >
                <span className="sr-only">{c.color || c.sku}</span>
              </button>
            ))}
            {conPrecio.length > 8 && (
              <span className="text-[10px] text-muted-foreground">+{conPrecio.length - 8}</span>
            )}
          </div>
        )}
        {conPrecio.length > 1 && (
          <p className="mt-0.5 text-[10px] text-muted-foreground">{v.color || "—"}</p>
        )}

        <p className="mt-1 text-xs font-semibold text-foreground">
          {rango
            ? rango.max > rango.min
              ? `${formatoMXN(rango.min)} – ${formatoMXN(rango.max)}`
              : formatoMXN(rango.min)
            : "sin precio en esta lista"}
        </p>

        {/* Curvas donde de verdad se usan: en la tarjeta. */}
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-2">
          {CURVAS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onCurva(v, n)}
              className="press min-h-11 flex-1 rounded-md border border-border bg-card px-2 text-xs font-semibold text-foreground active:border-azure active:bg-azure-soft"
            >
              {n === 12 ? "Docena" : `+${n}`}
              <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                c/talla
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onDetalle(v)}
            className="press grid min-h-11 w-11 place-items-center rounded-md border border-border bg-card text-muted-foreground"
            aria-label="Capturar cantidades por talla"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

/** Color aproximado para la muestra. Los nombres son del ERP y no traen hex;
 * lo que no se reconoce sale en gris con su nombre en el título. */
const COLORES: Record<string, string> = {
  BLANCO: "#ffffff",
  NEGRO: "#111111",
  "AZUL MARINO": "#0f2a4d",
  "AZUL REY": "#1d4ed8",
  "AZUL CELESTE": "#7dd3fc",
  "AZUL ACERO": "#3f6f9a",
  "AZUL STONE": "#5b7fa6",
  ROJO: "#b42318",
  VINO: "#6d1a2c",
  VERDE: "#15803d",
  "VERDE OLIVO": "#5b6b34",
  "VERDE MILITAR": "#4b5320",
  GRIS: "#8b94a1",
  "GRIS OSCURO": "#4a5666",
  "GRIS HEATHER": "#a8b0bb",
  "GRIS JASPE": "#9aa3af",
  "GRIS GRAFITO": "#3f4652",
  BEIGE: "#d8cbb3",
  ARENA: "#cbb994",
  KAKI: "#b3a06a",
  "KAKI OSCURO": "#8a7a4c",
  PERLA: "#eceff3",
  "ROSA CLARO": "#f3c3d0",
  AMARILLO: "#f5c518",
  "AMARILLO NEON": "#d8f000",
  NARANJA: "#e8721e",
  "CAFE": "#6b4a2f",
  "CAFE CLARO": "#9a7550",
  ORO: "#c8a24a",
  MORADO: "#6b3fa0",
  TURQUESA: "#1fa8a0",
  "AZUL TURQUESA": "#1c8fa8",
};

function colorCss(nombre: string): string {
  const n = (nombre || "").trim().toUpperCase();
  if (COLORES[n]) return COLORES[n]!;
  for (const k of Object.keys(COLORES)) {
    if (n.includes(k)) return COLORES[k]!;
  }
  return "#c9ced6";
}
