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
export const LOGICA_DE_FOTOS_VERSION = "v19";

/** Qué cambió en la última versión, en una línea (el documento, §5.1). */
export const CAMBIO_DE_LA_VERSION =
  "v19: reducción perceptual de colores del vector (I6). Al final de `trazar.ts:elegirK`, `reduccionPerceptual`: (1) los colores que quedan se agrupan por enlace completo a ΔE00 ≤ DELTA_E00_MISMO_COLOR_DEL_VECTOR = 10 (= DELTA_E_OTRO_COLOR; no el 20 de los hilos: en el vector fundir borra una frontera) y gana el de más núcleo; (2) un color sin cuerpo —núcleo < PESO_MINIMO_DEL_NUCLEO = 0.02 del núcleo total, núcleo < la mitad de lo asignado asignado < 3 % y con un pariente a ΔE00 ≤ 20; una raya fina de otro color se queda— se va como «poco». Calibración (86 casos con vector, entrada real del pipeline capturada; reproduce v17 exacto): nColores exacto 69 → 72, a un hilo 85 → 86, de más 10 → 6, de menos 7 → 8 (baja-128-pan-anillo 4 → 3); el peso mínimo no movió ningún caso, lo que mueve es la fusión ΔE00. Juez: `evals/datos/reglas-vector-reduccion-de-colores.ts`. v18: luz pareja y limpieza sobre la caja de la tinta. `pipeline-logotipo.ts:normalizarLuz` estira p1–p99 → 0–255 con la misma recta en los tres canales sólo si la foto viene subexpuesta (p99 < 150) o lavada (p1 ≥ 100, rango < 120, croma p99 < 80), con logotipo ubicado de ≥ 90 px; si la caja de la tinta con aire (0.1, piso 16 px) cubre ≤ 0.5 de una foto de ≥ 3 MP, halo/raya/empaque/reflejo corren sobre ella. Juez: `evals/datos/reglas-vector-estres-pipeline.ts` (14 entradas sintéticas). v17: el empaque pegado al marco sale. Tras `sinRayaDeLaOrilla`, `contraformas.ts:sinEmpaqueEnElMarco` parte la tinta gruesa (apertura de radio RADIO_DEL_BRILLO = 4 dentro de su color, regiones a ΔE76 < DELTA_E_DE_REGION = 18); si la mayor toca el marco no toca nada; si no, quita lo fino que toca el marco y es largo (≥ LARGO_DEL_BRILLO = 0.08 del lado menor: brillo, no la punta que el marco corta ni la pelusa), lo grueso del color dominante del fondo del marco (DELTA_E_DEL_EMPAQUE = 20) pegado a ello, la etiqueta (toca el marco sin pieza del mismo color que no lo toque) y lo rodeado por lo quitado. Juez: `evals/datos/reglas-vector-sobre-empaque.ts` (8 empaques IoU ≥ 0.998, 9 controles 0 px). 7 fotos: 02 (b) 6.8 → 3.7 %; 03–07 idénticas. v16: el número de hilos lo decide el logotipo, no la frontera del catálogo. En `leer-colores.ts:leerColoresDeDatos`, tras fundir mezclas, los tonos se agrupan en clusters perceptuales (`hilos-mapa.ts:agruparEnClusters`, enlace completo a ΔE00 ≤ DELTA_E_OTRO_HILO_DEL_LOGO = 20, calibrado en el banco) y cada cluster —con el color de su tono más poblado— toma un hilo: el número exacto de colores del banco pasa de 36/58 a 50/58 y la estabilidad bajo variaciones de 188/348 a 312/348; en las 7 fotos (d) pasa de 5/7 a 7/7 (02: 7→3 hilos, verdad 4; 03: 12→5, verdad 4). v15: la bahía de papel brillante sale; el blanco de diseño se queda. En `contraformas.ts:abrirContraformas`, un claro pegado al fondo de afuera, parecido al fondo local (≤ TOLERANCIA_FONDO), con radio inscrito > 3 px y cuyo filo contra la tinta es duro en no más de FILO_DURO_MAXIMO = 0.5 de su perímetro (duro = salto RGB > SALTO_DURO = 200 entre 1 px dentro del claro y 2 px dentro de la tinta) sale de la máscara: 01 baja de 5 a 3 hilos y pierde los reflejos grises (1–16 % duro); el blanco de 06 (72 % duro) se queda. v14: el contorno al ERP no corta tinta. `logo-trazo.ts:contornoDe` empuja cada cuerda de Douglas-Peucker hacia afuera hasta dejar dentro todos los píxeles del tramo que reemplaza (`cuerdasAfuera`, HOLGURA_DEL_REDONDEO = 0.5), sin salir de la caja del borde (la medida no cambia); la tolerancia sube ×1.25 (no ×2) hasta MAX_VERTICES = 30, y si la silueta no cabe se manda la envolvente cuando deja menos borde afuera. 04 pasa de 96.7 % a ≥ 99 % de tinta encerrada y 07 de 97.7 % a ≥ 99 %. v13: poca tinta en la orilla no siembra el fondo. `separarDelFondoRobusto` pone el marco postizo del color dominante con CUALQUIER tinta en la orilla (antes sólo arriba de FRACCION_TINTA_EN_MARCO = 0.5 %): con 0.19 % la inundación se sembraba en ese negro y se comía el contorno conectado (SUPER COOL!: 77 % del negro salía fondo); el umbral queda sólo para el aviso «tinta-toca-el-marco». v12: la orilla al medio salto. En logotipos de menos de 90 px de lado, `localizar-logotipo.ts:alMedioSalto` recorta cada orilla de la caja hasta donde el contraste contra el fondo de alrededor llega a la mitad del contraste del logotipo (PARTE_DEL_MEDIO_SALTO = 0.5, RECORTE_DEL_MEDIO_SALTO = 0.15, ANILLO_DEL_MEDIO_SALTO = 3): quita el halo de 3–5 px que dejan el desenfoque y el JPEG; nunca agranda la caja ni toca la foto, y si la compuerta «¿hay logo?» rechaza la caja recortada se queda la anterior. v11: una mancha no es el logotipo. Si la caja del clásico ocupa menos de PARTE_DE_UNA_MANCHA = 0.05 de la caja de la red que la contiene, el entero (elEntero) se intenta con score ≥ SCORE_DE_LA_MANCHA = 0.5 en vez de SCORE_PARA_RESCATAR = 0.6; el entero sigue pidiendo IoU ≥ 0.6 con la red y pasa por la compuerta «¿hay logo?», y el veredicto («muy chico», «borrosa») sale de la caja final. Sin logotipo no hay vector: si se quitó un fondo sin alfa y la tinta llena el lienzo (≥ 98 %) o, sin recorte, es más de 4 veces la caja, o la caja es nula o cubre menos de la mitad, no se traza (sinLogotipoQueTrazar) y se dice «no encontramos un logotipo»; y la compuerta descarta un vector trivial (vectorTrivial: sin tinta, o un solo color liso que llena ≥ 97 % del recorte). La compuerta del vector mide geometría (silueta, orillas p95, huecos por color, nodos) y el filtro de grano (sinGrano) solo reetiqueta píxeles de color, nunca el fondo ni la orilla sin juzgar. v10: el arte digital a sangre. (1) Con alfa (traeAlfa, PARTE_CON_ALFA_DEL_ARTE = 0.02) la compuerta no juzga «superficie lisa»: la silueta contra lo transparente es la figura. (2) Si el pre-análisis dejó el arte intacto (alfa o digital plano), la red no lo reabre ni se refina. (3) El arte intacto declara su caja: la envolvente del alfa (ALFA_DE_LA_SILUETA = 128) o el lienzo entero. v9: en arte digital plano, un rectángulo cuyas figuras encerradas son del color de lo que lo rodea (calado: ≥ 50 % de lo ajeno a menos de 30 RGB de afuera) es el logotipo, no un soporte; ya no descarta a la superficie de afuera y el emblema hueco deja de ganar como logotipo. v8: en `elegirK`, un color casi sin núcleo (< 30 %) que sobrevive a las mezclas y queda a menos de 60 de otro más poblado es el anillo de ese color (JPEG o reescalado) y se funde en él; y la confianza también mira la foto: una mancha contigua (≥ 0,3 % de la silueta) más oscura que todo color del vector y lejos de él es un pedazo perdido del logotipo y la confianza no pasa de media. v7: el soporte se reconoce aunque vaya girado (llenado contra el rectángulo girado que lo ciñe, ±20°) y lo que se dejó sin tocar (arte digital, alfa) no se recorta a la tinta; recupera «logo-chico» y «limpia» del detector. v6: con trama de tela (grano), la caja la ancla la red y se recorta la tinta de otro color que la tela aprendida en el anillo. v5: `elegirK` agrupa tonos (ΔE 10) y funde mezclas antes del umbral de ganancia, con el color REAL del fondo quitado (medido antes del recorte) como padre de las mezclas del borde. v4: la caja a la tinta devuelve su aire por eje (2 % del ancho a los lados, 2 % del alto arriba y abajo, piso de 2 px), no 2 % del lado mayor en los cuatro. v3: compuerta «¿hay logo?» (renglones de texto chico y superficies lisas se rechazan y se dice). v2: el pre-análisis espera al detector y el trazo a vtracer (sólo una falla real cambia la ruta, y se declara); caché por sha256 + versión + ruta; fecha y tiempos fuera de lo comparable.";

/** El sello que lleva cada resultado: con qué versión de esta lógica salió,
 *  de qué entrada exacta (sha256 de sus bytes) y por qué ruta. Con esto «misma
 *  foto + misma versión = mismo resultado» se puede comprobar. */
export type SelloDeLaLogica = {
  version: string;
  /** sha256 hex de la entrada tal como llegó (el data URL / src). */
  huellaDeEntrada: string;
  /** `red` o `clasico:<motivo>` (detector), y el motor del trazo si lo hubo. */
  ruta: string;
};

/** Campos que NO entran a la comparación: fecha/hora y tiempos medidos. Viven
 *  en el resultado para la bitácora, pero dependen del reloj y de la tablet. */
export const FUERA_DE_LO_COMPARABLE: ReadonlySet<string> = new Set([
  "en",
  "fecha",
  "ms",
  "msTotal",
  "msCarga",
  "msInferencia",
  "msDeCarga",
  "desdeMs",
  "desglose",
]);

/** El resultado en JSON canónico (llaves ordenadas), sin lo de
 *  `FUERA_DE_LO_COMPARABLE`. Es lo que se hashea para decir «mismo resultado».
 *  Los arreglos tipados se escriben como listas de números. */
export function comoComparable(x: unknown): string {
  const ver = (v: unknown): unknown => {
    if (v === null || typeof v !== "object")
      return typeof v === "number" && !Number.isFinite(v) ? String(v) : v;
    if (ArrayBuffer.isView(v)) return Array.from(v as unknown as ArrayLike<number>);
    if (Array.isArray(v)) return v.map(ver);
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(v).sort()) {
      if (FUERA_DE_LO_COMPARABLE.has(k)) continue;
      const val = (v as Record<string, unknown>)[k];
      if (val === undefined || typeof val === "function") continue;
      o[k] = ver(val);
    }
    return o;
  };
  return JSON.stringify(ver(x));
}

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
      { archivo: "src/lib/vector/contraformas.ts", funcion: "sinEmpaqueEnElMarco" },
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
