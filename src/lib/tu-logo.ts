/* «TU LOGO» (comentario 22, tanda 2 de sucursal · 2026-12-21).
 *
 * Paso entre el recorte automático y los hilos: el logo recortado en grande,
 * su NOMBRE (obligatorio para todo logo nuevo, I-4) y su medida en Ancho ×
 * Largo (C45). Aquí vive la LÓGICA pura (la prueba `reglas-tu-logo`); la
 * pantalla es `paso3/TuLogo.tsx`.
 *
 *  · El nombre ES `Eleccion.descripcion`: el mismo campo que la solicitud del
 *    12 y el alta del cierre (`DatosDelAltaNt`). Se guarda en MAYÚSCULAS y a lo
 *    más 60 caracteres (`LARGO_DESCRIPCION_LOGO`), igual que allá.
 *  · La medida que se escribe aquí es `medidaEscrita` (C46): el estudio de
 *    bordado arranca con ella y la sugerida del menú 4.3 no la pisa
 *    (`MenuDeTamano`, `!el.arte?.medidaEscrita`). Aquí NO se valida contra la
 *    posición (aún no se conoce); se valida después sin cambiar lo escrito.
 *  · C44: «Guardar cambios» guarda y se queda; sólo «Continuar» avanza, y sin
 *    nombre no avanza y dice qué falta. */

import { claveLogotipo } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { LARGO_DESCRIPCION_LOGO } from "@/lib/erp/sugerir-tela-de-muestra";

export const LARGO_NOMBRE_DEL_LOGO = LARGO_DESCRIPCION_LOGO;

/** El nombre tal como se guarda: mayúsculas y a lo más 60 caracteres. */
export const nombreDelLogo = (s: string): string =>
  s.toUpperCase().slice(0, LARGO_NOMBRE_DEL_LOGO);

/** Un número de centímetros escrito («8», «8.0», «8,5»); `null` si no sirve. */
export function cmEscrito(s: string): number | null {
  const n = Number(s.trim().replace(",", "."));
  return s.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
}

export type LoDeTuLogo = { nombre: string; ancho: string; largo: string };

/** Qué le falta a «Tu logo» para continuar; `null` si nada. Lo dice en
 *  pantalla tal cual (nada se queda callado). */
export function faltaParaContinuar(t: Pick<LoDeTuLogo, "nombre">): string | null {
  /* Sólo el nombre detiene: la medida viene derivada del arte y se valida
   * contra la posición en el estudio de bordado. */
  return t.nombre.trim() ? null : "Para continuar falta el nombre del logotipo.";
}

/** Lo que «Tu logo» escribe en la elección (una sola escritura): el nombre en
 *  `descripcion` y la medida, marcada como escrita, en el arte. Lo mismo para
 *  «Guardar cambios» y «Continuar». La medida sólo se marca escrita si cambió
 *  o si ya lo estaba: abrir y guardar sin tocarla no la vuelve «escrita». */
export function loQueGuardaTuLogo(
  t: LoDeTuLogo,
  previa: { anchoCm: number | null; altoCm: number | null },
): {
  descripcion: string;
  arte: { anchoCm: number; altoCm: number; medidaFijada: true; medidaEscrita: true } | null;
} {
  const ancho = cmEscrito(t.ancho);
  const largo = cmEscrito(t.largo);
  const cambio = ancho != null && largo != null && (ancho !== previa.anchoCm || largo !== previa.altoCm);
  return {
    descripcion: nombreDelLogo(t.nombre.trim()),
    arte:
      cambio && ancho != null && largo != null
        ? { anchoCm: ancho, altoCm: largo, medidaFijada: true, medidaEscrita: true }
        : null,
  };
}

const CLASE = { chico: "Chico", mediano: "Mediano", grande: "Grande" } as const;

/** «Chico · LG001A»: la clase y la clave de tamaño del 9 para esta medida.
 *  Sin medida o sin clave en el catálogo, lo dice (no inventa). */
export function claseYClave(tipo: string, anchoCm: number | null, altoCm: number | null): string {
  if (anchoCm == null || altoCm == null) return "Escribe la medida para ver su clase";
  const escalon = escalonCobrado({ tipo, tamano: "chico", arte: { anchoCm, altoCm } });
  const clave = claveLogotipo(tipo, escalon);
  return `${CLASE[escalon]} · ${clave || "clave pendiente"}`;
}
