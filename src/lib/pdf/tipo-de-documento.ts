/* QUÉ DOCUMENTO SE DESCARGA AL TERMINAR (punto 1 de docs/MEJORAS-2026-10-14.md).
 *
 * Dos documentos del MISMO pedido, leídos de la MISMA entrada (`EntradaDelPdf`):
 *  · la cotización para el cliente, que es el PDF de siempre (`generar.ts`);
 *  · la orden de producción, interna y SIN PRECIOS (D2, Diego 2026-10-14):
 *    `orden-de-produccion.ts`.
 *
 * EL NOMBRE DEL ARCHIVO no lleva el nombre del cliente: es dato personal y se
 * queda en el dispositivo (Descargas de la tablet). Sólo folio y tipo. Sin
 * folio no hay archivo: un PDF sin folio es un pedido que nadie puede buscar.
 *
 * Puro a propósito: lo prueba `evals/datos/reglas-pdf-orden-de-produccion.ts`. */

export type TipoDeDocumento = "cotizacion" | "produccion";
export type EleccionDeDocumento = TipoDeDocumento | "ambos";

export const OPCIONES_DE_DOCUMENTO: readonly {
  valor: EleccionDeDocumento;
  rotulo: string;
  detalle: string;
}[] = [
  {
    valor: "cotizacion",
    rotulo: "Cotización para el cliente",
    detalle: "El pedido con precios, el logotipo y la firma.",
  },
  {
    valor: "produccion",
    rotulo: "Orden de producción (interna)",
    detalle: "Prendas, tallas, bordados e hilos. Sin precios.",
  },
  { valor: "ambos", rotulo: "Ambos", detalle: "Se descargan los dos archivos." },
];

/** Qué archivos salen de una elección, en el orden en que se descargan. */
export const tiposDe = (e: EleccionDeDocumento): TipoDeDocumento[] =>
  e === "ambos" ? ["cotizacion", "produccion"] : [e];

/** El folio, limpio para un nombre de archivo: sólo letras, dígitos y guiones.
 *  `""` cuando no hay folio con qué nombrarlo. */
const folioParaArchivo = (folio: string | null | undefined): string =>
  String(folio ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");

/** `true` sólo con un folio que dé nombre al archivo. */
export const puedeDescargar = (folio: string | null | undefined): boolean =>
  folioParaArchivo(folio) !== "";

/** `UNITAM_{folio}_{tipo}.pdf`. `null` sin folio: no se descarga. */
export function nombreDelArchivo(
  folio: string | null | undefined,
  tipo: TipoDeDocumento,
): string | null {
  const f = folioParaArchivo(folio);
  return f ? `UNITAM_${f}_${tipo}.pdf` : null;
}
