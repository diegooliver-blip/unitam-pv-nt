import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  iluminarBordado,
  prepararBordado,
  type BordadoIluminado,
  type BordadoPreparado,
  type ColorRgb,
  type Tecnica,
} from "./bordado-realista";
import {
  avance,
  cosidoPendiente,
  DURACION_COSIDO_MS,
  inicioDelCosido,
  pintorDeCosido,
  planDeCosido,
  prefiereSinMovimiento,
} from "@/lib/bordado-realista/cosido";
import { coserALaTela, luzDeLaTela } from "@/lib/bordado-realista/tela";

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

/** El arte como llave corta (un data: URL puede medir megas). */
function llaveDelArte(src: string): string {
  return src.length > 200 ? `${src.slice(0, 120)}…${src.length}…${src.slice(-60)}` : src;
}

/** Prepara (o devuelve de la caché) el bordado de un arte a cierta resolución. */
function preparadoDe(
  src: string,
  resolucion: number,
  tecnica: Tecnica,
  paleta?: ColorRgb[],
): Promise<BordadoPreparado> {
  const llave = `${llaveDelArte(src)}|${resolucion}|${tecnica}|${paleta?.map((c) => `${c.r},${c.g},${c.b}`).join(";") ?? ""}`;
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
  cosido,
  tela = false,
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
  /** Sello (Date.now()) del toque de «Generar»: el bordado entra cosido. */
  cosido?: number | undefined;
  /** El hilo hereda la luz de la foto de la prenda que tiene debajo. */
  tela?: boolean;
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

  /* Tres efectos separados (2026-10-28): el MOTOR (iluminar y el entorno)
   * corre una vez por bordado y luz; la TELA sólo rehace la luz de la foto
   * cuando ésta carga; el COSIDO arranca cuando el lienzo ya está listo para
   * pintar —no en el toque— y lee el hilo final de `finalRef` en cada cuadro,
   * así que la tela que llega a media animación no la reinicia. */
  const llaveCosido = `${resolucion}|${tecnica}|${llaveDelArte(src)}`;
  const animable = !!cosido && !prefiereSinMovimiento();
  const [ilum, setIlum] = useState<BordadoIluminado | null>(null);
  const finalRef = useRef<Uint8ClampedArray | null>(null);
  const animandoRef = useRef(false);
  const raizRef = useRef<HTMLDivElement>(null);
  const [estadoTela, setEstadoTela] = useState<"si" | "no" | "esperando">("esperando");
  const [intentoTela, setIntentoTela] = useState(0);
  const [estadoCosido, setEstadoCosido] = useState<"esperando" | "cosiendo" | "listo">("esperando");

  /* 1 · Motor: una vez por bordado preparado y ángulo de luz. */
  useEffect(() => {
    if (!prep) return;
    const marco = requestAnimationFrame(() => {
      const r = iluminarBordado(prep, luzGrados);
      const lienzo = hiloRef.current;
      if (!lienzo || !entornoRef.current) return;
      pintar(entornoRef.current, r.entorno, r.anchoEntorno, r.altoEntorno);
      /* Primero el tamaño real del lienzo: la tela se lee justo debajo. */
      lienzo.width = prep.ancho;
      lienzo.height = prep.alto;
      finalRef.current = r.hilo;
      setIlum(r);
    });
    return () => cancelAnimationFrame(marco);
  }, [prep, luzGrados]);

  /* 2 · Tela: el hilo hereda la luz de la foto; reintenta cuando la foto carga. */
  useEffect(() => {
    const lienzo = hiloRef.current;
    if (!ilum || !prep || !lienzo) return;
    let quitarEspera: (() => void) | null = null;
    let final = ilum.hilo;
    if (tela) {
      const luz = luzDeLaTela(lienzo, prep.ancho, prep.alto);
      if (luz) {
        final = new Uint8ClampedArray(ilum.hilo);
        coserALaTela(final, luz);
        setEstadoTela("si");
      } else {
        /* La foto aún no llega (va diferida): se vuelve a intentar al cargar. */
        const foto = lienzo
          .closest("[data-bordados]")
          ?.querySelector(":scope > img") as HTMLImageElement | null;
        if (foto && !foto.complete) {
          const otra = () => setIntentoTela((n) => n + 1);
          foto.addEventListener("load", otra, { once: true });
          quitarEspera = () => foto.removeEventListener("load", otra);
          setEstadoTela("esperando");
        } else setEstadoTela("no");
      }
    }
    finalRef.current = final;
    /* Si está cosiendo, el siguiente cuadro ya toma este final. */
    if (!animandoRef.current) pintar(lienzo, final, prep.ancho, prep.alto);
    return () => quitarEspera?.();
  }, [ilum, prep, tela, intentoTela]);

  /* 3 · Cosido: su reloj empieza aquí, con el lienzo listo. */
  useEffect(() => {
    const lienzo = hiloRef.current;
    if (!ilum || !prep || !lienzo) return;
    /* Una capa oculta (las otras vistas del visor) no se cose: no se ve. */
    const oculto = !!raizRef.current?.parentElement?.closest('[aria-hidden="true"]');
    const inicio = cosido && animable && !oculto ? inicioDelCosido(cosido, llaveCosido) : undefined;
    if (inicio === undefined || Date.now() - inicio >= DURACION_COSIDO_MS) {
      setEstadoCosido("listo");
      return;
    }
    const ctx = lienzo.getContext("2d");
    if (!ctx) return;
    let vivo = true;
    let animacion = 0;
    const saltar = { ya: false };
    const alTocar = () => {
      saltar.ya = true;
    };
    const salida = new Uint8ClampedArray(ilum.hilo.length);
    const cuadro = pintorDeCosido(planDeCosido(prep), salida);
    const datos = ctx.createImageData(prep.ancho, prep.alto);
    animandoRef.current = true;
    setEstadoCosido("cosiendo");
    window.addEventListener("pointerdown", alTocar, { once: true });
    const paso = () => {
      if (!vivo) return;
      const t = saltar.ya ? 1 : avance(Date.now() - inicio);
      cuadro(finalRef.current ?? ilum.hilo, t);
      datos.data.set(salida);
      ctx.putImageData(datos, 0, 0);
      if (t < 1) animacion = requestAnimationFrame(paso);
      else {
        animandoRef.current = false;
        setEstadoCosido("listo");
      }
    };
    paso();
    return () => {
      vivo = false;
      animandoRef.current = false;
      cancelAnimationFrame(animacion);
      window.removeEventListener("pointerdown", alTocar);
    };
    // `animable` sale de `cosido` y de la preferencia del sistema.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ilum, prep, cosido, llaveCosido]);

  /* Mientras se prepara un bordado que va a entrar cosido NO se enseña el arte
   * plano de golpe: se ve la prenda sin bordado (el alterno ocupa su lugar,
   * invisible) hasta que la aguja empieza. */
  const esperaCoser = !!cosido && animable && cosidoPendiente(cosido, llaveCosido);

  if (fallo || !prep)
    return (
      <div
        data-realista={fallo ? "no" : "calculando"}
        data-cosido={!fallo && esperaCoser ? "esperando" : undefined}
        className="relative"
        style={!fallo && esperaCoser ? { visibility: "hidden" } : undefined}
      >
        {alterno}
      </div>
    );

  const mx = (prep.margen / prep.ancho) * 100;
  const my = (prep.margen / prep.alto) * 100;
  return (
    <div
      ref={raizRef}
      data-realista="si"
      data-tecnica={tecnica}
      data-tela={tela ? estadoTela : undefined}
      data-cosido={cosido ? estadoCosido : undefined}
      className="relative"
    >
      <canvas
        ref={entornoRef}
        aria-hidden
        className="pointer-events-none absolute transition-opacity duration-700"
        style={{
          opacity: cosido && animable && estadoCosido !== "listo" ? 0.35 : 1,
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
