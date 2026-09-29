import { recorteDeMangaPara } from "@/lib/manga-de-la-prenda";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Scissors,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { TALLAS } from "@/lib/datos-reales";
import { fotoDe } from "@/lib/fotos";
import {
  clasesConPrendas,
  precioPrenda,
  PRENDAS,
  rangoPrenda,
  type Lista,
  type Prenda,
} from "@/lib/catalogo-oficial";
import { formatoMXN, listaValida } from "@/lib/precios";
import { SemaforoExistencia } from "@/components/SemaforoExistencia";
import { estadoDeCantidad, SIN_VERIFICAR } from "@/lib/existencia";
import { avisoMultiplicador, leerConsulta } from "@/lib/busqueda-rapida";
import { useContador, useSalida } from "@/lib/motion";
import {
  CARGO_RECORTE_MANGA,
  piezasDe,
  subtotalPrendasDe,
  usePedido,
  type Manga,
  type RenglonTalla,
} from "@/lib/pedido-erp";

const ORDEN = new Map<string, number>(TALLAS.map((t) => [t.codigo as string, t.orden]));
const ETIQUETA = new Map<string, string>(
  TALLAS.map((t) => [t.codigo as string, t.etiqueta as string]),
);
const POR_PAGINA = 15;
const CLASES = clasesConPrendas();

export function Paso2Prendas({
  onContinuar,
  onVerCarrito,
  onAtras,
}: {
  /** Al estudio de bordado, con la prenda que se quiere personalizar. */
  onContinuar: (partida?: string) => void;
  /** Abre el carrito: ahí se decide qué lleva bordado y se pasa a pagar. */
  onVerCarrito?: (() => void) | undefined;
  onAtras: () => void;
}) {
  const { encabezado, partidas, agregarPartida, eliminarPartida } = usePedido();
  const [q, setQ] = useState("");
  const [clase, setClase] = useState("Todas");
  const [pagina, setPagina] = useState(0);
  const [abierto, setAbierto] = useState<Prenda | null>(null);
  const lista = listaValida(encabezado.lista);
  /* Atajos del ERP: "12*polo blanca" busca la polo blanca y deja 12 piezas
   * listas para la talla que se toque. */
  const consulta = leerConsulta(q);

  const resultados = useMemo(() => {
    const t = consulta.texto.trim().toLowerCase();
    return PRENDAS.filter((m) => {
      if (clase !== "Todas" && m.clase !== clase) return false;
      /* Lo que la lista del pedido no cotiza no se ofrece. Pero la prenda que
       * la Lista de Precios OFICIAL no cotiza en NINGUNA lista sí se muestra:
       * tiene foto real y existe en el almacén, y esconderla haría creer que
       * no existe. Se ve, se declara y no se puede pedir. */
      if (m.cotizable && !rangoPrenda(m.sku, lista)) return false;
      if (!t) return true;
      return (
        m.sku.toLowerCase().includes(t) ||
        m.descripcion.toLowerCase().includes(t) ||
        m.color.toLowerCase().includes(t) ||
        m.material.toLowerCase().includes(t) ||
        m.manga.toLowerCase().includes(t) ||
        // El ERP escribe la manga como ML o MC dentro de la descripción, y el
        // vendedor la pide como "manga larga". Se aceptan las dos formas.
        (/manga\s*larga|^ml$/.test(t) &&
          (/larga/i.test(m.manga) || /\bML\b|M\/LARGA|MANGA LARGA/i.test(m.descripcion))) ||
        (/manga\s*corta|^mc$/.test(t) &&
          (/corta/i.test(m.manga) || /\bMC\b|M\/CORTA|MANGA CORTA/i.test(m.descripcion)))
      );
      /* Primero lo que se puede vender, y dentro de eso lo que tiene foto:
       * en mostrador se compra viendo, pero no se ofrece lo que no se cobra. */
    }).sort(
      (x, y) =>
        (y.cotizable ? 1 : 0) - (x.cotizable ? 1 : 0) || (y.foto ? 1 : 0) - (x.foto ? 1 : 0),
    );
  }, [consulta.texto, clase, lista]);

  useEffect(() => setPagina(0), [q, clase, lista]);

  /* Resultado unico se abre solo, como en el ERP: un toque menos, y en mostrador
   * los toques se cuentan. Solo con busqueda escrita, para no abrir una ficha
   * cuando el filtro de clase deja una sola prenda por casualidad. */
  useEffect(() => {
    if (consulta.texto.trim().length >= 3 && resultados.length === 1 && !abierto) {
      setAbierto(resultados[0]!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultados, consulta.texto]);

  const paginas = Math.max(1, Math.ceil(resultados.length / POR_PAGINA));
  const visibles = resultados.slice(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA);
  const enCarrito = partidas.reduce((a, p) => a + piezasDe(p), 0);
  const prendasContadas = useContador(resultados.length);

  /* Indicador de chip que SE DESLIZA en vez de saltar de color: se mide el
   * chip activo contra su contenedor y se mueve un rectángulo detrás, no se
   * repinta cada botón. Se vuelve a medir si cambia la categoría o el ancho
   * disponible (la tablet gira, los chips se envuelven distinto). */
  const chipsWrapRef = useRef<HTMLDivElement | null>(null);
  const chipRefs = useRef(new Map<string, HTMLButtonElement>());
  const [indicador, setIndicador] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  useLayoutEffect(() => {
    const medir = () => {
      const wrap = chipsWrapRef.current;
      const btn = chipRefs.current.get(clase);
      if (!wrap || !btn) return;
      const w = wrap.getBoundingClientRect();
      const b = btn.getBoundingClientRect();
      setIndicador({ left: b.left - w.left, top: b.top - w.top, width: b.width, height: b.height });
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [clase]);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {/* El nombre completo (B31): la primera palabra de «CLIENTE DE
           * PRUEBA» o de «UNIFORMES DEL GOLFO» no nombra a nadie. */}
          <h2 className="mt-1 font-display text-2xl font-semibold text-balance text-foreground">
            ¿Qué lleva {encabezado.cliente.trim() || "el cliente"}?
          </h2>
        </div>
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
        {consulta.cantidad != null && (
          <p className="animate-rise mt-1.5 rounded-lg border border-primary/40 bg-brand-50 px-2.5 py-1.5 text-[11px] font-bold text-primary">
            {avisoMultiplicador(consulta.cantidad)}
          </p>
        )}
        <div ref={chipsWrapRef} className="relative mt-2 flex flex-wrap items-center gap-1.5">
          {/* El fondo activo se DESLIZA hacia el chip elegido: no hay salto
           * de color, hay un solo rectángulo navy que viaja. */}
          {indicador && (
            <span
              aria-hidden
              className="pointer-events-none absolute rounded-full bg-navy transition-[left,top,width,height] duration-300 ease-out"
              style={{
                left: indicador.left,
                top: indicador.top,
                width: indicador.width,
                height: indicador.height,
              }}
            />
          )}
          {[{ clase: "Todas", nombre: "Todas", n: PRENDAS.length }, ...CLASES].map((c) => (
            <button
              key={c.clase}
              ref={(el) => {
                if (el) chipRefs.current.set(c.clase, el);
                else chipRefs.current.delete(c.clase);
              }}
              type="button"
              onClick={() => setClase(c.clase)}
              className={`chip-clase press relative z-10 min-h-11 rounded-full px-3.5 py-2 text-xs font-bold transition-colors duration-300 ${
                clase === c.clase
                  ? "text-white"
                  : "border border-border bg-card text-muted-foreground"
              }`}
            >
              {c.nombre}
              <span className="chip-conteo ml-1 opacity-60 tabular-nums">{c.n}</span>
            </button>
          ))}
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {Math.round(prendasContadas)} {Math.round(prendasContadas) === 1 ? "prenda" : "prendas"}
          </span>
        </div>
      </div>

      {partidas.length > 0 && (
        /* Sin marco propio: el tinte de fondo ya la separa del catálogo,
         * y va dentro de la hoja, que ya trae su encuadre. */
        <section className="mt-4 rounded-2xl bg-brand-50/70 p-3 sm:p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-foreground">
            <ShoppingCart className="size-4 text-primary" />
            Carrito
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground tabular-nums">
              {partidas.length} · {enCarrito} {enCarrito === 1 ? "pza" : "pzas"}
            </span>
          </h3>
          <ul className="space-y-2">
            {partidas.map((p) => {
              const foto = fotoDe(p.modelo);
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-xl bg-card px-3 py-2.5">
                  {foto ? (
                    <img
                      src={foto.mini}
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
                      {piezasDe(p)} {piezasDe(p) === 1 ? "pza" : "pzas"} ·{" "}
                      {p.renglones
                        .filter((r) => r.cantidad > 0)
                        .map((r) => `${r.cantidad}×${r.talla}`)
                        .join("  ")}
                    </p>
                  </div>
                  <p className="font-display text-base font-bold tabular-nums text-foreground">
                    {formatoMXN(subtotalPrendasDe(p))}
                  </p>
                  <button
                    type="button"
                    onClick={() => eliminarPartida(p.id)}
                    aria-label={`Quitar ${p.modelo}`}
                    className="press grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-card text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ESTADO VACÍO: Paso1 y Paso3 ya dicen "sin resultados" cuando la
       * búsqueda no encuentra nada; este catálogo se quedaba mudo y
       * dejaba una cuadrícula en blanco sin explicar por qué. */}
      {resultados.length === 0 ? (
        <p className="mt-6 px-5 py-10 text-center text-sm text-muted-foreground">
          Sin prendas para esa búsqueda{clase !== "Todas" ? ` en ${clase}` : ""}. Prueba con otra
          palabra o toca "Todas".
        </p>
      ) : (
        <ul className="rejilla-prendas mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visibles.map((m, i) => {
            const foto = fotoDe(m.foto);
            const rango = rangoPrenda(m.sku, lista);
            return (
              /* Sin aparición por scroll ni escalonada (C7): la tarjeta está
               * donde está desde el primer fotograma. */
              <li key={m.sku}>
                <button
                  type="button"
                  onClick={() => setAbierto(m)}
                  /* Sin marco ni sombra en reposo: la prenda ya va sobre la
                   * hoja, que trae su propio encuadre. La tarjeta solo se
                   * eleva al tocarla (press-card), no antes. */
                  className="tarjeta-prenda press press-card group flex h-full w-full flex-col overflow-hidden rounded-lg text-left"
                >
                  {/* La prenda es lo que se compra: la foto manda. */}
                  <span className="tarjeta-prenda-foto relative block aspect-[4/5] overflow-hidden bg-secondary">
                    {foto ? (
                      <img
                        src={foto.mini}
                        alt={m.descripcion}
                        loading={i < 8 ? "eager" : "lazy"}
                        decoding="async"
                        ref={(el) => {
                          // Si venia en cache ya esta completa: se marca de una.
                          if (el?.complete) el.dataset["cargada"] = "true";
                        }}
                        onLoad={(ev) => {
                          (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
                        }}
                        className="foto-lazy size-full object-cover"
                      />
                    ) : (
                      <span className="grid size-full place-items-center px-3 text-center">
                        <span>
                          <ImageOff
                            className="mx-auto size-7 text-muted-foreground/50"
                            strokeWidth={1.3}
                          />
                          <span className="mt-1.5 block text-[10px] leading-tight text-muted-foreground">
                            Foto pendiente
                          </span>
                        </span>
                      </span>
                    )}
                    {/* Las cuatro vistas ya son la norma (261 modelos), así que
                     * dejaron de ser noticia. Lo que sí hay que avisar desde la
                     * reja es la prenda que no se puede cobrar. */}
                    {!m.cotizable && (
                      <span className="absolute top-2 left-2 rounded bg-warning px-2 py-1 text-[10px] font-medium text-warning-foreground">
                        Sin precio
                      </span>
                    )}
                  </span>
                  <span className="tarjeta-prenda-info flex flex-1 flex-col gap-0.5 px-3 py-2.5">
                    <span className="line-clamp-2 text-[13px] leading-snug font-medium text-foreground">
                      {m.descripcion}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {m.color || m.genero || "Color sin declarar"}
                    </span>
                    <span className="tarjeta-prenda-precio mt-auto pt-1 text-[13px] font-semibold text-foreground">
                      {!m.cotizable ? (
                        <span className="text-warning-foreground">Sin precio confirmado</span>
                      ) : rango ? (
                        rango.max > rango.min ? (
                          `desde ${formatoMXN(rango.min)}`
                        ) : (
                          formatoMXN(rango.min)
                        )
                      ) : (
                        "sin precio en esta lista"
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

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
          className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <ArrowLeft className="size-4" />
          Atrás
        </button>
        {/* EL AVANCE ES EL CARRITO, NO EL BORDADO. Ahí se ve el pedido
         * completo, se marca qué prendas llevan bordado y se pasa a pagar.
         * Bordar sigue a un toque —«Personalizar» en la ficha de la prenda o
         * en el carrito—, pero ya no es el único camino hacia adelante. */}
        <button
          type="button"
          onClick={() => (onVerCarrito ? onVerCarrito() : onContinuar())}
          disabled={partidas.length === 0}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none"
        >
          <ShoppingCart className="size-5" />
          Ver carrito y continuar
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
      </div>

      {abierto && (
        <FichaPrenda
          porAsignar={consulta.cantidad}
          prenda={abierto}
          lista={lista}
          onCerrar={() => setAbierto(null)}
          /* Sin la foto volando al carrito (C19): el aviso de «agregado» es el
           * contador del carrito que cambia y el renglón que aparece en él. */
          onAgregar={(renglones, irABordado) => {
            const id = agregarPartida({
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
            /* «Al carrito» se queda en el catálogo para seguir agregando;
             * solo «Personalizar» abre el estudio, y con ESTA prenda. */
            if (irABordado) onContinuar(id);
          }}
        />
      )}
    </div>
  );
}

/* ── Ficha de producto ───────────────────────────────────────────────────── */

function FichaPrenda({
  porAsignar,
  prenda,
  lista,
  onCerrar,
  onAgregar,
}: {
  prenda: Prenda;
  lista: Lista;
  onCerrar: () => void;
  onAgregar: (r: RenglonTalla[], irABordado: boolean) => void;
  /** Piezas tecleadas con el multiplicador, listas para la talla que se toque. */
  porAsignar: number | null;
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
  useEffect(() => {
    if (!montado) onCerrar();
  }, [montado, onCerrar]);
  const cerrar = () => setAbierto(false);
  /* Manga larga (campo O descripción) Y que el ERP la deje cortar: antes solo
   * se miraba el campo, y la opción salía en 8 playeras que el NT prohíbe y
   * faltaba en 170 camisas/blusas/batas/overoles. `manga-de-la-prenda.ts`. */
  const veredictoManga = recorteDeMangaPara(prenda);
  const esLarga = veredictoManga?.sePuedeCortar ?? false;

  const set = (sku: string, v: number) =>
    setCant((c) => ({ ...c, [sku]: Math.max(0, Math.min(99, v)) }));

  /* EL MULTIPLICADOR DEL BUSCADOR. Es lo único que queda de aquellas burbujas:
   * cuando se tecleó "12*polo" hay doce piezas esperando talla, y la primera
   * que se señale se las lleva completas. De ahí en adelante la cantidad se
   * escribe en el campo de cada talla, que es el único control que quedó. */
  const [usado, setUsado] = useState(false);
  const elegir = (sku: string, valor: number) => {
    if (porAsignar != null && !usado) {
      setUsado(true);
      set(sku, porAsignar);
    } else {
      set(sku, (cant[sku] ?? 0) === valor ? 0 : valor);
    }
  };
  /* LAS TALLAS SE ELIGEN, LUEGO SE ESCRIBEN. Con la corrida completa (28…52)
   * trece renglones con su campo obligaban a bajar hasta la 52. Ahora arriba
   * va una rejilla compacta de tallas y sólo la que se toca despliega su
   * renglón para la cantidad. Una talla con piezas se queda abierta sola; con
   * una sola talla (unitalla) el renglón nace abierto. */
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(() =>
    skus.length === 1 ? new Set([skus[0]!.sku]) : new Set(),
  );
  const [recienAbierta, setRecienAbierta] = useState<string | null>(null);
  const visible = (sku: string) => abiertas.has(sku) || (cant[sku] ?? 0) > 0;
  const conmutarTalla = (sku: string) => {
    if (visible(sku)) {
      setAbiertas((a) => {
        const b = new Set(a);
        b.delete(sku);
        return b;
      });
      set(sku, 0);
      return;
    }
    setAbiertas((a) => new Set(a).add(sku));
    setRecienAbierta(sku);
    /* «12*polo» en el buscador: la primera talla que se toca se lleva las 12. */
    if (porAsignar != null && !usado) elegir(sku, porAsignar);
  };
  const marcadas = skus.filter((s) => (cant[s.sku] ?? 0) > 0);
  const piezas = marcadas.reduce((a, s) => a + (cant[s.sku] ?? 0), 0);
  const prendas = marcadas.reduce((a, s) => a + (cant[s.sku] ?? 0) * s.precio, 0);
  const piezasRecorte = marcadas
    .filter((s) => esLarga && (manga[s.sku] ?? "Original") === "Corta")
    .reduce((a, s) => a + (cant[s.sku] ?? 0), 0);
  const costoRecorte = piezasRecorte * CARGO_RECORTE_MANGA;
  const piezasContadas = useContador(piezas);
  const importeContado = useContador(prendas + costoRecorte);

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
        disponibilidad: SIN_VERIFICAR,
      };
    });

  return (
    <div
      className={`fixed inset-0 z-[60] flex items-end justify-center bg-navy/55 backdrop-blur-sm sm:items-center sm:p-4 ${
        saliendo ? "backdrop-out" : "backdrop-in"
      }`}
    >
      <div
        /* LA BARRA DE ACCIÓN SIEMPRE A LA VISTA (B5). `dvh` y no `vh`: en el
         * iPad, 94vh se mide con la barra del navegador escondida y el pie
         * —«Al carrito» y «Personalizar»— quedaba debajo de ella. */
        className={`flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-card shadow-2xl sm:max-w-4xl sm:rounded-2xl ${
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

        {/* R28 · Cada columna hace su propio scroll (min-h-0 + overflow-y-auto
         * por columna, no en el grid entero): así la ficha del producto —la
         * mitad derecha, con "Cantidad por talla"— queda completa en la
         * primera pantalla desde que se abre, sin que una galería alta de
         * fotos obligue a bajar para encontrarla. */}
        {/* En una columna (teléfono) el scroll es de las dos mitades juntas;
         * en dos, cada una el suyo, y la fila mide exactamente lo que queda
         * entre el encabezado y el pie. */}
        <div className="grid min-h-0 flex-1 overflow-y-auto sm:grid-cols-2 sm:grid-rows-[minmax(0,1fr)] sm:overflow-hidden">
          <div className="min-h-0 border-b border-border p-4 sm:overflow-y-auto sm:border-r sm:border-b-0">
            <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-border bg-secondary">
              {galeria.length > 0 ? (
                <img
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

            {/* Sin marco propio: el renglón divisorio ya distingue cada dato,
             * y esto vive dentro de la ficha, que ya es su propia hoja. */}
            <dl className="mt-3 divide-y divide-border text-xs">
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

          <div className="min-h-0 p-4 sm:overflow-y-auto">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="text-xs font-bold text-foreground">Cantidad por talla</p>
              {piezas > 0 && (
                <p className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                  {piezas} {piezas === 1 ? "pza" : "pzas"}
                </p>
              )}
            </div>

            {/* La prenda que la Lista OFICIAL no cotiza llega hasta aquí con sus
             * cuatro vistas, pero sin un solo renglón de talla: el precio no
             * existe, y un precio que no existe no se estima. Se dice por qué. */}
            {!prenda.cotizable && (
              <p className="mb-3 rounded-lg border border-warning bg-warning/12 px-3 py-2.5 text-[12px] leading-snug text-warning-foreground">
                {prenda.motivoSinPrecio || "Sin precio en la Lista de Precios OFICIAL"}. La foto es
                real; el monto no. No se puede agregar al pedido hasta que el precio entre a la
                lista.
              </p>
            )}

            {/* CORRIDA SIN CONFIRMAR (placeholder honesto). El ERP no trajo las
             * tallas de este modelo: se enseñan todas hasta su último tope de
             * precio, cada una con el precio real de su tramo, y se dice que
             * la existencia de cada talla la confirma el ERP. Ver
             * `corridaSinConfirmar` en catalogo-oficial.ts. */}
            {prenda.corridaSinConfirmar && skus.length > 0 && (
              <p
                data-testid="corrida-sin-confirmar"
                className="mb-2 rounded-lg border border-warning/60 bg-warning/10 px-3 py-2 text-[11px] leading-snug text-warning-foreground"
              >
                <span className="font-bold">Corrida sin confirmar con el ERP.</span> El precio de
                cada talla es real; que el modelo exista en esa talla, revísalo en existencia.
              </p>
            )}

            {/* LA REJILLA DE TALLAS: compacta, toda a la vista. El precio va
             * chico debajo de cada talla porque cambia por tramo. */}
            {skus.length > 1 && (
              <div
                role="group"
                aria-label="Tallas"
                className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5"
              >
                {skus.map((s) => {
                  const n = cant[s.sku] ?? 0;
                  const on = visible(s.sku);
                  return (
                    <button
                      key={s.sku}
                      type="button"
                      data-testid="chip-talla"
                      aria-pressed={on}
                      aria-label={`Talla ${s.talla}${n > 0 ? `, ${n} piezas` : ""}`}
                      onClick={() => conmutarTalla(s.sku)}
                      className={`press relative flex min-h-11 flex-col items-center justify-center rounded-lg border px-1 py-1 leading-none transition-colors ${
                        on
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground"
                      }`}
                    >
                      <span className="text-sm font-bold">{s.talla}</span>
                      <span
                        className={`mt-0.5 text-[9px] tabular-nums ${on ? "text-primary-foreground/80" : "text-muted-foreground"}`}
                      >
                        {formatoMXN(s.precio)}
                      </span>
                      {n > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-success px-1 text-[10px] font-bold tabular-nums text-white">
                          {n}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {skus.length > 1 && !skus.some((s) => visible(s.sku)) && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                Toca una talla para escribir cuántas piezas lleva.
              </p>
            )}

            {/* Sin marco: el tinte de cada renglón marcado ya dice cuál
             * lleva piezas, no hace falta encerrarlas a todas en una caja. */}
            <ul className="mt-2 divide-y divide-border">
              {skus
                .filter((s) => visible(s.sku))
                .map((s) => {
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
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-[11px] tabular-nums text-muted-foreground">
                            {formatoMXN(s.precio)}
                          </span>
                          {/* R1 · La existencia se ve MIENTRAS se captura, no al
                           * intentar guardar como en el ERP.
                           *
                           * El separador va DENTRO de la condición: sin conexión
                           * al inventario el semáforo no dibuja nada, y un punto
                           * medio suelto después del precio era basura visual en
                           * las siete tallas de cada partida. */}
                          {estadoDeCantidad(n, undefined, null) !== "sin-verificar" && (
                            <>
                              <span className="text-[11px] text-muted-foreground/50" aria-hidden>
                                ·
                              </span>
                              <SemaforoExistencia estado={estadoDeCantidad(n, undefined, null)} />
                            </>
                          )}
                          {n > 0 && (
                            <span
                              key={`${s.sku}-${n}`}
                              aria-live="polite"
                              className="flip-num text-[11px] font-bold tabular-nums text-primary"
                            >
                              {n} pza{n === 1 ? "" : "s"}
                            </span>
                          )}
                        </span>
                      </div>

                      {/* LA CANTIDAD SE ESCRIBE. Antes eran diez burbujas del
                       * 1 al 10 más un botón "Más de 10" que abría un campo:
                       * once controles por talla, siete tallas por prenda,
                       * setenta y siete círculos en la misma pantalla. La ficha
                       * se leía como un tablero de bingo y la cantidad —el dato
                       * que de verdad importa— se perdía dentro del ruido.
                       *
                       * Queda un solo campo por talla. `inputMode="numeric"`
                       * abre el teclado grande de la tablet, no el completo, así
                       * que escribir 3 sigue siendo un toque y un número; y 47,
                       * que con burbujas era imposible, ahora cuesta lo mismo.
                       *
                       * El campo mide 44 px de alto porque es la regla dura de
                       * área de toque del proyecto: equivocar la cantidad de una
                       * talla es mandar a bordar piezas de más. */}
                      <div className="flex flex-wrap items-center gap-2 px-3 pb-2.5">
                        <label className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-muted-foreground">
                            Piezas
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={n || ""}
                            placeholder="0"
                            onChange={(e) =>
                              set(s.sku, Number(e.target.value.replace(/\D/g, "")) || 0)
                            }
                            onFocus={(e) => e.currentTarget.select()}
                            ref={(el) => {
                              if (el && recienAbierta === s.sku) {
                                el.focus();
                                setRecienAbierta(null);
                              }
                            }}
                            aria-label={`Cantidad exacta talla ${s.talla}`}
                            className={`h-11 w-20 rounded-lg border-2 bg-card px-2 text-center text-base font-bold tabular-nums outline-none focus:border-primary focus:ring-4 focus:ring-ring/20 ${
                              n > 0
                                ? "border-primary text-foreground"
                                : "border-border text-foreground"
                            }`}
                          />
                        </label>

                        {/* EL MULTIPLICADOR SIGUE VIVO. Cuando se tecleó
                         * "12*polo" en el buscador hay doce piezas esperando
                         * talla: este es el único atajo que queda, y solo
                         * aparece mientras esas piezas no se han colocado.
                         * Es un botón, no una burbuja permanente. */}
                        {porAsignar != null && !usado && n === 0 && (
                          <button
                            type="button"
                            onClick={() => elegir(s.sku, porAsignar)}
                            aria-label={`Agregar pieza talla ${s.talla}, cantidad ${porAsignar}`}
                            className="press min-h-11 rounded-lg border border-primary bg-brand-50 px-3 text-[13px] font-bold tabular-nums text-primary"
                          >
                            Poner {porAsignar} aquí
                          </button>
                        )}

                        {n > 0 && (
                          <button
                            type="button"
                            onClick={() => conmutarTalla(s.sku)}
                            aria-label={`Quitar las piezas de la talla ${s.talla}`}
                            className="press min-h-11 rounded-lg px-2 text-[12px] font-semibold text-muted-foreground underline underline-offset-2"
                          >
                            Quitar
                          </button>
                        )}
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
                              className={`min-h-11 rounded-md border px-2 text-[11px] font-semibold ${
                                m === op
                                  ? "border-primary bg-brand-100 text-primary"
                                  : "border-border bg-card text-muted-foreground"
                              }`}
                            >
                              {op === "Original" ? "Larga (fábrica)" : "Recortar a corta"}
                            </button>
                          ))}
                          {m === "Corta" && veredictoManga?.pideConfirmacion && (
                            <span className="basis-full text-[10px] leading-snug text-warning-foreground">
                              {veredictoManga.motivo}
                            </span>
                          )}
                          {m === "Corta" && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-warning-foreground">
                              <Scissors className="size-3" />+{formatoMXN(CARGO_RECORTE_MANGA)} ×
                              pza
                            </span>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
            </ul>

            {/* Sin un solo renglón de talla no hay curva que cargar: los atajos
             * se esconden en vez de quedarse ahí sin hacer nada. */}
            <div className="mt-2 flex flex-wrap items-center gap-1" hidden={skus.length === 0}>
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
                      /* A las tallas elegidas; sin ninguna, a toda la corrida. */
                      const destino = skus.some((s) => visible(s.sku))
                        ? skus.filter((s) => visible(s.sku))
                        : skus;
                      const out = { ...c };
                      for (const s of destino)
                        out[s.sku] = Math.min(99, (out[s.sku] ?? 0) + (n as number));
                      return out;
                    })
                  }
                  className="press min-h-11 min-w-11 rounded-md border border-border bg-card px-2 text-[11px] font-semibold text-foreground active:border-primary active:text-primary"
                >
                  {t as string}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCant({});
                  setAbiertas(new Set());
                }}
                className="ml-auto min-h-11 px-2 text-[11px] font-semibold text-muted-foreground"
              >
                Limpiar
              </button>
            </div>

            {costoRecorte > 0 && (
              <dl className="mt-2 space-y-1 rounded-xl border border-border bg-secondary/60 px-3 py-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Prendas</dt>
                  <dd className="font-semibold tabular-nums">{formatoMXN(prendas)}</dd>
                </div>
                <div className="flex justify-between text-warning-foreground">
                  <dt>
                    Recorte de manga · {piezasRecorte} {piezasRecorte === 1 ? "pza" : "pzas"}
                  </dt>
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
              {Math.round(piezasContadas)} {Math.round(piezasContadas) === 1 ? "pieza" : "piezas"} ·{" "}
              {marcadas.length} {marcadas.length === 1 ? "talla" : "tallas"}
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-foreground">
              {formatoMXN(importeContado)}
            </p>
          </div>
          <button
            type="button"
            disabled={piezas === 0}
            onClick={() => {
              onAgregar(renglones(), false);
              cerrar();
            }}
            className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ShoppingCart className="size-4" />
            Al carrito
          </button>
          <button
            type="button"
            disabled={piezas === 0}
            onClick={() => onAgregar(renglones(), true)}
            className="touch press cta-primario inline-flex items-center gap-2 rounded-xl px-5 text-base font-bold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
          >
            <Sparkles className="size-5" />
            Personalizar
          </button>
        </footer>
      </div>
    </div>
  );
}
