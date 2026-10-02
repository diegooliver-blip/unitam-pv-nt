/* LA LÓGICA DE TRATAMIENTO DE FOTOS, en datos · la contraparte en código de
 * `conocimiento/logotipo/10-logica-de-tratamiento-de-fotos.md`.
 *
 * El documento es la fuente de verdad del proceso foto → logotipo; este
 * archivo dice, paso por paso, QUÉ archivo y QUÉ función lo implementan HOY y
 * en qué estado está. `evals/datos/reglas-logica-de-fotos.ts` amarra los dos:
 * mismos ids, mismo orden, misma versión, y cada archivo/función citado existe.
 *
 * No importa nada: es una tabla, para que la pueda leer quien sea (la pantalla,
 * la bitácora, un eval) sin cargar el pipeline. Cambiar un paso aquí sin
 * cambiar el documento —o al revés— rompe la prueba, a propósito. */

/** Versión de la lógica. Sube cuando cambia el documento. */
/** v2: `elegirK` agrupa tonos (ΔE 10) y funde mezclas de borde antes del umbral de ganancia. */
export const LOGICA_DE_FOTOS_VERSION = "v2";

export type EstadoDelPaso = "implementado" | "parcial" | "falta";

export type Implementacion = {
  /** Ruta desde la raíz del repo. */
  archivo: string;
  /** Nombre de la función (o constante) que hace el trabajo en ese archivo. */
  funcion: string;
};

export type PasoDeLaLogica = {
  n: number;
  id: string;
  implementa: readonly Implementacion[];
  estado: EstadoDelPaso;
  /** Qué falta, si el estado no es `implementado`. */
  falta?: string;
};

export const PASOS_DE_LA_LOGICA: readonly PasoDeLaLogica[] = [
  {
    n: 1,
    id: "recibir-normalizar",
    implementa: [{ archivo: "src/lib/entrada-de-imagen.ts", funcion: "normalizarImagen" }],
    estado: "parcial",
    falta: "PDF multipágina: sólo se usa la primera página; no se deja elegir otra.",
  },
  {
    n: 2,
    id: "diagnostico",
    implementa: [{ archivo: "src/lib/vector/pre-analisis.ts", funcion: "preAnalizar" }],
    estado: "implementado",
  },
  {
    n: 3,
    id: "hay-logo",
    implementa: [
      { archivo: "src/lib/vector/localizar-logotipo.ts", funcion: "localizarYPreAnalizar" },
      { archivo: "src/lib/vector/pipeline-logotipo.ts", funcion: "motivosDeVolverATomar" },
    ],
    estado: "parcial",
    falta: "Con varias marcas en la foto no se pregunta cuál: se toma una sola.",
  },
  {
    n: 4,
    id: "delimitar",
    implementa: [
      { archivo: "src/lib/vector/detector-logotipo.ts", funcion: "detectarLogotipos" },
      { archivo: "src/lib/vector/localizar-logotipo.ts", funcion: "localizarYPreAnalizar" },
      { archivo: "src/lib/vector/rescate-por-anillo.ts", funcion: "rescatarPorElAnillo" },
    ],
    estado: "parcial",
    falta: "La caja no alcanza IoU ≥ 0.85 en 4 de las 7 fotos reales (01, 02, 03, 07).",
  },
  {
    n: 5,
    id: "geometria",
    implementa: [
      { archivo: "src/lib/vector/pre-analisis.ts", funcion: "homografia" },
      { archivo: "src/lib/vector/pre-analisis.ts", funcion: "proporcionReal" },
    ],
    estado: "parcial",
    falta: "No gira 90°/180° ni voltea; giros grandes sin soporte (foto 03, 75°) no se resuelven.",
  },
  {
    n: 6,
    id: "bordes",
    implementa: [{ archivo: "src/lib/vector/pre-analisis.ts", funcion: "analizar" }],
    estado: "parcial",
    falta: "La guarda del recorte y el juntar migajas están calibrados con fotos sintéticas.",
  },
  {
    n: 7,
    id: "extraer",
    implementa: [{ archivo: "src/lib/vector/pipeline-logotipo.ts", funcion: "etapasDelPipeline" }],
    estado: "implementado",
  },
  {
    n: 8,
    id: "recorte-por-puntos",
    implementa: [
      { archivo: "src/lib/logo-trazo.ts", funcion: "contornoDe" },
      { archivo: "src/lib/logo-imagen.ts", funcion: "contornoParaElErp" },
    ],
    estado: "parcial",
    falta: "El polígono sale solo del contorno; no hay edición de los puntos en src/lib.",
  },
  {
    n: 9,
    id: "quitar-fondo",
    implementa: [
      { archivo: "src/lib/vector/contraformas.ts", funcion: "separarDelFondoRobusto" },
      { archivo: "src/lib/vector/compilar.ts", funcion: "sinHalo" },
      { archivo: "src/lib/vector/sin-reflejo.ts", funcion: "sinRayaDeLaOrilla" },
    ],
    estado: "parcial",
    falta: "Las marcas de agua encima del logotipo (fotos 05 y 07) no se quitan.",
  },
  {
    n: 10,
    id: "limpieza-resolucion",
    implementa: [
      { archivo: "src/lib/vector/sin-reflejo.ts", funcion: "sinReflejo" },
      { archivo: "src/lib/vector/ajuste-al-contorno.ts", funcion: "sinFragmentos" },
      { archivo: "src/lib/vector/supermuestreo.ts", funcion: "supermuestrearYAplanar" },
    ],
    estado: "parcial",
    falta: "Ampliar no agrega detalle: no hay superresolución local.",
  },
  {
    n: 11,
    id: "luz-color",
    implementa: [{ archivo: "src/lib/vector/pre-analisis.ts", funcion: "analizar" }],
    estado: "implementado",
  },
  {
    n: 12,
    id: "centrar-dimensionar",
    implementa: [
      { archivo: "src/lib/vector/ajuste-al-contorno.ts", funcion: "ajustarAlContorno" },
      { archivo: "src/lib/vector/medida.ts", funcion: "medidaDelVector" },
      { archivo: "src/lib/logo-imagen.ts", funcion: "ajustarLogotipo" },
    ],
    estado: "implementado",
  },
  {
    n: 13,
    id: "formatos",
    implementa: [
      { archivo: "src/lib/vector/compilar.ts", funcion: "compilarVector" },
      { archivo: "src/lib/formato-para-el-erp.ts", funcion: "aArchivoDelErp" },
      { archivo: "src/lib/paquete-arte/derivados.ts", funcion: "generarDerivados" },
    ],
    estado: "parcial",
    falta: "No se genera logo.eps (MOTIVO_SIN_EPS).",
  },
  {
    n: 14,
    id: "hilos",
    implementa: [
      { archivo: "src/lib/leer-colores.ts", funcion: "leerColoresDelArte" },
      { archivo: "src/lib/hilos-mapa.ts", funcion: "sugerirHilos" },
    ],
    estado: "parcial",
    falta:
      "El catálogo IRIS no trae RGB: el emparejamiento automático corre sobre un catálogo de prueba.",
  },
  {
    n: 15,
    id: "compuerta-fidelidad",
    implementa: [{ archivo: "src/lib/compuerta-fidelidad.ts", funcion: "medirFidelidad" }],
    estado: "parcial",
    falta: "No lee las letras (OCR): el texto sale siempre «no concluyente».",
  },
];
