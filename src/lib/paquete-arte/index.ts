/* La puerta del paquete de arte.
 *
 * El contrato —`PaqueteArte`, `ARCHIVOS_DEL_PAQUETE`, `carpetaDelPaquete`—
 * sigue viviendo en `@/lib/paquete-de-arte`. Aquí está quien lo cumple. */

export {
  armarPaquete,
  prepararPaquete,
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

export { leerSvg, rasterizarSvgPlano, type LecturaDeSvg } from "@/lib/paquete-arte/raster";
export { codificarPng, decodificarPng, comoDataUrl, bytesDeDataUrl } from "@/lib/paquete-arte/png";
export { DocumentoPdf, PaginaPdf } from "@/lib/paquete-arte/pdf";
export { zipDelPaquete } from "@/lib/paquete-arte/zip";
