/* CUÁNDO SE CAE EL EXPRESS · Super Fast, leído de `ValidaSuperFast()`.
 *
 * ── LO QUE ESTE MÓDULO EXISTE PARA EVITAR ──────────────────────────────────
 *
 * El ERP no cancela el pedido cuando deja de aplicar el express: lo DEGRADA.
 * `ValidarSuperF()` apaga la bandera, avisa con un modal y en el mismo aliento
 * llama a `CambioPrecioSuperFast(false)`, que reprecia TODAS las partidas:
 *
 *   NT-ventas/Unitam.UI/Pedidos/UscPedidosEdit.cs:2755-2771
 *     if (!this.bo.ValidaSuperFast()) {
 *         bSuperFast = false;
 *         ShowMessage("El pedido ya no aplica para SuperFast" + this.bo.MensajeSF);
 *         this.bo.CambioPrecioSuperFast(bSuperFast);
 *     }
 *
 * El modal dice QUÉ se cayó pero nunca CUÁNTO cuesta, y aparece en medio de la
 * captura, cuando ya nadie está mirando el total. La colaboradora se entera de
 * que el pedido cambió de precio cuando el cliente lo ve. Aquí la decisión de
 * Diego es prevenir: el veredicto viaja ANTES del cambio, con la causa y con la
 * pieza que la provoca, para que se pueda ofrecer «quítalo y sigue siendo
 * express» en vez de repreciar a espaldas de nadie.
 *
 * ── NO HAY VETO POR FAMILIA DE PRENDA ──────────────────────────────────────
 *
 * Conviene decirlo porque es lo primero que se supone: `ValidaSuperFast()` no
 * lee `Clasificacion` ni línea de producto en ninguna de sus 118 líneas
 * (`EditorPedido.cs:3012-3129`). Una gorra no tumba el express por ser gorra.
 * Lo que lo tumba es lo que lleva encima.
 */

/** Los `IdTipoLogotipo` que cuentan como BORDADO para el tope diario.
 *  `EditorPedido.cs:3048` — `y.IdTipoLogotipo == 1 || == 2 || == 5 || == 7`. */
export const TIPOS_DE_BORDADO: readonly number[] = [1, 2, 5, 7];

/** Los que cuentan como IMPRESIÓN o VINIL.
 *  `EditorPedido.cs:3049` — `y.IdTipoLogotipo == 3 || == 8`. */
export const TIPOS_DE_IMPRESION: readonly number[] = [3, 8];

/** La marca de propiedad de cliente dentro del SKU sin talla.
 *  `EditorPedido.cs:3037` — `x.SKUSinTalla.Contains("PROPCLI")`. */
export const MARCA_PROPIEDAD_DE_CLIENTE = "PROPCLI";

/** Las tres sucursales donde la propiedad de cliente NO tumba el express.
 *  `EditorPedido.cs:3039-3042` — ahí `cPropC` se pone en 0 a mano. */
export const SUCURSALES_SIN_VETO_PROPIEDAD_DE_CLIENTE: readonly string[] = [
  "EJERCITO",
  "RENO",
  "NORTE",
];

/** El SKU de 10 de la digitalización. `EditorPedido.cs:3019` — un pedido de
 *  PURA digitalización (una sola partida y que sea esa) pasa siempre. */
export const SKU_DIGITALIZACION = "DIGITALIZA";

/** `IdTamano == 0` es «tamaño de bordado no permitido para el express».
 *  `EditorPedido.cs:3026` y `:3079-3086`. */
export const TAMANO_NO_APTO = 0;

/** Después de esta hora el remanente del día es 0.
 *  `NT-ventas/BD/Stored Procedures/Spu_TopeSF.sql:12`. */
export const HORA_DE_CORTE = 16;

/* ── Lo que no tenemos ──────────────────────────────────────────────────────
 *
 * Dos listas de este módulo viven en la base del ERP, no en su código, y por
 * eso van VACÍAS y marcadas. No se rellenan por parecido.
 */

export type TopeDelDia = {
  tipo: "bordados" | "impresiones";
  /** `pvTopeSF.Tope` del día. */
  tope: number;
  /** `pvTopeSF.Acumulado`: lo que el día ya lleva comprometido. */
  acumulado: number;
  /** `YYYY-MM-DD`. */
  fecha: string;
};

/** PENDIENTE · los topes diarios de bordados e impresiones.
 *
 *  Viven en la tabla `pvTopeSF`, una fila por día y por tipo, y los lee
 *  `Spu_TopeSF`. No hay nada de esto en el código: se necesita una exportación
 *  de `pvTopeSF` (Fecha, Tipo, Tope, Acumulado) —o mejor, el endpoint que la
 *  conteste en vivo, porque `Acumulado` cambia durante el día—. Mientras la
 *  lista esté vacía, los dos topes se contestan «no se pudo revisar» y NUNCA
 *  «sí aplica». */
export const TOPES_DEL_DIA: readonly TopeDelDia[] = [];

/** PENDIENTE · las sucursales que tienen el botón de express.
 *
 *  `UscPedidosEdit.cs:303-307` — la bandera es `SuperFast` de la lista de
 *  sucursales (`sucursalesLIB`), y si no está, el botón ni se muestra. Hace
 *  falta una exportación de esa lista (ID + SuperFast). Lista vacía = no se
 *  sabe, no = ninguna. */
export const SUCURSALES_CON_SUPER_FAST: readonly string[] = [];

/** `true`/`false` cuando se sabe, `null` mientras la lista esté PENDIENTE. */
export function sucursalOfreceSuperFast(idSucursal: string): boolean | null {
  if (SUCURSALES_CON_SUPER_FAST.length === 0) return null;
  const id = idSucursal.trim().toUpperCase();
  return SUCURSALES_CON_SUPER_FAST.some((s) => s.trim().toUpperCase() === id);
}

/* ── El tope del día, y un hallazgo que conviene no repetir ─────────────────
 *
 * `Spu_TopeSF.sql:12` calcula el remanente así:
 *
 *   Resta = Case When LEN(@Tipo) = 1
 *             Then Case When @Hora >= 16 Then 0 Else Tope - Acumulado End
 *             Else Tope End
 *
 * Es decir: la hora de corte y lo ya acumulado SOLO cuentan cuando el tipo
 * viene de UNA letra. `ValidaSuperFast()` pregunta con DOS —`TopeSF("BT")` y
 * `TopeSF("IT")`, `EditorPedido.cs:3088` y `:3095`—, así que en el camino del
 * pedido `Resta = Tope`: el express se valida contra el tope COMPLETO del día,
 * ignorando lo que el día ya lleva vendido y la hora que sea.
 *
 * La pantalla de facturación sí pregunta con una letra (`UscFacturarPedido.cs:476`,
 * `ObtenerLogosSF("B")`), y ahí sí ve 0 después de las 16:00.
 *
 * O sea que un pedido levantado a las 18:00 se marca express y producción lo
 * recibe con el remanente del día en cero. No lo replicamos en silencio: la
 * función contesta las dos semánticas y dice cuál se está usando.
 */

export type Semantica =
  /** Como lo pregunta `ValidaSuperFast()`: dos letras → `Resta = Tope`. */
  | "como-lo-valida-el-pedido"
  /** Como lo pregunta facturación: una letra → hora de corte y acumulado. */
  | "remanente-real-del-dia";

export type Remanente = {
  /** `null` cuando no tenemos el tope del día. */
  remanente: number | null;
  sinDatos: boolean;
  /** `true` cuando la hora ya pasó el corte y la semántica lo toma en cuenta. */
  pasoLaHoraDeCorte: boolean;
  nota: string;
};

export function remanenteDelTope(entrada: {
  tipo: "bordados" | "impresiones";
  hora: number;
  semantica?: Semantica;
  /** Para probar sin depender del reloj ni de `TOPES_DEL_DIA`. */
  tope?: number | null;
  acumulado?: number | null;
}): Remanente {
  const semantica = entrada.semantica ?? "como-lo-valida-el-pedido";
  const fila = TOPES_DEL_DIA.find((t) => t.tipo === entrada.tipo) ?? null;
  const tope = entrada.tope ?? fila?.tope ?? null;
  const acumulado = entrada.acumulado ?? fila?.acumulado ?? null;
  const pasoLaHoraDeCorte = entrada.hora >= HORA_DE_CORTE;

  if (semantica === "como-lo-valida-el-pedido") {
    return {
      remanente: tope,
      sinDatos: tope === null,
      pasoLaHoraDeCorte: false,
      nota:
        tope === null
          ? "No tenemos el tope del día: falta la exportación de pvTopeSF."
          : "El pedido se valida contra el tope completo del día: ni la hora ni lo ya vendido cuentan aquí.",
    };
  }
  if (pasoLaHoraDeCorte) {
    return {
      remanente: 0,
      sinDatos: false,
      pasoLaHoraDeCorte: true,
      nota: `Pasadas las ${HORA_DE_CORTE}:00 ya no queda cupo del día.`,
    };
  }
  if (tope === null || acumulado === null) {
    return {
      remanente: null,
      sinDatos: true,
      pasoLaHoraDeCorte: false,
      nota: "No tenemos el tope ni lo acumulado del día: falta la exportación de pvTopeSF.",
    };
  }
  return {
    remanente: tope - acumulado,
    sinDatos: false,
    pasoLaHoraDeCorte: false,
    nota: "",
  };
}

/* ── El pedido, con lo poco que hace falta ──────────────────────────────── */

export type BordadoDeLaPieza = {
  /** `IdTipoLogotipo`. `null` = no se sabe, y entonces no se cuenta en ningún
   *  tope y se declara en `sinRevisar`. */
  idTipoLogotipo: number | null;
  /** `IdTamano`. 0 es el tamaño que el express no acepta. */
  idTamano: number | null;
  cantidad: number;
};

export type PiezaDelPedido = {
  /** SKU sin talla, como lo compara el ERP. */
  sku: string;
  /** `EsPrenda` (`PedidoItem.cs:626-629`): la clasificación no es `PT_CONCEPT`,
   *  o el SKU es `FOTOBOPROPCLI`. Todos los conteos del express lo exigen. */
  esPrenda: boolean;
  cantidad: number;
  /** Alguna talla de la partida con corte de manga.
   *  `EditorPedido.cs:3028-3035` lo cuenta sobre `Tallas → Bordados`. */
  corteDeManga: boolean;
  /** Cuántas cintas con cantidad > 0 lleva la pieza. `:3067-3077`. */
  cintas: number;
  bordados: readonly BordadoDeLaPieza[];
  /** Para nombrarla en pantalla. */
  descripcion?: string;
};

export type PedidoParaSuperFast = {
  idSucursal: string;
  piezas: readonly PiezaDelPedido[];
  /** `@pPrendasDaniadas = 'S'`. `Spu_Pedidos_Ins_Upd.sql:309-312`. */
  prendasDaniadas?: boolean;
  /** Hora local de la sucursal, 0-23. Solo se usa para la advertencia del
   *  corte, no para el veredicto: ver el hallazgo de `LEN(@Tipo)` arriba. */
  hora?: number;
};

export type IdDeCausa =
  | "corte-de-manga"
  | "propiedad-de-cliente"
  | "cintas"
  | "bordado-sin-tamano"
  | "tope-de-bordados"
  | "tope-de-impresiones"
  | "sin-bordado-apto"
  | "prendas-danadas"
  | "sucursal-sin-super-fast"
  | "paso-la-hora-de-corte";

/** Una pieza señalada por una causa: lo que se ENSEÑA y lo que se DEVUELVE.
 *
 *  La etiqueta es para la vista y no identifica nada: dos partidas del mismo
 *  pedido pueden llamarse igual —mismo modelo en dos colores que comparten
 *  descripción— y casar por texto quitaría la que no era. Para actuar se usa
 *  `indice`, y `sku` solo para cotejar que se está tocando lo que se cree. */
export type PiezaSenalada = {
  /** Lo que se le enseña a la colaboradora. */
  etiqueta: string;
  /** El SKU tal cual llegó en la pieza, sin normalizar: así se puede comparar
   *  contra los datos de quien llamó sin que el módulo le cambie el dato. */
  sku: string;
  /** La posición de la pieza dentro de `pedido.piezas`. Es el identificador
   *  con el que se actúa: sobrevive a dos piezas con el mismo SKU. */
  indice: number;
};

type CausaBase = {
  id: IdDeCausa;
  /** En palabras de mostrador. */
  que: string;
  /** `true` cuando la causa NO se pudo evaluar y se contesta por lo seguro. */
  sinDatos: boolean;
  /** El trozo del `MensajeSF` que el NT escribiría por esta causa, para poder
   *  cotejar el veredicto contra el ERP. Vacío cuando no es una causa suya. */
  mensajeDelErp: string;
};

/** Una causa es de PIEZAS o del PEDIDO, y el tipo lo dice.
 *
 *  Antes las causas del pedido entero llevaban `piezas: []`, y un arreglo vacío
 *  se lee igual que «todavía no las calculé». Aquí no hay campo que interpretar:
 *  `alcance: "pedido"` ni siquiera tiene `piezas`, así que la pantalla no puede
 *  ofrecer «quita esta pieza» donde no hay pieza que quitar —el tope del día no
 *  se arregla quitando una prenda al azar—. */
export type CausaSuperFast = CausaBase &
  (
    | {
        alcance: "piezas";
        /** Las piezas que la provocan. Nunca vacío. */
        piezas: readonly PiezaSenalada[];
      }
    | {
        /** Es del pedido completo: no hay una pieza a la que culpar. */
        alcance: "pedido";
      }
  );

/** Las piezas de una causa, o vacío si es del pedido entero. Azúcar para la
 *  pantalla, que muchas veces solo quiere pintar la lista. */
export const piezasDeLaCausa = (c: CausaSuperFast): readonly PiezaSenalada[] =>
  c.alcance === "piezas" ? c.piezas : [];

export type VeredictoSuperFast = {
  /** `true` cuando nada de lo que SÍ se pudo revisar tumba el express. */
  aplica: boolean;
  /** `aplica && !incierto`. Es el único que autoriza prometerle la fecha al
   *  cliente: mientras falte un dato, el express se ofrece «por confirmar». */
  sePuedePrometer: boolean;
  causas: readonly CausaSuperFast[];
  /** Pedido de pura digitalización: pasa siempre. `EditorPedido.cs:3019-3022`. */
  soloDigitalizacion: boolean;
  /** `true` cuando alguna causa se contestó sin datos. */
  incierto: boolean;
  /** El pedido no se puede ni GUARDAR marcado express.
   *  `Spu_Pedidos_Ins_Upd.sql:309-312`. */
  bloqueaGuardado: boolean;
  /** `MensajeSF` reconstruido, tal cual lo arma el NT. */
  mensajeDelErp: string;
};

const nombre = (p: PiezaDelPedido): string =>
  (p.descripcion ?? "").trim() || p.sku.trim().toUpperCase();

/** La pieza con su índice dentro del pedido, que es lo que la deja accionable. */
type PiezaUbicada = { pieza: PiezaDelPedido; indice: number };

const senalar = ({ pieza, indice }: PiezaUbicada): PiezaSenalada => ({
  etiqueta: nombre(pieza),
  sku: pieza.sku,
  indice,
});

const cuantas = (n: number, una: string, varias: string) => (n === 1 ? una : varias);

/** El veredicto completo. Réplica de `ValidaSuperFast()`
 *  (`EditorPedido.cs:3012-3129`) más los dos vetos que viven fuera de ella.
 *
 *  Nunca contesta `sePuedePrometer: true` apoyándose en un dato que no
 *  tenemos: mientras `TOPES_DEL_DIA` y `SUCURSALES_CON_SUPER_FAST` estén
 *  vacíos, esas dos son causas con `sinDatos: true` que no tumban el veredicto
 *  —no son rechazos— pero sí lo dejan «por confirmar». Prometer express y que
 *  producción lo rebote es peor que pedir que lo confirmen. */
export function veredictoSuperFast(pedido: PedidoParaSuperFast): VeredictoSuperFast {
  const causas: CausaSuperFast[] = [];
  /* Se ubica cada pieza ANTES de filtrar: el índice tiene que ser el del pedido
   * que llegó, no el del arreglo filtrado, o la pantalla quitaría otra. */
  const ubicadas: PiezaUbicada[] = pedido.piezas.map((pieza, indice) => ({ pieza, indice }));
  const prendas = ubicadas.filter(({ pieza }) => pieza.esPrenda);

  /* La excepción de entrada: pedido de pura digitalización. `:3019-3022` pide
   * que sea UNA sola partida y que su SKU10 sea DIGITALIZA. */
  const soloDigitalizacion =
    pedido.piezas.length === 1 &&
    pedido.piezas[0]!.sku.trim().toUpperCase().startsWith(SKU_DIGITALIZACION);

  /* Fuera de ValidaSuperFast: la sucursal ni siquiera muestra el botón. */
  const ofrece = sucursalOfreceSuperFast(pedido.idSucursal);
  if (ofrece === false) {
    causas.push({
      id: "sucursal-sin-super-fast",
      que: `La sucursal ${pedido.idSucursal} no trabaja Pedido Fast.`,
      alcance: "pedido",
      sinDatos: false,
      mensajeDelErp: "",
    });
  } else if (ofrece === null) {
    causas.push({
      id: "sucursal-sin-super-fast",
      que: "No sabemos si esta sucursal trabaja Pedido Fast: confírmalo antes de prometerlo.",
      alcance: "pedido",
      sinDatos: true,
      mensajeDelErp: "",
    });
  }

  if (soloDigitalizacion) {
    return {
      aplica: true,
      sePuedePrometer: true,
      causas: [],
      soloDigitalizacion: true,
      incierto: false,
      bloqueaGuardado: false,
      mensajeDelErp: "",
    };
  }

  /* :3028-3035 — corte de manga en cualquier pieza. */
  const conMC = ubicadas.filter(({ pieza }) => pieza.corteDeManga);
  if (conMC.length > 0) {
    causas.push({
      id: "corte-de-manga",
      que: `${cuantas(conMC.length, "Una prenda lleva", `${conMC.length} prendas llevan`)} corte de manga, y eso se hace en taller: el pedido deja de ser Pedido Fast.`,
      alcance: "piezas",
      piezas: conMC.map(senalar),
      sinDatos: false,
      mensajeDelErp: ", Contiene Manga Corta",
    });
  }

  /* :3037-3047 — propiedad de cliente, salvo en tres sucursales. */
  const sucursal = pedido.idSucursal.trim().toUpperCase();
  const exenta = SUCURSALES_SIN_VETO_PROPIEDAD_DE_CLIENTE.includes(sucursal);
  const propCli = exenta
    ? []
    : prendas.filter(({ pieza }) =>
        pieza.sku.trim().toUpperCase().includes(MARCA_PROPIEDAD_DE_CLIENTE),
      );
  if (propCli.length > 0) {
    causas.push({
      id: "propiedad-de-cliente",
      que: `El pedido lleva prenda del cliente. En ${pedido.idSucursal} eso no entra al Pedido Fast.`,
      alcance: "piezas",
      piezas: propCli.map(senalar),
      sinDatos: false,
      mensajeDelErp: ", Contiene Propiedad de Cliente",
    });
  }

  /* :3067-3077 — cintas con cantidad > 0. */
  const conCintas = prendas.filter(({ pieza }) => pieza.cintas > 0);
  if (conCintas.length > 0) {
    causas.push({
      id: "cintas",
      que: `${cuantas(conCintas.length, "Una prenda lleva cintas", `${conCintas.length} prendas llevan cintas`)}, y las cintas no entran al Pedido Fast.`,
      alcance: "piezas",
      piezas: conCintas.map(senalar),
      sinDatos: false,
      mensajeDelErp: ", Contiene Cintas",
    });
  }

  /* :3079-3086 — bordado con IdTamano == 0. */
  const sinTamano = prendas.filter(({ pieza }) =>
    pieza.bordados.some((b) => b.idTamano === TAMANO_NO_APTO),
  );
  if (sinTamano.length > 0) {
    causas.push({
      id: "bordado-sin-tamano",
      que: `${cuantas(sinTamano.length, "Un bordado es", `${sinTamano.length} bordados son`)} de un tamaño que el Pedido Fast no alcanza a producir.`,
      alcance: "piezas",
      piezas: sinTamano.map(senalar),
      sinDatos: false,
      mensajeDelErp: ", Contiene Bordados con Tamaño no Permitido",
    });
  }

  /* :3088-3100 — los dos topes diarios. */
  const bordados = pedido.piezas
    .flatMap((p) => p.bordados)
    .filter((b) => b.idTipoLogotipo !== null && TIPOS_DE_BORDADO.includes(b.idTipoLogotipo));
  const impresiones = pedido.piezas
    .flatMap((p) => p.bordados)
    .filter((b) => b.idTipoLogotipo !== null && TIPOS_DE_IMPRESION.includes(b.idTipoLogotipo));

  const hora = pedido.hora ?? new Date().getHours();
  for (const [id, lista, etiqueta] of [
    ["tope-de-bordados", bordados, "bordados"],
    ["tope-de-impresiones", impresiones, "impresiones y viniles"],
  ] as const) {
    const piezasDeEse = lista.reduce((n, b) => n + b.cantidad, 0);
    if (piezasDeEse === 0) continue;
    const r = remanenteDelTope({
      tipo: id === "tope-de-bordados" ? "bordados" : "impresiones",
      hora,
    });
    if (r.remanente === null) {
      causas.push({
        id,
        que: `No sabemos cuánto cupo de ${etiqueta} queda hoy: el tope del día todavía no llega del NT.`,
        alcance: "pedido",
        sinDatos: true,
        mensajeDelErp: "",
      });
    } else if (piezasDeEse > r.remanente) {
      causas.push({
        id,
        que: `El pedido lleva ${piezasDeEse} ${etiqueta} y hoy el cupo es de ${r.remanente}.`,
        alcance: "pedido",
        sinDatos: false,
        mensajeDelErp:
          id === "tope-de-bordados"
            ? `, Sobrepasa el Tope de Bordados por día (${r.remanente})`
            : `, Sobrepasa el Tope de Impresiones por día (${r.remanente})`,
      });
    }
  }

  /* :3103 — la condición de ENTRADA: tiene que haber al menos una prenda con
   * bordado de tamaño apto, y su cantidad sumada tiene que ser > 0. Sin eso no
   * hay express que dar, aunque nada esté mal. */
  const aptas = prendas.filter(({ pieza }) =>
    pieza.bordados.some((b) => b.idTamano !== TAMANO_NO_APTO),
  );
  if (aptas.reduce((n, { pieza }) => n + pieza.cantidad, 0) <= 0) {
    causas.push({
      id: "sin-bordado-apto",
      que: "El Pedido Fast es para pedidos con bordado; en este no hay ninguno que entre.",
      alcance: "pedido",
      sinDatos: false,
      mensajeDelErp: "",
    });
  }

  /* Fuera de ValidaSuperFast: prendas dañadas + express aborta el GUARDADO en
   * el procedimiento, con `raiserror`. No es una degradación: es un error. */
  const bloqueaGuardado = pedido.prendasDaniadas === true;
  if (bloqueaGuardado) {
    causas.push({
      id: "prendas-danadas",
      que: "Un pedido de prendas dañadas no se puede guardar como Pedido Fast: el NT lo rechaza al grabar.",
      alcance: "pedido",
      sinDatos: false,
      mensajeDelErp: "",
    });
  }

  /* Solo advertencia: no entra en el veredicto porque el pedido no la mira
   * (ver el hallazgo de `LEN(@Tipo)`), pero producción sí la vive. */
  if (hora >= HORA_DE_CORTE && aptas.length > 0) {
    causas.push({
      id: "paso-la-hora-de-corte",
      que: `Son más de las ${HORA_DE_CORTE}:00. El NT lo va a aceptar como Pedido Fast, pero el cupo del día ya está en cero: confirma con Bordados antes de prometer la fecha.`,
      alcance: "pedido",
      sinDatos: false,
      mensajeDelErp: "",
    });
  }

  /* Qué tumba y qué solo advierte. El aviso de la hora NO tumba: el ERP
   * tampoco lo hace (ver el hallazgo de `LEN(@Tipo)`). Y una causa `sinDatos`
   * tampoco tumba, porque no es un rechazo: es una pregunta sin contestar. Lo
   * que hace es apagar `sePuedePrometer`, que es lo que la pantalla mira antes
   * de decirle una fecha al cliente. */
  const incierto = causas.some((c) => c.sinDatos);
  const tumban = causas.filter((c) => c.id !== "paso-la-hora-de-corte" && !c.sinDatos);
  const aplica = tumban.length === 0;
  return {
    aplica,
    sePuedePrometer: aplica && !incierto,
    causas,
    soloDigitalizacion: false,
    incierto,
    bloqueaGuardado,
    mensajeDelErp: causas.map((c) => c.mensajeDelErp).join(""),
  };
}

/* ── La prevención, que es a lo que vino este módulo ─────────────────────── */

export type Degradacion = {
  /** `true` cuando el pedido era express y con este cambio deja de serlo. */
  degrada: boolean;
  /** Las causas que NO estaban antes. */
  causasNuevas: readonly CausaSuperFast[];
  /** Qué decirle a la colaboradora, antes de tocar el precio. */
  aviso: string;
};

/** Qué pasaría si el pedido cambia así.
 *
 *  Se llama ANTES de aplicar el cambio —agregar una pieza, marcar corte de
 *  manga, subir una cantidad—, con el pedido de ahora y el pedido que quedaría.
 *  Si degrada, la pantalla pregunta en vez de repreciar. El ERP hace lo
 *  contrario: reprecia y luego avisa (`UscPedidosEdit.cs:2755-2771`). */
export function degradacionDelExpress(
  antes: PedidoParaSuperFast,
  despues: PedidoParaSuperFast,
): Degradacion {
  const a = veredictoSuperFast(antes);
  const d = veredictoSuperFast(despues);
  if (!a.aplica || d.aplica) {
    return { degrada: false, causasNuevas: [], aviso: "" };
  }
  const yaEstaban = new Set(a.causas.map((c) => c.id));
  const nuevas = d.causas.filter((c) => !yaEstaban.has(c.id) && c.id !== "paso-la-hora-de-corte");
  const razon = (nuevas.length > 0 ? nuevas : d.causas).map((c) => c.que).join(" ");
  return {
    degrada: true,
    causasNuevas: nuevas,
    aviso: `Con este cambio el pedido deja de ser Pedido Fast y se recotiza a tarifa normal. ${razon}`,
  };
}

/** Lo mismo, en corto: qué de este pedido tumbaría el express. Sirve para
 *  pintar la lista de «quita esto y sí entra» sin simular dos pedidos. */
export const loQueTumbaElExpress = (pedido: PedidoParaSuperFast): readonly CausaSuperFast[] =>
  veredictoSuperFast(pedido).causas.filter((c) => c.id !== "paso-la-hora-de-corte");
