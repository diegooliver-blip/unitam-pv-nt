import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  iluminarBordado,
  prepararBordado,
  type BordadoPreparado,
  type ColorRgb,
  type Tecnica,
} from "./bordado-realista";

/* ── El puente DOM de `bordado-realista.ts` ──────────────────────────────
 *
 * Lee el arte en un canvas, lo prepara UNA vez por logotipo + tamaño +
 * técnica (caché de módulo) y vuelve a iluminar al mover la luz. Pinta dos
 * lienzos: el entorno (sombra y fruncido, debajo y un poco más grande) y el
 * hilo (mismo tamaño y misma forma que el arte).
 *
 * Si el arte no se deja leer —otro dominio sin CORS, imagen rota— se queda
 * `alterno` (la composición de siempre) y se marca `data-realista="no"`: no
 * se finge un bordado que no se calculó. */

const CACHE = new Map<string, Promise<BordadoPreparado>>();
const TOPE_CACHE = 24;

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new Error("no cargó el arte"));
    img.src = src;
  });
}

/** Prepara (o devuelve de la caché) el bordado de un arte a cierta resolución. */
function preparadoDe(
  src: string,
  resolucion: number,
  tecnica: Tecnica,
  paleta?: ColorRgb[],
): Promise<BordadoPreparado> {
  const llave = `${src.length > 200 ? `${src.slice(0, 120)}…${src.length}…${src.slice(-60)}` : src}|${resolucion}|${tecnica}|${paleta?.map((c) => `${c.r},${c.g},${c.b}`).join(";") ?? ""}`;
  const hay = CACHE.get(llave);
  if (hay) return hay;
  const promesa = cargar(src).then((img) => {
    const lado = Math.max(img.naturalWidth, img.naturalHeight) || 1;
    const k = Math.min(1, resolucion / lado);
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const lienzo = document.createElement("canvas");
    lienzo.width = w;
    lienzo.height = h;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("sin contexto 2d");
    ctx.drawImage(img, 0, 0, w, h);
    return prepararBordado(ctx.getImageData(0, 0, w, h), { tecnica, paleta });
  });
  promesa.catch(() => CACHE.delete(llave));
  CACHE.set(llave, promesa);
  if (CACHE.size > TOPE_CACHE) CACHE.delete(CACHE.keys().next().value!);
  return promesa;
}

function pintar(lienzo: HTMLCanvasElement, bytes: Uint8ClampedArray, w: number, h: number) {
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return;
  const datos = ctx.createImageData(w, h);
  datos.data.set(bytes);
  ctx.putImageData(datos, 0, 0);
}

export function BordadoRealista({
  src,
  tecnica = "bordado",
  luzGrados = -135,
  resolucion = 480,
  paleta,
  alterno,
}: {
  src: string;
  tecnica?: Tecnica;
  luzGrados?: number;
  /** Lado mayor, en px, al que se calcula la puntada (más = zoom nítido). */
  resolucion?: number;
  /** Colores de las áreas del mapa de hilos, si ya lo hay. */
  paleta?: ColorRgb[];
  /** Lo que se ve mientras calcula o si el arte no se deja leer. */
  alterno: ReactNode;
}) {
  const [prep, setPrep] = useState<BordadoPreparado | null>(null);
  const [fallo, setFallo] = useState(false);
  const hiloRef = useRef<HTMLCanvasElement>(null);
  const entornoRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let vivo = true;
    setFallo(false);
    preparadoDe(src, resolucion, tecnica, paleta)
      .then((p) => vivo && setPrep(p))
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
    // La paleta llega como arreglo nuevo en cada render; su contenido va en la llave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, resolucion, tecnica, JSON.stringify(paleta ?? null)]);

  useEffect(() => {
    if (!prep || !hiloRef.current || !entornoRef.current) return;
    const marco = requestAnimationFrame(() => {
      const r = iluminarBordado(prep, luzGrados);
      if (hiloRef.current) pintar(hiloRef.current, r.hilo, prep.ancho, prep.alto);
      if (entornoRef.current) pintar(entornoRef.current, r.entorno, r.anchoEntorno, r.altoEntorno);
    });
    return () => cancelAnimationFrame(marco);
  }, [prep, luzGrados]);

  if (fallo || !prep)
    return (
      <div data-realista={fallo ? "no" : "calculando"} className="relative">
        {alterno}
      </div>
    );

  const mx = (prep.margen / prep.ancho) * 100;
  const my = (prep.margen / prep.alto) * 100;
  return (
    <div data-realista="si" data-tecnica={tecnica} className="relative">
      <canvas
        ref={entornoRef}
        aria-hidden
        className="pointer-events-none absolute"
        style={{
          left: `${-mx}%`,
          top: `${-my}%`,
          width: `${100 + 2 * mx}%`,
          height: `${100 + 2 * my}%`,
        }}
      />
      <canvas ref={hiloRef} aria-hidden className="relative block h-auto w-full" />
    </div>
  );
}

/* El control de luz («Arrastra la luz para ver el brillo del hilo») y el botón
 * «Comparar con el original» se quitaron el 2026-10-20 (Diego): sólo los
 * montaba 4.3 (`Modelado.tsx`) y ya no se ofrecen. */
