export type CandidatoSku = { modelo: string; descripcion: string; color: string; tallasDisponibles: string[]; confianza: number; foto?: string };
export type RenglonLeido = { id: string; textoOriginal: string; descripcion: string; color: string | null; talla: string | null; piezas: number | null; genero: "dama" | "caballero" | "unisex" | null; candidatos: CandidatoSku[]; elegido: string | null; dudas: string[] };
export type ResultadoLectura = { renglones: RenglonLeido[]; aviso: string | null; fuente: "imagen" | "pdf" | "word" | "excel" | "texto" };
export type ArchivoParaLeer = { nombre: string; mime: string; base64: string };
