import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as PE,
  type KeyboardEvent,
} from "react";
import { BordadoCompuesto, bordadosDeEscena } from "../BordadoCompuesto";
import { escenaDePrenda, type ItemDeEscena } from "@/lib/escena-de-prenda";
import { fotoDe } from "@/lib/fotos";
import type { Eleccion } from "@/lib/pedido-erp";
import type { PosicionPrevia } from "@/lib/bordado";
import {
  SEPARACION_MAX_CM,
  SEPARACION_MIN_CM,
  SEPARACION_PASO_CM,
  cmLegible,
  separacionValida,
} from "@/lib/texto-separacion";
import { separacionDelArrastre, encuadreDelGrupo } from "./arrastre-del-texto";
import "./prenda-del-texto.css";

/* LA PRENDA ES EL CONTROL (Diego, 2026-11-23: «MUCHO más visual … con una
 * imagen de una camisa … MENOS texto y MENOS presionar botones»). La foto del
 * frente, grande, protagoniza: cada posición de texto válida para la clave es
 * una zona que late con un FANTASMA del texto en su caja real de la escena
 * (`escenaDePrenda`, cm reales). Un toque lo coloca; el texto colocado se
 * arrastra arriba/abajo del logotipo y la etiqueta dice la separación en cm
 * con imán a 0.5 (0.5–10). Las flechas del teclado hacen lo mismo. */

export type ZonaDeTexto = {
  clave: string;
  descripcion: string;
  lado: "izquierdo" | "derecho";
  relacion?: string;
  ocupada: boolean;
};

const PLACEHOLDER = "Tu texto";
type Caja = { cx: number; cy: number; ancho: number; alto: number };
/** Dos cajas (centro + medidas, %) se enciman. */
const seEnciman = (a: Caja, b: Caja) =>
  Math.abs(a.cx - b.cx) < (a.ancho + b.ancho) / 2 && Math.abs(a.cy - b.cy) < (a.alto + b.alto) / 2;
/** Marco 3:2: más ancho que alto, para que la prenda llene su columna. */
const ASPECTO = 3 / 2;

export function PrendaDelTexto({
  el,
  pos,
  lugar,
  zonas,
  onMover,
  onCambiar,
}: {
  el: Eleccion;
  pos: PosicionPrevia;
  lugar: {
    modelo: string;
    renglon: { sku?: string; elecciones: Record<string, Eleccion | undefined> };
  };
  zonas: readonly ZonaDeTexto[];
  onMover: (clave: string) => void;
  onCambiar: (t: Eleccion["texto"]) => void;
}) {
  const t = el.texto;
  const sku = lugar.renglon.sku ?? "";
  const foto = fotoDe(lugar.modelo);
  const base = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(lugar.renglon.elecciones).filter(([, e]) => e && !e.sinPosicion),
      ) as Record<string, Eleccion>,
    [lugar.renglon.elecciones],
  );
  const elecciones = useMemo(() => ({ ...base, [pos.clave]: el }), [base, pos.clave, el]);
  const escrito = t.texto.trim() ? t.texto : PLACEHOLDER;

  const escena = useMemo(() => {
    const e = { ...elecciones, [pos.clave]: { ...el, texto: { ...t, texto: escrito } } };
    try {
      return escenaDePrenda({ sku, talla: null, vista: "Frente", bordados: bordadosDeEscena(e) })
        .items;
    } catch {
      return [];
    }
  }, [elecciones, el, t, escrito, pos.clave, sku]);
  const propio = escena.find((i) => i.clave === pos.clave) ?? null;
  const logo = propio?.anclaje ? (escena.find((i) => i.clave === propio.anclaje!.a) ?? null) : null;
  const enSuLugar = zonas.some((z) => z.clave === pos.clave);
  /* El fantasma de cada zona: la escena con el texto movido ahí. */
  const fantasmas = useMemo(() => {
    const out: { zona: ZonaDeTexto; item: ItemDeEscena }[] = [];
    for (const z of zonas) {
      if (z.clave === pos.clave) continue;
      const e: Record<string, Eleccion> = { ...base };
      delete e[pos.clave];
      e[z.clave] = {
        ...el,
        texto: { ...t, texto: escrito, lado: undefined, separacionCm: undefined },
      };
      try {
        const it = escenaDePrenda({
          sku,
          talla: null,
          vista: "Frente",
          bordados: bordadosDeEscena(e),
        }).items.find((i) => i.clave === z.clave);
        /* UNA ZONA POR LUGAR FÍSICO (2026-11-23, reproducido: dos «Tu texto»
         * apilados bajo el logo). Dos claves del ERP cuyas cajas se enciman
         * —entre sí o con el texto ya puesto— son el mismo lugar: se dibuja una
         * (la otra sigue en la lista de respaldo para teclado). Tampoco se
         * dibuja un fantasma encima de un logotipo. */
        if (!it) continue;
        /* Si pisa un logotipo, se aparta de él con la separación mínima. */
        let item = it;
        const k = it.cajaCm.alto > 0 ? it.cajaPct.alto / it.cajaCm.alto : 0;
        const pisado = escena.find((o) => o.tipo === "logo" && seEnciman(o.cajaPct, item.cajaPct));
        if (pisado) {
          const medio = pisado.cajaPct.alto / 2 + SEPARACION_MIN_CM * k + it.cajaPct.alto / 2;
          const cy =
            it.cajaPct.cy < pisado.cajaPct.cy
              ? pisado.cajaPct.cy - medio
              : pisado.cajaPct.cy + medio;
          item = { ...it, cajaPct: { ...it.cajaPct, cy } };
        }
        const ocupado =
          out.some((o) => seEnciman(o.item.cajaPct, item.cajaPct)) ||
          (enSuLugar && propio !== null && seEnciman(propio.cajaPct, item.cajaPct)) ||
          escena.some((o) => o.tipo === "logo" && seEnciman(o.cajaPct, item.cajaPct));
        if (!ocupado) out.push({ zona: z, item });
      } catch {
        /* Sin caja en la escena: esa zona no se dibuja. */
      }
    }
    return out;
  }, [zonas, base, el, t, escrito, pos.clave, sku, propio, escena, enSuLugar]);
  /* Antes de colocar, el texto aún no tiene lugar: si un fantasma cae donde se
   * pintaría por omisión, se pinta sólo el fantasma (no dos «Tu texto»
   * apilados); el fantasma es el que se toca. */
  const ocultarPropio =
    !enSuLugar &&
    propio !== null &&
    fantasmas.some((f) => seEnciman(f.item.cajaPct, propio.cajaPct));

  /* Encuadre: el pecho con todas las zonas y el logotipo, sin cortarlas. */
  const { z, izquierda, arriba } = useMemo(
    () =>
      /* El pecho: las cajas a la altura del texto (±18 %), no la bastilla. */
      encuadreDelGrupo(
        [...fantasmas.map((f) => f.item.cajaPct), ...escena.map((i) => i.cajaPct)].filter(
          (c) => !propio || Math.abs(c.cy - propio.cajaPct.cy) < 18,
        ),
        2.4,
        ASPECTO,
      ),
    // El encuadre sólo cambia con las zonas: no salta al arrastrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fantasmas.length, sku, pos.clave],
  );

  const sep = t.separacionCm ?? propio?.anclaje?.separacionCm ?? SEPARACION_MIN_CM;
  const lado = t.lado ?? propio?.anclaje?.lado ?? "abajo";
  const prendaRef = useRef<HTMLDivElement>(null);
  const marcoRef = useRef<HTMLDivElement>(null);
  /* NADA DEBAJO DE LAS BARRAS DEL PIE (2026-11-23): «Siguiente» (sticky a 58 px)
   * y «Atrás» (58 px) tapaban la prenda. Se mide la barra real y: (1) el área
   * del texto reserva su alto abajo; (2) la prenda no pasa del espacio que
   * queda entre su borde de arriba y la barra, sin scroll de página. */
  useLayoutEffect(() => {
    const marco = marcoRef.current;
    const raiz = marco?.closest<HTMLElement>(".texto-completo");
    if (!marco || !raiz) return;
    /* El contenedor que hace scroll (el momento del estudio), no la ventana. */
    let padre: HTMLElement | null = raiz.parentElement;
    while (padre && !/(auto|scroll)/.test(getComputedStyle(padre).overflowY))
      padre = padre.parentElement;
    const techo = () => (padre ? padre.getBoundingClientRect().top : 110);
    const medir = () => {
      const barra = document
        .querySelector('[data-testid="siguiente-al-tamano"]')
        ?.closest<HTMLElement>(".estudio-subpasos__acciones");
      const altoBarra = (barra?.offsetHeight ?? 84) + 58;
      raiz.style.setProperty("--tc-reserva", `${altoBarra + 12}px`);
      /* Del tope del contenedor a la barra (sticky: su lugar en pantalla),
       * menos el pie de la prenda. */
      const piso = Math.min(
        barra?.getBoundingClientRect().top ?? Infinity,
        (padre?.getBoundingClientRect().bottom ?? window.innerHeight) - altoBarra,
      );
      const libre = piso - Math.max(0, techo()) - 56;
      raiz.style.setProperty("--tc-alto-prenda", `${Math.max(240, libre)}px`);
    };
    medir();
    /* Elegida la clave, la prenda sube al tope de SU contenedor: la compuerta
     * y la clave ya se eligieron; la prenda y los renglones quedan enteros
     * sobre la barra. La ventana no se mueve. */
    requestAnimationFrame(() => {
      if (padre) padre.scrollTop += raiz.getBoundingClientRect().top - techo() - 8;
      medir();
    });
    window.addEventListener("resize", medir);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    const barra = document.querySelector('[data-testid="siguiente-al-tamano"]');
    if (ro && barra) ro.observe(barra);
    return () => {
      window.removeEventListener("resize", medir);
      ro?.disconnect();
    };
  }, []);
  const [arrastre, setArrastre] = useState<{ desfase: number } | null>(null);
  const raf = useRef(0);

  const aplicar = (l: "arriba" | "abajo", cm: number) => {
    if (l === t.lado && cm === t.separacionCm) return;
    onCambiar({ ...t, lado: l, separacionCm: cm });
  };
  const yPct = (e: PE) => {
    const r = prendaRef.current!.getBoundingClientRect();
    return ((e.clientY - r.top) / r.height) * 100;
  };
  const alBajar = (e: PE<HTMLButtonElement>) => {
    if (!propio || !logo) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrastre({ desfase: yPct(e) - propio.cajaPct.cy });
  };
  const alMover = (e: PE<HTMLButtonElement>) => {
    if (!arrastre || !propio || !logo) return;
    const centro = yPct(e) - arrastre.desfase;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const r = separacionDelArrastre({
        centroPct: centro,
        texto: propio.cajaPct,
        logo: logo.cajaPct,
        cmPorPct: propio.cajaCm.alto / Math.max(propio.cajaPct.alto, 0.01),
      });
      aplicar(r.lado, r.separacionCm);
    });
  };
  const alSoltar = () => setArrastre(null);
  const alTeclear = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    /* Arriba = el texto sube: arriba del logo se aleja, abajo se acerca. */
    const sube = e.key === "ArrowUp";
    const firmado =
      (lado === "arriba" ? sep : -sep) + (sube ? SEPARACION_PASO_CM : -SEPARACION_PASO_CM);
    if (Math.abs(firmado) < SEPARACION_MIN_CM)
      aplicar(sube ? "arriba" : "abajo", SEPARACION_MIN_CM);
    else aplicar(firmado > 0 ? "arriba" : "abajo", separacionValida(Math.abs(firmado)));
  };

  const caja = (c: { cx: number; cy: number; ancho: number; alto: number }) => ({
    left: `${c.cx - c.ancho / 2}%`,
    top: `${c.cy - c.alto / 2}%`,
    width: `${c.ancho}%`,
    height: `${c.alto}%`,
  });

  return (
    <figure
      className="pdt"
      data-testid="prenda-del-texto"
      data-en-su-lugar={enSuLugar ? "si" : "no"}
      data-arrastrando={arrastre ? "si" : "no"}
    >
      <div className="pdt-marco" ref={marcoRef}>
        <div
          ref={prendaRef}
          className="pdt-prenda"
          style={{ width: `${100 * z}%`, marginLeft: `${izquierda}%`, marginTop: `${arriba}%` }}
        >
          <BordadoCompuesto
            foto={foto}
            vista="Frente"
            renglon={{
              elecciones: ocultarPropio
                ? Object.fromEntries(Object.entries(base).filter(([c]) => c !== pos.clave))
                : {
                    ...elecciones,
                    [pos.clave]: { ...el, texto: { ...t, texto: escrito } },
                  },
              sku,
            }}
            mini
            aumento={z}
            avisos={false}
          />
          {fantasmas.map(({ zona, item }, i) => (
            <button
              key={zona.clave}
              type="button"
              className="pdt-zona sin-minimo"
              style={{ ...caja(item.cajaPct), animationDelay: `${i * 140}ms` }}
              data-testid="zona-del-texto"
              data-clave={zona.clave}
              data-lado={zona.lado}
              data-relacion={zona.relacion}
              disabled={zona.ocupada}
              title={`${zona.descripcion.trim()} · ${zona.clave}`}
              aria-label={`Poner el texto aquí: ${zona.descripcion.trim()}`}
              onClick={() => onMover(zona.clave)}
            >
              <svg
                viewBox={`0 0 ${item.cajaCm.ancho} ${item.cajaCm.alto}`}
                preserveAspectRatio="none"
                aria-hidden
              >
                {escrito.split("\n").map((linea, k, arr) => (
                  <text
                    key={k}
                    x={item.cajaCm.ancho / 2}
                    y={(item.cajaCm.alto / arr.length) * (k + 0.78)}
                    fontSize={(item.cajaCm.alto / arr.length) * 0.86}
                    textAnchor="middle"
                    textLength={item.cajaCm.ancho * 0.96}
                    lengthAdjust="spacingAndGlyphs"
                  >
                    {linea || " "}
                  </text>
                ))}
              </svg>
            </button>
          ))}
          {propio && enSuLugar && (
            <button
              type="button"
              role="slider"
              aria-label={
                logo ? "Separación del logotipo (flechas arriba y abajo)" : "Texto colocado"
              }
              aria-valuemin={-SEPARACION_MAX_CM}
              aria-valuemax={SEPARACION_MAX_CM}
              aria-valuenow={logo ? (lado === "arriba" ? sep : -sep) : 0}
              aria-valuetext={logo ? `${cmLegible(sep)} ${lado} del logotipo` : undefined}
              data-testid="texto-colocado"
              data-lado={logo ? lado : undefined}
              data-separacion={logo ? sep : undefined}
              className={`pdt-propio ${logo ? "pdt-propio--movible" : ""}`}
              style={caja(propio.cajaPct)}
              onPointerDown={alBajar}
              onPointerMove={alMover}
              onPointerUp={alSoltar}
              onPointerCancel={alSoltar}
              onKeyDown={logo ? alTeclear : undefined}
            >
              {logo && (
                <span className={`pdt-cm pdt-cm--${lado}`} data-testid="etiqueta-cm" aria-hidden>
                  {cmLegible(sep)}
                  <span className="pdt-cm-flecha">{lado === "arriba" ? "▲" : "▼"}</span>
                </span>
              )}
            </button>
          )}
          {logo && arrastre && propio && (
            <span
              className="pdt-guia"
              aria-hidden
              style={{
                left: `${logo.cajaPct.cx}%`,
                top: `${Math.min(propio.cajaPct.cy, logo.cajaPct.cy)}%`,
                height: `${Math.abs(propio.cajaPct.cy - logo.cajaPct.cy)}%`,
              }}
            />
          )}
        </div>
      </div>
      <figcaption className="pdt-pie" data-testid="prenda-del-texto-pie">
        {!enSuLugar
          ? "Toca dónde va"
          : logo
            ? arrastre
              ? `${cmLegible(sep)} ${lado} del logotipo`
              : "Arrastra para separarlo del logotipo"
            : "Toca otra zona para moverlo"}
      </figcaption>
    </figure>
  );
}
