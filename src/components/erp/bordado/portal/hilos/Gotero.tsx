import { useEffect, useMemo, useRef, useState } from "react";
import { UMBRAL_ARRASTRE } from "./EscenarioDelLogo";
import {
  areaBajoElPunto,
  hiloMasCercanoPerceptual,
  type AreaDelLogo,
  type MapaDeHilos,
} from "@/lib/hilos-mapa";
import { CATALOGO_PARA_EMPAREJAR } from "@/lib/catalogo-hilos";
import type { Rgb } from "@/lib/logo-compilador";

/* EL GOTERO. La imagen que se ve es la elegida (`srcVista`); el color se lee
 * SIEMPRE de `srcLimpio`, la versión sin fondo, en un canvas que nadie ve.
 *
 * RENDIMIENTO. El píxel no se pide al canvas en cada movimiento: al cargar se
 * toma `getImageData` UNA vez y se precalcula qué zona le toca a cada píxel
 * (`areaBajoElPunto` con caché por color). Mover el cursor sólo escribe en el
 * DOM de la lupa dentro de un `requestAnimationFrame`: React no se entera, y el
 * resto de la pantalla no se vuelve a pintar. Sólo el toque (asignar) cambia
 * estado. */

export type Toque = { area: AreaDelLogo | null; color: Rgb };

type Props = {
  srcVista: string;
  srcLimpio: string;
  mapa: MapaDeHilos;
  /** Clave del hilo que se va a pintar con el toque, para la lupa. */
  activo: { clave: string; nombre: string; rgb: string } | null;
  onTocar(t: Toque): void;
  /** Ids de las zonas del hilo tocado en la ficha: se resaltan y el resto del
   *  logotipo se atenúa. Vacío o ausente, el logotipo se ve completo. */
  resaltar?: readonly string[];
};

const hex2 = (n: number) => n.toString(16).padStart(2, "0");
const hexDe = (c: Rgb) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`.toUpperCase();

type Lectura = { ancho: number; alto: number; datos: Uint8ClampedArray; zona: Int16Array };

export function Gotero({ srcVista, srcLimpio, mapa, activo, onTocar, resaltar }: Props) {
  const marco = useRef<HTMLDivElement>(null);
  const brillo = useRef<HTMLCanvasElement>(null);
  const velo = useRef<HTMLCanvasElement>(null);
  const lupa = useRef<HTMLDivElement>(null);
  const lupaColor = useRef<HTMLSpanElement>(null);
  const lupaTexto = useRef<HTMLSpanElement>(null);
  const lupaHilo = useRef<HTMLSpanElement>(null);
  const [pixeles, setPixeles] = useState<ImageData | null>(null);
  /* La previa que se va: se guarda al cambiar `srcVista` (durante el render,
   * el patrón de «estado derivado del prop anterior»). */
  const [vigente, setVigente] = useState(srcVista);
  const [saliente, setSaliente] = useState<string | null>(null);
  if (vigente !== srcVista) {
    setSaliente(vigente);
    setVigente(srcVista);
  }
  const [onda, setOnda] = useState<{ x: number; y: number; n: number; color: string } | null>(null);
  const cuadro = useRef(0);
  const zonaPintada = useRef(-2);
  const presionado = useRef<{ x: number; y: number } | null>(null);

  /* 1 · Leer el limpio una vez. */
  useEffect(() => {
    let vivo = true;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (!vivo) return;
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      setPixeles(ctx.getImageData(0, 0, c.width, c.height));
    };
    img.src = srcLimpio;
    return () => {
      vivo = false;
    };
  }, [srcLimpio]);

  /* 2 · Qué zona es cada píxel. Sólo depende de los COLORES de las zonas, no de
   * qué hilo llevan: asignar no lo recalcula. */
  const firmaZonas = mapa.areas
    .filter((a) => a.poblacion > 0)
    .map((a) => `${a.id}:${a.color.r},${a.color.g},${a.color.b}`)
    .join("|");
  const zonas = useMemo(
    () => mapa.areas.filter((a) => a.poblacion > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firmaZonas],
  );
  const lectura = useMemo<Lectura | null>(() => {
    if (!pixeles) return null;
    const { width: ancho, height: alto, data: datos } = pixeles;
    const zona = new Int16Array(ancho * alto).fill(-1);
    const cache = new Map<number, number>();
    const soloZonas: MapaDeHilos = { ...mapa, areas: zonas };
    for (let i = 0; i < ancho * alto; i += 1) {
      const o = i * 4;
      if (datos[o + 3]! < 128) continue;
      const llave = ((datos[o]! >> 2) << 12) | ((datos[o + 1]! >> 2) << 6) | (datos[o + 2]! >> 2);
      let z = cache.get(llave);
      if (z === undefined) {
        const a = areaBajoElPunto(soloZonas, { r: datos[o]!, g: datos[o + 1]!, b: datos[o + 2]! });
        z = a ? zonas.indexOf(a) : -1;
        cache.set(llave, z);
      }
      zona[i] = z;
    }
    return { ancho, alto, datos, zona };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixeles, zonas]);

  /* 3 · El brillo de la zona: contorno y velo sobre los píxeles de esa zona. */
  const pintarZona = (z: number) => {
    const c = brillo.current;
    if (!c || !lectura || zonaPintada.current === z) return;
    zonaPintada.current = z;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    if (c.width !== lectura.ancho) c.width = lectura.ancho;
    if (c.height !== lectura.alto) c.height = lectura.alto;
    ctx.clearRect(0, 0, c.width, c.height);
    if (z < 0) return;
    const { ancho, alto, zona } = lectura;
    const img = ctx.createImageData(ancho, alto);
    const d = img.data;
    for (let y = 0; y < alto; y += 1) {
      for (let x = 0; x < ancho; x += 1) {
        const i = y * ancho + x;
        if (zona[i] !== z) continue;
        const borde =
          x === 0 ||
          y === 0 ||
          x === ancho - 1 ||
          y === alto - 1 ||
          zona[i - 1] !== z ||
          zona[i + 1] !== z ||
          zona[i - ancho] !== z ||
          zona[i + ancho] !== z;
        const o = i * 4;
        /* Blanco: el color del contorno lo pone el `drop-shadow` del CSS con el
         * token de marca; aquí sólo va la máscara. */
        d[o] = 255;
        d[o + 1] = 255;
        d[o + 2] = 255;
        d[o + 3] = borde ? 255 : 70;
      }
    }
    ctx.putImageData(img, 0, 0);
  };

  /* 3b · El velo: con un hilo tocado en la ficha, todo lo que NO es su zona
   * se cubre con el color del lienzo (token `--card`, leído del CSS del propio
   * canvas) y sus zonas quedan a la vista. Usa la misma tabla de zonas que el
   * gotero: lo que se resalta es exactamente lo que el toque asignaría. */
  const firmaResaltar = (resaltar ?? []).join("|");
  useEffect(() => {
    const c = velo.current;
    if (!c || !lectura) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    if (c.width !== lectura.ancho) c.width = lectura.ancho;
    if (c.height !== lectura.alto) c.height = lectura.alto;
    ctx.clearRect(0, 0, c.width, c.height);
    const ids = new Set(firmaResaltar ? firmaResaltar.split("|") : []);
    if (ids.size === 0) {
      c.dataset["activo"] = "no";
      return;
    }
    const indices = new Set(zonas.map((a, i) => (ids.has(a.id) ? i : -1)).filter((i) => i >= 0));
    const { ancho, alto, zona } = lectura;
    /* Máscara de las zonas resaltadas; el velo se pinta con el color del CSS
     * (sea cual sea su formato, el canvas lo entiende) y la máscara lo perfora. */
    const hoyo = document.createElement("canvas");
    hoyo.width = ancho;
    hoyo.height = alto;
    const hctx = hoyo.getContext("2d");
    if (!hctx) return;
    const img = hctx.createImageData(ancho, alto);
    const d = img.data;
    for (let i = 0; i < ancho * alto; i += 1) {
      if (indices.has(zona[i]!)) d[i * 4 + 3] = 255;
    }
    hctx.putImageData(img, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = getComputedStyle(c).color;
    ctx.fillRect(0, 0, ancho, alto);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(hoyo, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    c.dataset["activo"] = "si";
  }, [lectura, zonas, firmaResaltar]);

  /* Al cambiar las zonas el brillo pintado ya no vale. */
  useEffect(() => {
    zonaPintada.current = -2;
  }, [lectura]);

  const leer = (clientX: number, clientY: number) => {
    const m = marco.current;
    if (!m || !lectura) return null;
    const r = m.getBoundingClientRect();
    const fx = (clientX - r.left) / r.width;
    const fy = (clientY - r.top) / r.height;
    if (fx < 0 || fy < 0 || fx >= 1 || fy >= 1) return null;
    const x = Math.floor(fx * lectura.ancho);
    const y = Math.floor(fy * lectura.alto);
    const i = y * lectura.ancho + x;
    const o = i * 4;
    const transparente = lectura.datos[o + 3]! < 128;
    const color: Rgb = {
      r: lectura.datos[o]!,
      g: lectura.datos[o + 1]!,
      b: lectura.datos[o + 2]!,
    };
    const z = lectura.zona[i]!;
    /* La lupa y la onda viven DENTRO del lienzo escalado: sus coordenadas van
     * en píxeles del lienzo, no de la pantalla (con zoom se corrían). */
    const escala = m.offsetWidth > 0 ? r.width / m.offsetWidth : 1;
    return {
      px: (clientX - r.left) / escala,
      py: (clientY - r.top) / escala,
      color,
      transparente,
      z,
      area: z >= 0 ? (zonas[z] ?? null) : null,
    };
  };

  const mover = (clientX: number, clientY: number) => {
    cancelAnimationFrame(cuadro.current);
    cuadro.current = requestAnimationFrame(() => {
      const l = leer(clientX, clientY);
      const el = lupa.current;
      if (!el) return;
      if (!l) {
        el.dataset["visible"] = "no";
        pintarZona(-1);
        return;
      }
      el.dataset["visible"] = "si";
      el.style.transform = `translate(${l.px}px, ${l.py}px)`;
      if (lupaColor.current) {
        lupaColor.current.style.background = l.transparente ? "transparent" : hexDe(l.color);
      }
      if (lupaTexto.current) {
        lupaTexto.current.textContent = l.transparente
          ? "Fondo"
          : l.area
            ? `Zona ${l.z + 1} · ${hexDe(l.color)}`
            : `Sin zona · ${hexDe(l.color)}`;
      }
      if (lupaHilo.current) {
        const a = l.area;
        const cerca =
          a?.hiloClave != null
            ? `Lleva ${a.hiloClave} ${a.hiloNombre ?? ""}`
            : !l.transparente
              ? (() => {
                  const h = hiloMasCercanoPerceptual(l.color, CATALOGO_PARA_EMPAREJAR);
                  return h ? `Parecido: ${h.clave} ${h.nombre}` : "Sin hilo parecido";
                })()
              : "";
        lupaHilo.current.textContent = activo && a ? `Toca para poner ${activo.clave}` : cerca;
      }
      pintarZona(l.z);
    });
  };

  useEffect(() => () => cancelAnimationFrame(cuadro.current), []);

  const soltar = (clientX: number, clientY: number) => {
    const l = leer(clientX, clientY);
    if (!l) return;
    setOnda((o) => ({
      x: l.px,
      y: l.py,
      n: (o?.n ?? 0) + 1,
      color: activo?.rgb || "transparent",
    }));
    onTocar({ area: l.transparente ? null : l.area, color: l.color });
  };

  return (
    <div className="hl-gotero" data-testid="hilos-gotero">
      <div
        ref={marco}
        className="hl-lienzo"
        data-listo={lectura ? "si" : "no"}
        role="application"
        aria-label="Imagen del logotipo: toca una zona para ponerle el hilo activo"
        onPointerMove={(e) => mover(e.clientX, e.clientY)}
        onPointerEnter={(e) => mover(e.clientX, e.clientY)}
        onPointerLeave={() => {
          cancelAnimationFrame(cuadro.current);
          if (lupa.current) lupa.current.dataset["visible"] = "no";
          pintarZona(-1);
        }}
        onPointerDown={(e) => {
          presionado.current = { x: e.clientX, y: e.clientY };
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          mover(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          const p = presionado.current;
          if (!p) return;
          presionado.current = null;
          /* ARRASTRAR NO PINTA (2026-10-24): con el logotipo acercado el dedo
           * mueve la vista (`EscenarioDelLogo`); sólo un toque quieto pinta. */
          if (Math.hypot(e.clientX - p.x, e.clientY - p.y) >= UMBRAL_ARRASTRE) return;
          soltar(e.clientX, e.clientY);
        }}
        onPointerCancel={() => {
          presionado.current = null;
        }}
      >
        {/* Al cambiar un hilo la previa llega con otra imagen: la llave la
         * vuelve a montar y entra con un fundido corto (`hl-revela`). */}
        <img
          key={srcVista}
          src={srcVista}
          alt="El logotipo elegido"
          className="hl-img"
          draggable={false}
        />
        {/* EL CAMBIO DE COLOR SE FUNDE (comentario 23, P23-R3): la previa
         * anterior queda encima y se desvanece (sólo opacity). */}
        {saliente && saliente !== srcVista && (
          <img
            key={`sale-${saliente}`}
            src={saliente}
            alt=""
            aria-hidden="true"
            className="hl-img hl-img--saliente"
            draggable={false}
            onAnimationEnd={() => setSaliente(null)}
          />
        )}
        <canvas
          ref={velo}
          className="hl-velo"
          aria-hidden="true"
          data-activo="no"
          data-testid="hilos-velo"
        />
        <canvas ref={brillo} className="hl-brillo" aria-hidden="true" />
        {onda && (
          <span
            key={onda.n}
            className="hl-onda"
            aria-hidden="true"
            /* El color del hilo es dato de producto: se pinta tal cual. */
            style={{ left: onda.x, top: onda.y, borderColor: onda.color }}
          />
        )}
        <div ref={lupa} className="hl-lupa" data-visible="no" data-testid="hilos-lupa" aria-hidden>
          <span ref={lupaColor} className="hl-lupa__color" />
          <span className="hl-lupa__texto">
            <span ref={lupaTexto} className="hl-lupa__zona" />
            <span ref={lupaHilo} className="hl-lupa__hilo" />
          </span>
        </div>
      </div>
      {!lectura && <p className="hl-nota">Leyendo los colores de la imagen…</p>}
    </div>
  );
}
