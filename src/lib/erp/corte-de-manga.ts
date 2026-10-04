import { esOverol, MOTIVO_OVEROL_SIN_CORTE } from "@/lib/erp/hardcodes";
import { NOMBRE_DE_REGION, clasificar, type IdRegion, type Lado } from "@/lib/regiones-de-bordado";

/* CORTE DE MANGA · qué prendas lo admiten, y el bordado que se lleva por
 * delante.
 *
 * ── PERMITE_MC NO ES UNA COLUMNA ───────────────────────────────────────────
 *
 * Es un `CASE` que se calcula al vuelo cada vez que se piden los productos del
 * pedido. No hay tabla que consultar ni bandera que alguien mantenga:
 *
 *   NT-ventas/BD/Stored Procedures/spu_Productos_Pedidos_Grd.sql:24-30
 *     CASE WHEN MAX(iv.ITMCLSCD)='PT_BLUSA' AND <desc> LIKE '%LINEA%ORO%' THEN 2
 *          WHEN MAX(iv.ITMCLSCD) IN ('PT_CAMISA','PT_BLUSA') AND <desc> LIKE '%FORT LAUDER%' THEN 0
 *          WHEN MAX(iv.ITMCLSCD)='PT_RESTAUR' AND <desc> LIKE '%FILIPINA%' THEN 0
 *          WHEN MAX(iv.ITMCLSCD) in ('PT_CHAMARR','PT_PLAYERA','PT_GORRA','PT_PANTALN',
 *                                    'PT_PIN','PT_CONCEPT','PT_CALZADO','PT_ACCESOR','PT_BOLSAS') THEN 0
 *          WHEN SUBSTRING(iv.ITEMNMBR,1,13) IN ('BAHSDD0I6502D','BLEJSLBS6602D',
 *                                               'BLEJSCBS67S4D','BLEJSRBS68V1D') THEN 0
 *          WHEN (select count(*) from pvuTiposPrendaDetalle
 *                where SKU = SUBSTRING(iv.ITEMNMBR,1,10) and Id_TipoPrenda in (98,99)) > 0 THEN 0
 *          ELSE 1 END AS PermiteMC
 *
 * Tres cosas que se leen de ahí y conviene no volver a discutir:
 *
 *   1. Es una lista de EXCLUSIONES. El `ELSE` es 1: lo que no está prohibido,
 *      se permite. Quien busque «la lista de prendas que aceptan corte» no la
 *      va a encontrar, porque no existe.
 *   2. La granularidad es el SKU de 13 —modelo más color—, no la talla. El
 *      corte no depende de la talla en ningún punto del `CASE`.
 *   3. El 2 no es «sí» ni «no»: es LÍNEA DE ORO, y abre un diálogo de
 *      consentimiento (`EditorPedido.cs:1500-1512`). Si la persona dice que sí,
 *      el ERP escribe `PermiteMC = 1` en memoria y ya no vuelve a preguntar en
 *      esa sesión.
 *
 * ── Y HAY UN SEGUNDO FILTRO, MÁS RESTRICTIVO ───────────────────────────────
 *
 *   NT-ventas/Unitam.Core/Pedidos/Models/PedidoItem.cs:618-624
 *     public bool AceptaMangaCorta => Clasificacion.Trim().ToUpper() es una de
 *       PT_CAMISA, PT_BLUSA, PT_OVEROL, PT_BATA, PT_HOSPITA, PT_RESTAUR
 *
 * O sea que `PermiteMC = 1` por descarte no alcanza: la clase tiene que estar
 * además en esas seis. `PT_BERMUDA`, por ejemplo, no aparece en ninguna de las
 * exclusiones del `CASE` —le tocaría 1— y aun así no acepta corte de manga.
 *
 * ── NO SE LE COBRA AL CLIENTE ──────────────────────────────────────────────
 *
 * No hay precio, no hay servicio, no hay renglón. El corte de manga es un
 * ARREGLO interno de producción —`MC`, «BASTILLA DE MANGA»— con un costo de
 * taller que no viaja al pedido. Aquí no se inventa un cargo: si alguna
 * pantalla necesita cobrarlo, eso es una decisión de negocio nueva, no una
 * regla del ERP.
 */

/** Lo que contesta `PermiteMC`. */
export type PermiteMC =
  /** Prohibido. */
  | 0
  /** Permitido. Es el `ELSE`. */
  | 1
  /** Línea de oro: permitido solo si la persona firma el aviso. */
  | 2;

/** Las clases que el `CASE` excluye en bloque. `spu_Productos_Pedidos_Grd.sql:27`. */
export const CLASES_SIN_CORTE: readonly string[] = [
  "PT_CHAMARR",
  "PT_PLAYERA",
  "PT_GORRA",
  "PT_PANTALN",
  "PT_PIN",
  "PT_CONCEPT",
  "PT_CALZADO",
  "PT_ACCESOR",
  "PT_BOLSAS",
];

/** Los cuatro SKU de 13 excluidos a mano. `spu_Productos_Pedidos_Grd.sql:29`. */
export const SKUS_SIN_CORTE: readonly string[] = [
  "BAHSDD0I6502D",
  "BLEJSLBS6602D",
  "BLEJSCBS67S4D",
  "BLEJSRBS68V1D",
];

/** Las seis clases del segundo filtro. `PedidoItem.cs:618-624`. */
export const CLASES_QUE_ACEPTAN_CORTE: readonly string[] = [
  "PT_CAMISA",
  "PT_BLUSA",
  "PT_OVEROL",
  "PT_BATA",
  "PT_HOSPITA",
  "PT_RESTAUR",
];

/** Los `Id_TipoPrenda` excluidos por la subconsulta a `pvuTiposPrendaDetalle`.
 *  Los mismos dos que restringen el tipo de logotipo en `familia.ts`. */
export const TIPOS_PRENDA_SIN_CORTE: readonly number[] = [98, 99];

/** El texto literal del diálogo de línea de oro. `EditorPedido.cs:1502`.
 *  Se conserva palabra por palabra: es un consentimiento, no una etiqueta. */
export const TEXTO_LINEA_DE_ORO =
  "En este producto, los cortes de manga no quedan bien y no se hará un seguimiento " +
  "si se hace una solicitud de rechazo. ¿Está consciente de lo que se menciona en este mensaje?";

/** El arreglo interno con el que producción lo registra. No es un cobro. */
export const ARREGLO_INTERNO = { clave: "MC", nombre: "BASTILLA DE MANGA" } as const;

const norm = (s: string) => s.trim().toUpperCase();

export type PrendaParaCortar = {
  /** SKU de 13 (modelo + color): la granularidad real de la regla. */
  sku: string;
  /** `ITMCLSCD`. */
  clase: string;
  /** La descripción del artículo. */
  descripcion: string;
  /** `Id_TipoPrenda` de `pvuTiposPrendaDetalle`. NO lo tenemos exportado:
   *  `null` o ausente = no se preguntó, y el veredicto lo declara. */
  idTipoPrenda?: number | null;
  /** `false` cuando la `descripcion` todavía trae el sufijo de color del ERP.
   *  El `CASE` lo recorta con `SUBSTRING(…, 1, LEN(RTRIM(ITEMDESC)) - 3)`; las
   *  descripciones de `catalogo-oficial` YA vienen sin él, y por eso el valor
   *  por omisión es `true`. Recortar dos veces rompería `%LINEA%ORO%`. */
  descripcionSinColor?: boolean;
};

export type Veredicto = {
  permite: PermiteMC;
  /** `true` cuando además pasa el filtro por clase de `PedidoItem.cs:618-624`. */
  aceptaPorClase: boolean;
  /** La respuesta que importa: ¿se le puede ofrecer al cliente? */
  sePuedeCortar: boolean;
  /** `true` cuando hace falta que la persona acepte el aviso de línea de oro. */
  pideConfirmacion: boolean;
  /** Por qué, en palabras de mostrador. */
  motivo: string;
  /** `true` cuando el veredicto se apoya en un dato que no tenemos. */
  incierto: boolean;
};

/** `true` si la clase está entre las seis del segundo filtro. */
export const aceptaMangaCortaPorClase = (clase: string): boolean =>
  CLASES_QUE_ACEPTAN_CORTE.includes(norm(clase));

/** El `CASE` de `PermiteMC`, en el mismo orden, con la misma prioridad.
 *  El orden importa: una blusa línea de oro devuelve 2 aunque más abajo haya
 *  reglas que devuelvan 0, porque el `CASE` para en la primera que cumple. */
export function permiteMC(prenda: PrendaParaCortar): PermiteMC {
  const clase = norm(prenda.clase);
  const desc =
    prenda.descripcionSinColor === false
      ? norm(prenda.descripcion).replace(/\s+$/, "").slice(0, -3)
      : norm(prenda.descripcion);
  const sku = norm(prenda.sku).slice(0, 13);

  if (clase === "PT_BLUSA" && /LINEA.*ORO/.test(desc)) return 2;
  if ((clase === "PT_CAMISA" || clase === "PT_BLUSA") && desc.includes("FORT LAUDER")) return 0;
  if (clase === "PT_RESTAUR" && desc.includes("FILIPINA")) return 0;
  if (CLASES_SIN_CORTE.includes(clase)) return 0;
  if (SKUS_SIN_CORTE.includes(sku)) return 0;
  if (
    prenda.idTipoPrenda !== null &&
    prenda.idTipoPrenda !== undefined &&
    TIPOS_PRENDA_SIN_CORTE.includes(prenda.idTipoPrenda)
  ) {
    return 0;
  }
  return 1;
}

/** Las dos reglas juntas, que es como hay que preguntarlo desde una pantalla. */
export function puedeCortarLaManga(prenda: PrendaParaCortar): Veredicto {
  /* v41 · OVEROL NUNCA, aunque el ERP lo permita: regla dura de Diego
   * (`hardcodes.ts`, donde está documentada la contradicción). */
  if (esOverol(prenda)) {
    return {
      permite: 0,
      aceptaPorClase: aceptaMangaCortaPorClase(prenda.clase),
      sePuedeCortar: false,
      pideConfirmacion: false,
      motivo: MOTIVO_OVEROL_SIN_CORTE,
      incierto: false,
    };
  }
  /* v41 · SIN REGLA, NO SE CORTA. Una prenda sin clase no entra al `CASE` del
   * ERP: no hay con qué decidir, y el fallo seguro es no ofrecer el corte. */
  if (!prenda.clase?.trim()) {
    return {
      permite: 0,
      aceptaPorClase: false,
      sePuedeCortar: false,
      pideConfirmacion: false,
      motivo: "Esta prenda no admite corte de manga: no tiene regla en el ERP.",
      incierto: true,
    };
  }
  const permite = permiteMC(prenda);
  const aceptaPorClase = aceptaMangaCortaPorClase(prenda.clase);
  /* El `Id_TipoPrenda` solo podría cambiar un 1 en 0. Si ya salió 0 o 2 por
   * otra rama, no falta nada por saber. */
  const incierto =
    permite === 1 && (prenda.idTipoPrenda === null || prenda.idTipoPrenda === undefined);

  if (permite === 0) {
    return {
      permite,
      aceptaPorClase,
      sePuedeCortar: false,
      pideConfirmacion: false,
      motivo: "Este modelo no admite corte de manga.",
      incierto: false,
    };
  }
  if (!aceptaPorClase) {
    return {
      permite,
      aceptaPorClase,
      sePuedeCortar: false,
      pideConfirmacion: false,
      motivo: "Esta prenda no es de las que se les corta la manga.",
      incierto: false,
    };
  }
  if (permite === 2) {
    return {
      permite,
      aceptaPorClase,
      sePuedeCortar: true,
      pideConfirmacion: true,
      motivo: TEXTO_LINEA_DE_ORO,
      incierto,
    };
  }
  return {
    permite,
    aceptaPorClase,
    sePuedeCortar: true,
    pideConfirmacion: false,
    motivo: incierto
      ? "Se puede cortar la manga. Falta confirmar el tipo de prenda contra el NT."
      : "Se puede cortar la manga.",
    incierto,
  };
}

/* ── EL HUECO QUE SE CIERRA AQUÍ ────────────────────────────────────────────
 *
 * El ERP deja bordar una manga que después se va a cortar, y no dice nada. No
 * avisa, no quita la posición y no vuelve a medir:
 *
 *   NT-ventas/Unitam.Core/Pedidos/Models/EditorPedido.cs:2112-2130 — lo único
 *     que hace el corte con los bordados es agregarles un renglón de nombre
 *     que dice «MANGA CORTA». Ni quita posiciones ni vuelve a medir ninguna.
 *   NT-ventas/BD/Stored Procedures/spu_RegionesPrendaPosic_Sel.sql:49-52 — el
 *     filtro de manga es por `Id_Clase` y no recibe ningún parámetro de corte:
 *     a una camisa se le siguen ofreciendo las posiciones de manga aunque la
 *     manga esté marcada para cortarse.
 *
 * El resultado es un logotipo bordado en tela que se va a la basura, o un
 * bordado que queda partido por la bastilla nueva. Es una reposición completa y
 * nadie la ve venir.
 *
 * Aquí NO se decide por la persona: se le dice qué bordados están en la zona
 * que se va a cortar para que los mueva o confirme. La clasificación de la
 * posición sale de `regiones-de-bordado.ts`, que ya reparte las 131 posiciones
 * reales en siete regiones anatómicas. No se hace otra.
 */

/** Las regiones que el corte de manga toca. Son dos de las siete: el corte
 *  rehace la bastilla, así que se lleva la manga y el puño que va en ella. */
export const REGIONES_QUE_TOCA_EL_CORTE: readonly IdRegion[] = ["manga", "puno"];

export type BordadoColocado = {
  /** Clave de la posición del catálogo. */
  clavePosicion: string;
  /** La descripción de la posición, tal como la escribe el ERP. */
  descripcionPosicion: string;
  /** La especificación, si la hay: a veces es la única que dice el lugar. */
  especificacion?: string;
  /** Con qué logotipo, para poder nombrarlo en pantalla. */
  idLogotipo?: string;
};

/** Un bordado señalado: lo que se ENSEÑA y con qué se DEVUELVE.
 *
 *  La pantalla va a ofrecer «mover» o «quitar» cada uno, y para eso tiene que
 *  poder decir cuál sin ambigüedad. `descripcionPosicion` no sirve: dos
 *  logotipos distintos pueden ir en la misma posición —y entonces comparten
 *  descripción y hasta `clavePosicion`—, así que casar por texto movería el que
 *  no era. El identificador es `indice`: la posición del bordado dentro del
 *  arreglo que se pasó. `bordado` es además el MISMO objeto que llegó, así que
 *  también se puede identificar por referencia. */
export type BordadoSenalado = {
  /** El bordado tal cual llegó, sin copiar ni normalizar nada. */
  bordado: BordadoColocado;
  /** Su posición en el arreglo que se pasó. Con esto se actúa. */
  indice: number;
  /** Lo que se le enseña a la colaboradora. Para la vista, no para casar. */
  etiqueta: string;
};

export type ConflictoConElCorte = BordadoSenalado & {
  region: IdRegion;
  lado: Lado;
  /** Qué se le dice a la colaboradora de ESTE bordado. */
  aviso: string;
};

export type RevisionDelCorte = {
  hayConflicto: boolean;
  conflictos: readonly ConflictoConElCorte[];
  /** Los bordados que el corte no toca, señalados igual: son los destinos que
   *  la pantalla propone para mover, y también hay que poder devolverlos. */
  aSalvo: readonly BordadoSenalado[];
  /** El aviso de la pantalla, ya redactado. Vacío cuando no hay conflicto. */
  aviso: string;
};

/** La etiqueta de pantalla de un bordado: su posición, y el logotipo cuando se
 *  sabe cuál es —dos bordados en la misma posición se distinguen por ahí—. */
const etiquetaDe = (b: BordadoColocado): string => {
  const posicion = b.descripcionPosicion.trim() || b.clavePosicion.trim();
  return b.idLogotipo ? `${posicion} · ${b.idLogotipo}` : posicion;
};

function senalar(bordado: BordadoColocado, indice: number): BordadoSenalado {
  return { bordado, indice, etiqueta: etiquetaDe(bordado) };
}

/** Qué bordados quedan en la zona que se va a cortar.
 *
 *  `corteDeManga` en `false` contesta «no hay conflicto» sin mirar nada: es el
 *  caso normal y no tiene sentido asustar. La pantalla llama a esto en el
 *  momento en que se marca el corte, y también al agregar un bordado a una
 *  prenda que ya lo trae marcado. */
export function bordadosEnZonaDeCorte(
  bordados: readonly BordadoColocado[],
  corteDeManga: boolean,
): RevisionDelCorte {
  if (!corteDeManga || bordados.length === 0) {
    return { hayConflicto: false, conflictos: [], aSalvo: bordados.map(senalar), aviso: "" };
  }

  const conflictos: ConflictoConElCorte[] = [];
  const aSalvo: BordadoSenalado[] = [];

  for (const [indice, b] of bordados.entries()) {
    const c = clasificar(b.descripcionPosicion, b.especificacion ?? "");
    if (REGIONES_QUE_TOCA_EL_CORTE.includes(c.region)) {
      conflictos.push({
        ...senalar(b, indice),
        region: c.region,
        lado: c.lado,
        aviso:
          `«${b.descripcionPosicion}» va en ${NOMBRE_DE_REGION[c.region].toLowerCase()}, ` +
          `justo donde se va a cortar. Si la prenda se corta, ese bordado se pierde o queda partido.`,
      });
    } else {
      aSalvo.push(senalar(b, indice));
    }
  }

  if (conflictos.length === 0) {
    return { hayConflicto: false, conflictos: [], aSalvo, aviso: "" };
  }

  const cuantos =
    conflictos.length === 1 ? "Un bordado queda" : `${conflictos.length} bordados quedan`;
  return {
    hayConflicto: true,
    conflictos,
    aSalvo,
    aviso:
      `${cuantos} en la zona del corte de manga: ` +
      `${conflictos.map((c) => `«${c.etiqueta}»`).join(", ")}. ` +
      `Muévelos a otra posición o quita el corte antes de cerrar el pedido.`,
  };
}

/** Lo mismo al revés: ¿se puede marcar el corte sin romper nada? Devuelve la
 *  revisión para que la pantalla decida si preguntar o seguir de frente. */
export const revisarAntesDeCortar = (bordados: readonly BordadoColocado[]): RevisionDelCorte =>
  bordadosEnZonaDeCorte(bordados, true);
