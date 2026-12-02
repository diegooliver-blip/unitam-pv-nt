/* v49 · LEER UN PEDIDO DE UN ARCHIVO — el contrato.
 *
 * La colaboradora sube una foto (hasta una servilleta escrita a mano) o un
 * documento (PDF, Word, Excel/CSV) con el pedido del cliente; la plataforma lo
 * lee y propone el carrito renglón por renglón. Lo que no se sabe con
 * certeza va en `dudas` y queda en null: nunca se rellena a ojo.
 *
 * La pantalla programa contra estos tipos; no cambiarlos sin avisar. */

export type CandidatoSku = {
  modelo: string;
  descripcion: string;
  color: string;
  tallasDisponibles: string[];
  confianza: number;
  foto?: string;
};

export type RenglonLeido = {
  id: string;
  textoOriginal: string;
  descripcion: string;
  color: string | null;
  talla: string | null;
  piezas: number | null;
  genero: "dama" | "caballero" | "unisex" | null;
  candidatos: CandidatoSku[];
  /** El modelo, sólo cuando un candidato es claramente el bueno (confianza
   * ≥ 0.85 y la talla existe para él). Si no, null y el motivo en `dudas`. */
  elegido: string | null;
  dudas: string[];
};

export type ResultadoLectura = {
  renglones: RenglonLeido[];
  aviso: string | null;
  fuente: "imagen" | "pdf" | "word" | "excel" | "texto";
};

export type ArchivoParaLeer = { nombre: string; mime: string; base64: string };

/** Lo que sale de leer el archivo (modelo de lenguaje o lector determinista),
 * antes de emparejarlo con el catálogo. Todo campo puede faltar. */
export type RenglonExtraido = {
  textoOriginal: string;
  descripcion: string;
  color: string | null;
  talla: string | null;
  piezas: number | null;
  genero: "dama" | "caballero" | "unisex" | null;
};
