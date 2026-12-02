import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw, Search, X } from "lucide-react";
import { encuadreEnVista } from "@/lib/bordado";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { type Eleccion } from "@/lib/pedido-erp";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { BordadoCompuesto } from "./BordadoCompuesto";

/* ── EL VISOR DE 4 VISTAS · girar la prenda y mirarla de cerca ────────────
 *
 * NO ES UN 360°. No hay modelo 3D de ninguna prenda: hay hasta cuatro fotos
 * reales (frente, espalda y los dos laterales). Llamarlo 360° prometería
 * ángulos intermedios que no existen, así que se etiqueta «4 vistas».
 *
 * EL ORDEN ES EL DE DAR LA VUELTA A LA PRENDA: Frente → Lateral izquierdo →
 * Espalda → Lateral derecho. Sin acercar, arrastrar a la izquierda avanza y a
 * la derecha regresa. Una vista que el modelo no tiene en foto SE OMITE.
 *
 * v50 · VISOR A PANTALLA COMPLETA (Diego, 2026-10-16: «no puedo escoger el
 * botón de zoom ni ver los logotipos de cerca más libremente»).
 *
 * POR QUÉ NO SE PODÍA TOCAR EL «+»: el visor era una columna fija de 448 px
 * (foto 3:4 ≈ 600 px + chips en dos renglones + lupa ≈ 830 px de alto)
 * centrada con `place-items-center` en una capa `fixed` SIN scroll. En la
 * pantalla de mostrador el alto útil del navegador (barra del navegador y
 * escala de Windows) queda por debajo de eso: la columna se desbordaba por
 * arriba y por abajo a partes iguales y los botones de la lupa quedaban fuera
 * de la pantalla, sin forma de alcanzarlos. Medido: a 1280×620 el «+» quedaba
 * en y = 785. Ahora la escena ocupa lo que sobre (flex-1, min-h-0) y los
 * controles flotan DENTRO de la pantalla, en cualquier alto.
 *
 * Gestos (misma idea que `ZoomExtremo`, pero sobre la composición DOM de
 * `BordadoCompuesto`, la que se borda, no sobre un vector suelto):
 *   · pellizco con dos dedos y rueda del ratón: acercan hacia el punto tocado;
 *   · doble toque: acerca a 2.5× ahí mismo, o regresa a 1×;
 *   · un dedo con zoom: mueve (pan) con límites, la prenda nunca se sale;
 *   · botones −, +, restablecer; teclado: + − 0, flechas, Esc.
 * Hasta 6×. Al soltar se quita `will-change` para que el navegador vuelva a
 * rasterizar a la escala nueva y el hilo se vea nítido, no estirado.
 *
 * LA LUPA EN EL CURSOR (Diego, 2026-10-28: «cuando el usuario dé click sobre
 * la previsualización, que automáticamente se le ponga la lupa en el cursor
 * para que vea el bordado con mucha más claridad»). SÓLO SOBRE EL LOGOTIPO
 * (Diego, 2026-10-29): fuera de los bordados no sale. Al abrir el visor con un
 * clic, la lupa ya está en el punto del clic y sigue al ratón. Con el dedo,
 * dejarlo apoyado sin moverlo la saca y la arrastra hasta soltar (el arrastre
 * normal sigue girando o moviendo). Aumenta ×`AUMENTO_LUPA` sobre lo que ya se
 * ve, con la misma capa realista de la caché (no recalcula). El botón «Lupa»
 * la apaga y la vuelve a prender.
 *
 * Sólo es para mirar: no cambia el pedido, ni el arte, ni lo que se firma.
 */

export const VUELTA = ["Frente", "Lateral izquierdo", "Espalda", "Lateral derecho"] as const;

type Foto = { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
type Renglon = { elecciones: Record<string, Eleccion>; sku?: string };

/** Las vistas de la vuelta que de verdad tienen foto. Sin fotos, solo el frente. */
export function vistasDeLaVuelta(foto: Foto): string[] {
  const hay = VUELTA.filter((v) => foto?.vistas.some((x) => x[0] === v));
  return hay.length > 0 ? hay : ["Frente"];
}

const idDeVista = (v: string) => v.replace(/\s+/g, "-");

const MAX = 6;
const DOBLE = 2.5;
type Encuadre = { s: number; tx: number; ty: number };
const INICIO: Encuadre = { s: 1, tx: 0, ty: 0 };
const AUMENTO_LUPA = 3;
/** Diámetro de la lupa, en fracción del lado menor de la escena. */
const DIAMETRO_LUPA = 0.42;
/** Cuánto fuera del logotipo (px) todavía cuenta como encima. */
const MARGEN_LUPA = 12;
/** Dedo quieto este tiempo (ms) = lupa. */
const ESPERA_LUPA = 350;

export function VisorDeVistas({
  foto,
  renglon,
  titulo,
  vistaInicial,
  onCerrar,
  realista,
  cursorInicial,
}: {
  foto: Foto;
  renglon: Renglon;
  titulo: string;
  vistaInicial: string;
  onCerrar: () => void;
  /** El bordado realista (por omisión, el de siempre: ver `BordadoCompuesto`). */
  realista?: { luz: number; original: boolean } | undefined;
  /** Dónde estaba el cursor al abrir (coordenadas de la ventana): ahí sale la lupa. */
  cursorInicial?: { x: number; y: number } | undefined;
}) {
  const vistas = useMemo(() => vistasDeLaVuelta(foto), [foto]);
  const [indice, setIndice] = useState(() => Math.max(0, vistas.indexOf(vistaInicial)));
  const [enc, setEnc] = useState<Encuadre>(INICIO);
  const [gesto, setGesto] = useState(false);
  const [escena, setEscena] = useState({ w: 0, h: 0 });
  const [conLupa, setConLupa] = useState(true);
  /** Centro de la lupa en px de la escena; null = no se ve. */
  const [lupa, setLupa] = useState<{ x: number; y: number } | null>(null);
  const lupaDeDedo = useRef<{ id: number; espera: number | null; activa: boolean } | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const escenaRef = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const alCerrar = useRef(onCerrar);
  useEffect(() => {
    alCerrar.current = onCerrar;
  }, [onCerrar]);

  const vista = vistas[indice] ?? "Frente";
  const n = vistas.length;
  const ir = useCallback((i: number) => setIndice(((i % n) + n) % n), [n]);

  /* La prenda (3:4) llena el alto de la escena; la escena llena la pantalla. */
  useLayoutEffect(() => {
    const el = escenaRef.current;
    if (!el) return;
    const medir = () => setEscena({ w: el.clientWidth, h: el.clientHeight });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ch = Math.max(1, Math.min(escena.h, (escena.w * 4) / 3));
  const cw = (ch * 3) / 4;
  const c0x = (escena.w - cw) / 2;
  const c0y = (escena.h - ch) / 2;

  /** Encuadre válido: sin acercar, centrado; con zoom, la prenda no se sale. */
  const limitar = useCallback(
    ({ s, tx, ty }: Encuadre): Encuadre => {
      const z = Math.min(MAX, Math.max(1, s));
      const eje = (t: number, c0: number, c: number, total: number) => {
        const lado = z * c;
        if (lado <= total) return total / 2 - lado / 2 - c0;
        return Math.min(-c0, Math.max(total - lado - c0, t));
      };
      return { s: z, tx: eje(tx, c0x, cw, escena.w), ty: eje(ty, c0y, ch, escena.h) };
    },
    [c0x, c0y, cw, ch, escena.w, escena.h],
  );
  /** Acerca o aleja hacia un punto de la escena (px desde su esquina). */
  const zoomEn = useCallback(
    (base: Encuadre, s2: number, qx: number, qy: number) => {
      const px = (qx - c0x - base.tx) / base.s;
      const py = (qy - c0y - base.ty) / base.s;
      const z = Math.min(MAX, Math.max(1, s2));
      return limitar({ s: z, tx: qx - c0x - z * px, ty: qy - c0y - z * py });
    },
    [c0x, c0y, limitar],
  );

  /* EL «+» ACERCA AL BORDADO, no al centro: misma cuenta (`encuadreEnVista`)
   * con que se dibuja el logotipo. */
  /* Memorizado: cada cuadro del pellizco o del arrastre vuelve a pintar el
   * visor, y esta cuenta sólo cambia con la vista o el renglón. */
  const foco = useMemo(() => {
    const propia = foto?.vistas.some((v) => v[0] === vista);
    const primera = posicionesParaDibujar(renglon.elecciones, renglon.sku).find(
      (p) => vistaDeLaPosicion(p) === vista,
    );
    return primera ? encuadreEnVista(primera, propia ? vista : "Frente") : { xPct: 50, yPct: 50 };
  }, [foto, vista, renglon.elecciones, renglon.sku]);
  const puntoDelBordado = (e: Encuadre) => ({
    x: c0x + e.tx + (e.s * cw * foco.xPct) / 100,
    y: c0y + e.ty + (e.s * ch * foco.yPct) / 100,
  });
  const paso = (factor: number) =>
    setEnc((e) => {
      if (e.s === 1 && factor > 1) {
        /* Primer acercamiento: el bordado queda al centro de la pantalla. */
        const z = Math.min(MAX, factor * 1.5);
        const px = (cw * foco.xPct) / 100;
        const py = (ch * foco.yPct) / 100;
        return limitar({ s: z, tx: escena.w / 2 - c0x - z * px, ty: escena.h / 2 - c0y - z * py });
      }
      const q = e.s > 1 ? { x: escena.w / 2, y: escena.h / 2 } : puntoDelBordado(e);
      return zoomEn(e, e.s * factor, q.x, q.y);
    });
  const restablecer = () => setEnc(INICIO);

  /* Al cambiar de vista se vuelve a la prenda completa. */
  useEffect(() => setEnc(INICIO), [indice]);
  /* Si cambia el tamaño de la pantalla, el encuadre se re-limita. */
  useEffect(() => setEnc((e) => limitar(e)), [limitar]);

  /* LAS CUATRO FOTOS SE PIDEN AL ABRIR, no al girar. */
  useEffect(() => {
    for (const [, url] of foto?.vistas ?? []) {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
    }
  }, [foto]);

  /* Teclado: Esc cierra, Tab no se sale, + − 0 acercan, flechas giran. */
  const teclas = useRef({ paso, restablecer });
  teclas.current = { paso, restablecer };
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        alCerrar.current();
        return;
      }
      if (e.key === "+" || e.key === "=") teclas.current.paso(1.5);
      if (e.key === "-" || e.key === "_") teclas.current.paso(1 / 1.5);
      if (e.key === "0") teclas.current.restablecer();
      if (e.key === "ArrowRight") setIndice((i) => (i + 1) % n);
      if (e.key === "ArrowLeft") setIndice((i) => (i - 1 + n) % n);
      if (e.key !== "Tab" || !caja.current) return;
      const enfocables = caja.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      );
      if (enfocables.length === 0) return;
      const primero = enfocables[0]!;
      const ultimo = enfocables[enfocables.length - 1]!;
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      previo?.focus?.();
    };
  }, [n]);

  /* La lupa nace donde se hizo el clic que abrió el visor. */
  const cursorInicialRef = useRef(cursorInicial);
  useEffect(() => {
    const c = cursorInicialRef.current;
    const el = escenaRef.current;
    if (!c || !el || escena.w === 0) return;
    cursorInicialRef.current = undefined;
    const r = el.getBoundingClientRect();
    const x = c.x - r.left;
    const y = c.y - r.top;
    setLupa(sobreLogo({ x, y }));
  }, [escena.w]);
  const soltarDedo = () => {
    const d = lupaDeDedo.current;
    if (d?.espera != null) window.clearTimeout(d.espera);
    lupaDeDedo.current = null;
  };
  useEffect(() => soltarDedo, []);

  /* Ctrl+rueda necesita `passive: false` para frenar el zoom del navegador. */
  const encRef = useRef(enc);
  encRef.current = enc;
  const zoomEnRef = useRef(zoomEn);
  zoomEnRef.current = zoomEn;
  useEffect(() => {
    const el = escenaRef.current;
    if (!el) return;
    const rueda = (e: WheelEvent) => {
      /* Rueda sola: baja la página; Ctrl+rueda acerca (DEFINIDO 2026-12-01). */
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-e.deltaY * 0.0025);
      const sig = zoomEnRef.current(
        encRef.current,
        encRef.current.s * f,
        e.clientX - r.left,
        e.clientY - r.top,
      );
      /* Varios giros de rueda llegan antes de pintar: cada uno parte del
       * anterior, no del encuadre del último render (no se pierden pasos). */
      encRef.current = sig;
      setEnc(sig);
    };
    el.addEventListener("wheel", rueda, { passive: false });
    return () => el.removeEventListener("wheel", rueda);
  }, []);

  /* Punteros: uno mueve (o gira, sin zoom), dos pellizcan. */
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const inicio = useRef<{
    enc: Encuadre;
    x: number;
    y: number;
    dist: number;
    mx: number;
    my: number;
    base: number;
    giro: boolean;
  } | null>(null);
  const ultimoToque = useRef<{ t: number; x: number; y: number } | null>(null);
  const local = (e: React.PointerEvent) => {
    const r = escenaRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  /* LA LUPA SÓLO SOBRE EL LOGOTIPO (Diego, 2026-10-29). El punto, si cae
   * sobre un bordado de la vista activa (con un margen de dedo); si no, null. */
  const sobreLogo = (p: { x: number; y: number }) => {
    const el = escenaRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = p.x + r.left;
    const y = p.y + r.top;
    for (const b of el.querySelectorAll(".visor-vistas__capa[data-activa] [data-clave]")) {
      const c = b.getBoundingClientRect();
      const m = MARGEN_LUPA;
      if (x >= c.left - m && x <= c.right + m && y >= c.top - m && y <= c.bottom + m) return p;
    }
    return null;
  };
  const reiniciarGesto = () => {
    const pts = [...punteros.current.values()];
    if (pts.length === 0) {
      inicio.current = null;
      setGesto(false);
      return;
    }
    const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    const dist = pts.length > 1 ? Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) : 0;
    inicio.current = {
      enc: encRef.current,
      x: pts[0]!.x,
      y: pts[0]!.y,
      dist,
      mx,
      my,
      base: indice,
      giro: pts.length === 1 && encRef.current.s === 1 && n > 1,
    };
  };

  const escala = Math.round(enc.s * 100);
  /* LAS CAPAS (hasta 4 × `BordadoCompuesto`, con la capa realista de la caché)
   * NO dependen del encuadre: se memorizan para que mover o pellizcar sólo
   * cambie el `transform` de la pila, sin volver a armar las composiciones. */
  const capas = useMemo(
    () =>
      vistas.map((v) => (
        <div
          key={v}
          className="visor-vistas__capa absolute inset-0"
          data-activa={v === vista ? "" : undefined}
          aria-hidden={v !== vista}
        >
          <BordadoCompuesto foto={foto} vista={v} renglon={renglon} realista={realista} />
        </div>
      )),
    [vistas, vista, foto, renglon, realista],
  );

  /* Lo de adentro de la lupa: la vista activa, la misma composición y la misma
   * capa realista de la caché, ampliada con `scale`. */
  const capaDeLupa = useMemo(
    () => <BordadoCompuesto foto={foto} vista={vista} renglon={renglon} realista={realista} />,
    [foto, vista, renglon, realista],
  );
  const dLupa = Math.min(escena.w, escena.h) * DIAMETRO_LUPA;
  const sLupa = enc.s * AUMENTO_LUPA;

  return (
    <SobreLaPantalla>
      <div
        ref={caja}
        className="visor-vistas backdrop-in fixed inset-0 z-[60] flex flex-col bg-navy/95 backdrop-blur"
        role="dialog"
        aria-modal="true"
        aria-label={`${titulo} · 4 vistas`}
        data-testid="visor-de-vistas"
        data-vista={vista}
        data-escala={enc.s.toFixed(2)}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3 pb-2 text-white">
          <p className="min-w-0 truncate text-sm font-bold">
            {titulo}
            <span className="ml-2 rounded-full border border-white/30 px-2 py-0.5 text-[11px] font-semibold text-white/80">
              4 vistas
            </span>
          </p>
          <button
            ref={cerrar}
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar visor"
            className="touch press grid place-items-center rounded-xl bg-white px-3 text-navy"
          >
            <X className="size-5" />
          </button>
        </div>

        <div
          ref={escenaRef}
          className="visor-vistas__escena relative min-h-0 flex-1 overflow-hidden"
          data-zoom={enc.s > 1 ? "" : undefined}
          data-lupa={conLupa ? "" : undefined}
          style={{ touchAction: "none" }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") setLupa(null);
          }}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            /* Un toque en los controles NO se captura: capturarlo mandaría el
             * `click` a la escena en vez de al botón. */
            if ((e.target as HTMLElement).closest(".visor-vistas__barra")) return;
            const p = local(e);
            punteros.current.set(e.pointerId, p);
            e.currentTarget.setPointerCapture(e.pointerId);
            setGesto(true);
            reiniciarGesto();
            if (e.pointerType === "touch") {
              soltarDedo();
              if (punteros.current.size === 1 && conLupa) {
                const id = e.pointerId;
                lupaDeDedo.current = {
                  id,
                  activa: false,
                  espera: window.setTimeout(() => {
                    const d = lupaDeDedo.current;
                    const q = punteros.current.get(id);
                    if (!d || d.id !== id || !q) return;
                    d.activa = true;
                    d.espera = null;
                    inicio.current = null;
                    setLupa(q);
                  }, ESPERA_LUPA),
                };
              }
            } else if (conLupa) setLupa(sobreLogo(p));
            /* Doble toque: acerca ahí mismo, o regresa a la prenda completa. */
            if (punteros.current.size === 1) {
              const ahora = performance.now();
              const u = ultimoToque.current;
              if (u && ahora - u.t < 320 && Math.hypot(u.x - p.x, u.y - p.y) < 40) {
                ultimoToque.current = null;
                setEnc((en) => (en.s > 1 ? INICIO : zoomEn(en, DOBLE, p.x, p.y)));
                inicio.current = null;
                return;
              }
              ultimoToque.current = { t: ahora, x: p.x, y: p.y };
            }
          }}
          onPointerMove={(e) => {
            const q = local(e);
            /* Ratón o pluma: la lupa sigue al cursor, apretado o no. */
            if (e.pointerType !== "touch" && conLupa) setLupa(sobreLogo(q));
            const dedo = lupaDeDedo.current;
            if (dedo?.activa && dedo.id === e.pointerId) {
              punteros.current.set(e.pointerId, q);
              setLupa(sobreLogo(q));
              return;
            }
            if (!punteros.current.has(e.pointerId)) return;
            const antes = punteros.current.get(e.pointerId)!;
            /* El dedo se movió antes de tiempo: es arrastre, no lupa. */
            if (dedo && dedo.id === e.pointerId && Math.hypot(q.x - antes.x, q.y - antes.y) > 8)
              soltarDedo();
            punteros.current.set(e.pointerId, q);
            const a = inicio.current;
            if (!a) return;
            const pts = [...punteros.current.values()];
            if (pts.length >= 2) {
              const mx = (pts[0]!.x + pts[1]!.x) / 2;
              const my = (pts[0]!.y + pts[1]!.y) / 2;
              const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
              const z = zoomEn(a.enc, a.enc.s * (dist / Math.max(1, a.dist)), a.mx, a.my);
              setEnc(limitar({ s: z.s, tx: z.tx + mx - a.mx, ty: z.ty + my - a.my }));
              return;
            }
            const dx = pts[0]!.x - a.x;
            const dy = pts[0]!.y - a.y;
            if (a.giro) {
              /* Un paso de la vuelta por cada 30 % del ancho arrastrado. */
              ir(a.base + Math.round(-dx / Math.max(1, escena.w * 0.3)));
              return;
            }
            setEnc(limitar({ s: a.enc.s, tx: a.enc.tx + dx, ty: a.enc.ty + dy }));
          }}
          onPointerUp={(e) => {
            punteros.current.delete(e.pointerId);
            if (e.pointerType === "touch") {
              if (lupaDeDedo.current?.activa) setLupa(null);
              soltarDedo();
            }
            reiniciarGesto();
          }}
          onPointerCancel={(e) => {
            punteros.current.delete(e.pointerId);
            if (e.pointerType === "touch") {
              setLupa(null);
              soltarDedo();
            }
            reiniciarGesto();
          }}
        >
          <div
            className="visor-vistas__pila absolute"
            data-arrastrando={gesto ? "" : undefined}
            style={{
              left: c0x,
              top: c0y,
              width: cw,
              height: ch,
              transformOrigin: "0 0",
              transform: `translate3d(${enc.tx}px, ${enc.ty}px, 0) scale(${enc.s})`,
            }}
          >
            {capas}
          </div>

          {conLupa && lupa && dLupa > 0 && (
            <span
              className="lupa-sigue__circulo visor-vistas__lupa pointer-events-none"
              data-testid="lupa-del-visor"
              aria-hidden
              style={{
                width: dLupa,
                height: dLupa,
                left: lupa.x - dLupa / 2,
                top: lupa.y - dLupa / 2,
              }}
            >
              <span
                className="lupa-sigue__contenido"
                style={{
                  width: cw,
                  height: ch,
                  transformOrigin: "0 0",
                  transform: `translate3d(${dLupa / 2 - ((lupa.x - c0x - enc.tx) / enc.s) * sLupa}px, ${
                    dLupa / 2 - ((lupa.y - c0y - enc.ty) / enc.s) * sLupa
                  }px, 0) scale(${sLupa})`,
                }}
              >
                {capaDeLupa}
              </span>
              <span className="lupa-sigue__aumento">×{AUMENTO_LUPA}</span>
            </span>
          )}

          {/* LOS CONTROLES FLOTAN DENTRO DE LA ESCENA: a cualquier alto de
           * pantalla quedan a la vista y al alcance del pulgar. */}
          <div className="visor-vistas__barra absolute inset-x-0 bottom-3 flex flex-wrap items-center justify-center gap-2 px-3">
            <div className="visor-vistas__grupo" role="group" aria-label="Vistas">
              {vistas.map((v, i) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setIndice(i)}
                  aria-pressed={v === vista}
                  data-testid={`vista-${idDeVista(v)}`}
                  className="visor-vistas__chip press rounded-full px-4 text-[13px] font-semibold"
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="visor-vistas__grupo" role="group" aria-label="Lupa">
              <button
                type="button"
                onClick={() => {
                  setConLupa((v) => !v);
                  setLupa(null);
                }}
                aria-pressed={conLupa}
                data-testid="visor-lupa"
                className="visor-vistas__chip press flex items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold"
              >
                <Search className="size-4" />
                Lupa
              </button>
            </div>
            <div className="visor-vistas__grupo" role="group" aria-label="Acercamiento">
              <button
                type="button"
                onClick={() => paso(1 / 1.5)}
                disabled={enc.s <= 1}
                aria-label="Alejar"
                className="visor-vistas__boton press"
              >
                <Minus className="size-4" />
              </button>
              <span
                className="min-w-14 text-center text-[13px] font-bold text-white tabular-nums"
                aria-live="polite"
                data-testid="visor-escala"
              >
                {escala} %
              </span>
              <button
                type="button"
                onClick={() => paso(1.5)}
                disabled={enc.s >= MAX}
                aria-label="Acercar al bordado"
                className="visor-vistas__boton press"
              >
                <Plus className="size-4" />
              </button>
              <button
                type="button"
                onClick={restablecer}
                disabled={enc.s === 1}
                aria-label="Restablecer: ver la prenda completa"
                className="visor-vistas__boton press"
              >
                <RotateCcw className="size-4" />
              </button>
            </div>
          </div>
        </div>

        <p className="shrink-0 px-4 pt-1 pb-3 text-center text-[11px] text-white/75">
          {conLupa && "Pasa el cursor o deja el dedo sobre el logotipo para verlo con la lupa · "}
          {enc.s > 1
            ? "Arrastra para mover · pellizca o doble toque para alejar"
            : n > 1
              ? "Ctrl + rueda o pellizco para acercar (o toca dos veces) · arrastra a los lados para girar"
              : "Ctrl + rueda o pellizco para acercar (o toca dos veces) · de este modelo solo hay una vista fotográfica; las demás no se simulan"}
        </p>
      </div>
    </SobreLaPantalla>
  );
}
