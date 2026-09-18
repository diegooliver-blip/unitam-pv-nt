import { encuadreEnVista, type PosicionPrevia, type TextoBordado } from "@/lib/bordado";
import {
  fontSizeParaAlto,
  INTERLINEADO_ESTIMADO,
  medirTexto,
  renglonesDeTexto,
} from "@/lib/texto-bordado";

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
  const renglones = renglonesDeTexto(texto.texto);
  if (renglones.length === 0) return null;
  const m = medirTexto(renglones, texto.altoLetraCm, texto.tipoLetra ?? "");
  if (!(m.anchoCm > 0)) return null;
  return (m.anchoCm / pos.maxCm) * encuadreEnVista(pos, vistaMostrada).anchoMaxPct;
}

export function TextoEnLaPrenda({
  texto,
  /** Sombra de puntada más marcada sobre foto oscura. */
  relieve = "suave",
}: {
  texto: TextoBordado;
  relieve?: "suave" | "fuerte";
}) {
  const renglones = renglonesDeTexto(texto.texto);
  if (renglones.length === 0) return null;

  const m = medirTexto(renglones, texto.altoLetraCm, texto.tipoLetra ?? "");
  if (!(m.anchoCm > 0) || !(m.altoCm > 0)) return null;

  /* El paso entre renglones: el alto de la letra más su separación. Es el
   * mismo número con el que `medirTexto` calculó el alto total, así que el
   * último renglón termina justo en el borde del viewBox. */
  const paso = texto.altoLetraCm * (1 + INTERLINEADO_ESTIMADO);

  return (
    <svg
      /* El viewBox está EN CENTÍMETROS. Por eso todo lo de dentro se escribe
       * en cm y no hay una segunda unidad que mantener sincronizada. */
      viewBox={`0 0 ${m.anchoCm} ${m.altoCm}`}
      className="block w-full"
      style={{
        filter:
          relieve === "fuerte"
            ? "drop-shadow(0 1px 3px rgba(0,0,0,0.55))"
            : "drop-shadow(0 0.5px 0 rgba(255,255,255,0.45)) drop-shadow(0 -0.5px 0 rgba(0,0,0,0.35))",
      }}
      aria-hidden
    >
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
          fontFamily={texto.fuente === "Cursiva" ? "cursive" : "inherit"}
          fill={texto.colorHex}
        >
          {linea}
        </text>
      ))}
    </svg>
  );
}
