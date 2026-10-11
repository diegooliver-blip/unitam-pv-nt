/* ZOOM EXTREMO · el logotipo ya tratado, de 100 % a 2500 %.
 *
 * Para qué: que quien atiende compruebe con sus ojos que el trazo es de verdad
 * un trazo. A 2500 % un vector sigue con el filo limpio y una foto se deshace
 * en cuadritos; ver los dos en el MISMO encuadre es la prueba.
 *
 * Cómo: el vector se pinta como <svg> dentro de otro <svg> cuyo `viewBox` es
 * lo que se mueve y se acerca. No hay CSS scale de un bitmap: el navegador
 * vuelve a rasterizar el trazo en cada encuadre. Los gestos (botones,
 * deslizador, rueda, pellizco, arrastre, doble toque) sólo escriben el
 * encuadre en una ref; un requestAnimationFrame lo pasa a React, así que a lo
 * más hay un render por cuadro.
 *
 * «Original» es el recorte en píxeles (`imagenes.final`), que es de donde se
 * trazó el vector: mismo marco, mismas coordenadas. Se pinta con
 * `image-rendering: pixelated` para que se vean los píxeles tal cual son.
 *
 * PLACEHOLDER HONESTO. Sin vector (no salió o no pasó la compuerta) el visor
 * enseña la imagen y lo DICE: «sin vector: esto es la imagen, no el trazo».
 *
 * No es un paso del flujo ni toca los 6 intocables: es una lupa que se abre y
 * se cierra sin cambiar nada del pedido. */

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, X, Info } from "lucide-react";
import "./zoom-extremo.css";
import "./logotipo-tela.css";
import { CargandoEnLinea } from "@/components/estados/Cargando";

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 25;
const PASO = 1.6;
const PRESETS = [1, 4, 25];

export type PropsZoomExtremo = {
  /** El SVG ofrecible (data URL). `null` si no hay vector. */
  vectorUrl: string | null;
  /** El recorte en píxeles del que salió el vector. */
  raster: string | null;
  /** Color de la tela, si se conoce: dato de producto, se pinta tal cual. */
  colorTela?: string | null;
  onCerrar: () => void;
};

type Caja = { x: number; y: number; w: number; h: number };
type Vista = { z: number; cx: number; cy: number };
type Capa = "tratado" | "original" | "cortina";

/** Lo que el SVG trae de peligroso fuera: scripts, objetos ajenos, `on*`. */
function limpiar(raiz: Element) {
  raiz.querySelectorAll("script, foreignObject").forEach((n) => n.remove());
  for (const el of [raiz, ...Array.from(raiz.querySelectorAll("*"))]) {
    for (const a of Array.from(el.attributes)) {
      const v = a.value.trim().toLowerCase();
      if (a.name.startsWith("on") || v.startsWith("javascript:")) el.removeAttribute(a.name);
    }
  }
}

function leerDataUrl(url: string): string {
  const coma = url.indexOf(",");
  const cabeza = url.slice(0, coma);
  const cuerpo = url.slice(coma + 1);
  if (!/;base64$/i.test(cabeza)) return decodeURIComponent(cuerpo);
  const bytes = Uint8Array.from(atob(cuerpo), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function leerVector(url: string): Promise<{ caja: Caja; marcado: string } | null> {
  /* El SVG llega en data URL y se decodifica aquí: `fetch(data:)` lo bloquea
   * la política de seguridad (`connect-src 'self'`, cabeceras-seguridad.ts). */
  const texto = url.startsWith("data:") ? leerDataUrl(url) : await (await fetch(url)).text();
  const doc = new DOMParser().parseFromString(texto, "image/svg+xml");
  const raiz = doc.documentElement;
  if (raiz.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) return null;
  limpiar(raiz);
  const vb = (raiz.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  const caja: Caja =
    vb.length === 4 && vb.every(Number.isFinite) && vb[2]! > 0 && vb[3]! > 0
      ? { x: vb[0]!, y: vb[1]!, w: vb[2]!, h: vb[3]! }
      : {
          x: 0,
          y: 0,
          w: parseFloat(raiz.getAttribute("width") ?? "") || 100,
          h: parseFloat(raiz.getAttribute("height") ?? "") || 100,
        };
  if (!raiz.getAttribute("viewBox"))
    raiz.setAttribute("viewBox", `${caja.x} ${caja.y} ${caja.w} ${caja.h}`);
  raiz.setAttribute("x", String(caja.x));
  raiz.setAttribute("y", String(caja.y));
  raiz.setAttribute("width", String(caja.w));
  raiz.setAttribute("height", String(caja.h));
  raiz.setAttribute("preserveAspectRatio", "xMidYMid meet");
  return { caja, marcado: new XMLSerializer().serializeToString(raiz) };
}

type Medida = { lienzo: Caja; contenido: Caja };

/** El tamaño del PNG y la caja de lo que no es transparente, en píxeles.
 *  El recorte trae margen parejo y el vector va ceñido al contenido: para
 *  empalmarlos se alinean las CAJAS DE CONTENIDO, no los lienzos. */
function medirRaster(src: string): Promise<Medida> {
  return new Promise((ok) => {
    const i = new Image();
    i.onload = () => {
      const w = i.naturalWidth || 100;
      const h = i.naturalHeight || 100;
      const lienzo = { x: 0, y: 0, w, h };
      try {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(i, 0, 0);
        const d = ctx.getImageData(0, 0, w, h).data;
        let x0 = w,
          y0 = h,
          x1 = -1,
          y1 = -1;
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++)
            if (d[(y * w + x) * 4 + 3]! > 16) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
        ok({
          lienzo,
          contenido: x1 < 0 ? lienzo : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
        });
      } catch {
        ok({ lienzo, contenido: lienzo });
      }
    };
    i.onerror = () =>
      ok({ lienzo: { x: 0, y: 0, w: 100, h: 100 }, contenido: { x: 0, y: 0, w: 100, h: 100 } });
    i.src = src;
  });
}

const acotar = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

export function ZoomExtremo({ vectorUrl, raster, colorTela, onCerrar }: PropsZoomExtremo) {
  const [vector, setVector] = useState<{ caja: Caja; marcado: string } | null>(null);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [falloVector, setFalloVector] = useState(false);
  /* Medidas para empalmar el original con el trazo (ver `medirRaster`). */
  const [medidaRaster, setMedidaRaster] = useState<Medida | null>(null);
  const [contenidoVector, setContenidoVector] = useState<Caja | null>(null);
  const capaVectorRef = useRef<SVGGElement>(null);
  const [capa, setCapa] = useState<Capa>("tratado");
  const [cortina, setCortina] = useState(50);
  const [fondo, setFondo] = useState<"damero" | "tela">("damero");
  const [vista, setVista] = useState<Vista>({ z: 1, cx: 0, cy: 0 });

  const svgRef = useRef<SVGSVGElement>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const vistaRef = useRef<Vista>(vista);
  const cuadro = useRef<number | null>(null);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pellizco = useRef<{ d: number; z: number } | null>(null);
  const ultimoToque = useRef(0);
  const movido = useRef(false);

  const hayVector = !!vector && !falloVector;

  /* ── Cargar el vector (o medir el raster si no hay) ─────────────────── */
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [v, m] = await Promise.all([
        vectorUrl ? leerVector(vectorUrl).catch(() => null) : null,
        raster ? medirRaster(raster) : null,
      ]);
      if (!vivo) return;
      setMedidaRaster(m);
      if (v) {
        setVector(v);
        setCaja(v.caja);
        return;
      }
      if (vectorUrl) setFalloVector(true);
      if (m) setCaja(m.lienzo);
    })();
    return () => {
      vivo = false;
    };
  }, [vectorUrl, raster]);

  useEffect(() => {
    if (!caja) return;
    const v = { z: 1, cx: caja.x + caja.w / 2, cy: caja.y + caja.h / 2 };
    vistaRef.current = v;
    setVista(v);
  }, [caja]);

  /* La caja de contenido del trazo se mide una vez, ya pintado. */
  useEffect(() => {
    if (contenidoVector || !hayVector) return;
    const svg = capaVectorRef.current?.querySelector("svg");
    if (!svg) return;
    try {
      const b = svg.getBBox();
      if (b.width > 0 && b.height > 0)
        setContenidoVector({ x: b.x, y: b.y, w: b.width, h: b.height });
    } catch {
      /* sin medida: se usa el marco del vector */
    }
  }, [contenidoVector, hayVector, vector]);

  /* ── Un render por cuadro, a lo más ─────────────────────────────────── */
  const programar = useCallback(
    (v: Vista) => {
      if (!caja) return;
      const z = acotar(v.z);
      /* El centro no se sale del marco: siempre queda algo del logotipo a la
       * vista, y una orilla sí se puede poner al centro para revisarla. */
      const cx = Math.min(caja.x + caja.w, Math.max(caja.x, v.cx));
      const cy = Math.min(caja.y + caja.h, Math.max(caja.y, v.cy));
      vistaRef.current = {
        z,
        cx: z === 1 ? caja.x + caja.w / 2 : cx,
        cy: z === 1 ? caja.y + caja.h / 2 : cy,
      };
      if (cuadro.current == null)
        cuadro.current = requestAnimationFrame(() => {
          cuadro.current = null;
          setVista(vistaRef.current);
        });
    },
    [caja],
  );
  useEffect(
    () => () => {
      if (cuadro.current != null) cancelAnimationFrame(cuadro.current);
    },
    [],
  );

  /** Acerca alrededor de un punto del logotipo (en coordenadas del SVG). */
  const acercarEn = useCallback(
    (z2: number, p?: { x: number; y: number }) => {
      const v = vistaRef.current;
      const z = acotar(z2);
      if (!p) return programar({ ...v, z });
      const k = v.z / z;
      programar({ z, cx: p.x + (v.cx - p.x) * k, cy: p.y + (v.cy - p.y) * k });
    },
    [programar],
  );

  const aSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return undefined;
    const pt = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: pt.x, y: pt.y };
  };
  /** Cuántas unidades del SVG mide un píxel de pantalla. */
  const unidadPorPx = () => {
    const m = svgRef.current?.getScreenCTM();
    return m ? 1 / m.a : 1;
  };

  /* ── Esc cierra; el foco entra al abrir y vuelve al cerrar ──────────── */
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    cerrarRef.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCerrar();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("keydown", tecla);
      antes?.focus?.();
    };
  }, [onCerrar]);

  /* ── Rueda: no pasiva, para que no desplace la página ───────────────── */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      const f = Math.exp(-e.deltaY * 0.0025);
      acercarEn(vistaRef.current.z * f, aSvg(e.clientX, e.clientY));
    };
    svg.addEventListener("wheel", rueda, { passive: false });
    return () => svg.removeEventListener("wheel", rueda);
  }, [acercarEn, caja]);

  /* ── Arrastre, pellizco y doble toque ───────────────────────────────── */
  const alBajar = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    movido.current = false;
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      pellizco.current = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), z: vistaRef.current.z };
    }
  };
  const alMover = (e: React.PointerEvent<SVGSVGElement>) => {
    const antes = punteros.current.get(e.pointerId);
    if (!antes) return;
    const ahora = { x: e.clientX, y: e.clientY };
    punteros.current.set(e.pointerId, ahora);
    if (Math.hypot(ahora.x - antes.x, ahora.y - antes.y) > 0) movido.current = true;
    if (punteros.current.size >= 2 && pellizco.current) {
      const [a, b] = [...punteros.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pellizco.current.d > 0)
        acercarEn(
          pellizco.current.z * (d / pellizco.current.d),
          aSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2),
        );
      return;
    }
    const u = unidadPorPx();
    const v = vistaRef.current;
    programar({ ...v, cx: v.cx - (ahora.x - antes.x) * u, cy: v.cy - (ahora.y - antes.y) * u });
  };
  const alSoltar = (e: React.PointerEvent<SVGSVGElement>) => {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) pellizco.current = null;
    if (movido.current || punteros.current.size > 0) return;
    const t = performance.now();
    if (t - ultimoToque.current < 320) {
      ultimoToque.current = 0;
      const z = vistaRef.current.z;
      const sig = PRESETS.find((p) => p > z + 0.01) ?? PRESETS[0]!;
      acercarEn(sig, sig === 1 ? undefined : aSvg(e.clientX, e.clientY));
    } else ultimoToque.current = t;
  };

  /* ── Deslizador logarítmico: 0 → 100 %, 1000 → 2500 % ───────────────── */
  const deslizador = Math.round((Math.log(vista.z) / Math.log(ZOOM_MAX)) * 1000);
  const porcentaje = Math.round(vista.z * 100);

  const vb = caja
    ? {
        x: vista.cx - caja.w / (2 * vista.z),
        y: vista.cy - caja.h / (2 * vista.z),
        w: caja.w / vista.z,
        h: caja.h / vista.z,
      }
    : null;
  const viewBox = vb ? `${vb.x} ${vb.y} ${vb.w} ${vb.h}` : "0 0 100 100";

  /* EL ORIGINAL EN EL MARCO DEL TRAZO. Sin vector, el PNG es el marco. Con
   * vector, la caja de contenido del PNG (px) se lleva sobre la del trazo
   * (unidades del SVG): el mismo filo cae en el mismo punto a cualquier zoom. */
  const colocacion = (() => {
    if (!caja) return null;
    const m = medidaRaster;
    if (!hayVector || !m) return { ...caja, ajuste: "xMidYMid meet" };
    const cv = contenidoVector ?? caja;
    const sx = cv.w / m.contenido.w;
    const sy = cv.h / m.contenido.h;
    return {
      x: cv.x - m.contenido.x * sx,
      y: cv.y - m.contenido.y * sy,
      w: m.lienzo.w * sx,
      h: m.lienzo.h * sy,
      ajuste: "none",
    };
  })();
  const capaRaster = raster && colocacion && (
    <image
      href={raster}
      x={colocacion.x}
      y={colocacion.y}
      width={colocacion.w}
      height={colocacion.h}
      preserveAspectRatio={colocacion.ajuste}
      className="zx-pixeles"
    />
  );
  const capaVector = hayVector && (
    <g
      ref={capaVectorRef}
      data-testid="zoom-capa-vector"
      dangerouslySetInnerHTML={{ __html: vector!.marcado }}
    />
  );
  const verOriginal = capa === "original" || !hayVector;

  const contenido = (
    <div
      className="zx-fondo"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zx-titulo"
      data-testid="zoom-extremo"
    >
      <div className="zx-caja">
        <header className="zx-cabeza">
          <h2 id="zx-titulo" className="zx-titulo">
            Ver de cerca
          </h2>
          <span className="zx-indicador" data-testid="zoom-indicador" aria-live="polite">
            {porcentaje} %
          </span>
          <button
            ref={cerrarRef}
            type="button"
            className="zx-boton"
            onClick={onCerrar}
            aria-label="Cerrar"
            data-testid="zoom-cerrar"
          >
            <X aria-hidden="true" size={24} />
          </button>
        </header>

        {!hayVector && (
          <p className="zx-aviso" data-testid="zoom-sin-vector">
            <Info aria-hidden="true" size={18} />
            <span>
              <b>Sin vector: esto es la imagen, no el trazo.</b>{" "}
              {falloVector
                ? "El trazo no se pudo abrir."
                : "El trazo no salió o no quedó fiel; Diseño lo hace a mano."}{" "}
              De cerca se van a ver los cuadritos.
            </span>
          </p>
        )}

        <div
          className={`zx-visor ${fondo === "damero" || !colorTela ? "zx-damero" : ""}`}
          style={fondo === "tela" && colorTela ? { background: colorTela } : undefined}
        >
          {caja ? (
            <svg
              ref={svgRef}
              className="zx-lienzo"
              data-testid="zoom-lienzo"
              data-capa={hayVector ? capa : "sin-vector"}
              viewBox={viewBox}
              preserveAspectRatio="xMidYMid meet"
              onPointerDown={alBajar}
              onPointerMove={alMover}
              onPointerUp={alSoltar}
              onPointerCancel={alSoltar}
              role="img"
              aria-label={
                verOriginal ? "El logotipo en píxeles, de cerca" : "El trazo del logotipo, de cerca"
              }
            >
              {capa === "cortina" && hayVector && vb ? (
                <>
                  {capaVector}
                  <clipPath id="zx-corte">
                    <rect x={vb.x} y={vb.y} width={(vb.w * cortina) / 100} height={vb.h} />
                  </clipPath>
                  <g clipPath="url(#zx-corte)" data-testid="zoom-capa-original">
                    {capaRaster}
                  </g>
                  <line
                    className="zx-linea"
                    x1={vb.x + (vb.w * cortina) / 100}
                    x2={vb.x + (vb.w * cortina) / 100}
                    y1={vb.y}
                    y2={vb.y + vb.h}
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              ) : verOriginal ? (
                <g data-testid="zoom-capa-original">{capaRaster}</g>
              ) : (
                capaVector
              )}
            </svg>
          ) : (
            <CargandoEnLinea className="zx-cargando" texto="Abriendo el logotipo…" />
          )}
        </div>

        <div className="zx-controles">
          <button
            type="button"
            className="zx-boton"
            aria-label="Alejar"
            data-testid="zoom-menos"
            disabled={vista.z <= ZOOM_MIN}
            onClick={() => acercarEn(vistaRef.current.z / PASO)}
          >
            <Minus aria-hidden="true" size={24} />
          </button>
          <input
            type="range"
            className="zx-deslizador"
            min={0}
            max={1000}
            value={deslizador}
            aria-label="Acercamiento"
            aria-valuetext={`${porcentaje} %`}
            data-testid="zoom-deslizador"
            onChange={(e) => acercarEn(Math.pow(ZOOM_MAX, Number(e.target.value) / 1000))}
          />
          <button
            type="button"
            className="zx-boton"
            aria-label="Acercar"
            data-testid="zoom-mas"
            disabled={vista.z >= ZOOM_MAX}
            onClick={() => acercarEn(vistaRef.current.z * PASO)}
          >
            <Plus aria-hidden="true" size={24} />
          </button>
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              className="zx-chip"
              aria-pressed={Math.abs(vista.z - p) < 0.01}
              data-testid={`zoom-a-${p * 100}`}
              onClick={() => acercarEn(p)}
            >
              {p * 100} %
            </button>
          ))}
        </div>

        <div className="zx-controles">
          {hayVector && (
            <div className="zx-grupo" role="group" aria-label="Qué ver">
              {(
                [
                  ["tratado", "Tratado"],
                  ["original", "Original"],
                  ...(raster ? [["cortina", "Cortina"]] : []),
                ] as [Capa, string][]
              ).map(([id, txt]) => (
                <button
                  key={id}
                  type="button"
                  className="zx-chip"
                  aria-pressed={capa === id}
                  data-testid={`zoom-ver-${id}`}
                  disabled={id !== "tratado" && !raster}
                  onClick={() => setCapa(id)}
                >
                  {txt}
                </button>
              ))}
            </div>
          )}
          {capa === "cortina" && hayVector && (
            <input
              type="range"
              className="zx-deslizador"
              min={0}
              max={100}
              value={cortina}
              aria-label="Cortina: original a la izquierda, tratado a la derecha"
              data-testid="zoom-cortina"
              onChange={(e) => setCortina(Number(e.target.value))}
            />
          )}
          {colorTela && (
            <div className="zx-grupo" role="group" aria-label="Fondo">
              <button
                type="button"
                className="zx-chip"
                aria-pressed={fondo === "damero"}
                onClick={() => setFondo("damero")}
              >
                Transparente
              </button>
              <button
                type="button"
                className="zx-chip"
                aria-pressed={fondo === "tela"}
                onClick={() => setFondo("tela")}
              >
                Color de la tela
              </button>
            </div>
          )}
        </div>
        <p className="zx-pie">
          {hayVector
            ? capa === "original"
              ? "Original: los píxeles de tu foto, sin fondo. De cerca se ven los cuadritos."
              : capa === "cortina"
                ? "A la izquierda, los píxeles de tu foto; a la derecha, el trazo."
                : "Tratado: el trazo que va a la máquina. A cualquier acercamiento el filo sigue limpio."
            : "Pellizca, usa la rueda o los botones para acercar; arrastra para moverte."}{" "}
          Doble toque: 100 %, 400 %, 2500 %.
        </p>
      </div>
    </div>
  );

  return typeof document === "undefined" ? null : createPortal(contenido, document.body);
}
