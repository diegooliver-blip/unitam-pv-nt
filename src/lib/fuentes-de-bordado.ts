/* LAS FUENTES DE LA VISTA PREVIA DE CADA LETRA DEL ERP (comentario 4 de Diego,
 * 28-dic-2026: «la tipografía que muestra como cursiva no cambia con respecto a
 * las demás; haz que se vea más cursiva la letra, realmente como la usan en el ERP»).
 *
 * CAUSA RAÍZ (medida en Chromium de Windows, `measureText` de «Juan Pérez
 * Sistemas» a 700 40px): la previa pedía la familia GENÉRICA `cursive`, que en
 * Windows es Comic Sans MS (404.4 px, idéntico a 'Comic Sans MS'): una letra de
 * palo, derecha, sin trazo ligado. Western y Sm Cooper pedían `serif` (Times) y
 * Especial/Sager «Georgia». Ninguna fuente de bordado estaba servida: todo caía
 * a lo que el sistema tuviera.
 *
 * AHORA: cada estilo del catálogo `pvcatletras` (datos-reales/derivados/
 * erp-catalogo-letras.json) tiene su archivo .woff2 servido desde
 * `public/fuentes-bordado/` y su @font-face en `src/styles-fuentes-bordado.css`.
 * Todas son OFL-1.1, bajadas de github.com/google/fonts (rama main), recortadas
 * a Latin-1 (A-Z, a-z, acentos, Ñ, Ü, dígitos y signos: lo que trae
 * pvletrasTamanio) y, si eran variables, fijadas en el peso indicado.
 *
 * NO SON LAS DE LA MÁQUINA: Script6, Sm Cooper, Western y Sager son fuentes de
 * bordado sin licencia libre; el ERP sólo guarda su nombre. Son sustitutas
 * declaradas («tipografía aproximada»). `forma` dice cuánto se sabe:
 *   "parecida"      el nombre del ERP dice la forma (cursiva ligada, Cooper Black,
 *                   wood type del Oeste, letra de palo) y la sustituta la tiene.
 *   "sin confirmar" el nombre no dice la forma (Especial, Sager): hueco
 *                   declarado; falta una muestra bordada para elegir la parecida.
 * No tocan tokens.css: son del catálogo del ERP, no de la interfaz. */

export type EstiloDeLetra =
  | "normal"
  | "cursiva"
  | "especial"
  | "script6"
  | "sager"
  | "cooper"
  | "western";

export type FuenteDeBordado = {
  estilo: EstiloDeLetra;
  /** Nombre de familia del @font-face (único, para no chocar con la interfaz). */
  familia: string;
  /** Genérica de respaldo SÓLO si el archivo no llega (red caída). */
  respaldo: "sans-serif" | "serif" | "cursive";
  /** Ruta pública del archivo. */
  archivo: string;
  /** De dónde salió el archivo. */
  origen: string;
  licencia: "OFL-1.1";
  forma: "parecida" | "sin confirmar";
  porQue: string;
};

const GF = "github.com/google/fonts (main)";

export const FUENTES_DE_BORDADO: Readonly<Record<EstiloDeLetra, FuenteDeBordado>> = {
  normal: {
    estilo: "normal",
    familia: "Bordado Normal",
    respaldo: "sans-serif",
    archivo: "/fuentes-bordado/normal-archivo.woff2",
    origen: `Archivo · ${GF} ofl/archivo/Archivo[wdth,wght].ttf, fijada wght 600 wdth 100`,
    licencia: "OFL-1.1",
    forma: "parecida",
    porQue: "letra de palo (block) de bordado de nombres",
  },
  cursiva: {
    estilo: "cursiva",
    familia: "Bordado Cursiva",
    respaldo: "cursive",
    archivo: "/fuentes-bordado/cursiva-norican.woff2",
    origen: `Norican · ${GF} ofl/norican/Norican-Regular.ttf`,
    licencia: "OFL-1.1",
    forma: "parecida",
    porQue:
      "script ligada, inclinada y de trazo grueso como la cursiva comercial de bordado; el ERP sólo admite mayúscula inicial en ella (InitCap)",
  },
  script6: {
    estilo: "script6",
    familia: "Bordado Script6",
    respaldo: "cursive",
    archivo: "/fuentes-bordado/script6-great-vibes.woff2",
    origen: `Great Vibes · ${GF} ofl/greatvibes/GreatVibes-Regular.ttf`,
    licencia: "OFL-1.1",
    forma: "parecida",
    porQue: "script formal de trazo fino, distinta de la Cursiva; también sólo mayúscula inicial",
  },
  especial: {
    estilo: "especial",
    familia: "Bordado Especial",
    respaldo: "serif",
    archivo: "/fuentes-bordado/especial-lora.woff2",
    origen: `Lora · ${GF} ofl/lora/Lora[wght].ttf, fijada wght 600`,
    licencia: "OFL-1.1",
    forma: "sin confirmar",
    porQue: "el ERP no dice su forma (sólo que admite mayúscula inicial); romana distinguible mientras llega una muestra",
  },
  sager: {
    estilo: "sager",
    familia: "Bordado Sager",
    respaldo: "serif",
    archivo: "/fuentes-bordado/sager-bitter.woff2",
    origen: `Bitter · ${GF} ofl/bitter/Bitter[wght].ttf, fijada wght 600`,
    licencia: "OFL-1.1",
    forma: "sin confirmar",
    porQue: "el ERP no dice su forma; egipcia (slab) distinguible mientras llega una muestra",
  },
  cooper: {
    estilo: "cooper",
    familia: "Bordado Sm Cooper",
    respaldo: "serif",
    archivo: "/fuentes-bordado/cooper-caprasimo.woff2",
    origen: `Caprasimo · ${GF} ofl/caprasimo/Caprasimo-Regular.ttf`,
    licencia: "OFL-1.1",
    forma: "parecida",
    porQue: "romana gruesa y redondeada inspirada en Cooper Black",
  },
  western: {
    estilo: "western",
    familia: "Bordado Western",
    respaldo: "serif",
    archivo: "/fuentes-bordado/western-rye.woff2",
    origen: `Rye · ${GF} ofl/rye/Rye-Regular.ttf`,
    licencia: "OFL-1.1",
    forma: "parecida",
    porQue: "letra de cartel del Oeste (wood type con espuelas)",
  },
};

/** El estilo de una letra del ERP por su nombre de `pvcatletras`. Las
 *  combinaciones viejas («NOM.CURSIVA \ DEPTO.NORMAL», «CURSIVA / ESPECIAL»)
 *  toman la del nombre (la primera). `null` = nombre que no se reconoce. */
export function estiloDeLetra(nombre: string | null | undefined): EstiloDeLetra | null {
  const primero = (nombre ?? "").toLowerCase().split(/[\\/]/)[0]!;
  if (/script/.test(primero)) return "script6";
  if (/cursiva/.test(primero)) return "cursiva";
  if (/western/.test(primero)) return "western";
  if (/cooper/.test(primero)) return "cooper";
  if (/sager/.test(primero)) return "sager";
  if (/especial/.test(primero)) return "especial";
  if (/normal|norma\b/.test(primero)) return "normal";
  return null;
}

/** La pila CSS de un estilo: su fuente servida y, sólo si no llega, la genérica. */
export const familiaCssDe = (e: EstiloDeLetra): string => {
  const f = FUENTES_DE_BORDADO[e];
  return `"${f.familia}", ${f.respaldo}`;
};

/** ¿El estilo se lee como cursiva (la fuente de la API «Cursiva»)? */
export const esEstiloCursivo = (e: EstiloDeLetra | null): boolean =>
  e === "cursiva" || e === "script6";
