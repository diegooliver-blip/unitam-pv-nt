/* Bitácora de RENO · lo que no supo contestar.
 *
 * Cada "eso no lo tengo confirmado" y cada asesor llamado queda anotado con la
 * fecha y el síntoma. No es telemetría: es la lista de trabajo para las guías.
 * Un tema que aparece cinco veces en una semana es una sección que le falta a
 * la base de conocimiento, y así se sabe cuál escribir primero.
 *
 * Qué NO se guarda, y por qué: ni el nombre del cliente, ni su WhatsApp, ni su
 * RFC, ni el texto completo de la conversación. Solo el motivo, recortado, y el
 * paso donde pasó. Guardar transcripciones obligaría a declararlas en el aviso
 * de privacidad; con el motivo alcanza para mejorar las guías.
 *
 * Vive en el navegador de la tablet. Cuando exista un backend de métricas, esta
 * función es el único punto que cambia.
 */

const LLAVE = "unitam:reno-bitacora";
const MAX = 200;

export type Anotacion = {
  /** ISO corto, sin hora exacta: sirve para agrupar por día, no para rastrear. */
  dia: string;
  tipo: "no-se" | "asesor";
  motivo: string;
  paso: number;
};

export function anotar(tipo: Anotacion["tipo"], motivo: string, paso: number): void {
  try {
    const a: Anotacion = {
      dia: new Date().toISOString().slice(0, 10),
      tipo,
      motivo: motivo.slice(0, 140),
      paso,
    };
    const previas = leerBitacora();
    localStorage.setItem(LLAVE, JSON.stringify([a, ...previas].slice(0, MAX)));
  } catch {
    /* modo privado o almacenamiento lleno: la bitácora es mejora continua,
     * nunca un requisito para atender al cliente. */
  }
}

export function leerBitacora(): Anotacion[] {
  try {
    const raw = localStorage.getItem(LLAVE);
    return raw ? (JSON.parse(raw) as Anotacion[]) : [];
  } catch {
    return [];
  }
}

/** Los temas más repetidos, que es lo único que se necesita para decidir qué
 * guía escribir. */
export function temasPendientes(): Array<{ motivo: string; veces: number }> {
  const cuenta = new Map<string, number>();
  for (const a of leerBitacora()) cuenta.set(a.motivo, (cuenta.get(a.motivo) ?? 0) + 1);
  return [...cuenta.entries()]
    .map(([motivo, veces]) => ({ motivo, veces }))
    .sort((a, b) => b.veces - a.veces);
}
