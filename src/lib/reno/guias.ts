import indice from "./guias/INDEX.md?raw";
import flujo from "./guias/flujo-4-pasos.md?raw";
import tallas from "./guias/tallas.md?raw";
import bordado from "./guias/bordado.md?raw";
import logo from "./guias/subir-logo.md?raw";
import entrega from "./guias/entrega-y-pago.md?raw";
import precios from "./guias/precios-y-cargos.md?raw";
import sitio from "./guias/faq-sitio.md?raw";
import limites from "./guias/no-se-puede.md?raw";

/* Las guías, servidas al chat desde su único origen: los .md de al lado.
 *
 * Se importan como texto crudo en vez de copiarse a strings de TypeScript para
 * que no haya dos versiones del mismo documento. La regla de las tres capas se
 * respeta aquí: estos textos solo cubren proceso, reglas y preguntas
 * frecuentes. Ningún precio, talla, color ni logotipo se escribe en ellos — eso
 * se consulta con herramientas contra los datos reales, porque un precio
 * escrito en un .md envejece en silencio.
 */

export const TEMAS = [
  "flujo", "tallas", "bordado", "logo", "entrega", "precios", "sitio", "limites",
] as const;

export type Tema = (typeof TEMAS)[number];

const GUIAS: Record<Tema, string> = {
  flujo, tallas, bordado, logo, entrega, precios, sitio, limites,
};

export const INDICE_GUIAS = indice;

export function guia(tema: Tema): string {
  return GUIAS[tema];
}

/** Qué guías hablan de lo que se preguntó. Búsqueda por palabra, sin modelo:
 * corre en la tablet y contesta al instante. */
export function guiasRelevantes(pregunta: string, limite = 2): Array<{ tema: Tema; texto: string }> {
  const t = pregunta
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const palabras = t.split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  const puntos = (tema: Tema) => {
    const cuerpo = GUIAS[tema]
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    return palabras.reduce((n, w) => n + (cuerpo.includes(w) ? 1 : 0), 0);
  };
  return TEMAS.map((tema) => ({ tema, n: puntos(tema) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, limite)
    .map((x) => ({ tema: x.tema, texto: GUIAS[x.tema] }));
}

/** Secciones que el negocio todavía no confirmó. RENO las cita para decir
 * "eso no lo tengo confirmado" con el tema exacto, en vez de un "no sé" seco. */
export function pendientesDeUnitam(): Array<{ tema: Tema; titulo: string }> {
  const out: Array<{ tema: Tema; titulo: string }> = [];
  for (const tema of TEMAS) {
    for (const linea of GUIAS[tema].split("\n")) {
      if (linea.startsWith("## PENDIENTE DE UNITAM")) {
        out.push({ tema, titulo: linea.replace(/^##\s*/, "") });
      }
    }
  }
  return out;
}
