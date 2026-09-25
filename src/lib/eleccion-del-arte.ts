/* QUÉ ARTE SE VA A BORDAR · la decisión de la parada 3, y su confianza.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Trazar un vector no lo aprueba. Una persona lo mira y dice «este sí» o
 * «este no». Cuando dice que no, elige qué arte viaja en su lugar —el recorte
 * tal como quedó en el paso 1, o el logotipo como quedó en el paso 2, después
 * de decidir el fondo— y esa elección sale del portal dentro de
 * `SalidaDelPortal.eleccion`. Un PNG que viaja sin decir que NO es el vector
 * aprobado es un dato que se le cree y no se debe creer.
 *
 * ── LA CONFIANZA DEL VECTORIZADO ───────────────────────────────────────────
 *
 * La calcula `medirConfianzaEnNavegador` (`src/lib/vector/confianza.ts`):
 * rasteriza el SVG y lo compara contra el recorte. Es asíncrona, así que la
 * pantalla pasa por «midiendo…» antes de enseñar el número; y si la medición
 * se cae, dice «pendiente» con el motivo, nunca un número inventado.
 */

import type { ImagenComparable } from "@/lib/compuerta-fidelidad";
import {
  medirConfianzaEnNavegador,
  type ConfianzaDelVectorizado,
  type VeredictoDeConfianza,
} from "@/lib/vector/confianza";

export type { ConfianzaDelVectorizado, VeredictoDeConfianza };

/* ── La confianza, como la consume la pantalla ─────────────────────────── */

export type EstadoDeLaConfianza =
  | { estado: "midiendo" }
  | { estado: "medida"; valor: ConfianzaDelVectorizado }
  | { estado: "pendiente"; motivo: string };

export const MOTIVO_CONFIANZA_PENDIENTE =
  "No se pudo medir la confianza del vectorizado: no hay número que enseñar. Mire el vector contra el original antes de aprobarlo.";

/** Mide la confianza del vector contra el recorte del que salió. Recibe el
 *  `Compilado` (trazo, encaje, resultado y máscara), no el `Vectorizado` de la
 *  pantalla: la medición necesita la paleta y la máscara del trazo. */
export async function medirConfianzaDelVector(
  original: ImagenComparable,
  compilado: Parameters<typeof medirConfianzaEnNavegador>[1],
): Promise<Exclude<EstadoDeLaConfianza, { estado: "midiendo" }>> {
  try {
    return { estado: "medida", valor: await medirConfianzaEnNavegador(original, compilado) };
  } catch (e: unknown) {
    return {
      estado: "pendiente",
      motivo:
        e instanceof Error
          ? `${MOTIVO_CONFIANZA_PENDIENTE} (${e.message})`
          : MOTIVO_CONFIANZA_PENDIENTE,
    };
  }
}

/* ── La decisión ──────────────────────────────────────────────────────── */

/** Las cuatro salidas de la parada 3. Sólo la primera es un vector aprobado. */
export type ArteElegido =
  /** Una persona miró el vector y lo aprobó. La vía recomendada. */
  | "vector-aprobado"
  /** Se rechazó el vector y viaja el recorte del paso 1, con su fondo. */
  | "recorte-original"
  /** Se rechazó el vector y viaja el logotipo como quedó en el paso 2. */
  | "logotipo-paso-2"
  /** El trazo no salió y se siguió con el recorte plano (ruta de escape). */
  | "trazo-fallido";

export type EleccionDelArte = {
  arte: ArteElegido;
  /** 0 a 1, la confianza del vectorizado al decidir. `null` = no se midió. */
  confianzaDelVector: number | null;
  veredictoDelVector: VeredictoDeConfianza | null;
  /** Si antes de elegir la alterna se tocó «Rechazar vector». */
  vectorRechazado: boolean;
  /** El PNG que viaja en lugar del vector. `null` cuando se aprobó el vector:
   *  entonces el arte ES el vector. */
  png: string | null;
  /** Lo que se imprime. `null` sólo cuando el arte es un vector aprobado. */
  declaracion: string | null;
  en: string;
};

export const NOMBRE_DEL_ARTE: Readonly<Record<ArteElegido, string>> = {
  "vector-aprobado": "Vector aprobado",
  "recorte-original": "Recorte original (paso 1), sin vectorizar",
  "logotipo-paso-2": "Logotipo del paso 2, sin vectorizar",
  "trazo-fallido": "Recorte plano, el trazo no salió",
};

/** Lo que se imprime cuando el arte NO es un vector aprobado. */
export function declaracionDelArte(arte: ArteElegido, confianza: number | null): string | null {
  const pct =
    confianza === null
      ? "confianza del vectorizado sin medir"
      : `confianza del vectorizado ${Math.round(confianza * 100)} %`;
  switch (arte) {
    case "vector-aprobado":
      return null;
    case "recorte-original":
      return `El arte NO es un vector aprobado: se rechazó el vector (${pct}) y viaja el recorte original del paso 1. Diseño tiene que trazarlo.`;
    case "logotipo-paso-2":
      return `El arte NO es un vector aprobado: se rechazó el vector (${pct}) y viaja el logotipo como quedó en el paso 2. Diseño tiene que trazarlo.`;
    case "trazo-fallido":
      return "El arte NO es un vector: el trazo no salió y se siguió con el recorte plano. Diseño tiene que trazarlo.";
  }
}
