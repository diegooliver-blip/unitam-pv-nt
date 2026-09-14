import { AJUSTES_INICIALES, interpretar, type Ajustes } from "@/lib/estudio-logo";

/* Las observaciones de quien atiende · el encargo en palabras.
 *
 * POR QUÉ EXISTE. El pipeline automático resuelve el caso normal, pero la
 * vendedora ve cosas que ninguna medición ve: que el arte trae un recuadro que
 * el cliente no quiere, que va en un solo hilo porque así lo pidieron, que
 * viene acostado. Hoy eso se arregla a mano en Paint y se pierde; aquí se
 * escribe en una frase y el ajuste lo aplica el sistema.
 *
 * QUÉ HACE, y en este orden:
 *   1. parte el texto en encargos sueltos —una persona escribe "quítale el
 *      fondo y recórtalo", no una instrucción por renglón—;
 *   2. clasifica cada uno contra lo que el estudio sabe hacer;
 *   3. los va acumulando, de modo que dos encargos que se tocan se resuelven
 *      en el orden en que se escribieron, igual que si se pidieran de viva voz;
 *   4. devuelve qué se atendió y qué no, sin tragarse nada en silencio.
 *
 * LO QUE NO HACE, y hay que decirlo: no dibuja. Retoca el arte que ya subió el
 * cliente. "Hazme un logotipo" no es un encargo que este módulo pueda atender,
 * y contestar que sí sería mentir.
 */

export type EstadoTarea = "atendida" | "no-entendida";

export type Tarea = {
  /** Lo que se pidió, tal como se escribió. */
  encargo: string;
  estado: EstadoTarea;
  /** Qué se hizo, dicho de vuelta para que se pueda verificar en la imagen. */
  respuesta: string;
};

export type Encargos = {
  tareas: Tarea[];
  /** Los ajustes acumulados, listos para componer la imagen. */
  ajustes: Ajustes;
  atendidas: number;
  sinEntender: number;
};

/* Los cortes por los que una persona separa dos encargos al escribir. El punto
 * y coma, el salto de línea y la coma son obvios; "y" y "también" son los que
 * de verdad aparecen: "quítale el fondo y déjalo en un solo color". */
const CORTES = /\r?\n|;|,| y | e | tambien | también | ademas | además |\. /gi;

/** Parte el texto en encargos sueltos, sin perder ninguno. */
export function partirEncargos(texto: string): string[] {
  return texto
    .split(CORTES)
    .map((t) => t.trim())
    .filter((t) => t.length > 2);
}

/** Lee las observaciones completas y arma el plan de trabajo.
 *
 * Se parte de los ajustes que ya traiga el arte, si es que se está afinando algo
 * hecho antes; por omisión, del arte tal como vino. */
export function leerObservaciones(texto: string, desde: Ajustes = AJUSTES_INICIALES): Encargos {
  const tareas: Tarea[] = [];
  let ajustes: Ajustes = { ...desde };

  for (const encargo of partirEncargos(texto)) {
    // Cada encargo se interpreta contra los ajustes YA acumulados: "súbele el
    // contraste" dos veces sube dos veces, como esperaría quien lo pide.
    const intencion = interpretar(encargo, ajustes);
    if ("parche" in intencion) {
      ajustes = { ...ajustes, ...intencion.parche };
      tareas.push({ encargo, estado: "atendida", respuesta: intencion.respuesta });
    } else {
      tareas.push({ encargo, estado: "no-entendida", respuesta: intencion.respuesta });
    }
  }

  return {
    tareas,
    ajustes,
    atendidas: tareas.filter((t) => t.estado === "atendida").length,
    sinEntender: tareas.filter((t) => t.estado === "no-entendida").length,
  };
}

/** ¿Estos ajustes cambian la imagen, o son los de fábrica? */
export function hayQueComponer(a: Ajustes): boolean {
  return (
    a.quitarFondo ||
    a.recortar ||
    a.monocromo !== null ||
    a.contraste !== 0 ||
    a.brillo !== 0 ||
    a.saturacion !== 0 ||
    a.nitidez ||
    a.espejo ||
    ((a.giro % 360) + 360) % 360 !== 0
  );
}

/** El resumen de una línea que se pone en la bitácora del logotipo. */
export function resumenDeEncargos(e: Encargos): string {
  if (e.tareas.length === 0) return "";
  if (e.sinEntender === 0) return `Se atendieron las ${e.atendidas} observaciones`;
  if (e.atendidas === 0) return `Ninguna de las ${e.tareas.length} observaciones se pudo atender`;
  return `Se atendieron ${e.atendidas} de ${e.tareas.length} observaciones`;
}
