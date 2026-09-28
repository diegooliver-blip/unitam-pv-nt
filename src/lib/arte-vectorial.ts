/* El arte del cliente, en vectores.
 *
 * POR QUÉ EXISTE ESTE ARCHIVO. Hoy el logotipo vive como píxeles de punta a
 * punta: entra un PNG del celular, se separa el fondo sobre una máscara de
 * píxeles, se mide sobre esa máscara, y sale un JPEG opaco de 350 px de lado
 * al ERP (`formato-para-el-erp.ts`). Eso funciona para el archivo que el NT
 * guarda, y no funciona para nada más: el equipo de Diseño abre ese JPEG en
 * Wilcom a 2000 % de zoom y ve el mismo pixelado que vería el cliente, así que
 * vuelve a dibujar el logotipo desde cero.
 *
 * Un vector no tiene ese problema. El mismo trazo a 8 cm se abre a 3000 % sin
 * un solo píxel. Por eso la regla de esta vuelta es dura: **la medida de
 * bordado se calcula sobre la caja del vector, no sobre píxeles**, y donde el
 * flujo aguas abajo pueda consumir el vector, consume el vector.
 *
 * LO QUE ESTE ARCHIVO NO HACE. No traza nada. Es el contrato: los tipos que
 * describen qué se le hizo al arte, con qué fidelidad, y qué decidió la
 * persona. Quien traza es el compilador; quien lo enseña es el portal.
 *
 * LA REGLA QUE MANDA SOBRE TODAS. Nunca se altera una letra ni una forma del
 * logotipo del cliente. Toda transformación pasa por la compuerta de fidelidad
 * (`Fidelidad`) ANTES de mostrarse. Lo que no pasa, no se ofrece: se cae a la
 * versión determinista anterior y se dice. Una limpieza automática puede
 * quitar motas de ruido; no puede quitar una forma. Lo "no bordable" se
 * PROPONE y lo decide una persona.
 */

/** Cada parada del arte, en orden. Los nombres son los del archivo en disco:
 *  `00-original`, `01-recorte`, … Solo `original`, `recorte`, `planos` y
 *  `final` son obligatorios; el resto solo existe si ese paso ocurrió. */
export type PasoArte =
  | "original"
  | "recorte"
  | "geometria"
  | "con-fondo"
  | "sin-fondo"
  | "pretrazo"
  | "planos"
  | "vector-base"
  | "vector-comercial"
  | "redibujo"
  | "final";

/** El nombre del archivo de cada paso, para que el portal, el PDF y el paquete
 *  que recibe Diseño hablen de lo mismo. `01-recorte` es la REFERENCIA contra
 *  la que se mide la fidelidad: es el logotipo ya encuadrado y enderezado, sin
 *  nada más hecho encima. */
export const ARCHIVO_DEL_PASO: Readonly<Record<PasoArte, string>> = {
  original: "00-original.png",
  recorte: "01-recorte.png",
  geometria: "01-recorte.png",
  "con-fondo": "02a-con-fondo.png",
  "sin-fondo": "02b-sin-fondo.png",
  pretrazo: "02c-pretrazo.png",
  planos: "03-planos.png",
  "vector-base": "04-vector-base.svg",
  "vector-comercial": "05-vector-comercial.svg",
  redibujo: "06-redibujo.png",
  final: "logo.svg",
};

export type HuellaDePaso = {
  /** Ruta relativa dentro de la carpeta del arte. */
  ruta: string;
  sha256: string;
  ms: number;
  /** Quién lo hizo. Vacío cuando corrió local y sin costo. */
  proveedor?: string;
  usd?: number;
};

/* ── La compuerta de fidelidad ─────────────────────────────────────────────
 *
 * Tres pruebas, y las tres tienen que poder decir "no concluyente" sin mentir.
 * Una foto fea produce errores de OCR en el ORIGINAL, así que exigir cero
 * diferencias castigaría salidas correctas: el criterio es que la salida no
 * gane ni pierda palabras, y que palabra por palabra la distancia sea de un
 * carácter como mucho.
 *
 * "Pasó" solo se escribe cuando la prueba corrió y cumplió. Si el original no
 * trae texto, es "no-aplica"; si el OCR del original salió con confianza baja,
 * es "no-concluyente" y la fidelidad la deciden las otras dos. Nunca se
 * escribe "fiel" por omisión. */

export type LecturaDeTexto =
  | { estado: "no-aplica" }
  | { estado: "no-concluyente"; motivo: string }
  | {
      estado: "medida";
      original: string;
      salida: string;
      /** Distancia máxima palabra por palabra. */
      levenshtein: number;
      palabrasGanadas: number;
      palabrasPerdidas: number;
    };

export type Veredicto = "fiel" | "revisar" | "descartado" | "no-aplica";

export type Fidelidad = {
  texto: LecturaDeTexto;
  /** Traslape de la máscara de cada color contra la del recorte, ya emparejados
   *  los centroides. `null` cuando no se pudo medir. */
  iouPorColor: number | null;
  /** Parecido perceptual sobre la máscara binaria. `null` si no se midió. */
  perceptual: number | null;
  veredicto: Veredicto;
  /** En palabras de mostrador, por qué salió ese veredicto. */
  motivo: string;
};

/** Los umbrales, con nombre, en un solo lugar. Cambiar uno es cambiar la
 *  política de fidelidad, y debe justificarse contra el conjunto de prueba. */
export const UMBRAL_IOU_POR_COLOR = 0.9;
export const UMBRAL_PERCEPTUAL = 0.9;
export const MAX_LEVENSHTEIN_POR_PALABRA = 1;

/** Entrada ya vectorial (el cliente trajo SVG/AI/EPS): no hay nada que
 *  comparar, solo post-proceso. Se declara, no se finge una medición. */
export const FIDELIDAD_ENTRADA_VECTORIAL: Fidelidad = {
  texto: { estado: "no-aplica" },
  iouPorColor: null,
  perceptual: null,
  veredicto: "no-aplica",
  motivo: "El cliente trajo el logotipo ya en vectores; no hay conversión que verificar.",
};

/* ── El fondo ──────────────────────────────────────────────────────────────
 *
 * A veces el fondo es parte del emblema y a veces estorba, y desde fuera no se
 * distingue. El sistema genera SIEMPRE las dos versiones, propone una con su
 * razón escrita, y **la decisión es de la persona**. La decisión y si siguió o
 * no la propuesta viajan a la ficha y se imprimen: quien reciba el arte tiene
 * derecho a saber que el fondo se quitó a propósito. */

export type DecisionDeFondo = {
  decision: "quitado" | "conservado";
  propuesta: "quitar" | "dejar";
  /** En palabras: "El fondo es blanco liso", "El fondo azul parece parte del
   *  logo". Se enseña junto al botón, no se esconde. */
  razon: string;
  siguioPropuesta: boolean;
};

/** El fondo se propone quitar cuando es uniforme y rodea al logotipo. Debajo
 *  de esta proporción del perímetro, la propuesta es dejarlo. */
export const PERIMETRO_PARA_PROPONER_QUITAR = 0.6;

/** Un alfa suave produce halos al trazar. Se binariza antes de vectorizar; el
 *  alfa suave se conserva aparte por si Diseño lo quiere. */
export const UMBRAL_DE_ALFA = 128;

/* ── El redibujo generativo ────────────────────────────────────────────────
 *
 * Solo se ofrece cuando la vía determinista salió sucia, nunca por omisión, y
 * una sola llamada por imagen. Su salida pasa por la compuerta como cualquier
 * otra; si falla, ni se muestra. */
export type Redibujo =
  "no-ofrecido" | "rechazado-por-compuerta" | "aceptado" | "rechazado-por-persona";

/* ── Advertencias de bordabilidad ──────────────────────────────────────────
 *
 * No son errores: son cosas que un digitalizador vería de inmediato y que
 * mostrador no tiene por qué saber. Se enseñan en el portal CON LA MEDIDA REAL
 * ("a 8 cm de ancho, el eslogan queda de 2.9 mm") y se imprimen en la hoja que
 * recibe Diseño. Los umbrales salen de `datos-reales/negocio/bordabilidad.json`,
 * con su fuente. */
export type Advertencia = {
  codigo: string;
  severidad: "rojo" | "ambar";
  mensaje: string;
  /** La medida que disparó la advertencia, en milímetros. */
  medidaMm?: number;
};

/* ── Las capas ─────────────────────────────────────────────────────────────
 *
 * Un color plano es una capa, y una capa es un hilo. Esto es lo que resuelve
 * de raíz el problema que tenía el mapa de hilos: sobre píxeles había que
 * adivinar qué región era qué; sobre el vector, cada `<g>` ES la región. El
 * hilo asignado viaja DENTRO del SVG como `data-hilo-clave`, para que el
 * archivo siga siendo legible aunque se separe de la ficha. */
export type CapaDeColor = {
  /** `color-1`, `color-2`… en el orden en que se bordan: los fondos grandes
   *  primero. */
  id: string;
  hex: string;
  /** Área que cubre, en mm², a la medida final. Decide si es relleno o satín. */
  areaMm2: number;
  hiloClave: string | null;
  hiloNombre: string | null;
  origen: "sugerido" | "manual";
  /** Qué tan seguro está el emparejamiento. `null` mientras el catálogo de
   *  hilos no traiga color medible: los 301 hilos IRIS tienen `valorColor`
   *  vacío, así que hoy NO hay emparejamiento automático honesto. */
  confianza: number | null;
};

export type Vector = {
  /** El SVG canónico, en milímetros, ya a la medida final. */
  svg: string;
  anchoMm: number;
  altoMm: number;
  nodos: number;
  capas: readonly CapaDeColor[];
  /** Los derivados que sí se pudieron generar. `null` es un hueco declarado,
   *  no un olvido: sin Inkscape ni Ghostscript en el contenedor, el EPS nace
   *  PENDIENTE y la hoja de arte lo dice. */
  derivados: {
    pdf: string | null;
    eps: string | null;
    planosPng: string | null;
    previewPng: string | null;
  };
};

/** El lienzo del ERP: el máximo de ESA posición en ESA talla. El vector se
 *  escala para CABER dentro (nunca se deforma, nunca se rellena), y la caja
 *  resultante es la medida que se declara en pantalla. */
export type Lienzo = {
  posicion: string;
  maxAnchoMm: number | null;
  maxAltoMm: number | null;
  /** `false` cuando el máximo de esa posición es PENDIENTE y se usó el lienzo
   *  por omisión. La pantalla lo dice y la ficha lo imprime. */
  validado: boolean;
};

/** Cada vez que una persona cambia una propuesta —mueve la caja, cambia el
 *  fondo, rechaza un redibujo, corrige un hilo— se guarda. Es la medida real
 *  de cuánto acierta el sistema, y el único dato con el que algún día se
 *  podría entrenar algo. */
export type Correccion = {
  paso: PasoArte;
  antes: unknown;
  despues: unknown;
  en: string;
};

/** Todo lo que se sabe del arte de un logotipo después de pasar por el
 *  compilador. Convive con `Resultado` de `logo-imagen.ts`, que sigue siendo
 *  quien manda sobre medida, aro y encaje: esto es la capa vectorial que se le
 *  monta encima, no su reemplazo. */
export type ArteVectorial = {
  sha256Original: string;
  codigoLogotipo: string | null;
  pasos: Partial<Record<PasoArte, HuellaDePaso>>;
  deteccion: {
    caja: { x: number; y: number; w: number; h: number };
    confianza: number;
    /** Siempre true antes de seguir: la caja se confirma en pantalla. Es lo
     *  que elimina la mayoría de los errores de detección a costo cero. */
    confirmadaPorPersona: boolean;
    texto: string | null;
    etiqueta: string;
    /** El detector creyó ver una marca registrada de un tercero. Informativo:
     *  no bloquea, avisa. */
    marcaTerceros: boolean;
  };
  /** "aproximada" cuando el logotipo venía sobre tela curva y la corrección de
   *  perspectiva no alcanza. Es la señal de que el redibujo puede valer la
   *  pena. */
  geometria: "exacta" | "aproximada";
  fondo: DecisionDeFondo;
  redibujo: Redibujo;
  vector: Vector;
  fidelidad: Fidelidad;
  advertencias: readonly Advertencia[];
  lienzo: Lienzo;
  correcciones: readonly Correccion[];
  costoUsd: number;
  msTotal: number;
  /** Versión del compilador que produjo esto. Sin esto, dos artes de distinta
   *  época parecen comparables y no lo son. */
  version: string;
};

/** Cuando el compilador no pudo entregar vector, el pedido sigue —cerrar el
 *  mostrador por un trazo fallido sería peor— pero el arte viaja MARCADO, y
 *  Diseño lo recibe con esa marca. */
export const SIN_VECTORIZAR = "sin-vectorizar";

/** EL MISMO VECTOR A OTRA MEDIDA. El `viewBox` se queda —es el trazo, y el
 *  trazo no cambia—; sólo cambia el tamaño físico que declara la raíz del SVG
 *  y los milímetros del campo, para que el archivo que abre Diseño mida lo
 *  que dice la ficha. Lo usan el camino automático, al trazar, y el cierre,
 *  cuando un logotipo toma el vector de otro uso del mismo arte que se borda a
 *  otro tamaño. */
export function arteALaMedida(arte: ArteVectorial, anchoCm: number, altoCm: number): ArteVectorial {
  const mm = (cm: number) => Math.round(cm * 100) / 10;
  return {
    ...arte,
    vector: {
      ...arte.vector,
      svg: arte.vector.svg.replace(
        /width="[\d.]+mm" height="[\d.]+mm"/,
        `width="${mm(anchoCm)}mm" height="${mm(altoCm)}mm"`,
      ),
      anchoMm: mm(anchoCm),
      altoMm: mm(altoCm),
    },
  };
}
