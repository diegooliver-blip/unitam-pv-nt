import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  GalleryHorizontal,
  ImageOff,
  LayoutGrid,
  ScanLine,
} from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { MarcaFotoReferencia } from "../MarcaFotoReferencia";
import { fotoSinFondoDe } from "@/lib/fotos-sin-fondo";
import { rangoPrenda, type Lista, type Prenda } from "@/lib/catalogo-oficial";
import { formatoMXN } from "@/lib/precios";
import { chipsDeRestriccion } from "@/lib/erp/restricciones-catalogo";
import { nombreDeFamilia, nombresParaTarjetas } from "@/lib/descripcion-breve";
import { colorYTelaDe } from "@/lib/catalogo/color-y-tela";
import { useAgotadosDelErp } from "@/lib/erp/bridge-cliente";
import { reducido } from "@/lib/motion";
import {
  LLAVE_DE_LA_VISTA,
  RADIO,
  caminoCorto,
  destinoConInercia,
  indiceCircular,
  lugarDelSlot,
  medidasDelEscenario,
  pasoDeResorte,
  ventana,
  vistaGuardada,
  type VistaDelCatalogo,
} from "@/lib/catalogo/carrusel";
import { recordarFotoDeLaTarjeta } from "../vuelo-al-carrito";
import "./carrusel-de-prendas.css";

/* EL CATÁLOGO EN CARRUSEL (Diego, 2026-12-16, al recibir la pantalla touch:
 * «una prenda única al centro… de arrastre… rotativo… que se vean mucho más
 * grandes y enfocadas las prendas y abajo, de manera más casual, la
 * descripción»).
 *
 * La foto es la protagonista; las vecinas asoman a los lados, más chicas y
 * apagadas; abajo, en chico, lo mismo que dice la tarjeta de la cuadrícula
 * (nombre, color y tela del ERP, precio «desde», familia y TODOS sus avisos).
 *
 * 60 cuadros: el arrastre no pasa por React. La posición vive en un ref y cada
 * cuadro sólo mueve `transform` y `opacity` de los 7 lugares montados; React
 * vuelve a pintar únicamente cuando cambia la prenda del centro. De 608
 * prendas hay 7 montadas, y la tira de miniaturas monta las que se ven.
 * La física (inercia, imán, resorte, vuelta) es pura: `lib/catalogo/carrusel.ts`. */

export type PiezaDelCarrusel =
  | {
      t: "prenda";
      prenda: Prenda;
      /** Insignia («Lo compra», «Lo compra seguido»). */
      marca?: string | undefined;
      /** Por qué está aquí la habitual («4 pedidos · 0M a XL»). */
      razon?: string | undefined;
      /** Agotada ya sabida (las habituales); las demás se consultan aquí. */
      agotada?: boolean | undefined;
      onAbrir: () => void;
    }
  | {
      /** La digitalización como producto (DEFINIDO 2026-11-04): va primero. */
      t: "digi";
      /** Su precio en la lista del pedido, del motor; `null` = por cotizar. */
      precio: number | null;
      onAbrir: () => void;
    };

const llaveDe = (p: PiezaDelCarrusel) => (p.t === "digi" ? "digitalizacion" : p.prenda.sku);
const UMBRAL_DE_ARRASTRE = 8;

/* ── La vista elegida, recordada en el navegador ─────────────────────────── */

export function useVistaDelCatalogo(): [VistaDelCatalogo, (v: VistaDelCatalogo) => void] {
  const [vista, setVista] = useState<VistaDelCatalogo>(() => {
    try {
      return vistaGuardada(
        typeof window === "undefined" ? null : window.localStorage.getItem(LLAVE_DE_LA_VISTA),
      );
    } catch {
      return vistaGuardada(null);
    }
  });
  const cambiar = useCallback((v: VistaDelCatalogo) => {
    setVista(v);
    try {
      window.localStorage.setItem(LLAVE_DE_LA_VISTA, v);
    } catch {
      /* sin almacenamiento: la vista dura lo que la pantalla */
    }
  }, []);
  return [vista, cambiar];
}

export function ConmutadorDeVista({
  vista,
  onCambiar,
}: {
  vista: VistaDelCatalogo;
  onCambiar: (v: VistaDelCatalogo) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Cómo ver el catálogo"
      data-testid="vista-del-catalogo"
      data-vista={vista}
      className="carrusel-conmutador"
    >
      <button
        type="button"
        aria-pressed={vista === "carrusel"}
        aria-label="Ver una prenda a la vez"
        title="Una prenda a la vez"
        data-vista="carrusel"
        onClick={() => onCambiar("carrusel")}
        className="mov-toque"
      >
        <GalleryHorizontal className="size-5" aria-hidden />
      </button>
      <button
        type="button"
        aria-pressed={vista === "cuadricula"}
        aria-label="Ver en cuadrícula"
        title="Cuadrícula"
        data-vista="cuadricula"
        onClick={() => onCambiar("cuadricula")}
        className="mov-toque"
      >
        <LayoutGrid className="size-5" aria-hidden />
      </button>
    </div>
  );
}

/* ── El carrusel ─────────────────────────────────────────────────────────── */

export function CarruselDePrendas({
  piezas,
  lista,
  clase,
  alto,
  inicial = 0,
  llave,
  onCentro,
}: {
  piezas: readonly PiezaDelCarrusel[];
  lista: Lista;
  /** El filtro de familia vigente: con «Todas» se dice la familia. */
  clase: string;
  /** El alto que el paso le deja (lo mide `Paso2Prendas`): cabe sin scroll. */
  alto: number;
  /** La prenda en la que se dejó el catálogo. */
  inicial?: number;
  /** Cambia con la búsqueda o la familia: el carrusel vuelve a la primera. */
  llave: string;
  onCentro?: (indice: number) => void;
}) {
  const n = piezas.length;
  const arranque = Math.max(0, Math.min(n - 1, inicial));
  /* `base` = la prenda del centro (posición redondeada, sin tope). Es lo único
   * del movimiento que React conoce. `asentado` = donde quedó quieto: ahí se
   * baja la foto grande y se consulta existencia. */
  const [base, setBase] = useState(arranque);
  const [asentado, setAsentado] = useState(arranque);
  const pos = useRef(arranque);
  const vel = useRef(0); // prendas/s, para el resorte
  const baseRef = useRef(arranque);
  const objetivo = useRef(arranque);
  const cuadro = useRef(0);
  const lugares = useRef(new Map<number, HTMLElement>());
  const sombras = useRef(new Map<number, HTMLElement>());
  const escenario = useRef<HTMLDivElement | null>(null);
  const raiz = useRef<HTMLDivElement | null>(null);
  const medidas = useRef(medidasDelEscenario(1200, 480));
  const nRef = useRef(n);
  nRef.current = n;

  /* Pintar: sólo transform, opacity y capa de los lugares montados. */
  const pintar = useCallback(() => {
    const { paso, pasoLejano } = medidas.current;
    for (const [abs, el] of lugares.current) {
      const l = lugarDelSlot(abs - pos.current, paso, pasoLejano);
      el.style.transform = `translate3d(${l.x.toFixed(2)}px,0,0) scale(${l.escala.toFixed(4)})`;
      el.style.opacity = l.opacidad.toFixed(3);
      const capa = String(l.capa);
      if (el.style.zIndex !== capa) el.style.zIndex = capa;
      const sombra = sombras.current.get(abs);
      if (sombra) sombra.style.opacity = l.foco.toFixed(3);
    }
    const b = Math.round(pos.current);
    if (b !== baseRef.current) {
      baseRef.current = b;
      setBase(b);
    }
  }, []);

  const asentar = useCallback(
    (donde: number) => {
      pos.current = donde;
      vel.current = 0;
      objetivo.current = donde;
      pintar();
      setAsentado(donde);
      raiz.current?.removeAttribute("data-en-movimiento");
    },
    [pintar],
  );

  const animarA = useCallback(
    (destino: number, velocidadInicial = 0) => {
      cancelAnimationFrame(cuadro.current);
      objetivo.current = destino;
      if (reducido()) {
        asentar(destino);
        return;
      }
      /* Un salto largo (miniatura lejana) no desfila cientos de prendas: se
       * acerca de golpe y el resorte hace sólo el final. */
      const falta = destino - pos.current;
      if (Math.abs(falta) > RADIO + 2) pos.current = destino - Math.sign(falta) * (RADIO + 1);
      vel.current = velocidadInicial;
      raiz.current?.setAttribute("data-en-movimiento", "");
      let antes = performance.now();
      const paso = (ahora: number) => {
        const e = pasoDeResorte(pos.current, vel.current, objetivo.current, ahora - antes);
        antes = ahora;
        pos.current = e.x;
        vel.current = e.v;
        if (e.reposo) {
          asentar(objetivo.current);
          return;
        }
        pintar();
        cuadro.current = requestAnimationFrame(paso);
      };
      cuadro.current = requestAnimationFrame(paso);
    },
    [asentar, pintar],
  );
  useEffect(() => () => cancelAnimationFrame(cuadro.current), []);

  const mover = useCallback(
    (cuantas: number) => {
      if (nRef.current <= 1) return;
      animarA(Math.round(objetivo.current) + cuantas, vel.current);
    },
    [animarA],
  );
  const irAlIndice = useCallback(
    (i: number) => animarA(caminoCorto(pos.current, i, nRef.current)),
    [animarA],
  );

  /* Otra búsqueda u otra familia: a la primera prenda del resultado, en seco. */
  const llaveVista = useRef(llave);
  useEffect(() => {
    if (llaveVista.current === llave) return;
    llaveVista.current = llave;
    cancelAnimationFrame(cuadro.current);
    baseRef.current = 0;
    setBase(0);
    asentar(0);
  }, [llave, asentar]);

  const indice = indiceCircular(base, n);
  useEffect(() => {
    onCentro?.(indice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice]);

  /* El escenario se mide solo: de su tamaño salen el ancho del centro y los
   * pasos. Sin estado: una variable CSS y a pintar. */
  useLayoutEffect(() => {
    const el = escenario.current;
    if (!el) return;
    const medir = () => {
      const m = medidasDelEscenario(el.clientWidth, el.clientHeight);
      medidas.current = m;
      el.style.setProperty("--ancho-centro", `${Math.round(m.centro)}px`);
      pintar();
    };
    medir();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [pintar]);
  /* Los lugares recién montados nacen ya en su sitio. */
  useLayoutEffect(() => {
    pintar();
  });

  /* ── El arrastre (Pointer Events; el dedo y el mouse son lo mismo) ─────── */
  const gesto = useRef<{
    id: number;
    x0: number;
    pos0: number;
    movido: boolean;
    muestras: { x: number; t: number }[];
  } | null>(null);
  const callarClic = useRef(false);
  const pendiente = useRef(false);

  const alBajar = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    cancelAnimationFrame(cuadro.current);
    callarClic.current = false;
    gesto.current = {
      id: ev.pointerId,
      x0: ev.clientX,
      pos0: pos.current,
      movido: false,
      muestras: [{ x: ev.clientX, t: ev.timeStamp }],
    };
  };
  const alMover = (ev: React.PointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    if (!g || g.id !== ev.pointerId) return;
    /* El mouse se soltó fuera antes de empezar a arrastrar: ya no hay gesto. */
    if (ev.pointerType === "mouse" && ev.buttons === 0) {
      gesto.current = null;
      return;
    }
    const dx = ev.clientX - g.x0;
    if (!g.movido) {
      if (Math.abs(dx) < UMBRAL_DE_ARRASTRE) return;
      g.movido = true;
      /* Desde aquí el arrastre es nuestro aunque el dedo salga del escenario. */
      try {
        ev.currentTarget.setPointerCapture(ev.pointerId);
      } catch {
        /* el puntero ya no existe: el arrastre sigue mientras lleguen eventos */
      }
      raiz.current?.setAttribute("data-arrastrando", "");
      raiz.current?.setAttribute("data-en-movimiento", "");
    }
    g.muestras.push({ x: ev.clientX, t: ev.timeStamp });
    if (g.muestras.length > 6) g.muestras.shift();
    /* 1:1 con el dedo. Con una sola prenda cede un poco y regresa. */
    const avance = -dx / medidas.current.paso;
    pos.current = g.pos0 + (nRef.current <= 1 ? avance * 0.25 : avance);
    if (!pendiente.current) {
      pendiente.current = true;
      requestAnimationFrame(() => {
        pendiente.current = false;
        if (gesto.current) pintar();
      });
    }
  };
  const alSoltar = (ev: React.PointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    if (!g || g.id !== ev.pointerId) return;
    gesto.current = null;
    raiz.current?.removeAttribute("data-arrastrando");
    if (!g.movido) {
      /* Un toque: lo atiende el clic del botón. Si el toque detuvo una prenda
       * a medio camino, se termina de asentar en la más cercana. */
      if (pos.current !== Math.round(pos.current) || objetivo.current !== pos.current) {
        animarA(Math.round(pos.current));
      }
      return;
    }
    callarClic.current = true;
    /* El clic que el navegador manda al soltar un arrastre no abre nada. Se
     * levanta solo, o antes con el siguiente toque (`alBajar`). */
    window.setTimeout(() => (callarClic.current = false), 350);
    /* La velocidad de los últimos ~100 ms del gesto, en prendas/ms. */
    const fin = g.muestras[g.muestras.length - 1]!;
    const ini = g.muestras.find((m) => fin.t - m.t <= 100) ?? g.muestras[0]!;
    const dt = Math.max(1, fin.t - ini.t);
    const quieto = ev.timeStamp - fin.t > 80;
    const v = quieto ? 0 : -(fin.x - ini.x) / dt / medidas.current.paso;
    const destino = destinoConInercia(pos.current, v, g.pos0, nRef.current);
    animarA(destino, v * 1000);
  };

  /* Flechas del teclado. Con el buscador enfocado y con texto, las flechas
   * son del cursor; con un diálogo encima, de nadie. */
  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      const t = ev.target as HTMLElement | null;
      if (t && t !== document.body && !raiz.current?.contains(t)) {
        const campo = t as HTMLInputElement;
        const esCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable;
        if (!esCampo || campo.value) return;
      }
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      ev.preventDefault();
      mover(ev.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [mover]);

  /* ── Lo que se enseña ──────────────────────────────────────────────────── */
  const offsets = useMemo(() => ventana(n), [n]);
  const enVentana = offsets.map((k) => ({
    k,
    abs: base + k,
    pieza: piezas[indiceCircular(base + k, n)]!,
  }));
  /* Existencia: sólo de lo que quedó quieto a la vista, no de lo que pasa volando. */
  const skusQuietos = useMemo(
    () =>
      ventana(n, 1).flatMap((k) => {
        const p = piezas[indiceCircular(asentado + k, n)];
        return p?.t === "prenda" ? [p.prenda.sku] : [];
      }),
    [piezas, asentado, n],
  );
  const agotados = useAgotadosDelErp(skusQuietos);
  const estaAgotada = (p: PiezaDelCarrusel) =>
    p.t === "prenda" && (p.agotada === true || agotados.has(p.prenda.sku.toUpperCase()));

  const alCentro = piezas[indice];
  /* Lo que distingue a la prenda de sus vecinas va primero, como en la cuadrícula. */
  const nombres = nombresParaTarjetas(
    enVentana.map((e) => (e.pieza.t === "prenda" ? e.pieza.prenda.descripcion : "")),
  );
  const nombreAlCentro = nombres[enVentana.findIndex((e) => e.k === 0)];

  if (n === 0 || !alCentro) return null;
  const conTira = n > 1 && alto >= 340;

  return (
    <div
      ref={raiz}
      className="carrusel"
      data-testid="carrusel-de-prendas"
      data-indice={indice}
      data-total={n}
      role="group"
      aria-roledescription="carrusel"
      aria-label="Catálogo de prendas"
      style={{ height: alto }}
    >
      <div className="carrusel__marco">
        <div
          ref={escenario}
          className="carrusel__escenario"
          data-testid="carrusel-escenario"
          onPointerDown={alBajar}
          onPointerMove={alMover}
          onPointerUp={alSoltar}
          onPointerCancel={alSoltar}
          onClickCapture={(ev) => {
            if (!callarClic.current) return;
            ev.preventDefault();
            ev.stopPropagation();
          }}
          onDragStart={(ev) => ev.preventDefault()}
        >
          {enVentana.map(({ k, abs, pieza }) => {
            const centro = k === 0;
            const agotada = estaAgotada(pieza);
            const m = pieza.t === "prenda" ? pieza.prenda : null;
            const original = m ? fotoDe(m.foto) : null;
            /* C25: la versión sin fondo SÓLO si Diego la aprobó; se carga en
             * lugar de la original, nunca las dos. */
            const sinFondo = original ? fotoSinFondoDe(m?.foto) : null;
            const foto = sinFondo ?? original;
            return (
              <button
                key={abs}
                type="button"
                ref={(el) => {
                  if (el) lugares.current.set(abs, el);
                  else lugares.current.delete(abs);
                }}
                data-testid={centro ? "prenda-al-centro" : "prenda-vecina"}
                data-sku={m?.sku ?? "DIGITALIZACION"}
                data-lado={k < 0 ? "izq" : k > 0 ? "der" : undefined}
                tabIndex={centro ? 0 : -1}
                aria-disabled={centro && agotada ? true : undefined}
                aria-label={
                  centro
                    ? `Abrir ${m?.descripcion ?? "DIGITALIZACIÓN"}`
                    : `Traer al centro ${m?.descripcion ?? "DIGITALIZACIÓN"}`
                }
                onClick={(ev) => {
                  if (!centro) {
                    animarA(abs);
                    return;
                  }
                  if (agotada) return;
                  recordarFotoDeLaTarjeta(ev.currentTarget);
                  pieza.onAbrir();
                }}
                className="carrusel__lugar"
              >
                <span
                  aria-hidden
                  className="carrusel__sombra"
                  ref={(el) => {
                    if (el) sombras.current.set(abs, el);
                    else sombras.current.delete(abs);
                  }}
                />
                <span
                  className="carrusel__lamina"
                  data-agotada={agotada ? "" : undefined}
                  data-sin-fondo={sinFondo ? "" : undefined}
                >
                  {pieza.t === "digi" ? (
                    <span className="carrusel__servicio">
                      <ScanLine strokeWidth={1.1} aria-hidden />
                    </span>
                  ) : foto ? (
                    <>
                      <img
                        src={foto.mini}
                        alt={m!.descripcion}
                        draggable={false}
                        decoding="async"
                        loading={Math.abs(k) <= 1 ? "eager" : "lazy"}
                      />
                      {/* La foto grande sólo de la que quedó quieta al centro:
                       * llega encima de la miniatura, sin parpadeo. */}
                      {abs === asentado && foto.principal !== foto.mini && (
                        <img
                          src={foto.principal}
                          alt=""
                          aria-hidden
                          draggable={false}
                          decoding="async"
                          className="carrusel__nitida"
                          ref={(el) => {
                            if (el?.complete) el.dataset["cargada"] = "true";
                          }}
                          onLoad={(ev) => {
                            ev.currentTarget.dataset["cargada"] = "true";
                          }}
                        />
                      )}
                      <MarcaFotoReferencia modelo={m!.foto} chica={!centro} />
                    </>
                  ) : (
                    /* Sin foto el campo queda vacío y lo dice (placeholder honesto). */
                    <span className="carrusel__pendiente" data-testid="carrusel-foto-pendiente">
                      <ImageOff strokeWidth={1.2} aria-hidden />
                      <span>Foto pendiente</span>
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        {n > 1 && (
          <>
            <button
              type="button"
              data-testid="carrusel-anterior"
              aria-label="Prenda anterior"
              onClick={() => mover(-1)}
              className="carrusel__flecha mov-toque"
              data-lado="izq"
            >
              <ChevronLeft aria-hidden />
            </button>
            <button
              type="button"
              data-testid="carrusel-siguiente"
              aria-label="Prenda siguiente"
              onClick={() => mover(1)}
              className="carrusel__flecha mov-toque"
              data-lado="der"
            >
              <ChevronRight aria-hidden />
            </button>
          </>
        )}
      </div>

      <Descripcion
        pieza={alCentro}
        nombre={nombreAlCentro}
        lista={lista}
        clase={clase}
        agotada={estaAgotada(alCentro)}
        indice={indice}
        total={n}
      />

      {conTira && <Tira piezas={piezas} indice={indice} alto={alto} onElegir={irAlIndice} />}
    </div>
  );
}

/* ── La descripción, abajo y en chico ────────────────────────────────────── */

function Descripcion({
  pieza,
  nombre,
  lista,
  clase,
  agotada,
  indice,
  total,
}: {
  pieza: PiezaDelCarrusel;
  nombre: string | undefined;
  lista: Lista;
  clase: string;
  agotada: boolean;
  indice: number;
  total: number;
}) {
  const contador = (
    <span className="carrusel__contador" data-testid="carrusel-contador" aria-live="polite">
      <b>{indice + 1}</b> de {total}
    </span>
  );
  if (pieza.t === "digi") {
    return (
      <div className="carrusel__descripcion" data-testid="carrusel-descripcion">
        <p className="carrusel__nombre">DIGITALIZACIÓN</p>
        <p className="carrusel__renglon">
          <span>Servicio · sin prenda</span>
          <span className="carrusel__precio" data-testid="carrusel-precio">
            {pieza.precio == null ? (
              "Por cotizar en esta lista"
            ) : (
              <>
                <b>{formatoMXN(pieza.precio)}</b>
                <small> + IVA</small>
              </>
            )}
          </span>
          {contador}
        </p>
      </div>
    );
  }
  const m = pieza.prenda;
  /* Las mismas fuentes que la tarjeta de la cuadrícula (`TarjetaPrenda.tsx`):
   * precio vigente de la lista del pedido, color y tela exactos del ERP,
   * reglas del ERP. Ninguna regla de precio vive aquí. */
  const rango = rangoPrenda(m.sku, lista);
  const chips = chipsDeRestriccion(m);
  const { color: colorErp, tela: telaErp } = colorYTelaDe(m);
  const familia = clase === "Todas" ? nombreDeFamilia(m.clase) : "";
  const color = colorErp || m.color;
  const avisos: { texto: string; aviso: boolean; testId?: string }[] = [];
  if (agotada && m.cotizable) avisos.push({ texto: "Agotado en tienda y almacén", aviso: true });
  else if (pieza.marca) avisos.push({ texto: pieza.marca, aviso: false, testId: "carrusel-marca" });
  if (pieza.razon) avisos.push({ texto: pieza.razon, aviso: false });
  for (const c of chips) avisos.push({ texto: c.texto, aviso: c.tono === "aviso" });
  /* «Foto pendiente» ya lo dice, en grande, el lugar vacío de la foto. */
  return (
    <div className="carrusel__descripcion" data-testid="carrusel-descripcion" data-sku={m.sku}>
      <p className="carrusel__nombre" title={m.descripcion}>
        {nombre || m.descripcion}
      </p>
      <p className="carrusel__renglon">
        {color && <span title={color}>{color}</span>}
        {telaErp && <span title={telaErp}>{telaErp}</span>}
        {familia && <span>{familia}</span>}
        <span className="carrusel__precio" data-testid="carrusel-precio">
          {!m.cotizable ? (
            <span data-testid="carrusel-sin-precio">{m.motivoSinPrecio || "Sin precio"}</span>
          ) : rango ? (
            <>
              {rango.max > rango.min && <small>desde </small>}
              <b>{formatoMXN(rango.min)}</b>
              <small> + IVA</small>
            </>
          ) : (
            "sin precio en esta lista"
          )}
        </span>
        {contador}
      </p>
      {avisos.length > 0 && (
        <p className="carrusel__avisos" data-testid="carrusel-avisos">
          {avisos.map((a) => (
            <span key={a.texto} data-tono={a.aviso ? "aviso" : undefined} data-testid={a.testId}>
              {a.texto}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/* ── La tira de miniaturas: se desliza con el dedo, monta sólo lo visible ── */

function Tira({
  piezas,
  indice,
  alto,
  onElegir,
}: {
  piezas: readonly PiezaDelCarrusel[];
  indice: number;
  alto: number;
  onElegir: (i: number) => void;
}) {
  const n = piezas.length;
  const caja = useRef<HTMLDivElement | null>(null);
  /* Dos tamaños: el de la pantalla touch (1920×1080) y el de pantallas bajas. */
  const ancho = alto >= 520 ? 48 : 38;
  const altoMini = Math.round(ancho * 1.25);
  const paso = ancho + 8;
  const [rango, setRango] = useState({ a: 0, b: Math.min(n - 1, 40) });
  const pendiente = useRef(false);

  const medir = useCallback(() => {
    const el = caja.current;
    if (!el) return;
    const a = Math.max(0, Math.floor(el.scrollLeft / paso) - 6);
    const b = Math.min(n - 1, Math.ceil((el.scrollLeft + el.clientWidth) / paso) + 6);
    setRango((r) => (r.a === a && r.b === b ? r : { a, b }));
  }, [n, paso]);

  useLayoutEffect(() => {
    medir();
    const el = caja.current;
    const ro = typeof ResizeObserver === "undefined" || !el ? null : new ResizeObserver(medir);
    if (el) ro?.observe(el);
    return () => ro?.disconnect();
  }, [medir]);

  /* La miniatura de la prenda del centro siempre queda a la vista. */
  const primera = useRef(true);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const left = Math.max(0, indice * paso - (el.clientWidth - ancho) / 2);
    el.scrollTo({ left, behavior: primera.current || reducido() ? "auto" : "smooth" });
    primera.current = false;
  }, [indice, paso, ancho]);

  const visibles: number[] = [];
  for (let i = rango.a; i <= Math.min(rango.b, n - 1); i++) visibles.push(i);

  return (
    <div
      ref={caja}
      className="carrusel__tira"
      data-testid="carrusel-miniaturas"
      aria-label="Saltar a una prenda"
      role="group"
      style={{ "--mini": `${ancho}px`, "--mini-alto": `${altoMini}px` } as React.CSSProperties}
      onScroll={() => {
        if (pendiente.current) return;
        pendiente.current = true;
        requestAnimationFrame(() => {
          pendiente.current = false;
          medir();
        });
      }}
    >
      <div className="carrusel__riel" style={{ width: Math.max(0, n * paso - 8) }}>
        {visibles.map((i) => {
          const p = piezas[i]!;
          const foto = p.t === "prenda" ? fotoDe(p.prenda.foto) : null;
          return (
            <button
              key={llaveDe(p)}
              type="button"
              data-testid="carrusel-miniatura"
              data-indice={i}
              aria-current={i === indice ? "true" : undefined}
              aria-label={`${i + 1} de ${n}: ${p.t === "prenda" ? p.prenda.descripcion : "DIGITALIZACIÓN"}`}
              onClick={() => onElegir(i)}
              className="carrusel__mini"
              style={{ left: i * paso }}
            >
              {p.t === "digi" ? (
                <ScanLine strokeWidth={1.4} aria-hidden />
              ) : foto ? (
                <img src={foto.mini} alt="" loading="lazy" decoding="async" draggable={false} />
              ) : (
                <ImageOff strokeWidth={1.4} aria-hidden />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
