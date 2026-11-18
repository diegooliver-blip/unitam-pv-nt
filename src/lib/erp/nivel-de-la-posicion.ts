/* NIVEL DE LA POSICIÓN · clasificador determinista de las claves de posición
 * del ERP (plan de calibración v2 §3.5; decisión D1 de Diego, 2026-11-18:
 * «Aplicar a todas» respeta el nivel/altura del origen).
 *
 * Puro, sin I/O. De la descripción del ERP (`pvcatloxlin.descr` y `.obs`) y de
 * la región (`pvuRegionPrenda.NombreRegion` / `vista_nombre`) saca:
 *   vista · parte · lado · nivel de espalda · ancla · cm · dirección.
 *
 * Reglas de fondo, todas con evidencia del ERP (no de entrevistas):
 *  - El NIVEL sale del TEXTO y de los cm, NO del nombre de la región: el 25 %
 *    de las regiones contradice su texto (p. ej. «A 15 CM DEL CUELLO» colgada
 *    de la región «Bata»).
 *  - Corte canesú/centro: 8 cm del cuello. En la región «Bata» (n=90) la
 *    mediana es 6 cm y el 74 % cae en ≤ 8; en «Bajo de la Bata Espalda» (n=29)
 *    la mediana es 11 y el 76 % cae en > 8.
 *  - «Bata» en el ERP es la costura del canesú: «en la bata» = canesú;
 *    «de la bata hacia abajo» = centro.
 *  - Lado = de QUIEN USA la prenda (así lo escribe el ERP: «LADO IZQUIERDO» es
 *    el pecho izquierdo del que la viste). En la foto de frente su izquierda
 *    queda a la derecha de la imagen; eso lo resuelve quien dibuja, no aquí.
 *  - Los cm son fijos para todas las tallas (ninguna tabla del ERP tiene
 *    columna de talla para la posición; la talla solo cambia el tamaño máximo,
 *    `pvuPosicionPrendaDetalle`).
 *
 * La tabla de todas las claves vigentes la genera
 * `datos-reales/derivados/exportar-nivel-de-la-posicion.ts` en
 * `datos-reales/derivados/nivel-de-la-posicion.json`, con su lista
 * `sinClasificar` visible (placeholder honesto: lo que el texto no dice no se
 * rellena). Eval: `evals/datos/reglas-nivel-de-la-posicion.ts`.
 */

export type VistaPosicion = "frente" | "espalda" | "lado-der" | "lado-izq";
export type LadoPosicion = "izq" | "der" | "centro" | null;
export type NivelEspalda =
  "cuello" | "canesu" | "centro" | "baja" | "resorte" | "relativo-a-otro-logo";
export type AnclaPosicion =
  | "cuello"
  | "bata"
  | "bolsa"
  | "bastilla"
  | "costura"
  | "hombro"
  | "pretina"
  | "puno"
  | "centro"
  | "otro-logo"
  | "cinta"
  | "gajo"
  | "sisa"
  | "orilla"
  | "pinza"
  | "sin-ancla";
export type DireccionPosicion = "abajo" | "arriba" | "adentro" | "afuera" | null;
export type PartePosicion =
  | "pecho"
  | "espalda"
  | "cuello-atras"
  | "manga"
  | "puno"
  | "cuello"
  | "costado"
  | "bolsa"
  | "bajo-bolsa"
  | "frente-inferior"
  | "mandil-peto"
  | "accesorio"
  | "pretina"
  | "pierna"
  | "pantalon-frente"
  | "pantalon-trasero"
  | "pantalon-costado"
  | "gorra-frente"
  | "gorra-trasera"
  | "gorra-lado"
  | "gorra-visera";

/** Corte canesú/centro en cm desde el cuello (evidencia en el encabezado). */
export const UMBRAL_CANESU_CM = 8;

/** INTERPRETACIÓN, el ERP no lo dice: «A 10 CM DEL CUELLO» se mide del ancla
 *  al BORDE MÁS CERCANO del logo (su orilla de arriba si va «hacia abajo»),
 *  no a su centro. Es la lectura de «de ahí para abajo» que repite el texto
 *  del ERP. Constante única: si Producción dijera otra cosa, se cambia aquí. */
export const CM_AL_BORDE = "borde-mas-cercano" as const;

/** Distancia del ancla al CENTRO del logo, según `CM_AL_BORDE`.
 *  `largoLogoCm` es la medida del logo en la dirección del desplazamiento. */
export function cmAlCentroDelLogo(cm: number, largoLogoCm: number): number {
  return CM_AL_BORDE === "borde-mas-cercano" ? cm + largoLogoCm / 2 : cm;
}

export type EntradaPosicion = {
  /** `pvcatloxlin.cve_gpo_gp` (= `Id_Clase`), p. ej. «PT_CAMISA». */
  clase: string;
  /** Línea + sublínea + clave, p. ej. «0803B7». */
  cve: string;
  descr: string;
  obs?: string | null;
  /** Regiones del ERP donde cae la clave, la más frecuente primero. */
  regiones?: string[];
  /** `pvuRegionPrenda.vista_nombre` de esas regiones. */
  vistas?: string[];
};

export type NivelDeLaPosicion = {
  vista: VistaPosicion | null;
  parte: PartePosicion | null;
  lado: LadoPosicion;
  /** Solo espalda / cuello de atrás / trasero y pretina de pantalón. */
  nivel: NivelEspalda | null;
  ancla: AnclaPosicion;
  /** Número del texto («A 7 CM DEL CUELLO» → 7); null si el texto no lo da. */
  cm: number | null;
  direccion: DireccionPosicion;
  tipoMarca: "logo" | "texto";
  tecnica: "bordado" | "dtf" | "vinil" | "impreso";
  /** Principales de Diego (D2): pechos izq/der, espalda, mangas. */
  grupo: "principal" | "secundaria" | null;
  /** De dónde salió cada dato, para auditar. */
  reglas: string[];
  /** Campos que el texto no permite fijar (hueco declarado, no se rellena). */
  sinClasificar: ("vista" | "parte" | "lado" | "nivel")[];
};

// ---------- normalización ----------

/** Mayúsculas, sin acentos (Ñ → N) y con las erratas reales del ERP corregidas. */
export function normalizarTextoErp(s: string | null | undefined): string {
  return (s ?? "")
    .toUpperCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // marcas diacríticas (acentos, tilde de la Ñ)
    .replace(/IZQUIERO|IZQUIERD0|IZQUIEDO|IZQUERDO/g, "IZQUIERDO")
    .replace(/IZQUERDA/g, "IZQUIERDA")
    .replace(/HOMBRA\b/g, "HOMBRO")
    .replace(/(\d)\s*CN\b/g, "$1CM")
    .replace(/ESPLADA|ESPELDA/g, "ESPALDA")
    .replace(/COSTAD0/g, "COSTADO")
    .replace(/ABAJ0/g, "ABAJO")
    .replace(/\bA\s*(\d)/g, "A $1")
    .replace(/\s+/g, " ")
    .trim();
}

/** El obs suele empezar con «PRENDA:»; se quita para que «BATA LABORATORIO:»
 *  no se lea como la bata (canesú). */
const sinPrefijo = (s: string) => s.replace(/^[A-Z0-9 /.,]{2,45}[:;]\s*/, "");

const ANCLAS: [RegExp, AnclaPosicion][] = [
  /* «A 3CM DE LA COSTURA DE LA SOLAPA HACIA ABAJO» (0801M9, blusa pescador): la
   * solapa de la espalda es su bata (canesú); de su costura hacia abajo = centro. */
  [/COSTURA (DE (LA )?)?(BATA|SOLAPA)|BATA/, "bata"],
  [/CUELLO|ESCOTE/, "cuello"],
  [/BASTILLA|FINAL DEL? (CHALECO|PRENDA)/, "bastilla"],
  [/PRETINA|ELASTICO|RESORTE|CINTURA/, "pretina"],
  [/PUNO|OJAL|DOBLE[SZ]/, "puno"],
  [/BOLSA/, "bolsa"],
  [/HOMBRO/, "hombro"],
  [/LOGO|PRIMER|1ER/, "otro-logo"],
  [/CINTA/, "cinta"],
  [/GAJO/, "gajo"],
  [/SISA/, "sisa"],
  [/ORILLA|CONTORNO|BORDE/, "orilla"],
  [/PINZA/, "pinza"],
  [/CENTRO/, "centro"],
  [/COSTURA|UNION/, "costura"],
];

/** cm y ancla del texto: «A 7CM DEL CUELLO», «A 3.5 CM. DE LA COSTURA»,
 *  «A 15 DEL 1ER LOGO», «A 1/2 CM DE LA ORILLA». */
export function medidaDelTexto(t: string): { cm: number | null; ancla: AnclaPosicion } {
  const txt = t.replace(/\b1\/2\b/g, "0.5");
  const m =
    txt.match(
      /(\d+(?:[.,]\d+)?)\s*(?:CMS?|CEMS|CENTIMETROS)?\.?\s+(?:DE|DEL|ABAJO DE|DEBAJO DE|ARRIBA DE)\s+(?:LA |EL |LAS |LOS )?([A-Z0-9 ]{2,40})/,
    ) ?? txt.match(/(\d+(?:[.,]\d+)?)\s*(?:CMS?|CEMS)\.?\s*([A-Z ]{0,40})/);
  if (!m) return { cm: null, ancla: "sin-ancla" };
  const cm = parseFloat((m[1] ?? "").replace(",", "."));
  for (const [re, a] of ANCLAS) if (re.test(m[2] ?? "")) return { cm, ancla: a };
  return { cm, ancla: "sin-ancla" };
}

export function direccionDelTexto(t: string): DireccionPosicion {
  if (/HACIA ABAJO|PARA ABAJO|P\/ ?ABAJO|DEBAJO DE|ABAJO DE/.test(t)) return "abajo";
  if (/HACIA ARRIBA|PARA ARRIBA|P\/ ?ARRIBA|ARRIBA DE|SOBRE LA/.test(t)) return "arriba";
  if (/HACIA (EL )?(ADENTRO|CENTRO)|PARA ADENTRO/.test(t)) return "adentro";
  if (/HACIA (EL )?(AFUERA|FUERA)|PARA AFUERA/.test(t)) return "afuera";
  return null;
}

const RE_IZQ = /\bIZQ|IZQUIERD/;
const RE_DER = /\bDER\b|\bDER\.|DERECH|D ER\b/;
/** «IZQUIERDO Y DERECHO», «AMBOS LADOS», «IZQ/DER»: nombra los dos lados a la vez. */
const AMBOS_LADOS = /AMBOS|\b(IZQ|DER)\w*\.? ?(Y|E|\/) ?(EL |LADO )?(IZQ|DER)/;

/** Lado que nombra el texto. Con los dos lados nombrados manda el PRIMERO: es
 *  el de la posición; el otro es su referencia («LADO DERECHO CENTRADO AL
 *  LOGOTIPO DEL LADO IZQUIERDO», 08012S de camisa; «LADO IZQUIERDO … ESQUINA
 *  DERECHA DE LA BOLSA», 08011V). Antes salía «centro» y «Aplicar a todas»
 *  mandaba ese pecho derecho a la pierna del overol (2026-11-18). Solo «ambos
 *  lados» queda sin lado. */
function ladoDelTexto(t: string): LadoPosicion {
  const i = RE_IZQ.exec(t);
  const d = RE_DER.exec(t);
  if (i && d) return AMBOS_LADOS.test(t) ? null : i.index < d.index ? "izq" : "der";
  if (i) return "izq";
  if (d) return "der";
  return /CENTR/.test(t) ? "centro" : null;
}

function vistaDeArchivo(v: string | null | undefined): VistaPosicion | null {
  if (!v) return null;
  const s = v.toLowerCase();
  if (/espalda|trasera/.test(s) && !/frente_trasera/.test(s)) return "espalda";
  if (/lado_der|derech|_der_/.test(s)) return "lado-der";
  if (/lado_izq|izquierd|_izq_/.test(s)) return "lado-izq";
  if (/frente/.test(s)) return "frente";
  return null;
}

function mayoritario<T>(xs: T[]): T {
  const c = new Map<T, number>();
  xs.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1));
  return [...c].sort((a, b) => b[1] - a[1])[0]![0];
}

// ---------- clasificador ----------

export function clasificarPosicion(e: EntradaPosicion): NivelDeLaPosicion {
  const d = normalizarTextoErp(e.descr);
  const o = sinPrefijo(normalizarTextoErp(e.obs));
  const t = `${d} | ${o}`;
  const reg = normalizarTextoErp(e.regiones?.[0] ?? "");
  const reglas: string[] = [];
  const falta: NivelDeLaPosicion["sinClasificar"] = [];
  const sbl = e.cve.slice(2, 4);
  const tecnica: NivelDeLaPosicion["tecnica"] =
    sbl === "05" ? "dtf" : sbl === "09" ? "vinil" : /IMPRES|DTF/.test(t) ? "impreso" : "bordado";
  const tipoMarca: NivelDeLaPosicion["tipoMarca"] =
    sbl === "06" ||
    sbl === "07" ||
    sbl === "08" ||
    /TEXTO|RAZON SOCIAL|LEYENDA|NOMBRE|CARGO/.test(d)
      ? "texto"
      : "logo";

  // Vista: primero el archivo de vista del ERP; si no hay, el texto.
  const vArch = (e.vistas ?? []).map(vistaDeArchivo).filter(Boolean) as VistaPosicion[];
  let vista: VistaPosicion | null = vArch.length ? mayoritario(vArch) : null;
  const deFrente = vista === "frente";
  const diceEspalda = /ESPALDA|TRASER|ATRAS|POSTERIOR/.test(t);
  if (vista) reglas.push("vista<-pvuRegionPrenda.vista_nombre");
  else if (/ESPALDA|TRASER|ATRAS|POSTERIOR/.test(t)) {
    vista = "espalda";
    reglas.push("vista<-texto");
  } else if (/COSTADO|LATERAL/.test(t)) {
    vista = ladoDelTexto(t) === "izq" ? "lado-izq" : "lado-der";
    reglas.push("vista<-texto");
  } else if (t.length > 3) {
    vista = "frente";
    reglas.push("vista<-defecto-frente");
  } else falta.push("vista");

  const medida = medidaDelTexto(t);
  const { cm } = medida;
  let { ancla } = medida;
  const direccion = direccionDelTexto(t);
  // «PARTE INFERIOR … A 2 CM DE LA COSTURA HACIA ARRIBA» (08012H/08012I): la costura de
  // la parte inferior es la de la bastilla. Leída como «costura» sin más, el punto se
  // quedaba en la región y el traductor no sabía hacia dónde medir (salía junto al cuello).
  if (/PARTE INFERIOR/.test(t) && ancla === "costura" && direccion === "arriba") {
    ancla = "bastilla";
    reglas.push("ancla<-parte-inferior-costura-arriba");
  }
  /* Lado: región + descripción; si se contradicen, el obs (como siempre). La
   * descripción que nombra los dos lados («LADO DERECHO … AL LOGO DEL LADO
   * IZQUIERDO») vale por su PRIMER lado (`ladoDelTexto`), y la esquina de una
   * bolsa («ESQUINA SUPERIOR DER DE BOLSA IZQ», 0801XA) no es el lado. */
  const sinEsquinaDeBolsa = (x: string) =>
    x.replace(
      /\bESQ(UINA)?\.? ((SUPERIOR|INFERIOR|SUP|INF)\.? )?(IZQ|DER)\w*\.?(?= DE (LA )?BOLSA (IZQ|DER))/g,
      "ESQUINA",
    );
  const ladoD = ladoDelTexto(sinEsquinaDeBolsa(d));
  const ladoR = ladoDelTexto(reg);
  const lateral = (l: LadoPosicion) => l === "izq" || l === "der";
  let lado: LadoPosicion =
    lateral(ladoD) && lateral(ladoR) && ladoD !== ladoR
      ? ladoDelTexto(sinEsquinaDeBolsa(o)) // región y descripción contrarias: decide el obs
      : lateral(ladoD)
        ? ladoD
        : lateral(ladoR)
          ? ladoR
          : (ladoD ?? ladoR ?? ladoDelTexto(sinEsquinaDeBolsa(o)));
  let parte: PartePosicion | null = null;
  const rt = `${reg} ${t}`;
  const rd = `${reg} ${d}`;
  // «MANGA … A 5CM DE LA COSTURA DEL PUÑO» es MANGA anclada al puño, no el puño,
  // aunque la región se llame «Manga Derecha Puño» (el texto manda).
  const mangaAlPuno = /MANGA .*(DE|DEL) (LA )?(COSTURA )?(DEL )?PUNO/.test(t);
  const pantalon = /PANTALN|BERMUDA/.test(e.clase) || /PANTALON|BERMUDA|SHORT|JOGGER PANT/.test(t);
  /* «A 18CM DEL CUELLO … LIBERANDO EL GORRO» (0801EZ de sudadera): el gorro es la
   * CAPUCHA y la posición es de espalda; antes salía «gorra-trasera» y «Aplicar a
   * todas» no encontraba la espalda de la sudadera (2026-11-18). */
  const capucha =
    /GORRO/.test(t) &&
    /CUELLO|ESPALDA/.test(t) &&
    !/GORRA|VISERA|TURBANTE|SOMBRERO|GORRO ORIENTAL/.test(t);
  if (e.clase === "PT_GORRA" || (/GORRA|VISERA|GORRO|TURBANTE|SOMBRERO/.test(t) && !capucha)) {
    parte = /VISERA/.test(t)
      ? "gorra-visera"
      : vista === "espalda" || /TRASER|ATRAS/.test(t)
        ? "gorra-trasera"
        : /LADO|COSTADO/.test(rt)
          ? "gorra-lado"
          : "gorra-frente";
  } else if (/PUNO/.test(rt) && !mangaAlPuno) parte = "puno";
  else if (/MANGA/.test(rd) || (/MANGA/.test(o) && !/ESPALDA/.test(o))) parte = "manga";
  else if (pantalon || /PIERNA|PRETINA/.test(rt)) {
    parte = /PRETINA/.test(rd)
      ? "pretina"
      : /PIERNA|MUSLO|RODILLA/.test(t)
        ? "pierna"
        : /TRASER|ESPALDA/.test(rt) || vista === "espalda"
          ? "pantalon-trasero"
          : /COSTADO|LATERAL/.test(rt)
            ? "pantalon-costado"
            : "pantalon-frente";
  } else if (
    vista === "espalda" ||
    /* «Bata» / «solapa» en la región o el texto es espalda SOLO si el dibujo del
     * ERP no la pone de frente: 0803R6 de blusa («LADO DERECHO A 5CM DE LA
     * BASTILLA», región «Bata Lado Derecho» en vista_frente) y 0801Q5 de bata
     * («BATA: … FRENTE LADO IZQUIERDO») salían «espalda», y «Aplicar a todas»
     * mandaba ahí un pecho derecho (2026-11-18). */
    (/ESPALDA|\bBATA\b|SOLAPA/.test(rd) && !(deFrente && !diceEspalda))
  ) {
    parte = /CUELLO/.test(reg) && (cm == null || ancla === "orilla") ? "cuello-atras" : "espalda";
    if (
      parte === "espalda" &&
      cm == null &&
      /PARTE (DE )?ATRAS DEL CUELLO|ATRAS DEL CUELLO|EN EL CUELLO$/.test(t)
    )
      parte = "cuello-atras";
    vista = "espalda";
  } else if (
    /CUELLO/.test(reg) ||
    (/CUELLO|PICO/.test(d) && (cm == null || ancla === "orilla" || cm <= 2))
  )
    parte = "cuello";
  else if (/PARTE INFERIOR/.test(d) && vista === "frente") parte = "frente-inferior";
  else if (/COSTADO|LATERAL/.test(rd)) parte = "costado";
  else if (/BAJO (DE )?LA BOLSA|ABAJO DE LA BOLSA|DEBAJO DE LA BOLSA/.test(rd))
    parte = "bajo-bolsa";
  /* «LADO DERECHO A 5CM DE LA BASTILLA HACIA ARRIBA» (0803R6 de blusa) se mide
   * desde la bastilla: es la parte baja del frente aunque la región del tipo se
   * llame «Lado Derecho» (2026-11-18). */
  else if (
    vista === "frente" &&
    cm != null &&
    /BASTILLA/.test(d) &&
    !/BASTILLA SUPERIOR/.test(d) &&
    direccion !== "abajo" &&
    !/PECHO|BOLSA/.test(d)
  )
    parte = "frente-inferior";
  else if (
    /ARRIBA (DE )?(LA )?BOLSA|PECHO|^LADO (IZQ|DER)|^(IZQUIERD|DERECH)|FRENTE (IZQ|DER)|SUPERIOR (IZQ|DER)/.test(
      reg,
    ) ||
    /PECHO|ARRIBA DE LA BOLSA|SOBRE LA BOLSA/.test(d)
  )
    parte = "pecho";
  else if (/BOLSA/.test(rd)) parte = "bolsa";
  else if (/INFERIOR|BASTILLA|FALDON/.test(rd)) parte = "frente-inferior";
  else if (/MANDIL|PECHERA|PETO/.test(t)) parte = "mandil-peto";
  else if (/CUBREBOCA|SERVILLETA|MASCADA|PIN\b/.test(t)) parte = "accesorio";
  else if (/\bLADO (IZQ|DER)|IZQUIERD|DERECH/.test(d) && vista === "frente") {
    parte = "pecho";
    reglas.push("parte<-lado-frente-sin-mas");
  } else if (/CENTR/.test(d) && vista === "frente") parte = "pecho";
  if (parte) reglas.push("parte<-region+texto");
  else falta.push("parte");
  if (parte === "pecho" && lado == null && /CENTR/.test(rt)) lado = "centro";
  /* En la espalda, sin lado nombrado (ni izq/der ni «ambos lados»), el logo va
   * centrado a lo ancho: «EN ESPALDA A 5 CM DEL CUELLO» (0801QY de chamarra)
   * salía con lado nulo y se dibujaba cargado a la izquierda (2026-11-18). */
  if (
    (parte === "espalda" || parte === "cuello-atras") &&
    lado == null &&
    /* «A 1 CM DEBAJO DEL PRIMER LOGO»: su lado es el del otro logo, no se fija aquí. */
    ancla !== "otro-logo" &&
    !/(ABAJO|DEBAJO|ARRIBA) DEL? (PRIMER |1ER )?LOGO/.test(t) &&
    !AMBOS_LADOS.test(`${d} ${o}`) &&
    !RE_IZQ.test(`${d} ${o}`) &&
    !RE_DER.test(`${d} ${o}`)
  ) {
    lado = "centro";
    reglas.push("lado<-espalda-sin-lado");
  }
  if (
    ["pecho", "manga", "puno", "cuello", "bolsa", "bajo-bolsa"].includes(parte ?? "") &&
    lado == null
  )
    falta.push("lado");

  // Nivel de espalda (D1). Del TEXTO y los cm; la región solo como último recurso.
  let nivel: NivelEspalda | null = null;
  if (parte === "cuello-atras") nivel = "cuello";
  else if (parte === "espalda") {
    const dobs = `${d} ${o}`;
    if (ancla === "otro-logo" || /(ABAJO|DEBAJO|ARRIBA) DEL? (PRIMER |1ER )?LOGO/.test(t))
      nivel = "relativo-a-otro-logo";
    else if (
      ancla === "bastilla" ||
      (/ESPALDA BAJA|PARTE BAJA|PARTE INFERIOR|INFERIOR/.test(dobs) &&
        !/INFERIOR DE LA BATA/.test(t))
    )
      nivel = "baja";
    else if (ancla === "pretina") nivel = "resorte";
    else if (ancla === "cuello" && cm != null) nivel = cm <= UMBRAL_CANESU_CM ? "canesu" : "centro";
    else if (ancla === "bata" && /HACIA ABAJO|DEBAJO|ABAJO DE|PARA ABAJO/.test(t)) nivel = "centro";
    else if (/DEBAJO DE LA BATA|BAJO LA BATA/.test(t)) nivel = "centro";
    /* «CENTRADO A 6CM DE LA BATA» (0803WK de blusa, región «Debajo de la Bata»):
     * la bata es la costura del canesú y N cm de ella, sin «hacia arriba», es
     * por debajo de la costura, igual que «A 1CM DE LA BATA HACIA ABAJO» (centro).
     * Salía canesú y «Aplicar a todas» mandaba ahí el canesú de la camisa
     * (0803BP), a y≈31 en vez de 0801K4 «en la bata» (y≈15), 2026-11-18.
     * Se quedan en canesú «A 0.5CM DEL CENTRO DE LA BATA» (los cm son de lado,
     * sobre la bata) y «HACIA ADENTRO/AFUERA» (horizontal). */
    else if (
      ancla === "bata" &&
      cm != null &&
      cm > 0 &&
      direccion == null &&
      !/CM DEL CENTRO/.test(t)
    ) {
      nivel = "centro";
      reglas.push("nivel<-cm-debajo-de-la-bata");
    }
    else if (/\bBATA\b|SOLAPA|HOMBRO|CANESU/.test(t)) nivel = "canesu";
    else if (
      /MEDIA ESPALDA|CENTRO DE LA ESPALDA|CENTRADO EN (LA )?ESPALDA|ESPALDA CENTRADO|EN (LA )?ESPALDA|\bX\b DE LA CINTA|CINTA/.test(
        t,
      )
    )
      nivel = "centro";
    else if (/^ESPALDA$|BAJO DE LA BATA/.test(reg)) {
      nivel = "centro";
      reglas.push("nivel<-solo-region");
    }
    if (nivel) reglas.push("nivel<-texto");
    else falta.push("nivel");
  } else if (parte === "pantalon-trasero" || parte === "pretina") nivel = "resorte";

  const grupo: NivelDeLaPosicion["grupo"] =
    parte === "espalda" ||
    parte === "manga" ||
    (parte === "pecho" && (lado === "izq" || lado === "der"))
      ? "principal"
      : parte
        ? "secundaria"
        : null;

  return {
    vista,
    parte,
    lado,
    nivel,
    ancla,
    cm,
    direccion,
    tipoMarca,
    tecnica,
    grupo,
    reglas,
    sinClasificar: falta,
  };
}

/** Celda de equivalencia (D1): misma vista, parte, lado, nivel y tipo de marca. */
export function celdaDeNivel(
  c: Pick<NivelDeLaPosicion, "vista" | "parte" | "lado" | "nivel" | "tipoMarca">,
): string {
  return [c.vista ?? "-", c.parte ?? "-", c.lado ?? "-", c.nivel ?? "-", c.tipoMarca].join("|");
}

/** ¿Dos claves son «del mismo nivel»? Misma parte y lado; en espalda además el
 *  mismo nivel (cuello, canesú, centro, baja…). Una clave sin parte o, en
 *  espalda, sin nivel NO es del mismo nivel que nada: es hueco declarado y
 *  queda «para revisar», nunca se empareja a ojo. */
export function mismoNivel(
  a: Pick<NivelDeLaPosicion, "parte" | "lado" | "nivel">,
  b: Pick<NivelDeLaPosicion, "parte" | "lado" | "nivel">,
): boolean {
  if (!a.parte || a.parte !== b.parte) return false;
  if ((a.lado ?? null) !== (b.lado ?? null)) {
    // En espalda el lado nulo y «centro» son lo mismo (centrado a lo ancho).
    const centro = (l: LadoPosicion) => l === null || l === "centro";
    if (!(a.parte === "espalda" && centro(a.lado) && centro(b.lado))) return false;
  }
  if (a.parte === "espalda" || a.parte === "cuello-atras")
    return a.nivel != null && a.nivel === b.nivel;
  return (a.nivel ?? null) === (b.nivel ?? null);
}
