/* AJUSTE SOLO A LA MEDIDA MÁXIMA DE LA POSICIÓN (Diego, 2026-10-23: «esas
 * leyendas en cada posición habilitada deberían ajustarse automáticamente, no
 * yo tener que andarle moviendo»). Si el logotipo rebasa la máxima de la
 * posición en alguna talla de la partida (la misma fuente que la leyenda roja:
 * pvuPosicionPrendaDetalle vía `medidaEnTalla`, comparada con `excedeLaMedida`,
 * ManualMedidasEditor.cs:599-683), se escala conservando la proporción al mayor
 * alto×ancho que cabe en todas. Sin medida del ERP en una talla, esa talla no
 * limita (igual que el NT). Nada bloquea. */
import {
  excedeLaMedida,
  type MedidaDeTalla,
  type MedidaDelLogo,
} from "@/lib/erp/medida-de-la-posicion";
import { medidaEnTexto } from "@/lib/medida-del-logotipo-cm";

export type AjusteALaMaxima = { anchoCm: number; altoCm: number; aviso: string };

const excede = (logo: MedidaDelLogo, medidas: readonly MedidaDeTalla[]) =>
  medidas.some((m) => excedeLaMedida(logo, m) === true);

/** `null` si ya cabe (o no hay con qué medir); si no, la medida ajustada. */
export function ajustarALaMaxima(
  logo: MedidaDelLogo,
  medidas: readonly (MedidaDeTalla | null)[],
): AjusteALaMaxima | null {
  const ms = medidas.filter((m): m is MedidaDeTalla => m != null);
  if (!(logo.anchoCm > 0 && logo.altoCm > 0) || !excede(logo, ms)) return null;
  /* Escala por décimas de cm del lado mayor: el resultado se lee en la ficha
   * con un decimal y nunca rebasa. */
  const r1 = (v: number) => Math.floor(v * 10) / 10;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const s = (lo + hi) / 2;
    if (excede({ ...logo, anchoCm: logo.anchoCm * s, altoCm: logo.altoCm * s }, ms)) hi = s;
    else lo = s;
  }
  let anchoCm = r1(logo.anchoCm * lo);
  let altoCm = r1(logo.altoCm * lo);
  /* Lo que se entrega tiene que caber TAL COMO QUEDA ESCRITO (un decimal): es
   * lo que el cierre revisa punto por punto contra el aro (2026-12-14). */
  const prop = logo.anchoCm / logo.altoCm;
  for (let i = 0; i < 20 && anchoCm > 0.1 && altoCm > 0.1; i++) {
    if (!excede({ ...logo, anchoCm, altoCm }, ms)) break;
    if (prop >= 1) {
      anchoCm = r1(anchoCm - 0.1 + 1e-9);
      altoCm = r1(anchoCm / prop + 1e-9);
    } else {
      altoCm = r1(altoCm - 0.1 + 1e-9);
      anchoCm = r1(altoCm * prop + 1e-9);
    }
  }
  if (!(anchoCm > 0 && altoCm > 0)) return null;
  return { anchoCm, altoCm, aviso: textoDelAjuste(anchoCm, altoCm) };
}

/** C45 (2026-12-21): ancho primero, largo después, un decimal. */
export const textoDelAjuste = (anchoCm: number, altoCm: number) =>
  `Ajustado a ${medidaEnTexto({ ancho: anchoCm, largo: altoCm })}, la máxima de esta posición.`;

/** Logotipo de otra sucursal: su tamaño no se cambia; sólo se avisa. */
export const AVISO_FIJO_REBASA =
  "Este logotipo es de otra sucursal y su tamaño no se cambia: rebasa la máxima de esta posición. Puedes continuar; Bordados lo revisa.";
