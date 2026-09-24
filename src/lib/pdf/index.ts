/* La puerta del módulo. Quien genere el PDF importa de aquí y de `pedido-pdf.ts`
 * (el contrato); el resto del módulo es interno. */
export {
  nombreDelVector,
  SIN_PUBLICAR,
  type EntradaDelPdf,
  type LogotipoDelPdf,
  type Publicacion,
} from "@/lib/pdf/entrada";
export {
  ESTANDAR_DECLARADO,
  generarPdfDelPedido,
  pesaDeMas,
  type PdfDelPedido,
} from "@/lib/pdf/generar";
export {
  armarSecciones,
  marcasDeLasSecciones,
  seccionesParaJson,
  type Bloque,
  type Marca,
  type Renglon,
  type Seccion,
} from "@/lib/pdf/secciones";
export { armarPedidoJson, FORMATO_PEDIDO_JSON, type PedidoJson } from "@/lib/pdf/pedido-json";
export { leerSvg, segmentosDe, SvgNoIncrustable, type SvgLeido } from "@/lib/pdf/svg-vectorial";
