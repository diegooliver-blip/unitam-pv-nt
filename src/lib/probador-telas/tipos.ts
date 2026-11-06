/* PROBADOR DE TELAS · el contrato entre sus tres piezas.
 *
 * Qué es (Diego, 2026-11-06): en «¿Así va tu pedido?», dentro de cada
 * logotipo, el cliente puede ver SU logotipo bordado sobre otras telas y
 * colores, con una vista hiperrealista: la tela (tejido real, color real de
 * una prenda que UNITAM vende) y encima el bordado con su puntada, su relieve
 * y el brillo del hilo.
 *
 * ES UNA VISTA, NO EL ARTE QUE SE MANDA (igual que `bordado-render.ts`): no
 * cambia el pedido, el precio ni lo que viaja al NT.
 *
 * Tres piezas, tres dueños, este archivo es la frontera:
 *  1. `mapas.ts`      → imagen del logotipo + medida en cm  → `MapasDelBordado`
 *  2. `render/`       → `MapasDelBordado` + `TelaDelProbador` → píxeles (WebGL2)
 *  3. `catalogo.ts`   → las telas reales (tejido del ERP, color medido en la
 *                       foto real de la prenda) y la pantalla del probador.
 */

/** Familias de tejido que el render sabe dibujar. Cada tipo de tela del ERP
 *  (`pvcattiptela`, 22 tipos; `viTelasArticulo` por SKU) cae en una. */
export type Tejido =
  | "pique" // playera tipo polo
  | "jersey" // playera cuello redondo, dry action
  | "oxford" // polo oxford, polyoxford, superoxford
  | "gabardina" // gabardinas (sarga)
  | "mezclilla" // sarga de algodón índigo
  | "popelina" // tafetán liso: tergal, poliéster, diamante
  | "lino" // lino tampa, indolino
  | "nylon" // 100 % nylon, plastificados
  | "malla" // malla de gorra
  | "foamy"; // frente de gorra foamy

/** Cómo se cose cada píxel del logotipo. */
export const PUNTADA = {
  nada: 0,
  /** Columna de satín: el hilo cruza de orilla a orilla (zonas angostas). */
  satin: 1,
  /** Relleno tatami: renglones paralelos escalonados (zonas anchas). */
  relleno: 2,
  /** Puntada corrida: línea fina de 1–2 hilos (trazos < ~1 mm). */
  corrida: 3,
} as const;
export type Puntada = (typeof PUNTADA)[keyof typeof PUNTADA];

/** Lo que la pieza 1 entrega y la pieza 2 dibuja. Todos los arreglos son de
 *  `ancho × alto`, renglón por renglón, origen arriba a la izquierda. */
export type MapasDelBordado = {
  ancho: number;
  alto: number;
  /** Escala real: centímetros por píxel del mapa (la medida del logotipo en
   *  el pedido / su tamaño en px). El render la usa para que la puntada y el
   *  tejido tengan su tamaño físico (hilo de bordado ≈ 0.4 mm). */
  cmPorPx: number;
  /** RGBA del HILO (no de la foto): un color plano por bloque de hilo.
   *  A = 255 donde hay bordado, 0 donde no. */
  color: Uint8ClampedArray;
  /** Relieve 0..1: 0 en la orilla del bloque, 1 en la cresta (satín
   *  redondeado; relleno casi plano). */
  altura: Float32Array;
  /** Dirección de la puntada en radianes (0 = horizontal, sentido de la
   *  imagen). Sin sentido donde `tipo` es `nada`. */
  angulo: Float32Array;
  /** `Puntada` por píxel. */
  tipo: Uint8Array;
  /** Id del bloque de hilo (0 = fondo). Dos bloques vecinos dibujan su
   *  costura; el render los usa para variar el escalonado del relleno. */
  region: Uint16Array;
  /** Los hilos que se usaron, en orden de bloque (región i → hilos[i-1]). */
  hilos: { hex: string; nombre?: string; clave?: string }[];
};

/** Una tela que el cliente puede probar. Sale de datos reales: el tejido del
 *  ERP y el color MEDIDO en la foto de catálogo de una prenda de ese color. */
export type TelaDelProbador = {
  id: string;
  /** «Gabardina · Azul marino». */
  nombre: string;
  tejido: Tejido;
  /** Color medido (sRGB) de la tela en la foto real. */
  colorHex: string;
  /** De dónde salió: SKU con foto, tipo de tela del ERP. */
  procedencia: { sku: string; tipoTelaErp: string | null; foto: string };
};

/** Lo que la pantalla le pasa al render en cada cuadro. */
export type EscenaDelProbador = {
  mapas: MapasDelBordado;
  tela: Pick<TelaDelProbador, "tejido" | "colorHex">;
  /** Dirección de la luz: azimut y elevación en radianes. */
  luz: { azimut: number; elevacion: number };
  /** 1 = el logotipo completo llena el lienzo con aire; > 1 acerca. */
  zoom: number;
  /** Centro de la vista en coordenadas del mapa normalizadas 0..1. */
  centro: { x: number; y: number };
};
