import { useId } from "react";
import {
  encuadreEnVista,
  renglonEfectivo,
  textoDeVista,
  type PosicionPrevia,
  type TextoBordado,
} from "@/lib/bordado";
import {
  fontSizeParaAlto,
  fuenteDeTexto,
  INTERLINEADO_ESTIMADO,
  medirTexto,
  renglonesDeTexto,
} from "@/lib/texto-bordado";
import { HILOS_DISPONIBLES } from "@/lib/catalogo-hilos";
import {
  cajaDelTextoJuntoAlLogo,
  familiaDeLaPrevia,
  relacionConElLogo,
  type Caja,
} from "@/lib/texto-junto-al-logo";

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
): number | null {
  if (pos.maxCm == null || !(pos.maxCm > 0)) return null;
  const renglones = renglonesDeTexto(textoDeVista(texto).texto);
  if (renglones.length === 0) return null;
  const m = medirTexto(renglones, texto.altoLetraCm, texto.tipoLetra ?? "");
  if (!(m.anchoCm > 0)) return null;
  return (m.anchoCm / pos.maxCm) * encuadreEnVista(pos, vistaMostrada).anchoMaxPct;
}

/** El color de hilo del renglón `i`: si el renglón trae su propio hilo y ese
 *  hilo trae su color, ése; si no, el del texto (`colorHex`), como siempre. */
function colorDelRenglon(t: TextoBordado, i: number): string {
  const clave = renglonEfectivo(t, i).hiloClave;
  if (!clave || clave === t.hiloClave) return t.colorHex;
  const rgb = HILOS_DISPONIBLES.find((h) => h.clave === clave)?.rgb;
  return rgb && rgb.trim() !== "" ? rgb : t.colorHex;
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
}: {
  texto: TextoBordado;
  relieve?: "suave" | "fuerte";
  /** Caja del logotipo del mismo pecho. Sin ella, el texto queda en su punto
   *  (la conducta de siempre). Con ella, el texto se recorre a ARRIBA/ABAJO del
   *  logotipo con su separación y nunca se le encima (`texto-junto-al-logo.ts`). */
  juntoAlLogo?: JuntoAlLogo | undefined;
}) {
  const id = `hilo-${useId().replace(/:/g, "")}`;
  const renglones = renglonesDeTexto(textoDeVista(texto).texto);
  if (renglones.length === 0) return null;

  const m = medirTexto(renglones, texto.altoLetraCm, texto.tipoLetra ?? "");
  if (!(m.anchoCm > 0) || !(m.altoCm > 0)) return null;

  /* El paso entre renglones: el alto de la letra más su separación. Es el
   * mismo número con el que `medirTexto` calculó el alto total, así que el
   * último renglón termina justo en el borde del viewBox. */
  const paso = texto.altoLetraCm * (1 + INTERLINEADO_ESTIMADO);
  /* LOS ACENTOS NO SE CORTAN (2026-11-14): el renglón medía justo la altura de
   * la mayúscula y la «É» de «PÉREZ» quedaba fuera del viewBox: la miniatura
   * decía «PEREZ» mientras su nombre accesible decía «PÉREZ». Arriba se deja el
   * aire del acento y abajo el de la ñ/coma; lo que se ve = lo que se borda. */
  const arriba = texto.altoLetraCm * 0.45;
  const abajo = texto.altoLetraCm * 0.3;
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

  return (
    <svg
      style={recorrido ? { transform: recorrido } : undefined}
      data-junto-al-logo={recorrido ? "si" : undefined}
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
        {renglones.map((linea, i) => (
          <text
            key={`${i}-${linea}`}
            x={m.anchoCm / 2}
            /* La línea de base va un alto de letra por debajo del borde
             * superior de su renglón: las mayúsculas se apoyan en ella. */
            y={i * paso + texto.altoLetraCm}
            textAnchor="middle"
            /* LO QUE ATA EL DIBUJO A LA MEDIDA. Sin esto el navegador dibuja el
             * ancho que le dé su fuente y el número de al lado deja de ser
             * cierto. */
            textLength={m.anchoPorRenglonCm[i]}
            lengthAdjust="spacingAndGlyphs"
            fontSize={fontSizeParaAlto(texto.altoLetraCm)}
            fontWeight={700}
            /* CADA RENGLÓN CON SU LETRA Y SU HILO (R8): antes los tres salían
             * con la letra y el color del renglón 1. */
            fontFamily={familiaDelRenglon(texto, i)}
            fill={colorDelRenglon(texto, i)}
          >
            {linea}
          </text>
        ))}
      </g>
    </svg>
  );
}
