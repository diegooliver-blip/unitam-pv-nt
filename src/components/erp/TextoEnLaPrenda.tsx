import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  encuadreEnVista,
  renglonEfectivo,
  textoDeVista,
  type PosicionPrevia,
  type TextoBordado,
} from "@/lib/bordado";
import { fontSizeParaAlto, fuenteDeTexto, renglonesDeTexto } from "@/lib/texto-bordado";
import { HILOS_DISPONIBLES } from "@/lib/catalogo-hilos";
import { escalaDelCm } from "@/components/flujo/paso3/vistas";
import {
  cajaDelTextoJuntoAlLogo,
  familiaDeLaPrevia,
  medirBloquePorRenglon,
  relacionConElLogo,
  type Caja,
} from "@/lib/texto-junto-al-logo";
import { BordadoRealista } from "@/components/erp/bordado/portal/realista/BordadoRealista";
import {
  densidadDelTexto,
  PASO_HILO_TEXTO_MM,
  paletaDelTexto,
  type TextoABordar,
} from "@/lib/texto-a-bordado";
import { hayCanvas, urlDelTexto } from "@/lib/texto-a-bordado-navegador";

/** El texto pasa por el mismo motor de bordado que el logotipo (satín, relieve,
 *  luz y sombra de contacto). `false` → el dibujo SVG de siempre. */
export const TEXTO_BORDADO_REALISTA = true;

/** La imagen plana del texto (data: URL) para el motor; `null` mientras se
 *  rasteriza o en SSR. */
function useUrlDelTexto(t: TextoABordar | null, llave: string): string | null {
  const [url, setUrl] = useState<{ llave: string; url: string | null }>({ llave: "", url: null });
  useEffect(() => {
    if (!t || !TEXTO_BORDADO_REALISTA || !hayCanvas()) return;
    let vivo = true;
    void urlDelTexto(t)
      .then((u) => vivo && setUrl({ llave, url: u }))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
    // La llave resume el texto, la letra, el hilo y la medida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave]);
  return url.llave === llave ? url.url : null;
}

/* EL TEXTO, PUESTO SOBRE LA PRENDA A LA ESCALA QUE DE VERDAD VA A MEDIR.
 *
 * QUÉ ESTABA MAL. El texto se pintaba con `fontSize: clamp(8px, 2.2vw, 24px)`:
 * un tamaño atado al ancho de la VENTANA, no a la prenda. Consecuencias que se
 * veían todos los días en mostrador:
 *
 *   · «JUAN» y «DEPARTAMENTO DE SISTEMAS» salían con la misma letra, así que
 *     el segundo se desbordaba del pecho y nadie se enteraba hasta producción.
 *   · El mismo texto cambiaba de tamaño al girar la tablet.
 *   · Un texto en la ESPALDA —27 cm reales— se veía igual de grande que en la
 *     manga —11 cm—, cuando en la prenda uno mide más del doble que el otro.
 *
 * QUÉ HACE AHORA. El ancho del texto se calcula en centímetros
 * (`medirTexto`) y se convierte a porcentaje de la foto con la regla de tres
 * de la propia posición: `anchoMaxPct` de la posición es lo que ocupa en
 * pantalla su medida máxima real `maxCm`. Un texto de 8.4 cm en una posición
 * de 13 cm ocupa 8.4/13 de lo que ocupa esa posición llena. Nada de esto
 * depende del tamaño de la ventana.
 *
 * POR QUÉ SVG Y NO UN `<span>`. Con `textLength` + `lengthAdjust` el navegador
 * garantiza que el texto dibujado mide EXACTAMENTE el ancho que se calculó. Un
 * `<span>` mide lo que la fuente del sistema quiera, así que el número que la
 * pantalla declara al lado y el dibujo se irían separando —y el dibujo es
 * justamente la prueba que la clienta mira antes de firmar—.
 *
 * LO QUE ESTE DIBUJO NO ES. No es la puntada real: el ancho de cada letra sale
 * de la tipografía de la previa mientras no llegue `Usp_ObtieneCatLetrasTam`
 * (ver `texto-bordado.ts`). Quien lo use está obligado a enseñar esa medida
 * marcada como estimada; por eso la ficha de al lado lo dice y este dibujo no
 * lleva ninguna cifra encima.
 */

/** Lo que el texto ocupa a lo ancho de la foto, en por ciento.
 *
 * `null` cuando esa posición no trae medida capturada: sin `maxCm` no hay
 * regla de tres que valga y no se inventa una escala. Quien reciba `null`
 * dibuja como pueda y lo declara. */
export function anchoTextoPct(
  pos: PosicionPrevia,
  texto: TextoBordado,
  vistaMostrada: string,
  sku?: string,
): number | null {
  const cm = anchoTextoCm(texto);
  if (cm == null) return null;
  /* A LA ESCALA DE LA FOTO, LA MISMA DEL LOGOTIPO (2026-11-23). Antes la
   * regla de tres contra el ENCUADRE de la posición (topado a la tela: el
   * pecho pone 13 cm en 10.8 %), y el texto salía diminuto junto a un
   * logotipo dibujado a 1.15 %/cm. Ver `escalaDelCm` (`vistas.ts`). */
  const k = escalaDelCm(pos, vistaMostrada, sku);
  if (k != null) return cm * k;
  if (pos.maxCm == null || !(pos.maxCm > 0)) return null;
  return (cm / pos.maxCm) * encuadreEnVista(pos, vistaMostrada).anchoMaxPct;
}

/** El ancho del texto en cm a escala física (el renglón más ancho, con la
 *  medida del ERP de su letra). Con la escala de la foto (`escalaDelCm`) da el
 *  ancho en % a la MISMA escala que el logotipo. `null` sin texto. */
export function anchoTextoCm(texto: TextoBordado): number | null {
  const renglones = renglonesDeTexto(textoDeVista(texto).texto);
  if (renglones.length === 0) return null;
  const m = medirBloquePorRenglon(texto, renglones);
  return m.anchoCm > 0 ? m.anchoCm : null;
}

/** «#rrggbb» de un color del catálogo, que llega como «rgb(247,214,231)»
 *  (pvcatcolor) o como hex. `null` si no se deja leer: no se inventa. */
export function hexDelColor(c: string | null | undefined): string | null {
  const v = (c ?? "").trim();
  if (/^#?[0-9a-f]{6}$/i.test(v)) return v.startsWith("#") ? v : `#${v}`;
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${v.slice(1).replace(/./g, (x) => x + x)}`;
  const m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(v);
  if (!m) return null;
  return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
}

/** El color de hilo del renglón `i`: el del hilo EFECTIVO del renglón (el
 *  suyo o el del texto), leído del catálogo real; sin hilo o sin color, el
 *  `colorHex` del texto.
 *
 *  BUG (2026-11-23, reproducido): el 1000 SPECIAL PINK salía blanco/gris. Dos
 *  causas: (1) si el hilo del renglón era el mismo que el del texto se usaba
 *  `colorHex`, que el selector de hilo NO actualiza (se queda en el azul de
 *  marca); (2) el catálogo da «rgb(247,214,231)», no hex, y `paletaDelTexto`
 *  no lo leía: el motor recibía una paleta vacía y lavaba el color. */
export function colorDelRenglon(t: TextoBordado, i: number): string {
  const clave = renglonEfectivo(t, i).hiloClave;
  const rgb = clave ? HILOS_DISPONIBLES.find((h) => h.clave === clave)?.rgb : null;
  return hexDelColor(rgb) ?? hexDelColor(t.colorHex) ?? t.colorHex;
}

/** La letra (familia de la previa) del renglón `i`. */
function familiaDelRenglon(t: TextoBordado, i: number): string {
  return familiaDeLaPrevia(fuenteDeTexto(renglonEfectivo(t, i).tipoLetra)?.nombre, t.fuente);
}

/** Para anclar el texto al logotipo de su mismo pecho (R8). Todo en una misma
 *  unidad isótropa de la vista (p. ej. % del ANCHO de la foto, también en y):
 *  el contenedor del texto ya está centrado en `punto` y mide `anchoTexto`. */
export type JuntoAlLogo = {
  logo: Caja;
  punto: { x: number; y: number };
  anchoTexto: number;
  /** Escala cm→unidad de la vista (la del logotipo); `null` → la del texto. */
  unidadesPorCm: number | null;
  /** Descripción ERP de la posición del texto. */
  descripcion: string;
};

export function TextoEnLaPrenda({
  texto,
  /** Sombra de puntada más marcada sobre foto oscura. */
  relieve = "suave",
  juntoAlLogo,
  centradoEnElBloque = false,
  aumento = 1,
}: {
  /** Escala con la que se pinta (lente × cámara del estudio): el bordado se
   *  calcula a esa resolución para que la letra se vea nítida al acercar. */
  aumento?: number;
  texto: TextoBordado;
  /** La caja que recibe el texto ya es la del bloque de letras (motor de
   *  escena, sin el aire de los acentos): el dibujo se recorre para que el
   *  centro del BLOQUE caiga en el centro de la caja. */
  centradoEnElBloque?: boolean;
  relieve?: "suave" | "fuerte";
  /** Caja del logotipo del mismo pecho. Sin ella, el texto queda en su punto
   *  (la conducta de siempre). Con ella, el texto se recorre a ARRIBA/ABAJO del
   *  logotipo con su separación y nunca se le encima (`texto-junto-al-logo.ts`). */
  juntoAlLogo?: JuntoAlLogo | undefined;
}) {
  const id = `hilo-${useId().replace(/:/g, "")}`;
  const renglones = renglonesDeTexto(textoDeVista(texto).texto);
  const bloque = renglones.length > 0 ? aBordar(texto, renglones) : null;
  const llaveBordado = bloque ? JSON.stringify(bloque) : "";
  const urlPlana = useUrlDelTexto(bloque, llaveBordado);
  /* El ancho SIN transformaciones (la lente escala con `transform`): el
   * aumento llega como dato, igual que en `LogoBordadoHD`. */
  const caja = useRef<HTMLDivElement>(null);
  const [anchoCss, setAnchoCss] = useState(0);
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setAnchoCss(el.offsetWidth || 0);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [urlPlana]);
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const pxPorMm = densidadDelTexto(
    anchoCss * Math.max(1, aumento) * dpr,
    (bloque?.anchoCm ?? 0) * 10,
  );
  if (renglones.length === 0 || !bloque) return null;

  /* A ESCALA FÍSICA, RENGLÓN POR RENGLÓN (2026-11-23): cada renglón con el
   * alto de SU letra del ERP y el ancho que el ERP le mide
   * (`medirBloquePorRenglon`). Antes todos tomaban `altoLetraCm` y la medida
   * estimada, y junto a un logotipo el texto salía diminuto. */
  const m = medirBloquePorRenglon(texto, renglones);
  if (!(m.anchoCm > 0) || !(m.altoCm > 0)) return null;
  const primero = m.renglones[0]!.altoCm;
  const ultimo = m.renglones[m.renglones.length - 1]!.altoCm;
  /* LOS ACENTOS NO SE CORTAN (2026-11-14): el renglón medía justo la altura de
   * la mayúscula y la «É» de «PÉREZ» quedaba fuera del viewBox: la miniatura
   * decía «PEREZ» mientras su nombre accesible decía «PÉREZ». Arriba se deja el
   * aire del acento y abajo el de la ñ/coma; lo que se ve = lo que se borda. */
  const arriba = primero * 0.45;
  const abajo = ultimo * 0.3;
  /* BORDADO, NO TIPOGRAFÍA (2026-11-14): el texto pasa por el mismo efecto
   * de hilo que los logotipos —puntada de satín, luz rasante y relieve— sobre
   * el color del hilo elegido (`colorHex`), sin inventar tonos. El viewBox está
   * en cm: ~16 puntadas por cm. */
  const sombra = relieve === "fuerte" ? 0.05 : 0.025;
  const altoCaja = m.altoCm + arriba + abajo;

  /* JUNTO AL LOGOTIPO: el contenedor ya está en el punto de la posición; el
   * dibujo se recorre con un `translate` en % de SU PROPIA caja, así que no
   * hace falta conocer el tamaño del marco. */
  let recorrido: string | undefined;
  if (centradoEnElBloque && !juntoAlLogo) {
    /* La caja (escena) mide el bloque; el svg, bloque + aire. El centro del
     * bloque queda (arriba − abajo)/2 por debajo del centro del svg. */
    const dy = -((arriba - abajo) / 2 / altoCaja) * 100;
    recorrido = `translateY(${dy}%)`;
  }
  if (juntoAlLogo && juntoAlLogo.anchoTexto > 0) {
    const k = juntoAlLogo.anchoTexto / m.anchoCm;
    const altoTexto = altoCaja * k;
    const r = cajaDelTextoJuntoAlLogo({
      punto: juntoAlLogo.punto,
      anchoTexto: juntoAlLogo.anchoTexto,
      altoTexto,
      logo: juntoAlLogo.logo,
      unidadesPorCm: juntoAlLogo.unidadesPorCm ?? k,
      relacion: relacionConElLogo(juntoAlLogo.descripcion),
    });
    if (r.anclado) {
      /* La caja que se ancló es la del svg completo (con el aire de los
       * acentos): así ni el acento toca el logotipo. */
      const dx = ((r.caja.cx - juntoAlLogo.punto.x) / juntoAlLogo.anchoTexto) * 100;
      const dy = ((r.caja.cy - juntoAlLogo.punto.y) / altoTexto) * 100;
      recorrido = `translate(${dx}%, ${dy}%)`;
    }
  }

  const plano = (
    <svg
      /* El viewBox está EN CENTÍMETROS. */
      viewBox={`0 ${-arriba} ${m.anchoCm} ${altoCaja}`}
      className="block w-full"
      overflow="visible"
      data-bordado="satin"
      aria-hidden
    >
      <defs>
        <filter
          id={id}
          x="-10%"
          y="-20%"
          width="120%"
          height="140%"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="16 1.2"
            numOctaves={2}
            seed={7}
            result="puntada"
          />
          <feComposite in="puntada" in2="SourceAlpha" operator="in" result="relieve" />
          <feDiffuseLighting
            in="relieve"
            surfaceScale={2.2}
            diffuseConstant={1.25}
            lightingColor="#ffffff"
            result="luz"
          >
            <feDistantLight azimuth={235} elevation={58} />
          </feDiffuseLighting>
          <feComposite
            in="SourceGraphic"
            in2="luz"
            operator="arithmetic"
            k1={1.05}
            k2={0.12}
            result="hilo"
          />
          <feComposite in="hilo" in2="SourceAlpha" operator="in" result="bordado" />
          <feDropShadow
            in="bordado"
            dx={0}
            dy={sombra}
            stdDeviation={sombra}
            floodColor="#000000"
            floodOpacity={relieve === "fuerte" ? 0.55 : 0.35}
          />
        </filter>
      </defs>
      <g filter={`url(#${id})`}>
        {m.renglones.map((r) => (
          <text
            key={`${r.indice}-${r.linea}`}
            x={m.anchoCm / 2}
            /* La línea de base va un alto de SU letra por debajo del borde
             * superior de su renglón: las mayúsculas se apoyan en ella. */
            y={r.arribaCm + r.altoCm}
            textAnchor="middle"
            /* LO QUE ATA EL DIBUJO A LA MEDIDA. Sin esto el navegador dibuja el
             * ancho que le dé su fuente y el número de al lado deja de ser
             * cierto. */
            textLength={r.anchoCm}
            lengthAdjust="spacingAndGlyphs"
            fontSize={fontSizeParaAlto(r.altoCm)}
            fontWeight={700}
            /* CADA RENGLÓN CON SU LETRA Y SU HILO (R8): antes los tres salían
             * con la letra y el color del renglón 1. */
            fontFamily={familiaDelRenglon(texto, r.indice)}
            fill={colorDelRenglon(texto, r.indice)}
            data-estimado={r.altoEstimado || r.anchoEstimado || undefined}
          >
            {r.linea}
          </text>
        ))}
      </g>
    </svg>
  );

  /* EL MISMO BORDADO QUE EL LOGOTIPO (2026-11-23): la imagen plana del texto,
   * en su caja física, por `BordadoRealista` (worker + caché). Mientras se
   * calcula —o en SSR— se ve el dibujo SVG de arriba, en la MISMA caja. */
  return (
    <div
      ref={caja}
      style={recorrido ? { transform: recorrido } : undefined}
      data-junto-al-logo={recorrido && juntoAlLogo ? "si" : undefined}
      data-texto-bordado={urlPlana ? "motor" : "plano"}
      className="block w-full"
    >
      {urlPlana ? (
        <BordadoRealista
          src={urlPlana}
          tecnica="bordado"
          anchoMm={m.anchoCm * 10}
          paleta={paletaDelTexto(bloque)}
          pasoHiloMm={PASO_HILO_TEXTO_MM}
          pxPorMm={pxPorMm}
          alterno={plano}
        />
      ) : (
        plano
      )}
    </div>
  );
}

/** El bloque a bordar: cada renglón con su letra, su hilo y su medida física;
 *  la caja con el mismo aire de acentos que el SVG. */
function aBordar(texto: TextoBordado, renglones: string[]): TextoABordar | null {
  const m = medirBloquePorRenglon(texto, renglones);
  if (!(m.anchoCm > 0) || !(m.altoCm > 0)) return null;
  return {
    anchoCm: m.anchoCm,
    altoCm: m.altoCm,
    aireArribaCm: m.renglones[0]!.altoCm * 0.45,
    aireAbajoCm: m.renglones[m.renglones.length - 1]!.altoCm * 0.3,
    renglones: m.renglones.map((r) => ({
      linea: r.linea,
      familia: familiaDelRenglon(texto, r.indice),
      colorHex: colorDelRenglon(texto, r.indice),
      altoCm: r.altoCm,
      anchoCm: r.anchoCm,
      arribaCm: r.arribaCm,
    })),
  };
}
