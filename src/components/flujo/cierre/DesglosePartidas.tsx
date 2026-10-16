import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { MuestraEnTela } from "@/components/erp/bordado/portal/MuestraEnTela";
import { EditorDePartida } from "@/components/EditorDePartida";
import { llevaBordado, tieneBordadoDefinido } from "@/lib/bordado-para-todas";
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Scissors,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { SIN_COSTO, bordadosDeRenglon, type Partida } from "@/lib/calculo";
import { bordaLaManga, seRecortaLaManga } from "@/lib/manga-del-renglon";
import { fotoDe } from "@/lib/fotos";
import { nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import { arteAlNtDe } from "@/lib/imagen-al-nt";
import { formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";
import { RenglonesDePrenda } from "./NotaDeCobro";
import { LogotiposPorPrenda } from "./LogotiposPorPrenda";
import { CuatroVistasDeLaPrenda } from "./CuatroVistasDeLaPrenda";

/* EL PEDIDO DEL CIERRE, EDITABLE EN SU LUGAR (Diego, 2026-10-06 — bloqueado en
 * docs/DEFINIDO-POR-DIEGO.md). Cada prenda trae desplegadas sus opciones como
 * en el carrito: tallas y piezas, «Agregar talla», modelo y lista
 * (`EditorDePartida`), Lleva/Sin bordado (`InterruptorBordado`), «Cortar
 * manga» y quitar la prenda. Debajo, su nota de cobro. Los montos siguen
 * saliendo de la nota de cobro (`presentacionDeCobro`), que lee el motor y
 * cuadra con el servidor; aquí no se calcula nada.
 *
 * La lista del encabezado ya se dice una vez en el resumen; por partida sólo
 * se nombra cuando es OTRA lista. */
/** La foto es botón sólo si hay foto que abrir; si no, una caja. */
function Contenedor({
  type,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { "data-testid"?: string }) {
  return type ? (
    <button type={type} {...props} />
  ) : (
    <span {...(props as React.HTMLAttributes<HTMLSpanElement>)} />
  );
}

export function DesglosePartidas(_props: {
  /** Ya no se usa aquí: editar el bordado vive SÓLO en el carrito (Diego,
   *  2026-10-16). Se conserva la firma para no tocar a quien la monta. */
  onIrBordado?: ((partidaId?: string) => void) | undefined;
}) {
  const { partidas, folio, encabezado, opciones, totales, eliminarPartida } = usePedido();
  /** La partida cuyas 4 vistas están abiertas (función premium, 2026-10-13). */
  const [vistasDe, setVistasDe] = useState<string | null>(null);
  const abierta = partidas.find((x) => x.id === vistasDe) ?? null;
  const fotoAbierta = abierta ? fotoDe(abierta.modelo) : null;
  /* La nota se calcula una vez por cambio del pedido, no por cada paso del
   * carrusel: deslizar no mueve dinero. */
  const nota = useMemo(
    () =>
      presentacionDeCobro({
        partidas,
        opciones,
        totales,
        digitalizaciones: cargosDeDigitalizacion(partidas),
      }),
    [partidas, opciones, totales],
  );
  /* EL CARRUSEL (Diego, 2026-10-16): una partida a la vez, con flechas,
   * deslizando con el dedo (scroll-snap nativo) y su indicador. Todas las
   * partidas siguen en el DOM: un toque o una prueba que busque algo dentro de
   * otra partida la trae a la vista sola (el navegador desplaza la pista). */
  const pista = useRef<HTMLUListElement>(null);
  const [activa, setActiva] = useState(0);
  const total = partidas.length;
  const actual = Math.min(activa, Math.max(0, total - 1));
  /* EL PRIMER PINTADO SÓLO TRAE LA PARTIDA QUE SE VE (rendimiento,
   * 2026-10-16). Las demás pintan su encabezado de inmediato y su contenido
   * pesado —editor, logotipos, muestras en tela y nota— en cuanto el
   * navegador queda libre, en una transición que React puede interrumpir si
   * llega un toque. Siguen en el DOM; sólo cambia CUÁNDO se arman. */
  const [todas, setTodas] = useState(false);
  useEffect(() => {
    if (todas) return;
    const listo = () => startTransition(() => setTodas(true));
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(listo, { timeout: 600 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(listo, 120);
    return () => window.clearTimeout(id);
  }, [todas]);
  const hacia = useRef<number | null>(null);
  const ir = useCallback((i: number) => {
    const el = pista.current;
    if (!el) return;
    const destino = Math.max(0, Math.min(i, el.children.length - 1));
    const suave = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    /* Mientras la pista viaja hacia `destino`, las partidas que cruza no se
     * marcan una por una: el resaltado iba y venía y cada paso repintaba. */
    hacia.current = destino;
    el.scrollTo({ left: destino * el.clientWidth, behavior: suave ? "smooth" : "auto" });
    setActiva(destino);
  }, []);
  const alDeslizar = () => {
    const el = pista.current;
    if (!el || el.clientWidth === 0) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (hacia.current !== null) {
      if (i !== hacia.current) return;
      hacia.current = null;
    }
    if (i !== activa) setActiva(i);
  };
  return (
    <>
      {abierta && fotoAbierta && (
        <CuatroVistasDeLaPrenda
          partida={abierta}
          foto={fotoAbierta}
          titulo={abierta.descripcion}
          onCerrar={() => setVistasDe(null)}
        />
      )}
      {total > 1 && <MiniPedido activa={actual} onElegir={ir} />}
      <div
        className="cierre-carrusel"
        role="region"
        aria-roledescription="carrusel"
        aria-label="Prendas del pedido"
      >
        {total > 1 && (
          <div className="cierre-carrusel__barra">
            <button
              type="button"
              className="cierre-carrusel__flecha press"
              onClick={() => ir(actual - 1)}
              disabled={actual === 0}
              aria-label="Partida anterior"
              data-testid="carrusel-anterior"
            >
              <ChevronLeft className="size-6" aria-hidden />
            </button>
            <div className="cierre-carrusel__puntos">
              <span className="sr-only" aria-live="polite">
                Partida {actual + 1} de {total}
              </span>
              {partidas.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`Ir a la partida ${i + 1}`}
                  aria-current={i === actual ? "true" : undefined}
                  onClick={() => ir(i)}
                  className="cierre-carrusel__punto sin-minimo"
                />
              ))}
              <span className="cierre-carrusel__cuenta" aria-hidden>
                {actual + 1} / {total}
              </span>
            </div>
            <button
              type="button"
              className="cierre-carrusel__flecha press"
              onClick={() => ir(actual + 1)}
              disabled={actual >= total - 1}
              aria-label="Partida siguiente"
              data-testid="carrusel-siguiente"
            >
              <ChevronRight className="size-6" aria-hidden />
            </button>
          </div>
        )}
        <ul
          ref={pista}
          onScroll={alDeslizar}
          className="cierre-prendas cierre-carrusel__pista"
          data-testid="cierre-carrusel"
        >
          {partidas.map((p, iP) => (
            <Diapositiva
              key={p.id}
              partida={p}
              iP={iP}
              diferida={!todas && iP !== actual}
              total={total}
              renglon={nota.prendas.find((x) => x.id === p.id)}
              folio={folio}
              listaDelEncabezado={encabezado.lista}
              onVerVistas={setVistasDe}
              onQuitar={eliminarPartida}
            />
          ))}
        </ul>
      </div>
    </>
  );
}

/* UNA PARTIDA DEL CARRUSEL, MEMORIZADA (Diego, 2026-10-16: «el resumen está
 * SÚPER lento»). Deslizar el carrusel cambia la partida activa y antes eso
 * volvía a pintar TODAS las partidas —su editor, sus logotipos, sus muestras y
 * su nota—. Ahora sólo cambia lo que de verdad cambió: una partida se vuelve a
 * pintar cuando cambian sus datos o su renglón de la nota, no por moverse. */
type RenglonDeNota = ReturnType<typeof presentacionDeCobro>["prendas"][number];
const Diapositiva = memo(function Diapositiva({
  partida: p,
  iP,
  total,
  renglon,
  folio,
  listaDelEncabezado,
  onVerVistas,
  onQuitar,
  diferida,
}: {
  partida: Partida;
  iP: number;
  total: number;
  renglon: RenglonDeNota | undefined;
  folio: string | null;
  listaDelEncabezado: string;
  onVerVistas: (id: string) => void;
  onQuitar: (id: string) => void;
  /** Todavía no se arma su contenido pesado (ver `todas` arriba). */
  diferida: boolean;
}) {
  const foto = fotoDe(p.modelo);
  /* LA MUESTRA EN TELA: un retazo del color de ESTA prenda con cada
   * logotipo distinto ya bordado encima. El mismo logo en varias
   * posiciones o tallas es una sola muestra. */
  const artes = new Map<string, string>();
  for (const r of p.renglones)
    for (const bo of Object.values(r.elecciones)) {
      if (bo.modo !== "imagen" || !(bo.logo || bo.logoNombre)) continue;
      /* LA ELEGIDA (Diego, 2026-10-07): la muestra enseña la imagen
       * del circulito, tal cual (`arteAlNtDe`). */
      const src =
        arteAlNtDe(bo).png ??
        (bo.arteDelCliente && bo.logoNombre.startsWith("data:")
          ? bo.logoNombre
          : bo.logo.trim()
            ? urlArteLogo(bo.logo)
            : "");
      if (src && !artes.has(src)) artes.set(src, nombreDeLogo(bo.logo, bo.logoNombre));
    }
  return (
    <li
      className="cierre-prenda cierre-carrusel__diapositiva surface rounded-2xl px-5 py-5"
      data-testid="cierre-prenda"
      aria-roledescription="partida"
      aria-label={`Partida ${iP + 1} de ${total}`}
      style={{ ["--i" as string]: String(iP) }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {/* La foto real de la prenda: el cliente reconoce lo que
           * pidió por la imagen, no por el modelo de 13 caracteres. */}
          <Contenedor
            {...(foto
              ? {
                  type: "button" as const,
                  onClick: () => onVerVistas(p.id),
                  "aria-label": `Ver las 4 vistas de ${renglon?.titulo ?? p.descripcion} con sus logotipos`,
                  "data-testid": "abrir-cuatro-vistas",
                  className:
                    "press group relative block w-20 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary transition-shadow hover:border-azure hover:shadow-md",
                }
              : {
                  className:
                    "block w-20 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary",
                })}
          >
            <span className="block aspect-[3/4]">
              {foto ? (
                <img
                  src={foto.mini}
                  alt=""
                  ref={(el) => {
                    if (el?.complete) el.dataset["cargada"] = "true";
                  }}
                  onLoad={(ev) => {
                    (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
                  }}
                  className="foto-lazy size-full object-contain"
                />
              ) : (
                <span className="grid size-full place-items-center">
                  <ImageOff className="size-4 text-muted-foreground/60" />
                </span>
              )}
            </span>
            {foto && (
              /* PREMIUM: la foto abre las 4 vistas con los logotipos. */
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-navy/85 py-0.5 text-[10px] font-semibold text-white">
                <Sparkles className="size-3" aria-hidden />4 vistas
              </span>
            )}
          </Contenedor>
          <div className="min-w-0">
            {/* En lenguaje del cliente; la clave del modelo, en letra chica. */}
            <p className="text-base leading-snug font-bold text-foreground">
              {renglon?.titulo ?? p.descripcion}
            </p>
            <p className="nota-cobro__clave mt-0.5 text-[11px]">
              {p.modelo}
              {p.lista !== listaDelEncabezado && <> · lista {p.lista}</>}
            </p>
            {folio && (
              <EstadoDelBordado lleva={llevaBordado(p)} definido={tieneBordadoDefinido(p)} />
            )}
          </div>
        </div>
        <div className="flex items-start gap-3">
          {renglon && (
            <p className="text-right">
              <span className="block font-display text-xl font-bold tabular-nums text-foreground">
                {formatoMXN(renglon.importe)}
              </span>
              <span className="block text-xs text-muted-foreground">prendas y bordados</span>
            </p>
          )}
          {!folio && <QuitarPrenda partida={p} onQuitar={() => onQuitar(p.id)} />}
        </div>
      </div>

      {/* Lo pesado de la partida, cuando ya le toca armarse (`diferida`). */}
      {!diferida && (
        <>
          {/* LAS OPCIONES DE LA PRENDA, DESPLEGADAS: lo mismo que el carrito. */}
          {!folio && (
            <div className="cierre-prenda__editar" data-testid="cierre-prenda-editar">
              <EditorDePartida partida={p} />
              {seRecortaLaManga(p.modelo) && <CortarManga partida={p} />}
              {/* «Personalizar / Editar bordado» ya no va aquí (Diego,
               * 2026-10-16: «quítalo de ahí y sólo ponlo en el carrito»). */}
              <LogotiposPorPrenda partida={p} />
              {/* «Datos del logotipo nuevo» ya no va aquí (Diego, 2026-10-14:
               * «se ve muy amontonado»). Descripción y tela se capturan en el
               * paso 3, en «Telas de muestra» al final y en «Falta capturar»
               * de «Simular envío»; ningún dato se pierde. */}
            </div>
          )}

          {artes.size > 0 && (
            <div className="mt-3 flex flex-wrap gap-3" data-testid="muestras-en-tela">
              {[...artes].map(([src, nombre]) => (
                <MuestraEnTela
                  key={src}
                  arte={src}
                  /* La elegida ya es lo que se ve: sin puntada encima. */
                  pintarPuntada={false}
                  nombreLogo={nombre}
                  colorPrenda={p.color}
                  fotoPrenda={foto?.mini ?? null}
                />
              ))}
            </div>
          )}

          {/* LA NOTA DE COBRO DE ESTA PRENDA: tallas y piezas, y sangrados
           * debajo sus bordados con «c/u × piezas» y sus cargos. Los montos
           * vienen de `presentacionDeCobro`, que cuadra con el servidor. */}
          {renglon && <RenglonesDePrenda prenda={renglon} />}
        </>
      )}
    </li>
  );
});

/* LA MINI VERSIÓN DEL PEDIDO (Diego, 2026-10-16): arriba del carrusel, una
 * tarjeta compacta por partida (prenda y tallas×piezas). Un resaltado se
 * desliza a la partida que el carrusel enseña; tocar una tarjeta lleva el
 * carrusel a ella. Sólo presentación: no hay montos aquí. */
function MiniPedido({ activa, onElegir }: { activa: number; onElegir: (i: number) => void }) {
  const { partidas } = usePedido();
  const caja = useRef<HTMLOListElement>(null);
  const [marco, setMarco] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const medir = () => {
      const el = caja.current?.children[activa] as HTMLElement | undefined;
      if (!el) return;
      setMarco({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [activa, partidas.length]);
  return (
    <nav aria-label="Tu pedido en corto" className="mini-pedido" data-testid="mini-pedido">
      {marco && (
        <span
          aria-hidden
          className="mini-pedido__resaltado"
          style={{
            transform: `translate(${marco.x}px, ${marco.y}px)`,
            width: marco.w,
            height: marco.h,
          }}
        />
      )}
      <ol ref={caja} className="mini-pedido__lista">
        {partidas.map((p, i) => {
          const tallas = p.renglones.filter((r) => r.cantidad > 0);
          const piezas = tallas.reduce((n, r) => n + r.cantidad, 0);
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onElegir(i)}
                aria-current={i === activa ? "true" : undefined}
                data-testid="mini-pedido-partida"
                className="mini-pedido__partida press"
              >
                <span className="mini-pedido__num">{i + 1}</span>
                <span className="min-w-0">
                  <span className="mini-pedido__prenda">{p.descripcion}</span>
                  <span className="mini-pedido__tallas">
                    {tallas.map((r) => `${r.talla}×${r.cantidad}`).join(" · ")}
                    {" · "}
                    <b>
                      {piezas} {piezas === 1 ? "pza" : "pzas"}
                    </b>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* Con folio el pedido ya no se edita: sólo se dice si lleva bordado. */
function EstadoDelBordado({
  lleva,
  definido,
  onDefinir,
}: {
  lleva: boolean;
  definido: boolean;
  onDefinir?: (() => void) | undefined;
}) {
  if (!lleva) return <p className="mt-1 text-[11px] text-muted-foreground">Sin bordado</p>;
  return (
    <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] leading-snug">
      <span className={definido ? "text-primary" : "text-warning-foreground"}>
        {definido ? "Bordado definido" : "Falta definir el bordado"}
      </span>
      {!definido && onDefinir && (
        <button
          type="button"
          onClick={onDefinir}
          className="touch press inline-flex items-center rounded-lg border border-primary/40 bg-card px-3 font-bold text-primary"
        >
          Personalizar bordado
        </button>
      )}
    </p>
  );
}

/* QUITAR LA PRENDA. Si ya lleva bordados, el primer toque pide confirmar en el
 * mismo lugar (sin diálogo del navegador): se pierde lo que se definió. */
function QuitarPrenda({ partida: p, onQuitar }: { partida: Partida; onQuitar: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const bordados = p.renglones.reduce((n, r) => n + bordadosDeRenglon(r).length, 0);
  if (confirmar)
    return (
      <span className="flex flex-col items-end gap-1">
        <button
          type="button"
          onClick={onQuitar}
          className="press inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-destructive bg-card px-3 text-xs font-bold text-destructive"
        >
          <Trash2 className="size-4" aria-hidden />
          Quitar con {bordados} {bordados === 1 ? "bordado" : "bordados"}
        </button>
        <button
          type="button"
          onClick={() => setConfirmar(false)}
          className="min-h-8 text-xs font-semibold text-muted-foreground underline"
        >
          No quitar
        </button>
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => (bordados > 0 ? setConfirmar(true) : onQuitar())}
      aria-label={`Quitar ${p.descripcion} del pedido`}
      className="press inline-grid size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
    >
      <Trash2 className="size-4" />
    </button>
  );
}

/* «CORTAR MANGA» EN EL RESUMEN · solo donde el carrito ofrece «Recortar a corta».
 *
 * Hace exactamente lo que «Recortar a corta» del carrito: escribe `manga` y
 * `recorte` del renglón (`conCorteDeManga`), y de ahí salen el cargo, el
 * carrito, el PDF, la ficha y lo que recalcula el servidor. Con varias tallas,
 * un chip por talla; el botón grande las cambia todas. El cargo es DEMO. La
 * firma la tira la huella del cobro, como cualquier cambio de dinero. */
function CortarManga({ partida: p }: { partida: Partida }) {
  const { cambiarMangaDeRenglon } = usePedido();
  const [tocada, setTocada] = useState(false);
  const rs = p.renglones.filter((r) => r.cantidad > 0);
  if (rs.length === 0) return null;
  const todas = rs.every((r) => r.recorte);
  const alguna = rs.some((r) => r.recorte);
  const cambiar = (skus: string[] | null, cortar: boolean) => {
    setTocada(true);
    cambiarMangaDeRenglon(p.id, skus, cortar);
  };
  const chip = (activo: boolean) =>
    `press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
      activo
        ? "border-primary bg-brand-100 text-primary"
        : "border-border bg-card text-muted-foreground"
    }`;
  return (
    <div className="mt-2 border-t border-border pt-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={todas}
          onClick={() => cambiar(null, !todas)}
          className={chip(todas)}
        >
          <Scissors className="size-3.5" />
          Cortar manga{rs.length > 1 ? " · todas" : ""}
        </button>
        {rs.length > 1 &&
          rs.map((r) => (
            <button
              key={r.sku}
              type="button"
              aria-pressed={r.recorte}
              aria-label={`Cortar manga de la talla ${r.talla}`}
              onClick={() => cambiar([r.sku], !r.recorte)}
              className={chip(r.recorte)}
            >
              {r.talla}
            </button>
          ))}
        <span className="text-[11px] font-semibold text-muted-foreground">{SIN_COSTO}</span>
      </div>
      {bordaLaManga(p) && (tocada || alguna) && (
        <p
          role="status"
          className="mt-1.5 flex items-start gap-1.5 text-[11px] font-semibold text-warning-foreground"
        >
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          Lleva bordado en la manga: revisa su posición en el bordado.
        </p>
      )}
    </div>
  );
}
