import matriz from "@/../datos-reales/derivados/tamanos-logotipos-precios.json";
import { NOMBRE_ID_TAMANO, type IdTamano } from "@/lib/logo-compilador";
import { CLAVE_3D, limiteDe, type OpcionMediano } from "@/lib/limites-logo";
import { articulosDe } from "@/lib/variantes-logo";

/* La clave del tamaño del logotipo · el parámetro `cvetamano` del alta.
 *
 * QUÉ ES, porque el nombre confunde. No es la clave del logotipo —esa la pone
 * el servidor al darlo de alta—. Es la clave del RENGLÓN DE PRECIO: la
 * combinación de técnica y tamaño que se le va a cobrar al cliente. `LG001A`
 * es "logotipo bordado chico", `LG020A` es "gorra 3D", `VINRCH` es "vinil
 * reflejante chico 13×13", `LG006B` es "impreso extra grande 38×58".
 *
 * POR QUÉ IMPORTA. Esa clave ES el precio. LG001A cobra $38.79; LG020A, que es
 * la misma gorra pero en relieve, cobra $77.59. Teclear una por otra no es un
 * campo mal llenado: es cobrarle al cliente la mitad o el doble. Y hoy, en el
 * proceso real, la vendedora la teclea a mano.
 *
 * QUE SE PUEDA TECLEAR MAL ES UN INVENTO NUESTRO, NO DEL ERP. El ERP ya sabe
 * resolverla: `ObtinenTamañosTipologoTamaño()` pide la lista al servidor y,
 * **cuando la lista trae un solo renglón, la pone sola**
 * (`AccionesLogotipos.cs:1361-1367`). El tecleo solo aparece cuando quedan
 * varias. Este módulo automatiza ese mismo caso —el que ya está resuelto allá
 * y que aquí se estaba dejando a la memoria de quien atiende— y, cuando quedan
 * varias, NO elige: devuelve las candidatas con su descripción y su precio para
 * que la pantalla pregunte.
 *
 * ELEGIR LA PRIMERA O LA MÁS BARATA SERÍA REPETIR UN ERROR YA COMETIDO. Es
 * exactamente lo que hacía `servicioLogo()`: devolvía el primer artículo de la
 * técnica y acabó cobrando el bordado Mediano al precio del Chico, en cada
 * pedido. Una clave equivocada que se ve razonable es peor que un hueco
 * declarado.
 *
 * DE DÓNDE SALE EL CRITERIO. `Spu_SolLogObtieneTamanoLogo(@tamano, @bordado,
 * @bordado3D)`, leído del T-SQL del ERP. Filtra `pvcatborimp` por:
 *
 *   tipo = @bordado ......... UNA LETRA, y ese es el hallazgo del día: es la
 *                             PRIMERA LETRA de la descripción del tipo de
 *                             logotipo (`AccionesLogotipos.cs:1333`), con un
 *                             solo caso especial —"Pin" va como 'N', porque la
 *                             'P' ya se la había quedado Parche (`:1335-1338`)—.
 *   IdTamano = @tamano ...... 4 Chico, 3 Mediano, 2 Grande, 1 Extra Grande.
 *   activo = 'S'
 *   precio > 0 .............. tiene que existir renglón en `iv00108` con
 *                             moneda 'MXP' y `uomprice > 0`. Un artículo sin
 *                             precio capturado no se ofrece.
 *   3D ...................... solo en gorra: ver más abajo.
 *   order by cve_logotipo
 *
 * LA CONSECUENCIA DE QUE EL FILTRO SEA UNA LETRA, que explica un dato que ya
 * teníamos y no sabíamos por qué: "Bordado", "Bordado con Aplicación" y
 * "Bordado dry action" empiezan las tres con 'B', así que para el servidor son
 * LA MISMA CONSULTA. Por eso las tres traen renglones idénticos en
 * `tamanos-logotipos-precios.json`. No es duplicado del Excel: es que el ERP
 * no las distingue a la hora de cobrar el bordado.
 *
 * AQUÍ NO HAY BASE DE DATOS, y no hace falta. `pvcatborimp` filtrado por precio
 * es, renglón por renglón, `datos-reales/derivados/tamanos-logotipos-precios.json`:
 * técnica × tamaño × clave × descripción × precio. Es el mismo conjunto que
 * devuelve el procedimiento, ya cotizado.
 */

type FilaMatriz = {
  Tipo: string;
  Tamaño: string;
  Clave: string;
  Descripcion: string;
  Precio: number;
  ListaPrecio: string;
};

const FILAS = matriz as FilaMatriz[];

/* ── 1. La letra con la que el ERP consulta ──────────────────────────────── */

/** La primera letra de la descripción del tipo, que es literalmente lo que el
 *  ERP manda como `@bordado` (`AccionesLogotipos.cs:1333`):
 *  `lookupTipoLogo.Text.Substring(0, 1)`.
 *
 *  Pin es el único caso especial y está escrito a mano allá (`:1335-1338`):
 *  va como 'N' porque Parche ya ocupaba la 'P'. */
export function letraDeTipo(tipo: string): string | null {
  const t = tipo.trim();
  if (t.length === 0) return null;
  if (t.toUpperCase() === "PIN") return "N";
  return t.charAt(0).toUpperCase();
}

/* ── 2. Las candidatas ───────────────────────────────────────────────────── */

export type CandidataTamano = {
  /** Lo que va en `cvetamano`. */
  clave: string;
  /** La descripción del catálogo, para que se pueda leer y elegir. */
  descripcion: string;
  /** Precio MENUDEO del renglón. Es el que hace distintas a dos candidatas. */
  precio: number;
};

/** Lo que el ERP sabe del bordado 3D cuando pregunta.
 *
 * `ObtinenTamañosTipologoTamaño()` (`AccionesLogotipos.cs:1340-1354`) calcula
 * `@bordado3D` SOLO para gorra chica, y lo saca de las posiciones ya elegidas:
 * si alguna trae "3D" en su especificación manda 1, si ninguna la trae manda 0,
 * y si todavía no hay posiciones manda 3, que allá significa "no filtres".
 *
 * Aquí se modela igual: `true` es 3D, `false` es gorra normal, y omitirlo es
 * "todavía no se sabe" — que no es lo mismo que "no".
 *
 * Y NO SE PREGUNTA EN PANTALLA: se deduce de las posiciones elegidas con
 * `hayPosicion3D` de `personalizacion-partida.ts`, que es de donde lo saca el
 * ERP. Mientras el catálogo de posiciones no llegue, la deducción devuelve
 * "todavía no se sabe" y la pantalla lo dice. */
export type ContextoClave = {
  tresD?: boolean | undefined;
};

/** Los renglones que sobreviven al filtro del ERP, en el mismo orden (`order by 1`).
 *
 * Se quitan claves repetidas: `pvcatborimp` guarda UN renglón por clave con la
 * letra del tipo, y el derivado lo expande a las tres técnicas que empiezan con
 * 'B'. Contarlo tres veces haría ver como ambiguo algo que no lo es. */
export function candidatasDeTamano(
  tipo: string,
  idTamano: IdTamano,
  contexto: ContextoClave = {},
): CandidataTamano[] {
  const letra = letraDeTipo(tipo);
  if (letra === null) return [];
  const nombreTamano = NOMBRE_ID_TAMANO[idTamano];

  const porClave = new Map<string, CandidataTamano>();
  for (const f of FILAS) {
    if (letraDeTipo(f.Tipo) !== letra) continue;
    if (f["Tamaño"] !== nombreTamano) continue;
    // El filtro 3D del procedimiento, palabra por palabra: solo muerde en gorra
    // chica y solo cuando ya se sabe si lleva relieve.
    if (letra === "G" && idTamano === 4 && contexto.tresD !== undefined) {
      const es3D = f.Clave.toUpperCase() === CLAVE_3D;
      if (contexto.tresD !== es3D) continue;
    }
    if (!porClave.has(f.Clave)) {
      porClave.set(f.Clave, {
        clave: f.Clave,
        descripcion: f.Descripcion,
        precio: f.Precio,
      });
    }
  }

  return [...porClave.values()].sort((a, b) => a.clave.localeCompare(b.clave));
}

/* ── 3. La resolución ────────────────────────────────────────────────────── */

export type EstadoClaveTamano =
  /** Quedó una sola candidata: la clave se pone sola, como en el ERP. */
  | "resuelta"
  /** Quedaron varias con precios distintos: la pantalla tiene que preguntar. */
  | "preguntar"
  /** El catálogo no tiene renglón para esa técnica en ese tamaño. */
  | "sin-renglon";

export type ResolucionClaveTamano = {
  estado: EstadoClaveTamano;
  /** Lista para `cvetamano`. null mientras no esté resuelta: nunca una
   *  suposición. */
  clave: string | null;
  candidatas: CandidataTamano[];
  /** Una línea para quien está en el mostrador. */
  mensaje: string;
  /** SEGUNDA PREGUNTA, y es distinta de la de arriba. La clave de tamaño puede
   *  quedar resuelta y aun así la Lista de Precios OFICIAL cotizar varios
   *  artículos para esa misma técnica y tamaño. Resolver una no resuelve la
   *  otra, y callarlo sería volver a cobrar a ciegas. null cuando no la hay. */
  avisoPrecio: string | null;
};

const pesos = (n: number): string => `$${n.toFixed(2)}`;

function avisoDeArticulos(tipo: string, nombreTamano: string): string | null {
  const arts = articulosDe(tipo, nombreTamano);
  if (arts.length <= 1) return null;
  return (
    `La Lista de Precios OFICIAL cotiza ${arts.length} artículos para ${tipo} ${nombreTamano} ` +
    `(${arts.map((a) => a.sku).join(", ")}). La clave de tamaño no dice cuál de ellos se cobra: ` +
    `eso se pregunta aparte.`
  );
}

/** La clave del tamaño, resuelta sola cuando se puede.
 *
 * Es la misma decisión que toma el ERP en `:1361-1367`, con la diferencia de
 * que cuando allá quedan varias se abre un popup para teclear y aquí se
 * devuelven las candidatas con su precio, para poder preguntar con datos. */
export function claveDeTamano(
  tipo: string,
  idTamano: IdTamano,
  contexto: ContextoClave = {},
): ResolucionClaveTamano {
  const nombreTamano = NOMBRE_ID_TAMANO[idTamano];
  const candidatas = candidatasDeTamano(tipo, idTamano, contexto);
  const avisoPrecio = avisoDeArticulos(tipo, nombreTamano);

  if (candidatas.length === 0) {
    return {
      estado: "sin-renglon",
      clave: null,
      candidatas: [],
      mensaje: `No hay clave de tamaño para ${tipo} en ${nombreTamano}: esa combinación no está en el catálogo y no se puede cobrar así.`,
      avisoPrecio: null,
    };
  }

  if (candidatas.length === 1) {
    const unica = candidatas[0]!;
    const porRelieve =
      letraDeTipo(tipo) === "G" && idTamano === 4 && contexto.tresD !== undefined
        ? contexto.tresD
          ? " en relieve 3D"
          : " sin relieve"
        : "";
    return {
      estado: "resuelta",
      clave: unica.clave,
      candidatas,
      mensaje: `${tipo} ${nombreTamano}${porRelieve} tiene una sola clave: ${unica.clave} — ${unica.descripcion}, ${pesos(unica.precio)}.`,
      avisoPrecio,
    };
  }

  const precios = candidatas.map((c) => c.precio).sort((a, b) => a - b);
  const barato = precios[0]!;
  const caro = precios[precios.length - 1]!;
  const faltaSaber3D =
    letraDeTipo(tipo) === "G" && idTamano === 4 && contexto.tresD === undefined
      ? " Falta decir si el bordado va en relieve 3D."
      : "";

  return {
    estado: "preguntar",
    clave: null,
    candidatas,
    mensaje:
      `${tipo} ${nombreTamano} tiene ${candidatas.length} claves distintas y no cuestan lo mismo ` +
      `(de ${pesos(barato)} a ${pesos(caro)}). Hay que elegir cuál antes de cobrar.${faltaSaber3D}`,
    avisoPrecio,
  };
}

/** Atajo para quien solo quiere el caso que se automatiza: la clave si se
 *  resolvió sola, null si hay que preguntar. Nunca devuelve una candidata de
 *  entre varias. */
export function claveAutomatica(
  tipo: string,
  idTamano: IdTamano,
  contexto: ContextoClave = {},
): string | null {
  return claveDeTamano(tipo, idTamano, contexto).clave;
}

/* ── 4. La sub-opción del Mediano ────────────────────────────────────────── */

/** Cómo se llaman en la pantalla del ERP (`AccionesLogotipos.Designer.cs:691-693`).
 *  Se citan con su nombre para que la vendedora reconozca la pregunta. */
export const NOMBRE_OPCION_MEDIANO: Record<OpcionMediano, string> = {
  "razon-social": "Razón Social (Bata)",
  "logo-pecho-espalda": "Logo, pecho, espalda",
};

/** El número que el ERP guarda en `OpcionTamano`: es el índice del radio
 *  (`:1970`, y el reporte lo traduce de vuelta en
 *  `spu_ImpresionLogotipos_Rpt.sql:90`). */
export const INDICE_ERP_OPCION_MEDIANO: Record<OpcionMediano, 0 | 1> = {
  "razon-social": 0,
  "logo-pecho-espalda": 1,
};

export type EstadoOpcionMediano =
  /** Solo una de las dos admite esta medida: se pone sola. */
  | "resuelta"
  /** Las dos la admiten, o todavía no hay medida: se pregunta. */
  | "indeterminada"
  /** El ERP no guarda sub-opción en este caso. */
  | "no-aplica"
  /** La medida no cabe en ninguna de las dos: el Mediano está mal elegido. */
  | "no-cabe";

export type ResolucionOpcionMediano = {
  estado: EstadoOpcionMediano;
  opcion: OpcionMediano | null;
  /** Lo que va en `OpcionTamano`. null cuando no aplica o no se resolvió. */
  indiceErp: 0 | 1 | null;
  /** Las que siguen siendo posibles con esta medida. */
  opciones: OpcionMediano[];
  mensaje: string;
};

const LAS_DOS: OpcionMediano[] = ["razon-social", "logo-pecho-espalda"];

/** La sub-opción del tamaño Mediano, derivada de la medida.
 *
 * QUÉ ES. En Mediano el ERP no tiene un solo tope: tiene dos, y son de formas
 * muy distintas (`AccionesLogotipos.cs:3037-3073` y `:3147-3184`):
 *
 *   Razón Social (Bata) ....... ancho ≤ 23 cm, alto ≤  4 cm  — una tira larga
 *   Logo, pecho, espalda ...... ancho ≤ 20 cm, alto ≤ 20 cm  — un cuadro
 *
 * Y AHÍ ESTÁ LA AUTOMATIZACIÓN: como las dos formas no se encima del todo, la
 * medida muchas veces solo cabe en una. Un logotipo de 22 cm de ancho no cabe
 * en el cuadro de 20, así que solo puede ser razón social de bata. Uno de 10 cm
 * de alto no cabe en la tira de 4, así que solo puede ser logo de pecho. Cuando
 * cabe en las dos, se dice que no se sabe y se pregunta — no se adivina.
 *
 * DÓNDE APLICA, y es más chico de lo que parece. El ERP pone `OpcionTamano` en
 * **null** para las técnicas que usan el Manual de Medidas —bordado, impreso,
 * gorra y vinil (`:1970-1973`)—, y esconde el radio también para Pin
 * (`:1259-1280`). Queda solo Parche. En las demás técnicas la medida viene del
 * trazo, no de este tope, y devolver una sub-opción ahí sería inventarle al ERP
 * un dato que no guarda. */
export function opcionTamano(
  tipo: string,
  idTamano: IdTamano,
  anchoCm: number,
  altoCm: number,
): ResolucionOpcionMediano {
  const letra = letraDeTipo(tipo);

  if (idTamano !== 3) {
    return {
      estado: "no-aplica",
      opcion: null,
      indiceErp: null,
      opciones: [],
      mensaje: `La sub-opción solo existe en el tamaño Mediano; éste es ${NOMBRE_ID_TAMANO[idTamano]}.`,
    };
  }

  if (letra !== "P") {
    return {
      estado: "no-aplica",
      opcion: null,
      indiceErp: null,
      opciones: [],
      mensaje: `En ${tipo} el ERP guarda esta sub-opción vacía: la medida sale del trazo, no de este tope.`,
    };
  }

  if (!(anchoCm > 0) || !(altoCm > 0)) {
    return {
      estado: "indeterminada",
      opcion: null,
      indiceErp: null,
      opciones: [...LAS_DOS],
      mensaje:
        "Sin ancho y alto capturados no se puede saber si es razón social de bata o logo de pecho o espalda.",
    };
  }

  const caben = LAS_DOS.filter((o) => {
    const lim = limiteDe("Mediano", o);
    return lim !== null && anchoCm <= lim.anchoMax && altoCm <= lim.altoMax;
  });

  const medida = `${anchoCm} × ${altoCm} cm`;

  if (caben.length === 0) {
    return {
      estado: "no-cabe",
      opcion: null,
      indiceErp: null,
      opciones: [],
      mensaje: `${medida} no cabe en ninguna de las dos opciones del Mediano (23 × 4 cm en Razón Social, 20 × 20 cm en Logo, pecho, espalda). El tamaño está mal elegido.`,
    };
  }

  if (caben.length === 1) {
    const unica = caben[0]!;
    const descartada = unica === "razon-social" ? "logo-pecho-espalda" : "razon-social";
    const lim = limiteDe("Mediano", descartada)!;
    const porque =
      anchoCm > lim.anchoMax
        ? `${anchoCm} cm de ancho no caben en ${NOMBRE_OPCION_MEDIANO[descartada]} (tope ${lim.anchoMax} cm)`
        : `${altoCm} cm de alto no caben en ${NOMBRE_OPCION_MEDIANO[descartada]} (tope ${lim.altoMax} cm)`;
    return {
      estado: "resuelta",
      opcion: unica,
      indiceErp: INDICE_ERP_OPCION_MEDIANO[unica],
      opciones: [unica],
      mensaje: `${porque}: solo puede ser ${NOMBRE_OPCION_MEDIANO[unica]}.`,
    };
  }

  return {
    estado: "indeterminada",
    opcion: null,
    indiceErp: null,
    opciones: caben,
    mensaje: `Con ${medida} caben las dos. Hay que preguntar si es la razón social de una bata o un logo de pecho o espalda.`,
  };
}

/* ── 5. Cuánto se automatiza, con el catálogo en la mano ─────────────────── */

export type CombinacionClave = {
  tipo: string;
  idTamano: IdTamano;
  tamano: string;
  candidatas: number;
  claves: string[];
};

const ID_POR_NOMBRE: Record<string, IdTamano> = {
  Chico: 4,
  Mediano: 3,
  Grande: 2,
  "Extra Grande": 1,
};

/** Todas las combinaciones de técnica y tamaño que existen en el catálogo, con
 *  cuántas claves deja el filtro del ERP en cada una. Para poder auditar la
 *  automatización con números en vez de con impresiones. */
export function combinacionesDelCatalogo(): CombinacionClave[] {
  const vistas = new Set<string>();
  const out: CombinacionClave[] = [];
  for (const f of FILAS) {
    const idTamano = ID_POR_NOMBRE[f["Tamaño"]];
    if (idTamano === undefined) continue;
    const llave = `${f.Tipo} ${f["Tamaño"]}`;
    if (vistas.has(llave)) continue;
    vistas.add(llave);
    const candidatas = candidatasDeTamano(f.Tipo, idTamano);
    out.push({
      tipo: f.Tipo,
      idTamano,
      tamano: f["Tamaño"],
      candidatas: candidatas.length,
      claves: candidatas.map((c) => c.clave),
    });
  }
  return out.sort((a, b) => a.tipo.localeCompare(b.tipo) || b.idTamano - a.idTamano);
}

/** Cuántas se ponen solas y cuántas obligan a preguntar. */
export function resumenDeAutomatizacion(): {
  total: number;
  solas: number;
  preguntan: number;
} {
  const todas = combinacionesDelCatalogo();
  const solas = todas.filter((c) => c.candidatas === 1).length;
  return { total: todas.length, solas, preguntan: todas.length - solas };
}

/* ── 6. Lo que el T-SQL no aclara ────────────────────────────────────────── */

/** Cada hueco se declara. Ninguno se rellena a ojo: una clave inventada se ve
 *  igual de razonable que la correcta y se descubre en la factura. */
export const PENDIENTES_DE_CONFIRMAR: ReadonlyArray<{ id: string; que: string }> = [
  {
    id: "desempate",
    que: "El T-SQL NO trae regla de desempate: cuando quedan varias claves, el ERP abre un popup y una persona elige. No hay criterio que copiar, así que aquí se pregunta en pantalla. Falta definir CON QUÉ se pregunta (cuántos logotipos lleva la prenda, si es franquicia, si pasa de 50 mil puntadas).",
  },
  {
    id: "activo",
    que: "El procedimiento exige `activo = 'S'` en pvcatborimp. El derivado `tamanos-logotipos-precios.json` no trae esa columna, así que aquí se asume que las 39 filas están activas. Falta confirmar que ninguna esté dada de baja.",
  },
  {
    id: "precio-mxp",
    que: "El filtro real de precio es `iv00108` con moneda 'MXP' y `uomprice > 0`, por artículo y unidad. El derivado solo trae la lista MENUDEO. Falta confirmar que ningún renglón quede fuera por no tener precio en otra lista.",
  },
  {
    id: "dos-copias-del-sp",
    que: "Hay dos copias del procedimiento en el ERP y NO dicen lo mismo. La versión ALTER filtra `activo = 'S'`, filtra `IdTamano` también en la rama de gorra y ordena por clave; la versión CREATE no hace ninguna de las tres. Se tomó la ALTER por ser la posterior. Falta confirmar cuál está viva en el servidor: con la CREATE, una gorra mediana devolvería también las chicas.",
  },
  {
    id: "parches-e-impresos-medianos",
    que: "El procedimiento trae comentado un parche viejo que convertía Impreso/Mediano y Parche/Mediano en 'B' porque no existía su clave. Hoy sí existen (LG009A y LG004A), así que el apaño está muerto — pero nadie lo borró. Falta confirmar que no se reactive.",
  },
  {
    id: "pin",
    que: "Pin consulta con la letra 'N', pero el catálogo derivado no trae ni un renglón de Pin. Aquí devuelve 'sin-renglon'. Falta saber si Pin se cobra por otro lado o si simplemente no está en la lista de precios.",
  },
  {
    id: "tres-bordados-una-letra",
    que: "Bordado, Bordado con Aplicación y Bordado dry action comparten la letra 'B' y por tanto las mismas claves y los mismos precios. Falta confirmar con el área que dry action y aplicación de verdad se cobran igual que el bordado normal, y no que les falte su propia clave.",
  },
  {
    id: "opcion-mediano-fuera-de-parche",
    que: "La sub-opción del Mediano solo se guarda en Parche: el ERP la pone en null para las técnicas del Manual de Medidas y la esconde para Pin. Falta confirmar que ese sea el diseño y no un pendiente de allá.",
  },
];
