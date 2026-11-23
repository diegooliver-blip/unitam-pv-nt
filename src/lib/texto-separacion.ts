/* LADO Y SEPARACIÓN DEL TEXTO RESPECTO A SU LOGOTIPO (D3, 2026-11-23).
 *
 * La colaboradora elige «arriba / abajo del logotipo» y la separación en cm
 * (0.5–10, paso 0.5). La clave ERP de la posición NO cambia —el ERP no tiene
 * clave «a 5 cm» y no se inventa—: el dato viaja a Bordados como observación
 * legible del pedido (pvpedobserv / pObservaciones), por posición:
 *   «Bordados PLCSTPCJ6316C LG004A: Texto 1 y 2 arriba del logotipo, a 5 cm».
 * El número de texto es el del consecutivo de la prenda (`textosDeLaPrenda`).
 * Evals: `evals/datos/reglas-texto-separacion.ts`. */
import { textosDeLaPrenda } from "@/lib/texto-reparto";
import type { TextoBordado } from "@/lib/bordado";

export const SEPARACION_MIN_CM = 0.5;
export const SEPARACION_MAX_CM = 10;
export const SEPARACION_PASO_CM = 0.5;

/** Ajusta al rango y al paso de 0.5 cm. */
export function separacionValida(cm: number): number {
  if (!Number.isFinite(cm)) return SEPARACION_MIN_CM;
  const r = Math.round(cm / SEPARACION_PASO_CM) * SEPARACION_PASO_CM;
  return Math.min(SEPARACION_MAX_CM, Math.max(SEPARACION_MIN_CM, r));
}

export const cmLegible = (cm: number) => `${Number(cm.toFixed(1))} cm`;

/** «arriba del logotipo · 5 cm»; null si el texto no trae lado. */
export function respectoAlLogo(t: Pick<TextoBordado, "lado" | "separacionCm">): string | null {
  if (!t.lado) return null;
  const lado = t.lado === "arriba" ? "arriba del logotipo" : "abajo del logotipo";
  return t.separacionCm != null ? `${lado} · ${cmLegible(t.separacionCm)}` : lado;
}

/** «Texto 1», «Texto 1 y 2», «Texto 2 y 3». */
export function textosLegibles(numeros: readonly number[]): string {
  if (numeros.length === 0) return "Texto";
  if (numeros.length === 1) return `Texto ${numeros[0]}`;
  return `Texto ${numeros.slice(0, -1).join(", ")} y ${numeros[numeros.length - 1]}`;
}

/** La frase para Bordados de UN texto; null si no trae lado ni separación. */
export function fraseDeSeparacion(
  t: Pick<TextoBordado, "lado" | "separacionCm">,
  numeros: readonly number[],
): string | null {
  if (!t.lado && t.separacionCm == null) return null;
  const quien = textosLegibles(numeros);
  const lado =
    t.lado === "arriba"
      ? " arriba del logotipo"
      : t.lado === "abajo"
        ? " abajo del logotipo"
        : " respecto al logotipo";
  const sep = t.separacionCm != null ? `, a ${cmLegible(t.separacionCm)}` : "";
  return `${quien}${lado}${sep}`;
}

type BordadoMin = { posicion: string; modo: string; texto: TextoBordado };

/** Las observaciones de separación de todo el pedido, sin repetir (cada talla
 *  de la partida trae la misma elección). */
export function observacionesDeSeparacion(
  partidas: readonly {
    modelo: string;
    renglones: readonly { bordados: readonly BordadoMin[] }[];
  }[],
): string[] {
  const salida: string[] = [];
  for (const p of partidas)
    for (const ren of p.renglones) {
      const conLado = ren.bordados.filter(
        (b) => b.modo === "texto" && (b.texto.lado || b.texto.separacionCm != null),
      );
      if (conLado.length === 0) continue;
      const tp = textosDeLaPrenda(ren.bordados);
      for (const b of conLado) {
        const numeros =
          tp.modo === "reparto"
            ? (tp.rutaDe(b.posicion)?.renglones ?? [])
            : b.texto.texto
                .split(/\r?\n/)
                .filter((r) => r.trim() !== "")
                .map((_, i) => i + 1);
        const frase = fraseDeSeparacion(b.texto, numeros);
        if (!frase) continue;
        const linea = `Bordados ${p.modelo} ${b.posicion}: ${frase}`;
        if (!salida.includes(linea)) salida.push(linea);
      }
    }
  return salida;
}
