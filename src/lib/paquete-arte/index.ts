/* La puerta del paquete de arte.
 *
 * El contrato —`PaqueteArte`, `ARCHIVOS_DEL_PAQUETE`, `carpetaDelPaquete`—
 * sigue viviendo en `@/lib/paquete-de-arte`. Aquí está quien lo cumple. */

export {
  armarPaquete,
  prepararPaquete,
  prepararPaqueteVectorial,
  archivosDelPaquete,
  pendientesDelPaquete,
  fichaParaElArchivo,
  MOTIVO_SIN_BORRADOR,
  MOTIVO_SIN_TRANSFORMACION,
  CLIENTE_PENDIENTE,
  TECNICA_PENDIENTE,
  type EntradaDelPaquete,
  type PaqueteListo,
  type ArchivoEscrito,
} from "@/lib/paquete-arte/armar";

export {
  generarDerivados,
  MOTIVO_SIN_EPS,
  type ResultadoDeDerivados,
  type DerivadoFaltante,
} from "@/lib/paquete-arte/derivados";

export {
  hojaDeArtePdf,
  bloquesDeLaHoja,
  renglonesDeHilos,
  LO_QUE_NO_AUTOMATIZA,
  NOTA_HILO_PENDIENTE,
  type BloqueDeLaHoja,
  type RenglonDeHilo,
} from "@/lib/paquete-arte/hoja";

export {
  tiraDeLaTransformacion,
  panelesDeLaTira,
  type ImagenesDeLaTira,
  type PanelDeLaTira,
} from "@/lib/paquete-arte/transformacion";

export {
  arteDesdeCompilado,
  FIDELIDAD_SIN_MEDIR,
  type DatosDelArte,
} from "@/lib/paquete-arte/desde-compilado";

export {
  MARGEN_MM,
  PPP_MINIMO,
  LADO_LARGO_MINIMO_PX,
  TOPE_MEGAPIXELES_VECTOR,
  TOPE_MEGAPIXELES_RASTER,
  REGLA_DE_RESOLUCION,
  planearResolucion,
  encuadrarSvg,
  cajaDeTinta,
  pngDesdeVector,
  type PngEntregado,
  type SvgEncuadrado,
  type EntregablesDelPaquete,
} from "@/lib/paquete-arte/entregable";

export {
  pngDesdeRaster,
  escalarLanczosPorPasos,
  DECLARACION_NO_VECTORIAL,
  ARCHIVO_PNG_RASTER,
} from "@/lib/paquete-arte/escalado";

export {
  prepararPaqueteSinVector,
  prepararPaqueteSinVectorEscalado,
  SUFIJO_NO_VECTORIAL,
  type EntradaSinVector,
  type PaqueteSinVector,
  type PaqueteSinVectorListo,
} from "@/lib/paquete-arte/sin-vector";

export { leerSvg, rasterizarSvgPlano, type LecturaDeSvg } from "@/lib/paquete-arte/raster";
export {
  codificarPng,
  codificarPngPorFranjas,
  decodificarPng,
  metadatosDePng,
  comoDataUrl,
  bytesDeDataUrl,
} from "@/lib/paquete-arte/png";
export { DocumentoPdf, PaginaPdf } from "@/lib/paquete-arte/pdf";
export { zipDelPaquete } from "@/lib/paquete-arte/zip";

export {
  prepararPaqueteDeDiseno,
  rgbaDeDataUrl,
  aColoresPlanos,
  rgbDeHilo,
  nombreDelOriginal,
  esVectorDeOrigen,
  ARCHIVO_RECORTE,
  ARCHIVO_LIMPIO,
  ARCHIVO_COLORES_PLANOS,
  CARPETA_BORRADOR_VECTORIAL,
  INSTRUCCION_WILCOM,
  AVISO_LIMPIO,
  type EntradaDeDiseno,
  type PaqueteDeDiseno,
  type PaqueteDeDisenoListo,
} from "@/lib/paquete-arte/diseno";
