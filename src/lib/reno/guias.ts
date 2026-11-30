import { GUIAS as CRUDAS, INDICE } from "@/lib/reno/guias-generado";

/* Las guías, servidas al chat desde su único origen: los .md de al lado.
 *
 * El markdown de al lado es la unica copia que se edita a mano; guias-generado
 * es su forma importable (npm run guias:reno). Se hace asi, y no con un import
 * `?raw`, porque las guias tambien se leen desde node en el set de evaluacion
 * vivo, donde no hay bundler. La regla de las tres capas se
 * respeta aquí: estos textos solo cubren proceso, reglas y preguntas
 * frecuentes. Ningún precio, talla, color ni logotipo se escribe en ellos — eso
 * se consulta con herramientas contra los datos reales, porque un precio
 * escrito en un .md envejece en silencio.
 */

export const TEMAS = [
  "flujo",
  "tallas",
  "bordado",
  "logo",
  "entrega",
  "precios",
  "sitio",
  "limites",
  "objeciones",
  "giros",
  "problemas",
] as const;

export type Tema = (typeof TEMAS)[number];

/** El .md de cada tema (el mismo mapa que `scripts/guias-reno.mjs`): la
 *  fuente que cita `buscar_conocimiento` cuando lee una guía entera. */
export const ARCHIVO_DE_TEMA: Readonly<Record<Tema, string>> = {
  flujo: "flujo-4-pasos.md",
  tallas: "tallas.md",
  bordado: "bordado.md",
  logo: "subir-logo.md",
  entrega: "entrega-y-pago.md",
  precios: "precios-y-cargos.md",
  sitio: "faq-sitio.md",
  limites: "no-se-puede.md",
  objeciones: "objeciones-y-dinero.md",
  giros: "giros-y-recomendaciones.md",
  problemas: "problemas-y-correcciones.md",
};

const GUIAS = CRUDAS as Record<Tema, string>;

export const INDICE_GUIAS = INDICE;

export function guia(tema: Tema): string {
  return GUIAS[tema];
}

/** Qué guías hablan de lo que se preguntó. Búsqueda por palabra, sin modelo:
 * corre en la tablet y contesta al instante. */
export function guiasRelevantes(
  pregunta: string,
  limite = 2,
): Array<{ tema: Tema; texto: string }> {
  const t = pregunta.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const palabras = t.split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  const puntos = (tema: Tema) => {
    const cuerpo = GUIAS[tema].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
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
