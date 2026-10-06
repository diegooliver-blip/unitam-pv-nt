import catalogo from "@/../datos-reales/derivados/pvcatborimp-codigo.json";

/* CODIGO_DIGIT DEL ALTA · lo calcula el SP, aquí sólo se comprueba el par.
 *
 * Spu_SolLogInsertaNvoLog resuelve el código de digitalización él solo:
 *   SELECT @coddig = digitalizacion FROM pvcatborimp_codigo
 *    WHERE tipologotipo=@tipologo AND tamano=@tamano
 * Si el par (@tipologo, @tamano) no está en la tabla, @coddig queda NULL y el
 * logotipo se da de alta sin digitalización. Por eso, antes de mandar, el par
 * tiene que existir con su TEXTO EXACTO; si no, el alta sale PENDIENTE con su
 * motivo y no se manda (Diego, 2026-10-06).
 *
 * Fuente: datos-reales/derivados/pvcatborimp-codigo.json (SELECT de solo
 * lectura del 2026-10-06). SQL Server compara varchar sin espacios finales:
 * «Parche » (con espacio) casa con «Parche». */

export type FilaBorimp = (typeof catalogo.filas)[number];

export const PVCATBORIMP_CODIGO: readonly FilaBorimp[] = catalogo.filas;

const sinFinales = (s: string): string => s.replace(/\s+$/, "");

/** La fila de pvcatborimp_codigo para el par exacto, o null. */
export function filaDeBorimp(tipologo: string, tamano: string): FilaBorimp | null {
  const t = sinFinales(tipologo);
  const z = sinFinales(tamano);
  if (!t || !z) return null;
  return (
    PVCATBORIMP_CODIGO.find(
      (f) => sinFinales(f.Tipologotipo) === t && sinFinales(f.Tamano) === z,
    ) ?? null
  );
}

/** Motivo de PENDIENTE si el par no existe; null si existe. */
export function faltaDeCodigoDigit(tipologo: string, tamano: string): string | null {
  if (filaDeBorimp(tipologo, tamano)) return null;
  return (
    `El par técnica «${tipologo}» × tamaño «${tamano}» no está en pvcatborimp_codigo: ` +
    "el SP no podría sacar codigo_digit. No se manda."
  );
}
