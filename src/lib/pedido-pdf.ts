/* El documento que se lleva el cliente.
 *
 * QUÉ HAY HOY. `DocumentoPedido.tsx` es una hoja oculta que solo aparece al
 * imprimir, y `impresion-pedido.ts` traduce las reglas de impresión del ERP.
 * Sirve para imprimir en la sucursal. No sirve para que el cliente se lleve
 * algo, ni para que dentro de cinco años alguien pueda abrir el pedido sin
 * nuestro servidor.
 *
 * QUÉ CAMBIA. Un PDF descargable que reúne tres cosas que hoy viven separadas:
 * quién es el cliente, **qué le pasó a su logotipo** (original → recorte →
 * fondo → vector), y el pedido completo con su firma y sus hashes. El vector
 * viaja DENTRO del archivo, no como una imagen del vector: quien lo abra puede
 * sacar el `logo.svg` y el `pedido.json` de los adjuntos.
 *
 * LA REGLA DEL DINERO. El PDF no hace aritmética. Imprime lo que devolvió
 * `cotizar` en el servidor. Si una suma del PDF puede diferir de la del
 * mostrador, ya hay dos verdades del mismo pedido.
 *
 * LO QUE EL ENTORNO NO TIENE, Y POR ESO SE DECIDE ASÍ. En esta máquina no hay
 * Typst, ni Ghostscript, ni Inkscape, ni ImageMagick, ni pdftoppm. Node 24 y
 * Python 3.12, nada más. Así que el generador arranca por la vía de Node puro
 * y la conformidad PDF/A queda declarada como pendiente hasta que se pueda
 * validar de verdad. Escribir "PDF/A-3b" sin haberlo verificado sería
 * exactamente el tipo de dato inventado que este proyecto no admite.
 */

/** Conformidad REALMENTE alcanzada, no la deseada. `no-verificado` es un
 *  estado legítimo y se imprime como tal en la bitácora del pedido. */
export type Estandar = "PDF/A-3b" | "PDF-1.7" | "no-verificado";

export type Adjunto = {
  /** Nombre con el que aparece en el panel de adjuntos del visor. */
  nombre: string;
  /** Para qué sirve: el vector del cliente, los datos del pedido. */
  relacion: "source" | "data";
  bytes: number;
  sha256: string;
};

export type PedidoPDF = {
  folio: string;
  ruta: string;
  /** URL con caducidad. El cliente la abre desde el QR de la pantalla de
   *  confirmación, que es como de verdad se lleva el documento en mostrador. */
  urlFirmada: string;
  caducaEn: string;
  /** Se calcula DESPUÉS de generar el archivo. Por eso no puede imprimirse
   *  dentro de él: un documento no puede contener su propio hash. Lo que sí va
   *  impreso en la portada es el hash del `pedido.json` adjunto. */
  sha256Pdf: string;
  bytes: number;
  msGeneracion: number;
  estandar: Estandar;
  adjuntos: readonly Adjunto[];
  /** Cuántas marcas DEMO o PENDIENTE salieron impresas. Si es cero en un
   *  pedido que tenía huecos, el generador se está callando algo. */
  marcasDemo: number;
};

/** Las secciones, en el orden en que se leen. La transformación del logotipo
 *  no es un adorno: es la sección por la que existe este documento. */
export const SECCIONES_DEL_PDF = [
  "portada",
  "cliente",
  "prendas",
  "transformacion-del-logotipo",
  "bordado",
  "simulacion-en-tela",
  "cargos",
  "entrega",
  "firma-y-evidencia",
] as const;

export type SeccionDelPdf = (typeof SECCIONES_DEL_PDF)[number];

/** Tres días. Suficiente para que el cliente lo baje con calma, corto para que
 *  un enlace filtrado no viva para siempre. Renovable desde mostrador. */
export const HORAS_DE_VIGENCIA = 72;

/** Tope de peso. Por encima de esto el documento deja de ser algo que se manda
 *  por WhatsApp, que es como de verdad viaja. */
export const MAX_BYTES_DEL_PDF = 2 * 1024 * 1024;
