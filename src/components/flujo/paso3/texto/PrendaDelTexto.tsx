import {
  useEffect,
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
import {
  avisoDelLado,
  claveDelLado,
  ladoQueNombraElLogo,
  type LadoDelLogo,
} from "@/lib/texto-lado-del-logo";
import { relacionConElLogo } from "@/lib/texto-junto-al-logo";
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
/** Tope del acercamiento al grupo logotipo + texto (la prenda entera = 1). */
const ACERCAMIENTO_MAXIMO = 5;

/* LA CLAVE SIGUE AL LADO (2026-11-24, `texto-lado-del-logo.ts`). Cambiar de
 * lado puede cambiar la clave ERP: el Editor mueve el texto a la otra clave y
 * el lado/separación elegidos se aplican al montar en ella (el `onCambiar` de
 * antes de mover apunta a la clave vieja). Vive fuera del componente porque
 * mover la clave puede volver a montarlo. */
/** El nombre de la zona en palabras de mostrador: «Pecho izquierdo · abajo del logotipo». */
export function nombreDeLaZona(pecho: string, ladoLogo?: LadoDelLogo): string {
  const p = `Pecho ${pecho}`;
  return ladoLogo ? `${p} · ${ladoLogo} del logotipo` : p;
}

/** El último lugar tocado (sku|clave): sobrevive al remontaje al mudar de clave. */
let ubicadoAqui: string | null = null;

let pendiente: { sku: string; clave: string; lado: LadoDelLogo; sep: number } | null = null;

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
  /* El fantasma de cada zona: la escena con el texto movido ahí. En un pecho
   * con logotipo, UNA zona arriba y UNA abajo del logotipo, cada una con la
   * clave ERP de su lado (`claveDelLado`); el lado que no tiene clave se avisa. */
  const zonaActual = zonas.find((z) => z.clave === pos.clave) ?? null;
  const ladoActual: LadoDelLogo | null = t.lado ?? propio?.anclaje?.lado ?? null;
  const { fantasmas, faltan } = useMemo(() => {
    const out: {
      zona: ZonaDeTexto;
      item: ItemDeEscena;
      ladoLogo?: LadoDelLogo;
      exacta?: boolean;
    }[] = [];
    const faltan: { pecho: ZonaDeTexto["lado"]; lado: LadoDelLogo }[] = [];
    const itemEn = (clave: string, ladoLogo?: LadoDelLogo) => {
      const e: Record<string, Eleccion> = { ...base };
      delete e[pos.clave];
      e[clave] = {
        ...el,
        texto: { ...t, texto: escrito, lado: ladoLogo, separacionCm: undefined },
      };
      try {
        return (
          escenaDePrenda({
            sku,
            talla: null,
            vista: "Frente",
            bordados: bordadosDeEscena(e),
          }).items.find((i) => i.clave === clave) ?? null
        );
      } catch {
        return null;
      }
    };
    const libre = (item: ItemDeEscena) =>
      !out.some((o) => seEnciman(o.item.cajaPct, item.cajaPct)) &&
      !(enSuLugar && propio !== null && seEnciman(propio.cajaPct, item.cajaPct));
    for (const pecho of ["izquierdo", "derecho"] as const) {
      const delPecho = zonas.filter((z) => z.lado === pecho);
      if (delPecho.length === 0) continue;
      /* ¿Hay logotipo en este pecho? La escena ancla el texto si lo hay. */
      const prueba =
        claveDelLado(delPecho, "abajo", pos.clave) ?? claveDelLado(delPecho, "arriba", pos.clave);
      const conLogo = prueba ? itemEn(prueba.zona.clave, "abajo")?.anclaje != null : false;
      if (conLogo) {
        for (const ladoLogo of ["arriba", "abajo"] as const) {
          const sel = claveDelLado(delPecho, ladoLogo, pos.clave);
          if (!sel) {
            faltan.push({ pecho, lado: ladoLogo });
            continue;
          }
          /* El texto ya está de ese lado en este pecho: no hay fantasma ahí. */
          if (enSuLugar && zonaActual?.lado === pecho && ladoActual === ladoLogo) continue;
          const item = itemEn(sel.zona.clave, ladoLogo);
          if (item && libre(item)) out.push({ zona: sel.zona, item, ladoLogo, exacta: sel.exacta });
        }
        continue;
      }
      for (const z of delPecho) {
        if (z.clave === pos.clave) continue;
        /* UNA ZONA POR LUGAR FÍSICO (2026-11-23, reproducido: dos «Tu texto»
         * apilados bajo el logo). Dos claves del ERP cuyas cajas se enciman
         * —entre sí o con el texto ya puesto— son el mismo lugar: se dibuja una
         * (la otra sigue en la lista de respaldo para teclado). Tampoco se
         * dibuja un fantasma encima de un logotipo. */
        const it = itemEn(z.clave);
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
        if (
          libre(item) &&
          !escena.some((o) => o.tipo === "logo" && seEnciman(o.cajaPct, item.cajaPct))
        )
          out.push({ zona: z, item });
      }
    }
    return { fantasmas: out, faltan };
  }, [
    zonas,
    base,
    el,
    t,
    escrito,
    pos.clave,
    sku,
    propio,
    escena,
    enSuLugar,
    zonaActual,
    ladoActual,
  ]);
  /* Antes de colocar, el texto aún no tiene lugar: si un fantasma cae donde se
   * pintaría por omisión, se pinta sólo el fantasma (no dos «Tu texto»
   * apilados); el fantasma es el que se toca. */
  const ocultarPropio =
    !enSuLugar &&
    propio !== null &&
    fantasmas.some((f) => seEnciman(f.item.cajaPct, propio.cajaPct));

  /* «NO ME MUESTRA DE FRENTE CÓMO SE VA A VER» (Diego, 24-nov vuelta 3). La
   * escala es la física (lo que se firma); lo que cambia es la cámara: puesto
   * el texto, la vista se acerca SOLA a su grupo (logotipo + texto del pecho
   * elegido) con aire para arrastrar; «Ver prenda completa» la aleja. Antes de
   * colocarlo, el pecho con todas las zonas, sin cortarlas. */
  const [completa, setCompleta] = useState(false);
  /* Sólo un texto YA ubicado por quien atiende (con su lado del logotipo, o
   * tocado aquí) se acerca: un texto nuevo debe ver primero todas las zonas. */
  const ubicado = t.lado != null || ubicadoAqui === `${sku}|${pos.clave}`;
  const acercada = enSuLugar && propio !== null && !completa && ubicado;
  const { z, izquierda, arriba } = useMemo(() => {
    if (acercada) {
      const grupo = [propio!.cajaPct, ...(logo ? [logo.cajaPct] : [])];
      const x0 = Math.min(...grupo.map((c) => c.cx - c.ancho / 2));
      const x1 = Math.max(...grupo.map((c) => c.cx + c.ancho / 2));
      const y0 = Math.min(...grupo.map((c) => c.cy - c.alto / 2));
      const y1 = Math.max(...grupo.map((c) => c.cy + c.alto / 2));
      /* El grupo, con aire: ~60 % del ancho del cuadro. */
      return encuadreDelGrupo(
        [
          {
            cx: (x0 + x1) / 2,
            cy: (y0 + y1) / 2,
            ancho: (x1 - x0) * 1.45,
            alto: (y1 - y0) * 1.6,
          },
        ],
        ACERCAMIENTO_MAXIMO,
        ASPECTO,
      );
    }
    if (completa) return { z: 1, izquierda: 0, arriba: 0 };
    /* El pecho: las cajas a la altura del texto (±18 %), no la bastilla. */
    return encuadreDelGrupo(
      [...fantasmas.map((f) => f.item.cajaPct), ...escena.map((i) => i.cajaPct)].filter(
        (c) => !propio || Math.abs(c.cy - propio.cajaPct.cy) < 18,
      ),
      2.4,
      ASPECTO,
    );
    // El encuadre no salta al arrastrar ni al escribir: cambia con el lugar,
    // la letra (el alto del bloque) y el botón de la prenda completa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fantasmas.length, sku, pos.clave, acercada, completa, logo?.clave, propio?.cajaCm.alto]);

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
      /* El pie de la prenda («Arrastra…» y la nota «El ERP no tiene posición…»)
       * se mide de verdad: con 56 fijos la nota de 2 líneas quedaba bajo la barra. */
      const figura = marco.parentElement;
      const pie = figura ? Math.max(56, figura.offsetHeight - marco.offsetHeight + 16) : 56;
      const libre = piso - Math.max(0, techo()) - pie;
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
    /* La nota del pie aparece al colocar el texto: cambia el alto del pie. */
    const pieDeFigura = marco.parentElement?.querySelector(".pdt-pie");
    if (ro && pieDeFigura) ro.observe(pieDeFigura);
    const notaObs =
      typeof MutationObserver === "undefined" || !marco.parentElement
        ? null
        : new MutationObserver(medir);
    if (notaObs && marco.parentElement) notaObs.observe(marco.parentElement, { childList: true });
    return () => {
      window.removeEventListener("resize", medir);
      ro?.disconnect();
      notaObs?.disconnect();
    };
  }, []);
  const [arrastre, setArrastre] = useState<{ desfase: number } | null>(null);
  const raf = useRef(0);
  /** El último lado/cm del arrastre: al soltar, la clave sigue al lado. */
  const arrastreLado = useRef<{ lado: LadoDelLogo; cm: number } | null>(null);

  const aplicar = (l: "arriba" | "abajo", cm: number) => {
    if (l === t.lado && cm === t.separacionCm) return;
    onCambiar({ ...t, lado: l, separacionCm: cm });
  };
  /** Las zonas del pecho donde está el texto (para elegir la clave de su lado). */
  const delPecho = zonaActual ? zonas.filter((z) => z.lado === zonaActual.lado) : [];
  /** Pone el texto `l` del logotipo a `cm`: si ese lado tiene otra clave ERP,
   *  el texto se muda a ella y el lado/cm se aplican al llegar. */
  const irAlLado = (l: LadoDelLogo, cm: number) => {
    const sel = claveDelLado(delPecho, l, pos.clave);
    if (sel && sel.zona.clave !== pos.clave) {
      pendiente = { sku, clave: sel.zona.clave, lado: l, sep: cm };
      onMover(sel.zona.clave);
    } else aplicar(l, cm);
  };
  /** Tocar un fantasma: el texto va a esa clave y, junto a un logotipo, a SU lado. */
  const colocar = (zona: ZonaDeTexto, l?: LadoDelLogo) => {
    ubicadoAqui = `${sku}|${zona.clave}`;
    if (!l) return onMover(zona.clave);
    const cm = separacionValida(
      t.separacionCm ?? relacionConElLogo(zona.descripcion).separacionCm ?? SEPARACION_MIN_CM,
    );
    if (zona.clave === pos.clave) return aplicar(l, cm);
    pendiente = { sku, clave: zona.clave, lado: l, sep: cm };
    onMover(zona.clave);
  };
  /* (a) Al llegar a la clave nueva: el lado y los cm que se eligieron.
   * (b) Un texto cuyo lado contradice su clave (p. ej. arrastrado abajo en el
   * estudio con la clave «arriba del logo», o un pedido copiado) se muda a la
   * clave de su lado al abrir su prenda. Un solo efecto: (b) no debe correr en
   * el mismo pintado en que (a) aplica el lado nuevo (vería el lado viejo y
   * regresaría el texto). */
  useEffect(() => {
    const p = pendiente;
    if (p && p.sku === sku) {
      if (p.clave !== pos.clave) return;
      pendiente = null;
      if (t.lado !== p.lado || t.separacionCm !== p.sep)
        onCambiar({ ...t, lado: p.lado, separacionCm: p.sep });
      return;
    }
    if (arrastreLado.current || !enSuLugar || !logo || !zonaActual || !t.lado) return;
    const nombra = ladoQueNombraElLogo(zonaActual);
    if (nombra && nombra !== t.lado) irAlLado(t.lado, sep);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos.clave, sku, t.lado, enSuLugar, logo != null]);
  /* Lo que la pantalla dice cuando el lado no tiene clave exacta del ERP. */
  const avisos = [
    ...(enSuLugar && logo && zonaActual && ladoActual
      ? [
          avisoDelLado(ladoActual, {
            zona: zonaActual,
            exacta: ladoQueNombraElLogo(zonaActual) === ladoActual,
          }),
        ]
      : []),
    ...faltan
      .filter((f) => !zonaActual || f.pecho === zonaActual.lado)
      .map((f) => avisoDelLado(f.lado, null)),
  ].filter((x): x is string => !!x);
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
      arrastreLado.current = { lado: r.lado, cm: r.separacionCm };
      aplicar(r.lado, r.separacionCm);
    });
  };
  const alSoltar = () => {
    setArrastre(null);
    const fin = arrastreLado.current;
    arrastreLado.current = null;
    if (fin) irAlLado(fin.lado, fin.cm);
  };
  const alTeclear = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    /* Arriba = el texto sube: arriba del logo se aleja, abajo se acerca. */
    const sube = e.key === "ArrowUp";
    const firmado =
      (lado === "arriba" ? sep : -sep) + (sube ? SEPARACION_PASO_CM : -SEPARACION_PASO_CM);
    if (Math.abs(firmado) < SEPARACION_MIN_CM)
      irAlLado(sube ? "arriba" : "abajo", SEPARACION_MIN_CM);
    else irAlLado(firmado > 0 ? "arriba" : "abajo", separacionValida(Math.abs(firmado)));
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
      data-clave={pos.clave}
      data-en-su-lugar={enSuLugar ? "si" : "no"}
      data-arrastrando={arrastre ? "si" : "no"}
      data-acercada={acercada ? "si" : "no"}
      data-completa={completa ? "si" : "no"}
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
          {fantasmas.map(({ zona, item, ladoLogo, exacta }, i) => (
            <button
              key={`${zona.clave}-${ladoLogo ?? ""}`}
              type="button"
              className="pdt-zona sin-minimo"
              style={{ ...caja(item.cajaPct), animationDelay: `${i * 140}ms` }}
              data-testid="zona-del-texto"
              data-clave={zona.clave}
              data-lado={zona.lado}
              data-relacion={zona.relacion}
              data-lado-del-logo={ladoLogo}
              data-exacta={ladoLogo ? (exacta ? "si" : "no") : undefined}
              disabled={zona.ocupada}
              title={`${zona.descripcion.trim()} · ${zona.clave}`}
              aria-label={`Poner el texto aquí: ${nombreDeLaZona(zona.lado, ladoLogo)} · ${zona.descripcion.trim()}`}
              onClick={() => colocar(zona, ladoLogo)}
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
              <span
                className={`pdt-zona-nombre pdt-zona-nombre--${ladoLogo === "arriba" ? "arriba" : "abajo"} ${
                  /* Cerca del borde del cuadro, el nombre se recarga hacia adentro
                   * (x en % del cuadro = margen + cx × acercamiento). */
                  izquierda + item.cajaPct.cx * z > 64
                    ? "pdt-zona-nombre--der"
                    : izquierda + item.cajaPct.cx * z < 36
                      ? "pdt-zona-nombre--izq"
                      : ""
                }`}
                data-testid="nombre-de-la-zona"
                aria-hidden
              >
                {nombreDeLaZona(zona.lado, ladoLogo)}
              </span>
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
        {enSuLugar && propio && (
          <button
            type="button"
            className="pdt-camara"
            data-testid="texto-ver-prenda-completa"
            aria-pressed={completa}
            onClick={() => setCompleta((c) => !c)}
          >
            {completa ? "Acercar al texto" : "Ver prenda completa"}
          </button>
        )}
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
      {avisos.length > 0 && (
        <p className="pdt-aviso" data-testid="aviso-lado-del-logo" role="note">
          {avisos.join(" ")}
        </p>
      )}
    </figure>
  );
}
