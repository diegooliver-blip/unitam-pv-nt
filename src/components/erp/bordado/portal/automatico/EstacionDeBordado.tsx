/* LA ESTACIÓN DE BORDADO · lo que se ve mientras el sistema trabaja solo.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * El cliente sube su logotipo y el sistema hace todo. Esta tarjeta enseña, en
 * una sola escena, QUÉ está haciendo: la foto se revisa, aparece la caja del
 * logotipo, la vista se acerca, el fondo se va, el logotipo se centra, el
 * contorno se dibuja y una aguja lo borda. Se entiende sin leer.
 *
 * AL RITMO REAL, NUNCA INVENTADO. Cada etapa se anima cuando su estado llega
 * (cada una a su mínimo, `MINIMO_MS`) mientras el pipeline sigue trabajando.
 * EN CUANTO EL PIPELINE TERMINA, la escena salta al final y avisa `onListo`
 * sin esperar: la animación nunca retrasa el resultado (Diego, 2026-10-15,
 * «lo más importante es el tiempo»). «Saltar» hace lo mismo antes de tiempo:
 * recorta la escena y el resultado entra apenas el pipeline lo entregue.
 *
 * EL CONTORNO EN VIVO. Al llegar «quitar-fondo», la línea baja sobre el
 * recorte y va marcando los puntos del borde de la máscara REAL que dejó el
 * pipeline (`contorno-en-vivo.ts`), luego se dibuja el trazo del recorte
 * (`contornoDe`, el del NT) y el fondo se desvanece hasta dejar la pieza sola.
 *
 * Todo el movimiento es `transform`, `opacity`, `clip-path` y `stroke-*`
 * (`automatico.css`); con `prefers-reduced-motion` sólo quedan fundidos. */

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Check, CircleAlert, FastForward, Minus } from "lucide-react";
import "./automatico.css";
import "../logotipo-tela.css";
import { Celebracion } from "@/components/tela/Celebracion";
import { Espera } from "@/components/tela/Espera";
import {
  conTrazoDelNt,
  contornoEnElRecorte,
  contornoEnVivo,
  type ContornoEnVivo,
} from "./contorno-en-vivo";
import type { Segmento } from "@/lib/logo-compilador";
import {
  ORDEN_DE_ETAPAS,
  TEXTO_DE_ETAPA,
  esTerminal,
  type EtapaAutomatica,
  type IdEtapaAutomatica,
} from "./tipos";

/** El ritmo base de las transiciones de la escena (`--ba-paso`). */
export const PASO_MINIMO_MS = 240;
/** El escaneo del contorno: barrer + marcar puntos + trazo + fondo fuera. */
const CONTORNO_MS = 760;
/** Lo mínimo que se ve cada etapa ya terminada. Suman 2 100 ms con contorno:
 *  ~400 ms de margen dentro del tope de 2.5 s. Sin contorno, `quitar-fondo`
 *  dura un paso normal. */
const MINIMO_MS: Record<IdEtapaAutomatica, number> = {
  "pre-analisis": 200,
  identificar: 260,
  recortar: 200,
  "quitar-fondo": PASO_MINIMO_MS,
  centrar: 180,
  vectorizar: 260,
  bordar: 240,
};
/** Cuánto se queda el check a la vista antes de avisar `onListo`. Desde el
 *  2026-10-15 es cero: «lo más importante es el tiempo» (Diego). */
const CHECK_A_LA_VISTA_MS = 0;

export type PropsEstacionDeBordado = {
  /** La foto tal como llegó. */
  foto: string;
  etapas: EtapaAutomatica[];
  /** El pipeline ya no va a mandar nada más. */
  terminado: boolean;
  /** «Saltar»: directo al resultado. Sin esta prop no hay botón. */
  onSaltar?: () => void;
  /** Se llama cuando el check final ya se vio. */
  onListo?: () => void;
  /** LA FOTO NO ALCANZÓ y se está pidiendo la reconstrucción: la estación se
   *  queda esperando (sin check final, sin «Saltar») y lo dice. Es una espera
   *  real —la del modelo de imagen—, no una animación de relleno. */
  reconstruyendo?: boolean;
  /** La vía HD en paralelo (`src/lib/logo-hd.ts`): un aviso discreto, nunca bloquea. */
  avisoHD?: string | null;
  /** Los segmentos del resultado (`r.segmentos`, los que viajan al NT): en
   *  cuanto existen, el trazo dibujado son ELLOS (`conTrazoDelNt`). */
  segmentosNt?: readonly Segmento[] | null;
};

const ahora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/* ── El SVG, preparado para dibujarse trazo por trazo ─────────────────────
 * El vector llega como data URL. Para animar su contorno hay que tenerlo en
 * el DOM, así que se lee, se deja SÓLO geometría (ni scripts, ni enlaces, ni
 * manejadores) y a cada figura se le pone `pathLength=1`: así un solo
 * `stroke-dashoffset` de 1 a 0 la dibuja completa, mida lo que mida. Si el
 * vector es demasiado pesado para animarse figura por figura, se revela con
 * una cortina en vez de trabarse. */
const FIGURAS = new Set(["path", "polygon", "polyline", "rect", "circle", "ellipse", "line"]);
const PERMITIDOS = new Set(["svg", "g", "title", ...FIGURAS]);
const MAX_FIGURAS_ANIMADAS = 700;

function svgDibujable(url: string | undefined): string | null {
  if (!url || typeof DOMParser === "undefined") return null;
  if (!url.startsWith("data:image/svg+xml")) return null;
  try {
    const coma = url.indexOf(",");
    const cabeza = url.slice(0, coma);
    const cuerpo = url.slice(coma + 1);
    const texto = cabeza.includes(";base64") ? atob(cuerpo) : decodeURIComponent(cuerpo);
    const doc = new DOMParser().parseFromString(texto, "image/svg+xml");
    const svg = doc.documentElement;
    if (svg.nodeName.toLowerCase() !== "svg" || doc.getElementsByTagName("parsererror").length)
      return null;
    const limpiar = (el: Element) => {
      for (const a of Array.from(el.attributes))
        if (/^on/i.test(a.name) || /href/i.test(a.name) || a.name === "style")
          el.removeAttribute(a.name);
    };
    limpiar(svg);
    const figuras: Element[] = [];
    for (const el of Array.from(svg.querySelectorAll("*"))) {
      const nombre = el.nodeName.toLowerCase();
      if (!PERMITIDOS.has(nombre)) {
        el.remove();
        continue;
      }
      limpiar(el);
      if (FIGURAS.has(nombre)) figuras.push(el);
    }
    if (figuras.length === 0 || figuras.length > MAX_FIGURAS_ANIMADAS) return null;
    figuras.forEach((f, i) => {
      f.setAttribute("pathLength", "1");
      f.setAttribute("class", "ba-trazo");
      f.setAttribute("stroke", f.getAttribute("fill") ?? "currentColor");
      f.setAttribute("style", `--r:${(i / figuras.length).toFixed(3)}`);
    });
    if (!svg.getAttribute("viewBox")) {
      const w = parseFloat(svg.getAttribute("width") ?? "");
      const h = parseFloat(svg.getAttribute("height") ?? "");
      if (w > 0 && h > 0) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    }
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("aria-hidden", "true");
    return new XMLSerializer().serializeToString(svg);
  } catch {
    return null;
  }
}

/** La línea baja, los puntos del borde aparecen a su paso, se cierra el
 *  trazo y queda la pieza sin fondo. Coordenadas en px de la imagen avisada:
 *  con `meet` se encima exacto sobre un `<img>` con `object-fit: contain`. */
function ContornoQueSeMarca({ c, imagen }: { c: ContornoEnVivo; imagen: string }) {
  const r = Math.max(c.ancho, c.alto) * 0.007;
  return (
    <svg
      className="ba-contorno"
      viewBox={`0 0 ${c.ancho} ${c.alto}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      data-testid="contorno-en-vivo"
      data-puntos={c.puntos.length}
      data-origen={c.origen ?? "vivo"}
      data-vertices={c.trazo.length}
    >
      <image
        className="ba-c-pieza"
        href={imagen}
        x={c.pieza?.x ?? 0}
        y={c.pieza?.y ?? 0}
        width={c.pieza?.ancho ?? c.ancho}
        height={c.pieza?.alto ?? c.alto}
      />
      {c.trazo.length > 2 && (
        <polygon
          className="ba-c-trazo"
          pathLength={1}
          strokeWidth={r * 0.7}
          points={c.trazo.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
        />
      )}
      {c.puntos.map(([x, y], i) => (
        <circle
          key={i}
          className="ba-c-punto"
          cx={x.toFixed(1)}
          cy={y.toFixed(1)}
          r={r}
          strokeWidth={r * 0.45}
          style={{ "--y": (y / c.alto).toFixed(3) } as CSSProperties}
        />
      ))}
      <rect
        className="ba-c-linea"
        x={0}
        y={-c.alto * 0.012}
        width={c.ancho}
        height={c.alto * 0.012}
      />
    </svg>
  );
}

/** Tamaño de un elemento, vivo. */
function useTamano<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setTam({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, tam] as const;
}

export function EstacionDeBordado({
  foto,
  etapas,
  terminado,
  onSaltar,
  onListo,
  reconstruyendo = false,
  avisoHD = null,
  segmentosNt = null,
}: PropsEstacionDeBordado) {
  const porId = useMemo(() => new Map(etapas.map((e) => [e.id, e])), [etapas]);
  const secuencia = useMemo(() => ORDEN_DE_ETAPAS.filter((id) => porId.has(id)), [porId]);

  /* El contorno se lee del PNG que dejó «quitar-fondo». Mientras se lee
   * (unos ms), esa etapa no avanza: así los puntos sí alcanzan a verse. */
  const fondoFuera = porId.get("quitar-fondo")?.imagen;
  const [contorno, setContorno] = useState<{ de: string; c: ContornoEnVivo | null } | null>(null);
  useEffect(() => {
    if (!fondoFuera) return;
    let vivo = true;
    contornoEnVivo(fondoFuera).then(
      (c) => vivo && setContorno({ de: fondoFuera, c }),
      () => vivo && setContorno({ de: fondoFuera, c: null }),
    );
    return () => {
      vivo = false;
    };
  }, [fondoFuera]);
  const contornoListo = !fondoFuera || contorno?.de === fondoFuera;
  const vivoContorno = contorno && contorno.de === fondoFuera ? contorno.c : null;

  /* `indice` es la etapa que SE VE; `secuencia.length` es el final. */
  const [indice, setIndice] = useState(0);
  /* «Saltar» ya se tocó: no queda animación por ver; el resultado entra en
   * cuanto el pipeline lo entregue. */
  const [saltado, setSaltado] = useState(false);
  const entrada = useRef(ahora());
  const vistaTerminal = useRef(new Map<IdEtapaAutomatica, number>());

  /* Cuándo se supo que cada etapa terminó: el mínimo corre desde ahí, no
   * desde que se montó la pantalla. */
  useEffect(() => {
    const t = ahora();
    for (const e of etapas)
      if (esTerminal(e.estado) && !vistaTerminal.current.has(e.id))
        vistaTerminal.current.set(e.id, t);
  }, [etapas]);

  useEffect(() => {
    if (indice >= secuencia.length) return;
    /* LA ANIMACIÓN NUNCA RETRASA EL RESULTADO (Diego, 2026-10-15). Con el
     * pipeline terminado, o con «Saltar» tocado, lo que faltaba de la escena
     * se recorta y se va directo al final. */
    if ((terminado && !reconstruyendo) || saltado) {
      setIndice(secuencia.length);
      return;
    }
    const id = secuencia[indice]!;
    const e = porId.get(id);
    const avanzar = () => {
      entrada.current = ahora();
      setIndice((i) => i + 1);
    };
    /* Terminó el pipeline y esta etapa nunca corrió: se salta sin animarla. */
    if (!e || !esTerminal(e.estado)) {
      if (!terminado) return;
      const t = setTimeout(avanzar, 0);
      return () => clearTimeout(t);
    }
    if (id === "quitar-fondo" && !contornoListo) return;
    const minimo = id === "quitar-fondo" && vivoContorno ? CONTORNO_MS : MINIMO_MS[id];
    const desde = Math.max(entrada.current, vistaTerminal.current.get(id) ?? ahora());
    const t = setTimeout(avanzar, Math.max(0, minimo - (ahora() - desde)));
    return () => clearTimeout(t);
  }, [indice, secuencia, porId, terminado, reconstruyendo, saltado, contornoListo, vivoContorno]);

  const final = !reconstruyendo && terminado && indice >= secuencia.length;
  useEffect(() => {
    if (!final || !onListo) return;
    const t = setTimeout(onListo, CHECK_A_LA_VISTA_MS);
    return () => clearTimeout(t);
  }, [final, onListo]);

  const faseId: IdEtapaAutomatica =
    secuencia[Math.min(indice, secuencia.length - 1)] ?? "pre-analisis";
  const actual = porId.get(faseId);
  const esperando = reconstruyendo || (!final && (!actual || !esTerminal(actual.estado)));
  const nivel = final ? ORDEN_DE_ETAPAS.length : ORDEN_DE_ETAPAS.indexOf(faseId);
  const huboFallo = etapas.some((e) => e.estado === "fallo");

  /* Lo que dejó cada etapa. Si una no dejó imagen, la escena sigue con la
   * anterior: no se pinta nada que el pipeline no haya producido. */
  const caja = porId.get("identificar")?.caja;
  const recorte = porId.get("recortar")?.imagen;
  const sinFondo = porId.get("centrar")?.imagen ?? porId.get("quitar-fondo")?.imagen;
  const vectorEtapa = porId.get("vectorizar");
  const vector = vectorEtapa?.estado === "hecha" ? vectorEtapa.imagen : undefined;
  const conPuntada = porId.get("bordar")?.imagen;
  const trazable = useMemo(() => svgDibujable(vector), [vector]);

  /* La foto se ajusta a la escena conservando su proporción, y el acercamiento
   * se calcula en píxeles para que la caja quede al centro, llenando ~82 %. */
  const [refEscena, escena] = useTamano<HTMLDivElement>();
  const [prop, setProp] = useState<number | null>(null);
  /* El recorte con fondo y el PNG sin fondo miden lo mismo salvo cuando v18
   * limpió sobre la caja de la tinta: sólo entonces no se pueden encimar. */
  const [tamRecorte, setTamRecorte] = useState<{ de: string; w: number; h: number } | null>(null);
  /* Si v18 avisó la zona (`desde`), el contorno se traslada al recorte. */
  const desde = porId.get("quitar-fondo")?.desde;
  const contornoVisto = useMemo(() => {
    const nt = (c: ContornoEnVivo | null) =>
      c && segmentosNt && segmentosNt.length > 2 ? conTrazoDelNt(c, segmentosNt) : c;
    if (!vivoContorno || !desde) return nt(vivoContorno);
    if (!tamRecorte || tamRecorte.de !== recorte) return nt(vivoContorno);
    if (desde.ancho !== vivoContorno.ancho || desde.alto !== vivoContorno.alto)
      return nt(vivoContorno);
    return nt(contornoEnElRecorte(vivoContorno, desde, tamRecorte.w, tamRecorte.h));
  }, [vivoContorno, desde, tamRecorte, recorte, segmentosNt]);
  const alineado =
    !!contornoVisto &&
    !!tamRecorte &&
    tamRecorte.de === recorte &&
    tamRecorte.w === contornoVisto.ancho &&
    tamRecorte.h === contornoVisto.alto;
  const lienzo = useMemo(() => {
    if (!prop || !escena.w || !escena.h) return null;
    const maxW = escena.w * 0.92;
    const maxH = escena.h * 0.92;
    const w = Math.min(maxW, maxH * prop);
    return { w, h: w / prop };
  }, [prop, escena.w, escena.h]);
  const zoom = useMemo(() => {
    if (!lienzo || !caja || caja.w <= 0 || caja.h <= 0) return "none";
    const s = Math.min(
      (escena.w * 0.82) / (caja.w * lienzo.w),
      (escena.h * 0.82) / (caja.h * lienzo.h),
      8,
    );
    const tx = -s * (caja.x + caja.w / 2 - 0.5) * lienzo.w;
    const ty = -s * (caja.y + caja.h / 2 - 0.5) * lienzo.h;
    return `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(3)})`;
  }, [lienzo, caja, escena.w, escena.h]);

  const clases = ["ba-escena", `ba-f-${final ? "listo" : faseId}`];
  for (let k = 0; k <= nivel; k += 1) clases.push(`ba-n${k}`);
  if (esperando) clases.push("ba-esperando");
  if (recorte) clases.push("ba-con-recorte");
  if (sinFondo) clases.push("ba-con-sinfondo");
  if (trazable) clases.push("ba-con-trazo");
  else if (vector) clases.push("ba-con-vector");
  if (conPuntada) clases.push("ba-con-puntada");
  if (vivoContorno) clases.push("ba-con-contorno");
  if (alineado) clases.push("ba-contorno-alineado");

  const titulo = reconstruyendo
    ? "Reconstruyendo tu logotipo…"
    : saltado && !final
      ? "Terminando tu logotipo…"
      : final
        ? huboFallo
          ? "Terminamos: revisa el resultado"
          : "¡Listo! Así quedó tu logotipo"
        : TEXTO_DE_ETAPA[faseId].titulo;
  const detalle = reconstruyendo
    ? "Tu foto no alcanzó: le pedimos a un modelo de imagen una versión limpia del mismo logotipo."
    : final
      ? ""
      : actual && esTerminal(actual.estado)
        ? actual.que
        : "";
  const mascara = sinFondo;

  return (
    <section
      className="ba-estacion lt-estacion"
      data-testid="estacion-de-bordado"
      data-fase={reconstruyendo ? "reconstruyendo" : final ? "listo" : faseId}
      aria-label="El sistema está preparando tu logotipo"
    >
      <header className="ba-cabeza">
        <p className="ba-sobre">Preparando tu logotipo</p>
        {reconstruyendo && (
          <span className="ba-sobre" data-testid="reconstruyendo" role="status">
            Reconstruyendo…
          </span>
        )}
        {onSaltar && !final && !reconstruyendo && !saltado && (
          <button
            type="button"
            className="ba-saltar"
            data-testid="estacion-saltar"
            onClick={() => {
              setSaltado(true);
              onSaltar();
            }}
          >
            <FastForward aria-hidden="true" size={18} />
            Saltar
          </button>
        )}
      </header>

      <div
        ref={refEscena}
        className={clases.join(" ")}
        style={
          {
            "--ba-paso": `${PASO_MINIMO_MS}ms`,
            "--ba-contorno": `${CONTORNO_MS}ms`,
          } as CSSProperties
        }
      >
        <div
          className="ba-lienzo"
          style={lienzo ? { width: lienzo.w, height: lienzo.h } : { opacity: 0 }}
        >
          <div className="ba-zoom" style={{ "--ba-zoom": zoom } as CSSProperties}>
            <img
              className="ba-foto"
              src={foto}
              alt="La foto que subiste"
              onLoad={(ev) => {
                const i = ev.currentTarget;
                if (i.naturalWidth && i.naturalHeight) setProp(i.naturalWidth / i.naturalHeight);
              }}
            />
            {caja && (
              <div
                className="ba-caja"
                style={{
                  left: `${caja.x * 100}%`,
                  top: `${caja.y * 100}%`,
                  width: `${caja.w * 100}%`,
                  height: `${caja.h * 100}%`,
                }}
              >
                <i className="ba-esquina ba-e1" />
                <i className="ba-esquina ba-e2" />
                <i className="ba-esquina ba-e3" />
                <i className="ba-esquina ba-e4" />
                <span className="ba-etiqueta">Tu logotipo</span>
              </div>
            )}
          </div>
          <div className="ba-scan" aria-hidden="true" />
        </div>

        <div className="ba-pieza" aria-hidden="true">
          <div className="ba-damero" />
          {recorte && (
            <img
              className="ba-recorte"
              src={recorte}
              alt=""
              onLoad={(ev) =>
                setTamRecorte({
                  de: recorte,
                  w: ev.currentTarget.naturalWidth,
                  h: ev.currentTarget.naturalHeight,
                })
              }
            />
          )}
          {sinFondo && <img className="ba-sinfondo" src={sinFondo} alt="" />}
          <div className="ba-barrido-fondo" />
          {vivoContorno && fondoFuera && (
            <ContornoQueSeMarca c={contornoVisto ?? vivoContorno} imagen={fondoFuera} />
          )}
          {trazable ? (
            <div className="ba-vector" dangerouslySetInnerHTML={{ __html: trazable }} />
          ) : (
            vector && <img className="ba-vector ba-vector-img" src={vector} alt="" />
          )}
          {conPuntada ? (
            <img className="ba-puntada" src={conPuntada} alt="" />
          ) : (
            mascara && (
              <div
                className="ba-puntada ba-textura"
                style={{
                  maskImage: `url("${mascara}")`,
                  WebkitMaskImage: `url("${mascara}")`,
                }}
              />
            )
          )}
          <div className="ba-carril">
            <svg className="ba-aguja" viewBox="0 0 24 64" aria-hidden="true">
              <path className="ba-hilo" d="M12 6 C 20 -10, 34 4, 40 -14" />
              <path className="ba-cuerpo" d="M10.5 2 h3 v50 l-1.5 10 l-1.5 -10 z" />
              <ellipse className="ba-ojo" cx="12" cy="8" rx="0.9" ry="3" />
            </svg>
          </div>
        </div>

        <div className="ba-guias" aria-hidden="true">
          <i className="ba-guia-h" />
          <i className="ba-guia-v" />
        </div>

        <div className={`ba-listo ${huboFallo ? "ba-listo-aviso" : ""}`} aria-hidden="true">
          {huboFallo ? <CircleAlert size={34} /> : <Check size={38} strokeWidth={3} />}
        </div>
      </div>

      <div className="ba-pie" aria-live="polite">
        <h2 className="ba-titulo" key={titulo}>
          {titulo}
        </h2>
        <p className="ba-detalle">{detalle || " "}</p>
        {/* La aguja de la casa acompaña la espera REAL: sólo mientras una
         * etapa sigue corriendo; al terminar se va y llega el festejo. */}
        {!final && (
          <Espera
            etapa={
              reconstruyendo
                ? "Reconstruyendo"
                : `Paso ${Math.min(indice + 1, secuencia.length)} de ${secuencia.length} · ${TEXTO_DE_ETAPA[faseId].corto}`
            }
          />
        )}
      </div>
      <Celebracion
        disparo={final && !huboFallo ? 1 : null}
        motivo="logotipo"
        mensaje="Tu logotipo quedó listo"
      />

      <ol className="ba-tira" aria-label="Pasos">
        {secuencia.map((id, i) => {
          const e = porId.get(id)!;
          const hecho = final || i < indice;
          const estado = !hecho
            ? i === indice
              ? "actual"
              : "pendiente"
            : e.estado === "fallo"
              ? "fallo"
              : e.estado === "hecha"
                ? "hecha"
                : e.estado === "sin-cambios"
                  ? "sin-cambios"
                  : "no-corrio";
          return (
            <li key={id} className={`ba-paso ba-paso-${estado}`} title={e.que}>
              <span className="ba-punto">
                {estado === "hecha" || estado === "sin-cambios" ? (
                  <Check size={16} strokeWidth={3} aria-hidden="true" />
                ) : estado === "fallo" ? (
                  <CircleAlert size={16} aria-hidden="true" />
                ) : estado === "no-corrio" ? (
                  <Minus size={16} aria-hidden="true" />
                ) : null}
              </span>
              <span className="ba-corto">{TEXTO_DE_ETAPA[id].corto}</span>
              <span className="ba-sr">
                {estado === "hecha"
                  ? "hecho"
                  : estado === "sin-cambios"
                    ? "no hizo falta"
                    : estado === "fallo"
                      ? "no salió"
                      : estado === "no-corrio"
                        ? "no se hizo"
                        : estado === "actual"
                          ? "en curso"
                          : "pendiente"}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
