/* EN QUÉ PARTE DE LA PRENDA VA · las regiones, derivadas del texto del ERP.
 *
 * ── POR QUÉ NO ES UNA TABLA DE 131 CLAVES ──────────────────────────────────
 *
 * Porque el catálogo va a crecer. Hoy tenemos las posiciones de un tipo de
 * prenda —«Polo Caballero», 131 posiciones— y faltan las de las otras siete
 * familias. Una tabla escrita a mano habría que reescribirla entera el día que
 * lleguen; una derivación del texto las clasifica solas.
 *
 * ── LA REGLA, EN UNA LÍNEA ─────────────────────────────────────────────────
 *
 * La región es el sustantivo anatómico que NO viene precedido de «a N cm de» o
 * «de la … hacia». Esa distinción es todo el asunto, porque el ERP escribe la
 * REFERENCIA DE MEDIDA en la misma frase que el lugar:
 *
 *   «LOGOTIPO IMPRESO A 15 CM DEL CUELLO HACIA ABAJO»      → región PECHO
 *   «BORDAR LOGOTIPO MANGA DERECHA A 2CM DE LA BASTILLA»   → región MANGA
 *   «MANGA IZQUIERDA A 6CM DE LA COSTURA DEL HOMBRO»       → región MANGA
 *
 * Contar menciones da un mapa falso: CUELLO aparece 29 veces y solo 8 son
 * posiciones de cuello; las otras 21 son «a N cm del cuello». HOMBRO aparece 2
 * veces y NINGUNA es una posición de hombro. PLAQUETA aparece 26 y BASTILLA
 * 34, y ninguna de las dos es nunca una región: son costuras desde las que se
 * mide.
 *
 * ── CUATRO EJES, NO UNO ────────────────────────────────────────────────────
 *
 * Región, lado, zona y vista se guardan por separado a propósito. Fusionarlos
 * en un solo enum convierte 131 posiciones en 131 opciones de pantalla;
 * separados, la vendedora ve SIETE partes, y dentro de cada una elige lado y
 * altura. Es la diferencia entre una lista imposible y tres toques.
 */

/** La parte de la prenda donde va el bordado. Siete, derivadas del texto real.
 *
 *  `sin-region` es honesto y hace falta: `01-JY` tiene por descripción un punto
 *  —literalmente `.`— y se usa en 66 filas del volcado; `03-ZR` es «SEGUNDO
 *  LOGOTIPO A 1 CM DEBAJO DEL PRIMERO», que no tiene lugar propio. */
export type IdRegion =
  "pecho" | "espalda" | "manga" | "cuello" | "bajo-frente" | "costado" | "puno" | "sin-region";

export type Lado = "izquierdo" | "derecho" | "centro" | "sin-lado";
export type Zona = "alta" | "centro" | "baja";

/** NO es binaria, y ese es un hallazgo. 32 de las 131 posiciones son laterales
 *  —manga, puño, costado— y 3 envuelven de la manga a la espalda.
 *  `limites-bordado.json` solo modela frente y espalda, así que una cuarta
 *  parte del catálogo no cabe en su modelo. */
export type Vista = "frente" | "espalda" | "lateral" | "ambas";

/** De dónde salió cada campo. Sin esto no hay placeholder honesto: una región
 *  leída de la palabra escrita no vale lo mismo que una deducida de que sus
 *  posiciones hermanas sí la dicen. */
export type Procedencia = "literal" | "inferido-familia" | "sin-dato";

export type ClasificacionDePosicion = {
  region: IdRegion;
  lado: Lado;
  zona: Zona;
  vista: Vista;
  procedencia: { region: Procedencia; lado: Procedencia; vista: Procedencia };
  /** `true` cuando la posición se ancla a otro logotipo y no a la prenda. */
  relativaAOtroLogotipo: boolean;
};

/** Cómo se nombra cada región en mostrador. */
export const NOMBRE_DE_REGION: Readonly<Record<IdRegion, string>> = {
  pecho: "Pecho",
  espalda: "Espalda",
  manga: "Manga",
  cuello: "Cuello",
  "bajo-frente": "Parte baja del frente",
  costado: "Costado",
  puno: "Puño",
  "sin-region": "Sin lugar declarado",
};

/** El orden en que se ofrecen: por cuántas posiciones tiene cada una en el
 *  catálogo real, que es lo que de verdad se pide en mostrador. */
export const ORDEN_DE_REGIONES: readonly IdRegion[] = [
  "pecho",
  "manga",
  "espalda",
  "bajo-frente",
  "cuello",
  "costado",
  "puno",
  "sin-region",
];

/* ═══════════════════════════════════════════════════════════════════════════
 * LA DERIVACIÓN
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Quita lo que es REFERENCIA DE MEDIDA, para que no se confunda con el lugar.
 *
 *  «A 15 CM DEL CUELLO HACIA ABAJO» deja de mencionar el cuello; lo que quede
 *  es el lugar de verdad. Se recortan las tres formas que usa el ERP:
 *  «a N cm de X», «de la X hacia Y» y «de X para arriba». */
function sinReferenciasDeMedida(t: string): string {
  return t
    .replace(/A\s*[\d.]+\s*C?M?\s+DE\s+L[AO]?S?\s+[A-ZÁÉÍÓÚÑ.]+/g, " ")
    .replace(/A\s*[\d.]+\s*C?M?\s+DEL\s+[A-ZÁÉÍÓÚÑ.]+/g, " ")
    .replace(/DE\s+L[AO]\s+[A-ZÁÉÍÓÚÑ.]+\s+(HACIA|PARA)\s+[A-ZÁÉÍÓÚÑ]+/g, " ")
    .replace(/DEL?\s+[A-ZÁÉÍÓÚÑ.]+\s+(HACIA|PARA)\s+[A-ZÁÉÍÓÚÑ]+/g, " ")
    .replace(/COSTURA\s+DE\s+L[AO]?S?\s+[A-ZÁÉÍÓÚÑ.]+/g, " ")
    .replace(/COSTURA\s+DEL\s+[A-ZÁÉÍÓÚÑ.]+/g, " ");
}

/** Normaliza el texto del ERP: mayúsculas, sin acentos, y con los dos typos
 *  reales corregidos.
 *
 *  «ESPLADA» está escrito así en el catálogo (`09-IO`) y mandaba una posición
 *  de espalda al frente. Corregirlo aquí no cambia el dato: el texto original
 *  se conserva intacto y es el que ve la vendedora. */
function normalizar(t: string): string {
  return t
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ESPLADA/g, "ESPALDA")
    .replace(/\bIZQ\b\.?/g, "IZQUIERDO")
    .replace(/\bDER\b\.?/g, "DERECHO");
}

/** La región de una posición, leída de su descripción y su especificación.
 *
 *  Las dos columnas hacen falta: `05-QZ` dice «LADO IZQUIERDO ABAJO» en la
 *  descripción y solo la especificación revela que es de espalda. */
/** El ERP abre la especificación con el NOMBRE DE LA PRENDA antes de dos
 *  puntos: «PLAYERA CUELLO REDONDO: BORDAR TEXTO 1 ABAJO DEL LOGOTIPO»,
 *  «FILIPINA MANGA CORTA: …». Ese encabezado describe la prenda, no el lugar
 *  del bordado. Con el volcado real (2026-10-02, 5 782 posiciones) se leía como
 *  lugar: 45 posiciones de pecho de «Cuello Redondo» salían como cuello, y
 *  03-PH de Polo Caballero también. */
function sinPrendaDelEncabezado(especificacion: string): string {
  return especificacion.replace(/^[^:]{1,60}:/, " ");
}

export function regionDe(
  descripcion: string,
  especificacion = "",
): { region: IdRegion; procedencia: Procedencia } {
  const texto = normalizar(`${descripcion} ${sinPrendaDelEncabezado(especificacion)}`);
  const lugar = sinReferenciasDeMedida(texto);

  /* EL PUÑO ANTES QUE LA MANGA: «CONTORNO DE LA MANGA SOBRE EL ELASTICO» es la
   * banda del puño, no un logo en la manga, y se reconoce por «contorno». Su
   * medida lo confirma: 35-38 cm de ancho contra 6-13 del resto de manga. */
  if (/CONTORNO\s+DE\s+LA\s+MANGA|SOBRE\s+EL\s+ELASTICO/.test(lugar)) {
    return { region: "puno", procedencia: "literal" };
  }
  /* UNA MANGA CARGADA A LA ESPALDA SIGUE SIENDO MANGA, y por eso la manga se
   * comprueba ANTES. El ERP escribe «BORDADO EN MANGA IZQUIERDA CARGADO A LA
   * ESPALDA»: el bastidor se monta en la manga y el bordado se derrama hacia
   * atrás. Su REGIÓN es la manga —ahí va el aro—; que se vea por detrás es
   * cosa de la VISTA, y `vistaDe` la devuelve como `ambas`. Contarla en
   * espalda inflaba el panel trasero con posiciones que no son de espalda. */
  if (/\bMANGA\b/.test(lugar)) return { region: "manga", procedencia: "literal" };
  if (/\bESPALDA\b|\bATRAS\b/.test(lugar)) {
    return { region: "espalda", procedencia: "literal" };
  }
  if (/\bCUELLO\b|\bPICO\b/.test(lugar)) return { region: "cuello", procedencia: "literal" };
  /* «AL COSTADO» ES ALINEACIÓN; «EN EL COSTADO» ES LUGAR. El ERP usa la misma
   * palabra para las dos cosas: «LADO DERECHO … AL COSTADO IZQUIERDO» es una
   * posición de pecho alineada hacia un lado, no un bordado en el costado.
   * Solo cuenta como región cuando el bordado va EN el costado. */
  if (/\b(EN|DEL)\s+(EL\s+)?COSTADO\b|COSTURA\s+DEL\s+COSTADO/.test(lugar)) {
    return { region: "costado", procedencia: "literal" };
  }
  if (/PARTE\s+(BAJA|INFERIOR)|PARTE\s+DE\s+ABAJO|ANTES\s+DE\s+TERMINAR|FALDON/.test(lugar)) {
    return { region: "bajo-frente", procedencia: "literal" };
  }
  if (/\bPECHO\b|\bPLAQUETA\b|\bSISA\b|\bBOTON\b/.test(lugar)) {
    return { region: "pecho", procedencia: "literal" };
  }

  /* SIN LUGAR EN EL TEXTO. Si la frase nombra un lado o una distancia desde el
   * cuello, es la familia del pecho: sus hermanas idénticas sí lo dicen
   * —`01-G9` «CENTRADO A 5 CM CUELLO HACIA ABAJO»— y cuando el ERP quiere
   * decir espalda lo escribe. Es INFERENCIA y viaja marcada. */
  if (/IZQUIERDO|DERECHO|CENTRAD|\bCUELLO\b/.test(texto)) {
    return { region: "pecho", procedencia: "inferido-familia" };
  }
  return { region: "sin-region", procedencia: "sin-dato" };
}

/** El lado. Es el PRIMER «lado X» o «manga X» del texto: lo que venga después
 *  —«al costado izquierdo», «centrado al logotipo del lado izquierdo»— es
 *  alineación o referencia, no el lado del bordado. */
export function ladoDe(
  descripcion: string,
  especificacion = "",
): { lado: Lado; procedencia: Procedencia } {
  const t = normalizar(`${descripcion} ${especificacion}`);
  const i = t.search(/IZQUIERDO?/);
  const d = t.search(/DERECHO?/);
  if (i >= 0 && (d < 0 || i < d)) return { lado: "izquierdo", procedencia: "literal" };
  if (d >= 0) return { lado: "derecho", procedencia: "literal" };
  if (/CENTRAD/.test(t)) return { lado: "centro", procedencia: "literal" };
  return { lado: "sin-lado", procedencia: "sin-dato" };
}

/** La altura dentro de la región. */
export function zonaDe(descripcion: string, especificacion = ""): Zona {
  const t = normalizar(`${descripcion} ${especificacion}`);
  if (/PARTE\s+(BAJA|INFERIOR)|PARTE\s+DE\s+ABAJO|ANTES\s+DE\s+TERMINAR|FALDON/.test(t)) {
    return "baja";
  }
  if (/\bARRIBA\b|\bALTA\b|\bSUPERIOR\b/.test(t)) return "alta";
  return "centro";
}

/** Frente, espalda, lateral o las dos.
 *
 *  «CARGADO A LA ESPALDA» y «ABARCANDO LA ESPALDA» son el caso `ambas`:
 *  arrancan en la manga o el costado y se montan en la espalda. Un dibujo de
 *  dos vistas no las puede representar sin partirlas. */
export function vistaDe(
  descripcion: string,
  especificacion = "",
): { vista: Vista; procedencia: Procedencia } {
  const t = normalizar(`${descripcion} ${especificacion}`);
  const { region } = regionDe(descripcion, especificacion);

  if (/CARGAD[AO]\s+A\s+LA\s+ESPALDA|ABARCANDO\s+LA\s+ESPALDA/.test(t)) {
    return { vista: "ambas", procedencia: "literal" };
  }
  if (region === "espalda") return { vista: "espalda", procedencia: "literal" };
  if (region === "manga" || region === "puno" || region === "costado") {
    return { vista: "lateral", procedencia: "literal" };
  }
  if (region === "sin-region") return { vista: "frente", procedencia: "sin-dato" };
  return { vista: "frente", procedencia: "literal" };
}

/** Todo junto, que es como lo consume la pantalla. */
export function clasificar(descripcion: string, especificacion = ""): ClasificacionDePosicion {
  const r = regionDe(descripcion, especificacion);
  const l = ladoDe(descripcion, especificacion);
  const v = vistaDe(descripcion, especificacion);
  const t = normalizar(`${descripcion} ${especificacion}`);
  return {
    region: r.region,
    lado: l.lado,
    zona: zonaDe(descripcion, especificacion),
    vista: v.vista,
    procedencia: { region: r.procedencia, lado: l.procedencia, vista: v.procedencia },
    /* `03-ZR` y su familia: «SEGUNDO LOGOTIPO A 1 CM DEBAJO DEL PRIMERO». Su
     * lugar es el del logotipo anterior, no un punto de la prenda. */
    relativaAOtroLogotipo: /SEGUNDO\s+LOGOTIPO|DEBAJO\s+DEL\s+PRIMER/.test(t),
  };
}
