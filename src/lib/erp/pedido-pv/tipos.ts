import { z } from "zod";
import { TOPE_DE_PUNTOS_DEL_NT } from "@/lib/erp/contorno-nt";
import type { RegistroDePedido } from "@/server/pedidos/repositorio";
import type { ClavesDeLogo } from "@/lib/erp/pedido-nt/armar";
import type { EntradaDelAlta } from "@/lib/alta-nt/armar";

/* EL PEDIDO AL NT POR `Usp_InsPedidoPv` (Diego, 2026-10-08) · contrato común.
 * Contrato completo y decisiones en `docs/erp/pedido-pv-contrato.md`. Cada
 * sección (`logotipos.ts`, `encabezado.ts`, `partidas.ts`,
 * `textos-entrega.ts`) devuelve su parte del JSON y sus pendientes; `armar.ts`
 * las compone. Un dato que falta va `null` + un `Pendiente`: nunca se inventa. */

/** De quién depende cerrar un pendiente (Diego, 2026-10-08):
 *  · captura    lo llena la colaboradora (descripción, dirección, apartado…);
 *  · plataforma un error o hueco NUESTRO (dato que no cuadra, regla sin dato);
 *  · sistemas   depende de Sistemas (bloques comentados de Usp_InsPedidoPv,
 *               tipos del SP, en qué renglón viaja un monto…);
 *  · erp        el ERP no respondió (sin existencias para cant_tienda / cant_almpt).
 *  «Listo para enviar» sólo cuenta captura + plataforma; sistemas y erp son
 *  avisos que se muestran, no bloquean el armado. */
export type TipoDePendiente = "captura" | "sistemas" | "erp" | "plataforma";

/** Lo que falta o no cuadra. */
export type Pendiente = { campo: string; motivo: string; tipo: TipoDePendiente };

/** ¿Este pendiente impide marcar el JSON «listo para enviar»? */
export const bloqueaElEnvio = (p: Pendiente): boolean =>
  p.tipo === "captura" || p.tipo === "plataforma";

/** La misma entrada que hoy arma el pedido de mostrador, más las altas de
 *  logotipo nuevas que viajan en el mismo JSON. */
export type EntradaPedidoPv = {
  registro: RegistroDePedido;
  claves?: ClavesDeLogo;
  altas?: readonly EntradaDelAlta[];
};

export type Seccion<T> = { datos: T; pendientes: Pendiente[] };

/* ── EL JSON COMPLETO DE `Usp_InsPedidoPv`, en Zod ─────────────────────────
 * Llaves EXACTAS de la definición viva del SP (JSON_VALUE / OPENJSON WITH).
 * `null` = dato que falta y va con su Pendiente; el esquema lo acepta porque
 * el JSON se muestra aunque no esté listo, pero `armarPedidoPv` no lo marca
 * `listoParaEnviar` mientras quede un pendiente. */
const texto = z.string();
const textoONull = z.string().nullable();
const numONull = z.number().nullable();

export const GeneralPvZ = z.strictObject({
  cve_sucursal: texto,
  cve_cte: textoONull,
  agente: texto,
  qgenera: texto,
});

/** Filas de pvuPuntContornoImgLogo (contorno-nt.ts): ≤ 8 vértices del NT. */
export const ContornoZ = z
  .array(
    z.strictObject({
      LinIniX: z.number().int().min(0).max(499),
      LinIniY: z.number().int().min(0).max(499),
      LinFinX: z.number().int().min(0).max(499),
      LinFinY: z.number().int().min(0).max(499),
      Aro: z.number().positive(),
    }),
  )
  .max(TOPE_DE_PUNTOS_DEL_NT);

export const LogotipoPvZ = z.strictObject({
  ref_logo: z.string().min(1).max(10),
  descripcion: textoONull,
  ancho: textoONull,
  alto: textoONull,
  tamano: textoONull,
  cve_tamano: textoONull,
  codigo_digit: textoONull,
  cve_tipotela: textoONull,
  num_hilos: numONull,
  tipo_logo: textoONull,
  ITEMNMBR: textoONull,
  pvlogoautorizacion: z.tuple([
    z.strictObject({ Celular: z.string().regex(/^\d{1,15}$/), Correo: texto }),
  ]),
  pvcatlogohil: z.array(z.strictObject({ cve_color: z.string().max(5), num: z.number().int() })),
  /** 1 si el alta trae su JPG listo (sale como logotipos[].tieneImagen). */
  tieneImagen: z.union([z.literal(0), z.literal(1)]),
  /** Filas de pvuPuntContornoImgLogo (contorno-nt.ts): ≤ 8, lienzo de 500. */
  contorno: ContornoZ,
});

export const PvPedidosZ = z.strictObject({
  cve_sucursal: texto,
  cve_cte: textoONull,
  agente: texto,
  qgenera: texto,
  mc: z.enum(["S", "N"]),
  plazo: textoONull,
  subtotal: z.number(),
  iva: z.number(),
  total: z.number(),
  cve_lp: textoONull,
  facturado: z.null(),
  monto_apartado: z.number(),
});

export const ObservPvZ = z.strictObject({
  cve_sucursal: texto,
  Sucursal: texto,
  codigo_postal: textoONull,
  DDireccion1: textoONull,
  DDireccion2: textoONull,
  DNumExterior: textoONull,
  DNumInterior: textoONull,
  DCiudad: textoONull,
  DColonia: textoONull,
  DEstado: textoONull,
  Telefono: textoONull,
  Celular: textoONull,
  AtencionA: textoONull,
});

export const PvpedmodZ = z.strictObject({
  cve_sucursal: texto,
  clave: z.string().min(1).max(30),
  talla: z.string().max(10),
  cantidad: z.number().int().positive(),
  preciou: numONull,
  cve_lp: texto,
  xsurtir: z.number().int().nonnegative(),
  cant_tienda: z.number().int().nonnegative(),
  cant_almpt: z.number().int().nonnegative(),
  /** La partida del NT ("001"…), ver `NumPartZ`. */
  num_part: z.string().regex(/^\d{3}$/),
});

export const KitLogZ = z.strictObject({
  cve_sucursal: texto,
  clave: texto,
  cantidad: z.number().int().positive(),
  cve_lp: texto,
  preciou: numONull,
  total: numONull,
  ref_logo: textoONull,
  logo: textoONull,
  cve_logotipo: textoONull,
  cve_posic: textoONull,
  cve_linea: textoONull,
  cve_sublinea: textoONull,
  num_part: z.string().regex(/^\d{3}$/),
  /** 1 = el logo existente es de otra sucursal y el SP v4 lo recodifica. */
  recodificar: z.union([z.literal(0), z.literal(1)]),
  /** Sucursal dueña del logo a recodificar; "" si no se recodifica. */
  sucursal_logo: z.string().max(15),
  /** Opción B (2026-10-23): contorno RE-RECORTADO del original de una
   *  recodificación cuando el de la sucursal es malo (`contornoDelOriginalEsMalo`).
   *  Si viene, el SP v4.5 lo usa en vez de copiar los puntos del original. */
  contorno: z
    .array(
      z.strictObject({
        LinIniX: z.number().int().min(0).max(499),
        LinIniY: z.number().int().min(0).max(499),
        LinFinX: z.number().int().min(0).max(499),
        LinFinY: z.number().int().min(0).max(499),
        Aro: z.number().positive(),
      }),
    )
    .max(TOPE_DE_PUNTOS_DEL_NT)
    .optional(),
  /** pvPedKitLog.ruta: en un texto bordado (LG006A/LG007A) los renglones de
   *  pvpednombre que cobra («1», «12», «23»…); "" en un logotipo. */
  ruta: z.string().max(5).optional(),
});

export const NombrePvZ = z.strictObject({
  cve_sucursal: texto,
  nombre: texto,
  depto: texto,
  cve_colorn: texto,
  cve_letran: texto,
  cve_colord: texto,
  cve_letrad: texto,
  texto3: texto,
  cve_colort3: texto,
  cve_letrat3: texto,
});

export const DigitPvZ = z.strictObject({
  cve_sucursal: texto,
  /** La partida DIGITALIZACIO de pvpedmod que cobra esta digitalización. */
  num_part: z.string().regex(/^\d{3}$/),
  ref_logo: textoONull,
  logo: textoONull,
});

/** Las secciones como las arman `logotipos.ts`, `encabezado.ts`,
 *  `partidas.ts` y `textos-entrega.ts` (llaves de tabla del SP). Es la forma
 *  INTERNA: `armar.ts` la traduce a la estructura de salida de abajo. */
export const JsonInternoPvZ = z.strictObject({
  general: GeneralPvZ,
  pvcatlogotipos: z.array(LogotipoPvZ),
  pvpedidos: PvPedidosZ,
  pvpedobserv: ObservPvZ.nullable(),
  pvpedmod: z.array(PvpedmodZ),
  pvPedKitLog: z.array(KitLogZ),
  pvpednombre: z.array(NombrePvZ),
  pvpeddigit: z.array(DigitPvZ),
});
export type JsonInternoPv = z.infer<typeof JsonInternoPvZ>;

/* ── LA ESTRUCTURA DE SALIDA (Diego, 2026-10-09) ───────────────────────────
 * El JSON de ejemplo que Diego pasó en el chat es el contrato: mismas llaves,
 * mismo orden y mismos tipos (ancho/alto, hilos[].num y Celular como texto
 * —Celular alineado al JSON de German, 2026-10-14—; montos número).
 * Secciones: general · logotipos[] · pedidoEnc · PedidoPartidas[] · Pedlogos[]. Domicilio (pvpedobserv), textos bordados
 * (pvpednombre) y liga de la digitalización (pvpeddigit) NO están en esa
 * estructura: no viajan, y `armar.ts` lo avisa cuando el pedido los trae. */
export const LogotipoSalidaZ = z.strictObject({
  ref_logo: z.string().min(1).max(10),
  descripcion: textoONull,
  ancho: textoONull,
  alto: textoONull,
  tamano: textoONull,
  cve_tamano: textoONull,
  codigo_digit: textoONull,
  cve_tipotela: textoONull,
  num_hilos: numONull,
  tipo_logo: textoONull,
  ITEMNMBR: textoONull,
  autorizacion: z.strictObject({ Celular: z.string().regex(/^\d{1,15}$/), Correo: texto }),
  hilos: z.array(z.strictObject({ cve_color: z.string().max(5), num: z.string() })),
  /** SP v4 → pvlogoobserv.observaciones ('--#-- ' + esto + ' CAPTURADO: PVIA').
   *  La observación del alta más la «nota para el taller» de sus bordados. */
  observacion: texto,
  /** 1 si el JPG del logotipo viaja con el envío: el SP pone FechaImagen sólo
   *  entonces (v3, como Spu_SolLogInsertaNvoLog:48-50). */
  tieneImagen: z.union([z.literal(0), z.literal(1)]),
  /** SP v4.4 → spu_pvuPuntContornoImgLogo_Ins (docs/erp/Usp_InsPedidoPv.v4.4.sql). */
  contorno: ContornoZ,
});

/** La partida del NT, "001"…: agrupa las tallas del mismo modelo, precio y
 *  lista; sus bordados llevan la misma (v3 de Usp_InsPedidoPv). */
export const NumPartZ = z.string().regex(/^\d{3}$/);

export const PedidoEncZ = z.strictObject({
  mc: z.enum(["S", "N"]),
  plazo: textoONull,
  subtotal: z.number(),
  iva: z.number(),
  total: z.number(),
  /** BO/BC/DE/EC: lo que el SP llama dirección es el tipo de pedido
   *  (`idDireccionDelPedido`, entrega-domicilio.ts). */
  id_direccion: z.enum(["BO", "BC", "DE", "EC"]),
  cve_lp: textoONull,
  cve_iva: z.string(),
  monto_apartado: z.number(),
  /** yyyymmdd. */
  fechaent: z
    .string()
    .regex(/^\d{8}$/)
    .nullable(),
  cve_entrega: textoONull,
  /** SP v4 → pvpedidos.paquete (`superFastDelPedido`, marca-super-fast.ts). */
  super_fast: z.enum(["S", "N"]),
  /** SP v4.6 → pvpedidos.Id_Origen: 6 = «PvIA», la plataforma (pv_cat_origenes;
   *  Diego, 30-nov-2026). Con esto el ERP distingue los pedidos de la tablet. */
  id_origen: z.literal(6),
  /** SP v4.7 → pvpedidos.Id_Prospecto. 0 = sin prospecto, lo que manda el ERP de
   *  escritorio (spu_Pedidos_Ins_Upd :985); con NULL, un reporte que filtre
   *  `Id_Prospecto = 0` no veía los pedidos de la plataforma (bitácora del
   *  3-dic-2026, Prueba 1 · CIE-01). Opcional sólo para que un JSON guardado
   *  antes siga pasando: `armarPedidoPv` lo manda siempre. */
  id_prospecto: z.literal(0).optional(),
  /** SP v4.7 → pvpedidos.EquipoGen varchar(25): el equipo que generó el pedido.
   *  El escritorio guarda HOST_NAME() (:984); la tablet no conoce su nombre de
   *  equipo, así que viaja el servidor que la atiende (`equipoGenDelPedido`). */
  equipo_gen: z.string().max(25).optional(),
});

export const PartidaSalidaZ = z.strictObject({
  clave: z.string().min(1).max(30),
  talla: z.string().max(10),
  cantidad: z.number().int().positive(),
  preciou: numONull,
  /** IVA del renglón a 4 decimales: cantidad × preciou × la tasa de la sucursal. */
  iva: numONull,
  /** cantidad × preciou, sin IVA. */
  total: numONull,
  cve_lp: texto,
  /** Lo que se toma de tienda (Diego, 2026-10-09; `repartoTiendaAlmPt`). */
  cant_tienda: z.number().int().nonnegative(),
  /** Lo que se pide a ALM PT; cant_tienda + cant_almpt = cantidad. Nunca null. */
  cant_almpt: z.number().int().nonnegative(),
  num_part: NumPartZ,
});

export const PedlogoZ = z.strictObject({
  clave: texto,
  cantidad: z.number().int().positive(),
  cve_lp: texto,
  preciou: numONull,
  total: numONull,
  iva: numONull,
  ref_logo: textoONull,
  /** Clave del logotipo ya dado de alta (pvPedKitLog.logo); null si es nuevo. */
  logo: textoONull,
  cve_posic: textoONull,
  cve_linea: textoONull,
  cve_sublinea: textoONull,
  cve_logotipo: textoONull,
  /** Clase de la prenda (IV00101.ITMCLSCD), p. ej. PT_CAMISA. */
  cve_gpo_gp: textoONull,
  num_part: NumPartZ,
  /** SP v4: 1 = recodificar `logo` (de `sucursal_logo`) a la sucursal del pedido. */
  recodificar: z.union([z.literal(0), z.literal(1)]),
  sucursal_logo: z.string().max(15),
  /** Opción B (2026-10-23): contorno RE-RECORTADO del original de una
   *  recodificación cuando el de la sucursal es malo (`contornoDelOriginalEsMalo`).
   *  Si viene, el SP v4.5 lo usa en vez de copiar los puntos del original. */
  contorno: z
    .array(
      z.strictObject({
        LinIniX: z.number().int().min(0).max(499),
        LinIniY: z.number().int().min(0).max(499),
        LinFinX: z.number().int().min(0).max(499),
        LinFinY: z.number().int().min(0).max(499),
        Aro: z.number().positive(),
      }),
    )
    .max(TOPE_DE_PUNTOS_DEL_NT)
    .optional(),
  /** pvPedKitLog.ruta: en un texto bordado (LG006A/LG007A) los renglones de
   *  pvpednombre que cobra («1», «12», «23»…); "" en un logotipo. */
  ruta: z.string().max(5).optional(),
});

/* ── NODOS DEL SP v4 (docs/erp/pedido-pv-contrato-v4.md, 21-oct) ─────────
 * Llaves internas = columnas de la tabla; `llaves-del-sp.ts` las pasa a
 * camelCase. Largos = INFORMATION_SCHEMA de PRUEBAS (21-oct). */

/** pvpedobserv. Siempre viaja: lleva las observaciones del pedido. */
export const PedidoObservZ = z.strictObject({
  observaciones: textoONull,
  dir_entrega: textoONull,
  codigo_postal: z.string().max(10).nullable(),
  DDireccion1: z.string().max(140).nullable(),
  DDireccion2: z.string().max(140).nullable(),
  DNumExterior: z.string().max(20).nullable(),
  DNumInterior: z.string().max(10).nullable(),
  DCiudad: z.string().max(50).nullable(),
  DColonia: z.string().max(160).nullable(),
  DEstado: z.string().max(50).nullable(),
  Telefono: z.string().max(20).nullable(),
  Celular: z.string().max(20).nullable(),
  AtencionA: z.string().max(100).nullable(),
  Id_Paqueteria: z.number().int().min(0).max(255),
  Sucursal: z.string().max(20),
  RecogerEnSucursal: z.enum(["S", "N"]),
  FletesCalculados: z.number().int(),
});

/** pvpednombre: un texto bordado (o «MANGA CORTA»). */
export const PedidoNombreZ = z.strictObject({
  num_part: z.string().max(4),
  nombre: z.string().max(50),
  depto: z.string().max(50),
  cve_colorn: z.string().max(4),
  cve_letran: z.string().max(4),
  cve_colord: z.string().max(4),
  cve_letrad: z.string().max(4),
  texto3: z.string().max(50),
  cve_colort3: z.string().max(4),
  cve_letrat3: z.string().max(4),
});

/** pvpednommod (SP v4.3): liga un nombre de pvpednombre con su partida,
 *  como spu_Pedidos_Ins_Upd :1264-1305. num_part = consecutivo del nombre
 *  (4 dígitos), kit = la partida de pvpedmod (3), clave 13 + talla, cantidad =
 *  piezas con ese nombre, mc = manga corta. */
export const PedidoNombrePartidaZ = z.strictObject({
  num_part: z.string().regex(/^\d{4}$/),
  kit: NumPartZ,
  clave: z.string().max(15),
  talla: z.string().max(50),
  cantidad: z.number().int().positive(),
  mc: z.enum(["S", "N"]),
});

/** pvpeddigit: liga la partida DIGITALIZACIO con su logotipo. */
export const PedidoDigitZ = z.strictObject({
  num_part: NumPartZ,
  ref_logo: textoONull,
  logo: textoONull,
});

export const JsonPedidoPvZ = z.strictObject({
  general: GeneralPvZ,
  logotipos: z.array(LogotipoSalidaZ),
  pedidoEnc: PedidoEncZ,
  PedidoPartidas: z.array(PartidaSalidaZ),
  Pedlogos: z.array(PedlogoZ),
  PedidoObserv: PedidoObservZ,
  PedidoNombres: z.array(PedidoNombreZ),
  PedidoNombresPartidas: z.array(PedidoNombrePartidaZ),
  PedidoDigit: z.array(PedidoDigitZ),
});
export type JsonPedidoPv = z.infer<typeof JsonPedidoPvZ>;
