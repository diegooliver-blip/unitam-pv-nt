/* Arreglos, descuentos, vinil y serigrafía · módulos Arreglos, SolicitudDesctos,
 * Vinil y Serigrafia del ERP (leídos el 2026-09-14).
 *
 * POR QUÉ EXISTE ESTE ARCHIVO Y QUÉ SE ROMPE SIN ÉL EN EL MOSTRADOR REAL.
 *
 * 1) EL PRECIO DEL ARREGLO NO EXISTE. El recorte de manga es gratis por orden
 *    de Diego (2026-10-08: `CARGO_RECORTE_MANGA` = 0 en `calculo.ts`); antes
 *    tenía un monto DEMO de $120. Fui a buscarle fuente al único módulo que podría tenerla y la
 *    respuesta es más dura de lo esperado: el ERP **no le pone precio a ningún
 *    arreglo**. Su catálogo de arreglos guarda cuatro campos —código,
 *    descripción, operación y tiempo— y el tiempo son MINUTOS ESTÁNDAR, no
 *    pesos (`Unitam.Core/Arreglos/DTO/CatArreglo.cs:11-15`). El módulo entero
 *    sirve para pagarle destajo a quien cose, no para cobrarle al cliente. Por
 *    eso aquí el precio de un arreglo sigue siendo `null` y la plataforma tiene
 *    que decirlo en voz alta: convertir una suposición en un precio es cobrarle
 *    de más a una persona que no puede revisarlo.
 *
 * 2) LOS ARREGLOS SON TRES, NO UNO. La plataforma hoy solo conoce el recorte de
 *    manga. El ERP cuenta tres y los cuenta por separado todos los días: cintas,
 *    manga corta (MC) y parches, y de cada uno lleva aparte lo que es propiedad
 *    del cliente (`Unitam.Core/Arreglos/DTO/SeguimientoArreglos.cs:13-21`). De
 *    paso eso resuelve qué significa `MC` en las partidas del pedido: Manga
 *    Corta. No multicolor.
 *
 * 3) UN DESCUENTO ES DINERO Y NO SE AUTORIZA SOLO. En el ERP el descuento no es
 *    un campo que se teclea: es una SOLICITUD con ciclo propio —solicitada (101)
 *    → autorizada (102) → generada— y con dos padrones distintos de gente que
 *    puede tocarla (`Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:47-60`). Los
 *    botones NACEN APAGADOS y solo se encienden si el perfil coincide. Esa es la
 *    regla que copiamos al pie de la letra: **por omisión nadie autoriza nada**.
 *    Quien valida de verdad es un servidor que esta plataforma todavía no tiene,
 *    así que ninguna función de aquí devuelve "sí" cuando no le consta. Un
 *    descuento sin firma es un faltante de caja con otro nombre.
 *
 * 4) EL VINIL NO ESTÁ HECHO CUANDO SE LEVANTA EL PEDIDO. En la lista de precios
 *    real el Vinil es una de las 7 técnicas que se venden en mostrador. En el
 *    ERP, además, es trabajo de un DISEÑADOR con dos estados —Pendiente en rojo,
 *    Terminado en verde— y dos fechas, impresión y término
 *    (`Unitam.Core/Vinil/DTO/RptVinil.cs:11-20`). Cuando la trabajadora promete
 *    una fecha, ese vinil todavía no existe: está en una cola.
 *
 * 5) SERIGRAFÍA NO SE VENDE, SE PRODUCE. Ninguna de las 7 técnicas reales de
 *    `datos-reales/derivados/tamanos-logotipos-precios.json` se llama
 *    "Serigrafía": la que se vende es **Impreso**. Serigrafía es el
 *    departamento, y su módulo solo paga destajo por impresión chica, impresión
 *    grande y muestra (`Unitam.UI/Serigrafia/Destajo/UscGridDestajoSeri.cs:77`).
 *    Traducimos la fórmula porque es dinero que se paga, y con el redondeo por
 *    concepto que hace el ERP, no con el redondeo al final.
 *
 * Nada de lo que está aquí inventa un precio. Lo que no tiene fuente sale
 * marcado como brecha y con su aviso escrito para una trabajadora de mostrador.
 */

/* ────────────────────────────── ARREGLOS ────────────────────────────── */

/** Los tres arreglos que el ERP mide, y nada más.
 *
 * `Unitam.Core/Arreglos/DTO/SeguimientoArreglos.cs:13-21` lleva tres pares de
 * columnas —Cintas, MC, Parches— y de cada una su gemela de propiedad del
 * cliente (PropCinta, PropMC, PropParches). Si hubiera un cuarto arreglo,
 * estaría ahí. */
export type TipoArreglo = "CINTA" | "MANGA_CORTA" | "PARCHE";

export const ARREGLOS_REALES: readonly {
  tipo: TipoArreglo;
  nombre: string;
  /** Cómo lo nombra el ERP en sus columnas. */
  abreviatura: string;
}[] = [
  { tipo: "CINTA", nombre: "Cinta", abreviatura: "Cintas" },
  { tipo: "MANGA_CORTA", nombre: "Recorte de manga", abreviatura: "MC" },
  { tipo: "PARCHE", nombre: "Parche", abreviatura: "Parches" },
] as const;

export function esTipoArreglo(valor: string): valor is TipoArreglo {
  return ARREGLOS_REALES.some((a) => a.tipo === valor);
}

export function nombreArreglo(tipo: TipoArreglo): string {
  return ARREGLOS_REALES.find((a) => a.tipo === tipo)?.nombre ?? tipo;
}

/** Un renglón del catálogo de arreglos del ERP.
 *
 * `Unitam.Core/Arreglos/DTO/CatArreglo.cs:11-15`. No hay campo de precio. El
 * `tiempoMinutos` es el estándar de la operación, lo que se le paga de destajo
 * a quien la hace (`Unitam.UI/Arreglos/UscEditaCatArreglo.cs:75-80`). */
export type CatalogoArreglo = {
  codigo: string;
  descripcion: string;
  operacion: number;
  tiempoMinutos: number;
};

/** BRECHA DECLARADA. El ERP no le pone precio a ningún arreglo.
 *
 * Devuelve `null` siempre y a propósito: si algún día aparece la tarifa real,
 * se cambia AQUÍ y con su fuente citada, no en una constante suelta. Mientras
 * tanto el recorte de manga va gratis (`CARGO_RECORTE_MANGA` = 0, Diego
 * 2026-10-08). */
export function precioArregloDelErp(_tipo: TipoArreglo): number | null {
  return null;
}

/** Lo que la trabajadora tiene que leer antes de cobrar un arreglo. */
export function avisoArregloSinPrecio(tipo: TipoArreglo): string {
  return (
    `El precio de «${nombreArreglo(tipo).toLowerCase()}» no viene de UNITAM: ` +
    `el sistema de la planta mide los arreglos en minutos de trabajo, no en pesos. ` +
    `Confirma el cargo antes de cerrar el pedido.`
  );
}

export type FaltaArreglo = { campo: string; que: string };

/** Qué le falta a un arreglo del catálogo para poder guardarse.
 *
 * El ERP no valida nada: convierte el texto a número de golpe y se cae con una
 * excepción si viene vacío o con letras (`UscEditaCatArreglo.cs:78-79` y
 * `:116-117`). "Se cae" y "no se guarda" terminan igual, así que aquí el
 * resultado es el mismo pero dicho con palabras. */
export function faltaCatalogoArreglo(
  arreglo: Partial<CatalogoArreglo>,
  esAlta: boolean,
): FaltaArreglo[] {
  const out: FaltaArreglo[] = [];
  if (esAlta && !String(arreglo.codigo ?? "").trim()) {
    out.push({ campo: "codigo", que: "el código del arreglo" });
  }
  if (!String(arreglo.descripcion ?? "").trim()) {
    out.push({ campo: "descripcion", que: "la descripción del arreglo" });
  }
  const operacion = arreglo.operacion;
  if (!Number.isInteger(operacion) || (operacion as number) < 0) {
    out.push({ campo: "operacion", que: "el número de operación (entero, no negativo)" });
  }
  const tiempo = arreglo.tiempoMinutos;
  if (typeof tiempo !== "number" || !Number.isFinite(tiempo) || tiempo < 0) {
    out.push({ campo: "tiempoMinutos", que: "el tiempo estándar en minutos" });
  }
  return out;
}

/** Un arreglo con tiempo 0 se guarda —el ERP lo permite, arranca en "0.0"
 * (`UscEditaCatArreglo.cs:126`)— pero le paga cero a quien lo cose. Se avisa. */
export function avisoTiempoArreglo(tiempoMinutos: number): string | null {
  if (tiempoMinutos > 0) return null;
  return "Este arreglo quedaría en cero minutos: nadie cobraría destajo por hacerlo.";
}

/** El código del arreglo se congela al darlo de alta.
 *
 * Al actualizar, el ERP solo manda descripción, operación y tiempo
 * (`UscEditaCatArreglo.cs:75-80` contra `Usp_ActualizaCatarre.cs:14-18`): el
 * código viaja únicamente en el alta (`Usp_AgregaCatArre.cs:14-17`). */
export function puedeCambiarCodigoArreglo(esAlta: boolean): boolean {
  return esAlta;
}

/* ───────────────────── Semana de destajo (arreglos y serigrafía) ───────────────────── */

export type SemanaDestajo = { desde: Date; hasta: Date };

const UN_DIA = 24 * 60 * 60 * 1000;

function aMedianoche(fecha: Date): Date {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

/** La semana que el ERP propone al abrir el destajo: lunes a viernes de la
 * semana pasada.
 *
 * Los tres módulos que pagan destajo abren con la misma cuenta, carácter por
 * carácter: `hoy.AddDays(diaDeLaSemana * -1 - 6)` y `hoy.AddDays(diaDeLaSemana *
 * -1 - 2)` (`Unitam.UI/Arreglos/UscArreglos.cs:69-76`,
 * `Unitam.UI/Serigrafia/UscSerigrafia.cs:51-56`,
 * `Unitam.UI/Serigrafia/Destajo/Destajo.cs:26-31`). Nunca se paga la semana en
 * curso: se paga la que ya cerró. */
export function semanaDestajoPorOmision(hoy: Date): SemanaDestajo {
  const base = aMedianoche(hoy);
  const diaDeLaSemana = base.getDay(); // 0 = domingo, igual que DayOfWeek
  return {
    desde: new Date(base.getTime() - (diaDeLaSemana + 6) * UN_DIA),
    hasta: new Date(base.getTime() - (diaDeLaSemana + 2) * UN_DIA),
  };
}

/* ──────────────────────── DESCUENTOS (SolicitudDesctos) ──────────────────────── */

/** Solicitada: es el único estado desde el que se autoriza o se rechaza. */
export const ESTADO_SOLICITADA = 101;
/** Autorizada: es el único estado desde el que se genera. */
export const ESTADO_AUTORIZADA = 102;

export type AccionDescuento = "AUTORIZAR" | "RECHAZAR" | "GENERAR";

/** Códigos que el ERP le manda al servidor
 * (`UscSolDesctos.cs:212, :220, :230` → `SolDesctosEditor.cs:64`). */
export const CODIGO_ACCION_DESCUENTO: Record<AccionDescuento, number> = {
  AUTORIZAR: 1,
  RECHAZAR: 2,
  GENERAR: 3,
};

/** Perfiles que pueden autorizar o rechazar (`UscSolDesctos.cs:47-54`). */
export const PERFILES_QUE_AUTORIZAN: readonly number[] = [1, 14];
/** Perfiles que pueden generar el descuento ya autorizado
 * (`UscSolDesctos.cs:56-60`). */
export const PERFILES_QUE_GENERAN: readonly number[] = [1, 9, 32];

/** El estado que exige cada acción (`SolDesctosEditor.cs:44-52`). */
export function estadoQueExige(accion: AccionDescuento): number {
  return accion === "GENERAR" ? ESTADO_AUTORIZADA : ESTADO_SOLICITADA;
}

/** ¿Este perfil puede apretar este botón?
 *
 * NEGACIÓN POR OMISIÓN. Sin perfil, con perfil desconocido o con perfil nulo la
 * respuesta es NO. En el ERP los botones nacen apagados y solo una coincidencia
 * explícita los enciende; aquí es igual. Un descuento es dinero: la duda no se
 * resuelve a favor de autorizar. */
export function puedeAccionDescuento(
  accion: AccionDescuento,
  perfil: number | null | undefined,
): boolean {
  if (typeof perfil !== "number" || !Number.isInteger(perfil)) return false;
  const padron = accion === "GENERAR" ? PERFILES_QUE_GENERAN : PERFILES_QUE_AUTORIZAN;
  return padron.includes(perfil);
}

export type PasoDescuento = {
  fecha: string;
  estatus: string;
  usuario: string;
  nombreUsuario: string;
};

/** Una solicitud de descuento tal como la devuelve el ERP
 * (`Unitam.Repositories/SolicitudDesctos/SolDesctosRepository.cs:44-56`). */
export type SolicitudDescuento = {
  solicitud: number;
  sucursal: string;
  agente: string;
  cliente: string;
  /** Nómina de la persona a la que se le carga el descuento. */
  nomina: string;
  /** Documento (factura) sobre el que cae el descuento. */
  documento: string;
  monto: number;
  idEstatus: number;
  observaciones: string;
  /** Bitácora: quién movió la solicitud y cuándo
   * (`SolDesctosRepository.cs:63-75`). */
  bitacora: readonly PasoDescuento[];
};

/** De las solicitudes marcadas, las que esta acción sí puede tocar.
 *
 * El ERP filtra igual (`SolDesctosEditor.cs:47` y `:51`) pero lo hace EN
 * SILENCIO: marcas cinco renglones, mueve dos y te dice "Acción realizada"
 * (`UscSolDesctos.cs:213`). Aquí se separan para poder decir en pantalla qué
 * quedó fuera y por qué. */
export function solicitudesQueProceden(
  accion: AccionDescuento,
  perfil: number | null | undefined,
  marcadas: readonly SolicitudDescuento[],
): SolicitudDescuento[] {
  if (!puedeAccionDescuento(accion, perfil)) return [];
  const exigido = estadoQueExige(accion);
  return marcadas.filter((s) => s.idEstatus === exigido);
}

/** Por qué no procede la acción. Cadena vacía cuando sí procede. */
export function motivoDescuento(
  accion: AccionDescuento,
  perfil: number | null | undefined,
  marcadas: readonly SolicitudDescuento[],
): string {
  if (!puedeAccionDescuento(accion, perfil)) {
    return accion === "GENERAR"
      ? "Tu usuario no puede generar descuentos. Lo genera Contabilidad."
      : "Tu usuario no puede autorizar ni rechazar descuentos. Pídelo a quien autoriza.";
  }
  if (marcadas.length === 0) return "No marcaste ninguna solicitud.";

  const proceden = solicitudesQueProceden(accion, perfil, marcadas);
  if (proceden.length === 0) {
    return accion === "GENERAR"
      ? "Ninguna de las solicitudes marcadas está autorizada todavía."
      : "Ninguna de las solicitudes marcadas sigue pendiente: ya las movieron.";
  }
  const fuera = marcadas.length - proceden.length;
  if (fuera > 0) {
    return `Se van a mover ${proceden.length}; las otras ${fuera} ya no están en ese estado.`;
  }
  return "";
}

/** ¿Este descuento ya está autorizado de verdad?
 *
 * NUNCA devuelve `true` por omisión. Exige las dos cosas: que el estado sea
 * autorizada (102) y que la bitácora traiga la firma de alguien
 * (`SolDesctoEstItem.cs:11-14`). Un renglón con estado 102 y bitácora vacía es
 * un renglón que no sabemos quién movió, y eso no baja ni un peso del total.
 * Quien valida en serio es el servidor; mientras no lo tengamos, esta función
 * se equivoca siempre del lado de no descontar. */
export function descuentoAutorizado(solicitud: SolicitudDescuento): boolean {
  if (solicitud.idEstatus !== ESTADO_AUTORIZADA) return false;
  return solicitud.bitacora.some((p) => String(p.usuario ?? "").trim() !== "");
}

/** Lo que este descuento puede bajar del total: cero mientras no esté firmado. */
export function montoDescuentoAplicable(solicitud: SolicitudDescuento): number {
  if (!descuentoAutorizado(solicitud)) return 0;
  const monto = solicitud.monto;
  if (typeof monto !== "number" || !Number.isFinite(monto) || monto <= 0) return 0;
  return monto;
}

export type FaltaDescuento = { campo: string; que: string };

/** Qué le falta a una solicitud de descuento para poder mandarse.
 *
 * El ERP la trae siempre completa desde el servidor: sucursal, agente, cliente,
 * nómina, documento y monto (`SolDesctosRepository.cs:44-56`). Un descuento sin
 * documento no se puede conciliar, y uno sin nómina no se le carga a nadie. */
export function faltaSolicitudDescuento(solicitud: Partial<SolicitudDescuento>): FaltaDescuento[] {
  const out: FaltaDescuento[] = [];
  const texto: [keyof SolicitudDescuento, string][] = [
    ["sucursal", "la sucursal"],
    ["documento", "la factura sobre la que cae el descuento"],
    ["cliente", "el cliente"],
    ["nomina", "la nómina de quien responde por el descuento"],
  ];
  for (const [campo, que] of texto) {
    if (!String(solicitud[campo] ?? "").trim()) out.push({ campo, que });
  }
  const monto = solicitud.monto;
  if (typeof monto !== "number" || !Number.isFinite(monto) || monto <= 0) {
    out.push({ campo: "monto", que: "el monto del descuento (mayor a cero)" });
  }
  return out;
}

/** Una solicitud solo se puede reasignar mientras sigue pendiente.
 *
 * `UscSolDesctos.cs:262-265`: el menú Cambiar solo aparece en estado 101. Una
 * vez autorizada o rechazada, ya cambió de manos. */
export function puedeReasignarDescuento(solicitud: SolicitudDescuento): boolean {
  return solicitud.idEstatus === ESTADO_SOLICITADA;
}

/* ────────────────────────────── VINIL ────────────────────────────── */

/** Los dos únicos estados del vinil (`UscRptVinil.cs:143-152`). */
export type EstadoVinil = "PENDIENTE" | "TERMINADO";

export const COLOR_ESTADO_VINIL: Record<EstadoVinil, "rojo" | "verde"> = {
  PENDIENTE: "rojo",
  TERMINADO: "verde",
};

export type FiltroVinil = {
  pendientes: boolean;
  terminados: boolean;
  /** Lo que viaja al servidor: 0 pendientes, 1 terminados, 2 ambos
   * (`UscRptVinil.cs:60-71`). */
  codigo: 0 | 1 | 2;
};

/** El filtro del tablero de vinil, con su regla de que nunca queda vacío.
 *
 * Si apagas la última casilla, el ERP enciende la otra
 * (`UscRptVinil.cs:91-109`). No es un capricho: un tablero de producción sin
 * ningún renglón visible parece un día sin trabajo, y no lo es. */
export function filtroVinil(
  pendientes: boolean,
  terminados: boolean,
  ultimoTocado: EstadoVinil,
): FiltroVinil {
  let pend = pendientes;
  let term = terminados;
  if (!pend && !term) {
    if (ultimoTocado === "PENDIENTE") term = true;
    else pend = true;
  }
  const codigo: 0 | 1 | 2 = pend && term ? 2 : pend ? 0 : 1;
  return { pendientes: pend, terminados: term, codigo };
}

/** Un renglón del tablero de vinil (`Unitam.Core/Vinil/DTO/RptVinil.cs:11-20`).
 * Sin un solo campo de dinero: el precio del vinil sale de la lista de precios
 * por tamaño (`src/lib/precios.ts`), no de producción. */
export type TrabajoVinil = {
  pedido: string;
  nombre: string;
  descripcion: string;
  cantidad: number;
  fechaImpresion: string;
  fechaTermina: string;
  disenador: string;
  estado: EstadoVinil;
  sucursal: string;
};

/** Lo que se le puede decir al cliente sobre su vinil sin mentirle. */
export function avisoVinilPendiente(trabajo: TrabajoVinil): string | null {
  if (trabajo.estado === "TERMINADO") return null;
  return "El vinil todavía está en cola de diseño: aún no se imprime.";
}

/* ──────────────────────────── SERIGRAFÍA ──────────────────────────── */

/** Tarifas de destajo de un operario de serigrafía
 * (`Unitam.Core/Serigrafia/Destajo/DTO/EmpleadosSeri.cs:15-17`). Vienen de la
 * base por trabajador: no hay una tarifa única para todos. */
export type TarifaSerigrafia = {
  porImpresionChica: number;
  porImpresionGrande: number;
  porMuestra: number;
};

/** Lo producido por un operario en la semana
 * (`EmpleadosSeri.cs:18-20`). La serigrafía distingue impresión chica de
 * grande: son dos tarifas distintas, no una con multiplicador. */
export type ProduccionSerigrafia = {
  impresionesChicas: number;
  impresionesGrandes: number;
  muestras: number;
};

/** Redondeo a 2 decimales al medio par, como el `Math.Round(decimal, 2)` de
 * .NET, que es el que usa el ERP. Importa: se redondea CADA concepto antes de
 * sumar, no el total. */
function redondear2(n: number): number {
  const escalado = n * 100;
  const piso = Math.floor(escalado);
  const resto = escalado - piso;
  const entero =
    Math.abs(resto - 0.5) < 1e-9 ? (piso % 2 === 0 ? piso : piso + 1) : Math.round(escalado);
  return entero / 100;
}

/** El destajo de un operario de serigrafía.
 *
 * `UscGridDestajoSeri.cs:77`, literal: redondear(chicas × tarifa chica) +
 * redondear(grandes × tarifa grande) + redondear(muestras × tarifa muestra).
 * Los tres redondeos van ANTES de la suma. */
export function destajoSerigrafia(
  produccion: ProduccionSerigrafia,
  tarifa: TarifaSerigrafia,
): number {
  return (
    redondear2(produccion.impresionesChicas * tarifa.porImpresionChica) +
    redondear2(produccion.impresionesGrandes * tarifa.porImpresionGrande) +
    redondear2(produccion.muestras * tarifa.porMuestra)
  );
}

/** Una cantidad negativa se rechaza en la reja del ERP
 * (`UscGridDestajoSeri.cs:39-43`). Aquí igual, pero dicho para una persona. */
export function motivoCantidadSerigrafia(cantidad: number): string | null {
  if (Number.isFinite(cantidad) && cantidad >= 0) return null;
  return "La cantidad no puede ser menor a cero.";
}

/** Un ayudante entra DESMARCADO; el resto entra marcado
 * (`Unitam.Repositories/Serigrafia/Serigrafiarepositorie.cs:30`). */
export function entraMarcadoSerigrafia(esAyudante: number): boolean {
  return !(esAyudante >= 1);
}

/** Del tablero de destajo solo se guarda lo marcado
 * (`Unitam.Core/Serigrafia/Destajo/Models/serigrafiaModel.cs:31`). A diferencia
 * de arreglos, que manda todo lo cargado (`ModelArreglo.cs:92`). */
export function operariosQueSeGuardan<T extends { seleccionado: boolean }>(
  operarios: readonly T[],
): T[] {
  return operarios.filter((o) => o.seleccionado);
}
