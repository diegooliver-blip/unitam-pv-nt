import { aLlavesDelSp, refDelResultado } from "@/lib/erp/pedido-pv/llaves-del-sp";
import { MENSAJE_DIGITALIZACION_SOLA } from "@/lib/digitalizacion-suelta";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import sql from "mssql";
import { z } from "zod";
import { cveIvaDeSucursal, tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { TOPE_DE_PUNTOS_DEL_NT } from "@/lib/erp/contorno-nt";
import { listasFueraDelPedido, type PrioridadDeCliente } from "@/lib/erp/listas-del-cliente";
import { ID_DE_LISTA_EN_ERP, listaValida } from "@/lib/precios";
import {
  SQL_CLASIFICACION_CON_MONTO,
  esCuentaDeMostrador,
  prioridadPorCompras,
} from "./consultas-clientes";
import { sanearMensaje, type ConfigSql } from "./config";
import { poolFirmeSql, type PoolFirme } from "./pool-firme";
import {
  copiarImagenRecodificada,
  subirImagenDeLogotipo,
  TOPE_CUERPO_BYTES,
  type ConfigImagen,
  type Recodificado,
} from "./logotipos-imagen";
import { darDeAltaAntesDelPedido, type AccesoAltaCliente } from "./alta-cliente";
import { conClaveDelCliente, MOTIVO_SIN_ALTA_DEL_CLIENTE } from "@/lib/cliente-nuevo-al-final";
import { MARCA_SUCURSAL_REAL, usuarioDeSesionFirmada } from "./sesion";

/* EL PEDIDO, AL PUNTO DE VENTA · `POST /erp/pedido-pv` (Diego, 2026-10-13:
 * «que si le presiono enviar pedido, se mande directamente al ERP»).
 *
 * La ÚNICA ruta del bridge que escribe en el ERP. Por eso, en este orden:
 *   1. Forma: zod estricto sobre lo que lee `Usp_InsPedidoPv` (docs/erp/…vivo.sql).
 *   2. Sucursal: la de quien inició sesión, si el ERP se la tiene asignada
 *      (`autorizar`; hasta el 2026-12-07 sólo PRUEBAS). Desde el SP v4.8
 *      (2026-12-09) el pedido queda en la sucursal que viaja en el JSON.
 *   3. MONTOS: nunca se creen. Cada precio contra UNITA..IV00108 (MXP, la lista
 *      del renglón), cada total = cantidad × precio, el IVA de la sucursal del pedido y la
 *      suma del encabezado. Una diferencia → 422 con el renglón y no se ejecuta.
 *   4. EXEC dbo.Usp_InsPedidoPv @json → serie, folio y ref_logo → cve_logo.
 *   5. Imágenes: cada JPG al PHP del ERP con la cve_logo que dio el SP
 *      (`logotipos-imagen.ts`). Un fallo aquí NO deshace el pedido: ya existe y
 *      se reporta `imagen: "error"`.
 * NO DOS VECES: la misma `idempotencia` regresa el resultado guardado (memoria
 * + %ProgramData%\unitam-bridge\pedidos-pv.jsonl, sobrevive reinicios), y dos
 * llamadas simultáneas comparten la misma promesa.
 *
 * Depurar: bitácora en pedidos-pv.jsonl (una línea por envío, sin datos del
 * cliente más allá de su clave); `[bridge] POST /erp/pedido-pv` en consola. */

export const SUCURSAL_DE_ENVIO = "PRUEBAS";
/** Varios JPG de 350 px (≤ 2 MB c/u en base64) más el JSON. */
export const TOPE_CUERPO_PEDIDO = TOPE_CUERPO_BYTES * 6;

const txt = (max: number) => z.string().trim().min(1).max(max);
const txtONull = (max: number) => z.string().trim().max(max).nullable().optional();
const num = z.number().finite();
const numPart = z
  .string()
  .regex(/^\d{3}$/, "num_part son 3 dígitos")
  .nullable()
  .optional();

/* TOPES DEL CUERPO (auditoría 2026-12-14). Un pedido no trae más de 999 piezas
 * por renglón (el mismo tope del contrato del servidor de la plataforma) y sus
 * listas tienen un largo razonable: un cuerpo armado a mano con 100 000 piezas
 * o miles de renglones se rechaza de forma, antes de tocar el ERP. */
export const CANTIDAD_MAXIMA = 999;
export const TOPES_DE_LISTAS = {
  logotipos: 60,
  partidas: 500,
  bordados: 1500,
  nombres: 3000,
  digitalizaciones: 60,
  imagenes: 60,
  hilos: 15,
} as const;

export const LogotipoZ = z.object({
  ref_logo: txt(10),
  descripcion: txt(60),
  ancho: z.union([z.string(), num]).nullable().optional(),
  alto: z.union([z.string(), num]).nullable().optional(),
  tamano: txtONull(80),
  cve_tamano: txtONull(15),
  codigo_digit: txtONull(1),
  cve_tipotela: txtONull(16),
  num_hilos: z.union([z.string(), num]).nullable().optional(),
  tipo_logo: txtONull(50),
  ITEMNMBR: txtONull(17),
  tieneImagen: z.union([z.literal(0), z.literal(1)]).optional(),
  autorizacion: z
    .object({ Celular: z.union([num, z.string()]).nullable(), Correo: z.string().nullable() })
    .partial()
    .optional(),
  hilos: z
    .array(z.object({ cve_color: txt(2), num: z.union([z.string(), num]) }).passthrough())
    .max(TOPES_DE_LISTAS.hilos)
    .optional(),
  /* SP v4 §5 (docs/erp/pedido-pv-contrato-v4.md). */
  observacion: z.string().nullable().optional(),
  /* SP v4.4: filas de pvuPuntContornoImgLogo (≤ 8, lienzo de 500; contorno-nt.ts).
   * Sin declararla, z.object la quitaba y el contorno nunca llegaba al SP. */
  contorno: z
    .array(
      z.object({
        LinIniX: z.number().int(),
        LinIniY: z.number().int(),
        LinFinX: z.number().int(),
        LinFinY: z.number().int(),
        Aro: num,
      }),
    )
    .max(TOPE_DE_PUNTOS_DEL_NT)
    .optional(),
});

const PartidaZ = z
  .object({
    clave: txt(15),
    talla: z.string().trim().max(50),
    cantidad: z.number().int().positive().max(CANTIDAD_MAXIMA),
    preciou: num,
    iva: num,
    total: num,
    cve_lp: txt(15),
    /* Nunca null (Diego, 2026-10-13): tienda = venta de mostrador, ALM PT =
     * venta de pedido, y entre las dos suman la cantidad del renglón. */
    cant_tienda: z.number().int().nonnegative(),
    cant_almpt: z.number().int().nonnegative(),
    num_part: numPart,
  })
  .refine((x) => x.cant_tienda + x.cant_almpt === x.cantidad, {
    message: "cant_tienda + cant_almpt debe ser la cantidad del renglón",
  });

export const PedlogoZ = z.object({
  clave: txt(15),
  cantidad: z.number().int().positive().max(CANTIDAD_MAXIMA),
  cve_lp: txt(15),
  preciou: num,
  total: num,
  iva: num,
  ref_logo: txtONull(10),
  logo: txtONull(15),
  cve_posic: txt(2),
  cve_linea: txt(2),
  cve_sublinea: txt(2),
  cve_logotipo: txt(15),
  cve_gpo_gp: txtONull(15),
  num_part: numPart,
  /* v4 del SP: logo de otra sucursal que se recodifica a la del pedido. */
  recodificar: z.union([z.literal(0), z.literal(1)]).optional(),
  sucursal_logo: txtONull(15),
  /* v4.5: contorno re-recortado del original de la recodificación (opción B). */
  contorno: z
    .array(
      z.object({
        LinIniX: z.number().int(),
        LinIniY: z.number().int(),
        LinFinX: z.number().int(),
        LinFinY: z.number().int(),
        Aro: num,
      }),
    )
    .max(TOPE_DE_PUNTOS_DEL_NT)
    .optional(),
  /* v4.2: texto bordado (LG006A/LG007A) → pvPedKitLog.ruta, los renglones de
   * pvpednombre que cobra («1», «12», «23»…); "" en un logotipo. Su precio se
   * verifica contra IV00108 como cualquier Pedlogo (cve_logotipo × lista). */
  ruta: z
    .string()
    .regex(/^[123]{0,3}$/)
    .optional(),
});

/* SP v4 §2-§4: z.object quitaría las llaves que no declara, así que los nodos
 * nuevos se declaran aquí (opcionales: el SP v4 es compatible hacia atrás). */
const ObservZ = z
  .object({
    observaciones: z.string().nullable(),
    Id_Paqueteria: z.number().int().min(0).max(255),
    RecogerEnSucursal: z.enum(["S", "N"]),
  })
  .passthrough();
const NombreZ = z.object({ num_part: z.string().max(4), nombre: z.string().max(50) }).passthrough();
/* SP v4.3: liga nombre <-> partida (pvpednommod). */
const NombrePartidaZ = z
  .object({
    num_part: z.string().regex(/^\d{4}$/),
    kit: numPart,
    clave: txt(15),
    talla: txt(50),
    cantidad: z.number().int().positive().max(CANTIDAD_MAXIMA),
    mc: z.enum(["S", "N"]),
  })
  .passthrough();
const DigitZ = z
  .object({ num_part: numPart, ref_logo: txtONull(10), logo: txtONull(20) })
  .passthrough();

export const JsonPedidoPvZ = z.object({
  general: z.object({
    cve_sucursal: txt(15),
    cve_cte: txt(15),
    agente: txt(45),
    qgenera: txt(15),
  }),
  logotipos: z.array(LogotipoZ).max(TOPES_DE_LISTAS.logotipos),
  pedidoEnc: z.object({
    mc: txt(1),
    plazo: txt(30),
    subtotal: num,
    iva: num,
    total: num,
    id_direccion: txtONull(2),
    cve_lp: txt(15),
    cve_iva: txt(5),
    monto_apartado: num,
    fechaent: z.string().regex(/^\d{8}$/, "fechaent va como yyyymmdd"),
    cve_entrega: txt(2),
    super_fast: z.enum(["S", "N"]).optional(),
    /* SP v4.6 → pvpedidos.Id_Origen; 6 = «PvIA» (pv_cat_origenes). */
    id_origen: z.literal(6).optional(),
    /* v4.7 del SP (bitácora CIE-01): Id_Prospecto = 0 y EquipoGen (varchar 25). */
    id_prospecto: z.literal(0).optional(),
    equipo_gen: z.string().max(25).optional(),
  }),
  PedidoPartidas: z.array(PartidaZ).min(1).max(TOPES_DE_LISTAS.partidas),
  Pedlogos: z.array(PedlogoZ).max(TOPES_DE_LISTAS.bordados),
  PedidoObserv: ObservZ.optional(),
  PedidoNombres: z.array(NombreZ).max(TOPES_DE_LISTAS.nombres).optional(),
  PedidoNombresPartidas: z.array(NombrePartidaZ).max(TOPES_DE_LISTAS.nombres).optional(),
  PedidoDigit: z.array(DigitZ).max(TOPES_DE_LISTAS.digitalizaciones).optional(),
});
export type JsonPedidoPv = z.infer<typeof JsonPedidoPvZ>;

export const CuerpoPedidoPvZ = z.object({
  idempotencia: z.string().trim().min(8).max(100),
  json: JsonPedidoPvZ,
  imagenes: z
    .array(z.object({ ref_logo: txt(10), jpg: z.string().min(1) }))
    .max(TOPES_DE_LISTAS.imagenes)
    .default([]),
  /** Cliente nuevo: parámetros de spu_GuardaCliente; la forma fina la valida
   *  `bridge/alta-cliente.ts` (AltaClienteNtZ). */
  clienteNuevo: z.unknown().optional(),
  /** La sesión firmada de quien levanta (`bridge/sesion.ts`, `firmarSesion`). */
  sesion: z.string().max(600).optional(),
});
export type CuerpoPedidoPv = z.infer<typeof CuerpoPedidoPvZ>;

export type LogoEnviado = {
  ref_logo: string;
  cve_logo: string;
  imagen: "subida" | "simulada" | "sin-imagen" | "error";
  detalle?: string;
};
export type RespuestaPedidoPv =
  | {
      ok: true;
      repetido: boolean;
      serie: string;
      folio: number;
      folioLargo: string;
      logos: LogoEnviado[];
      /** Cliente nuevo: la clave con la que quedó dado de alta en el NT. */
      cliente?: { clave: string; alta: "real" | "ensayo" | "repetido" };
      /** v4: logo original de otra sucursal -> clave nueva en la del pedido, y su imagen copiada. */
      recodificados?: (Recodificado & {
        imagen: "copiada" | "simulada" | "error";
        detalle?: string;
      })[];
      /** El EXEC se cortó y el pedido se encontró después LEYENDO pvpedidos
       *  (`resolverDudoso`): serie y folio son los del ERP, pero las claves de
       *  sus logotipos nuevos no se conocen y sus imágenes no se subieron. */
      resueltoPorLectura?: true;
    }
  | {
      ok: false;
      error: {
        tipo:
          | "validacion"
          | "sesion"
          | "sucursal"
          | "montos"
          | "posiciones"
          | "logotipo"
          | "existencia"
          | "sql"
          | "imagen"
          | "cliente"
          | "dudoso";
        mensaje: string;
        detalles?: string[];
      };
    };
export type SalidaPedidoPv = { status: number; cuerpo: RespuestaPedidoPv };
/** `POST /erp/pedido-pv/revisar`: pasó la revisión, o el MISMO rechazo que daría el envío. */
export type SalidaRevisionPv = {
  status: number;
  cuerpo: { ok: true; revisado: true } | Extract<RespuestaPedidoPv, { ok: false }>;
};

const falla = (
  status: number,
  tipo: Extract<RespuestaPedidoPv, { ok: false }>["error"]["tipo"],
  mensaje: string,
  detalles?: string[],
): SalidaPedidoPv => ({
  status,
  cuerpo: { ok: false, error: { tipo, mensaje, ...(detalles?.length ? { detalles } : {}) } },
});

/* ── Puro: forma, sucursal y montos ─────────────────────────────────────── */

export function validarForma(
  crudo: unknown,
): { ok: true; datos: CuerpoPedidoPv } | { ok: false; salida: SalidaPedidoPv } {
  const p = CuerpoPedidoPvZ.safeParse(crudo);
  if (p.success) return { ok: true, datos: p.data };
  return {
    ok: false,
    salida: falla(
      400,
      "validacion",
      "El pedido no tiene la forma que espera el punto de venta.",
      p.error.issues.slice(0, 12).map((i) => `${i.path.join(".")}: ${i.message}`),
    ),
  };
}

/** Lo que `autorizar` lee de un envío: lo comparten el pedido y la solicitud
 *  de logotipo sin pedido (`bridge/solicitud-logotipo.ts`). */
export type ParaAutorizar = Pick<JsonPedidoPv, "general" | "logotipos" | "Pedlogos">;

/** C41 (comentario 12 de sucursal, 2026-12-21): una digitalización sola NO es
 *  un pedido; nace como solicitud de logotipo (`POST /erp/solicitud-logotipo`). */
export { MENSAJE_DIGITALIZACION_SOLA };
export const esSoloDigitalizacion = (j: Pick<JsonPedidoPv, "PedidoPartidas">): boolean =>
  j.PedidoPartidas.length > 0 &&
  j.PedidoPartidas.every((p) => articuloDePartida(p).startsWith("DIGIT"));

export function validarSucursal(j: Pick<JsonPedidoPv, "general">): SalidaPedidoPv | null {
  const suc = j.general.cve_sucursal.trim().toUpperCase();
  return suc === SUCURSAL_DE_ENVIO
    ? null
    : falla(
        403,
        "sucursal",
        `Por ahora sólo se mandan pedidos a la sucursal ${SUCURSAL_DE_ENVIO} (llegó «${suc}»).`,
      );
}

/** El artículo de IV00108 de una partida: modelo + talla (DIGITALIZACIO + N =
 *  DIGITALIZACION, igual que el ERP). */
export const articuloDePartida = (p: { clave: string; talla: string }) =>
  `${p.clave.trim()}${p.talla.trim()}`.toUpperCase();
export const llavePrecio = (articulo: string, lista: string) =>
  `${articulo.trim().toUpperCase()}|${lista.trim().toUpperCase()}`;

/** Los (artículo, lista) cuyo precio hay que leer del ERP. */
export function preciosQueHacenFalta(j: JsonPedidoPv): { articulo: string; lista: string }[] {
  const m = new Map<string, { articulo: string; lista: string }>();
  for (const p of j.PedidoPartidas) {
    const a = articuloDePartida(p);
    m.set(llavePrecio(a, p.cve_lp), { articulo: a, lista: p.cve_lp.trim().toUpperCase() });
  }
  for (const k of j.Pedlogos) {
    const a = k.cve_logotipo.trim().toUpperCase();
    m.set(llavePrecio(a, k.cve_lp), { articulo: a, lista: k.cve_lp.trim().toUpperCase() });
  }
  return [...m.values()];
}

const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;
const cerca = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol + 1e-9;
const $ = (x: number) => x.toFixed(2);

/** Lista de diferencias (vacía = los montos cuadran con el ERP). */
/* PEDIDO FAST (Diego, 2026-11-24) · el recargo SuperFast va DENTRO del precio
 * unitario, como lo graba el NT: `spu_Pedidos_Precios_Logos_SuperFast` (bordado
 * = UOMPRICE + pvPrecioSF del IdTamano de pvcatborimp) y
 * `spu_Pedidos_ObtenerListaPreciosSF` (DIGITALIZACION = UOMPRICE + pvPrecioSF
 * IdTamano 9). Pedidos reales con paquete 'S' (SELECT 2026-11-24): LG001A
 * MENUDEO 73.27 = 38.79 + 34.48, MED MAYORE 68.96 = 34.48 + 34.48;
 * DIGITALIZACIO 181.03 = 137.93 + 43.10. Con el pedido marcado Fast, el bridge
 * acepta el precio de lista o el de lista + el recargo que el ERP le da a ESE
 * artículo (nunca otro monto). Los artículos sin recargo (textos LG006A/LG007A,
 * prendas) siguen sólo a precio de lista. */
export function articulosConRecargoPosible(j: JsonPedidoPv): string[] {
  if (j.pedidoEnc.super_fast !== "S") return [];
  const s = new Set<string>();
  for (const k of j.Pedlogos) s.add(k.cve_logotipo.trim().toUpperCase());
  for (const p of j.PedidoPartidas) {
    const a = articuloDePartida(p);
    if (a.startsWith("DIGITALIZ")) s.add(a);
  }
  return [...s];
}

/* TODO LOGOTIPO NUEVO VIAJA CON SU DIGITALIZACIÓN COBRADA (auditoría 2026-12-14).
 * Regla del ERP: «no se pueden agregar más logos que la cantidad de
 * digitalizaciones cobrada» (`Unitam.UI/Facturas/UscLogos.cs:130-148`,
 * conocimiento/negocio/reglas-del-erp.md:137; la digitalización es la partida
 * de servicio cuyo SKU empieza con DIGIT, conocimiento/negocio/digitalizacion.md
 * regla 1). El NT la registra como UN renglón DIGITALIZACIO con cantidad = N
 * logos (Sistemas, 2026-10-23). Un cuerpo armado a mano podía dar de alta un
 * logotipo sin pagar su digitalización.
 *
 * HUECO DECLARADO: que `cve_logotipo` (LG00xx) corresponda al TAMAÑO medido
 * del logotipo NO se revisa aquí. El escalón cobrado lo decide la plataforma
 * («el nombre del escalón cobrado manda; la medida sólo cuando no lo hay»,
 * src/lib/erp/pedido-pv/logotipos.ts) y esa tabla medida→escalón no tiene una
 * sola cita del ERP con la que el bridge pueda contradecirla sin rechazar
 * pedidos legítimos. Sí se revisa que la clave exista y cueste lo que dice
 * IV00108 en la lista del cliente. */
export function digitalizacionesFaltantes(j: JsonPedidoPv): string[] {
  const nuevos = j.logotipos.length;
  if (nuevos === 0) return [];
  const cobradas = j.PedidoPartidas.reduce(
    (a, p) => a + (articuloDePartida(p).startsWith("DIGIT") ? p.cantidad : 0),
    0,
  );
  return cobradas >= nuevos
    ? []
    : [
        `El pedido da de alta ${nuevos} logotipo(s) nuevo(s) y cobra ${cobradas} digitalización(es): cada logotipo nuevo lleva la suya.`,
      ];
}

export function diferenciasDeMontos(
  j: JsonPedidoPv,
  precios: ReadonlyMap<string, number>,
  /** Recargo SuperFast sin IVA por artículo (pvPrecioSF); sólo cuenta si el
   *  pedido viaja con `super_fast` 'S'. */
  recargosFast: ReadonlyMap<string, number> = new Map(),
): string[] {
  const out: string[] = [];
  /* IVA: la tasa que el ERP le tiene a la sucursal que VIAJA en el pedido
   * (`general.cve_sucursal`; Diego, 2026-12-07 — antes 16 % fijo). */
  const suc = j.general.cve_sucursal;
  const tasaIva = tasaIvaDeSucursal(suc).tasa;
  const pct = `${Math.round(tasaIva * 100)} % (${suc.trim().toUpperCase()})`;
  const fast = j.pedidoEnc.super_fast === "S";
  const renglon = (
    que: string,
    articulo: string,
    lista: string,
    r: { cantidad: number; preciou: number; total: number; iva: number },
  ) => {
    const erp = precios.get(llavePrecio(articulo, lista));
    if (erp == null) out.push(`${que}: ${articulo} no tiene precio en la lista ${lista} del ERP`);
    else if (!cerca(r.preciou, erp, 0.01)) {
      const sf = fast ? (recargosFast.get(articulo.trim().toUpperCase()) ?? 0) : 0;
      if (!(sf > 0 && cerca(r.preciou, r2(erp + sf), 0.01)))
        out.push(
          `${que}: ${articulo} cuesta ${$(erp)} en ${lista}${sf > 0 ? ` (${$(r2(erp + sf))} con Fast)` : ""}, llegó ${$(r.preciou)}`,
        );
    }
    const total = r2(r.cantidad * r.preciou);
    if (!cerca(r.total, total, 0.01))
      out.push(`${que}: total ${$(r.total)} ≠ ${r.cantidad} × ${$(r.preciou)} = ${$(total)}`);
    if (!cerca(r.iva, r.total * tasaIva, 0.01))
      out.push(`${que}: IVA ${r.iva} ≠ ${pct} de ${$(r.total)}`);
  };
  j.PedidoPartidas.forEach((p, i) =>
    renglon(`PedidoPartidas[${i}]`, articuloDePartida(p), p.cve_lp, p),
  );
  j.Pedlogos.forEach((k, i) => renglon(`Pedlogos[${i}]`, k.cve_logotipo, k.cve_lp, k));

  const e = j.pedidoEnc;
  const suma = r2(
    j.PedidoPartidas.reduce((a, p) => a + p.total, 0) + j.Pedlogos.reduce((a, k) => a + k.total, 0),
  );
  if (!cerca(e.subtotal, suma, 0.02))
    out.push(`pedidoEnc.subtotal ${$(e.subtotal)} ≠ suma de renglones ${$(suma)}`);
  if (!cerca(e.iva, e.subtotal * tasaIva, 0.02))
    out.push(`pedidoEnc.iva ${e.iva} ≠ ${pct} de ${$(e.subtotal)}`);
  if (e.cve_iva.trim() !== cveIvaDeSucursal(suc))
    out.push(`pedidoEnc.cve_iva «${e.cve_iva}» ≠ «${cveIvaDeSucursal(suc)}», la tasa de ${pct}`);
  if (!cerca(e.total, e.subtotal + e.iva, 0.02))
    out.push(`pedidoEnc.total ${$(e.total)} ≠ subtotal + IVA ${$(e.subtotal + e.iva)}`);
  if (e.monto_apartado < 0 || e.monto_apartado > e.total + 0.02)
    out.push(`pedidoEnc.monto_apartado ${$(e.monto_apartado)} fuera de 0…${$(e.total)}`);
  return out;
}

/* ── Las listas del cliente (auditoría 2026-11-12) ──────────────────────────
 * `diferenciasDeMontos` sólo compara el precio con IV00108 para la lista que
 * llega; un cuerpo armado a mano (por el buzón, que no revisa nada) podía mandar
 * DISTRIBUIDOR o MAYOREO para un cliente de mostrador. Aquí se aplica la MISMA
 * regla que `levantarPedido` (`listasFueraDelPedido`, prioridad del ERP), y una
 * lista que la plataforma no conoce no pasa (listaValida la volvería MENUDEO). */
export type ClasificacionDelCliente = {
  prioridad: PrioridadDeCliente;
  distribuidorAutorizado: boolean;
};
/** `SQL_CLASIFICACION` con el subtotal del pedido en `fncClasifCli` (la de las
 *  listas del selector lo llama con 0: todavía no hay pedido). */
export const SQL_CLASIFICACION_DEL_PEDIDO = SQL_CLASIFICACION_CON_MONTO;
/** La prioridad del guardado: lo que diga `fncClasifCli`, que sólo sube; si no
 *  contestó, CUSTPRIORITY. Nunca menos que CUSTPRIORITY. */
export function prioridadDelGuardado(
  gp: number | null | undefined,
  clasif: number | null | undefined,
  porCompras?: number | null,
): PrioridadDeCliente {
  const n = [gp, clasif, porCompras]
    .map((x) => (x == null ? null : Number(x)))
    .filter((x): x is number => x != null && Number.isFinite(x));
  return n.length ? Math.max(...n) : null;
}
const listaConocida = (x: string): boolean => {
  const t = x.trim().toUpperCase();
  return t === "MENUDEO" || listaValida(t) !== "MENUDEO";
};
export function listasNoPermitidas(j: JsonPedidoPv, cliente: ClasificacionDelCliente): string[] {
  const prenda = [j.pedidoEnc.cve_lp, ...j.PedidoPartidas.map((p) => p.cve_lp)];
  const bordado = j.Pedlogos.map((k) => k.cve_lp);
  const out: string[] = [];
  for (const l of new Set([...prenda, ...bordado].map((x) => x.trim().toUpperCase())))
    if (!listaConocida(l)) out.push(`La lista ${l} no es una lista de precios de la plataforma`);
  if (out.length) return out;
  return listasFueraDelPedido(
    { prenda, bordado },
    cliente.prioridad,
    cliente.distribuidorAutorizado,
    /* La sucursal del PEDIDO: el bridge no tiene sesión propia y sin esto
     * juzgaba todo en NORTE (FL DISTRIBUIDOR de FORTLAUDER salía rechazada). */
    j.general?.cve_sucursal,
  ).map(
    (f) =>
      `Lista ${ID_DE_LISTA_EN_ERP[listaValida(f.lista)]} en ${f.elemento === "bordado" ? "el bordado" : "la prenda"}: ${f.motivo}`,
  );
}

/* ── Posiciones (Diego, 2026-10-20) ────────────────────────────────────────
 * «Las posiciones que se mandan hacia el NT no son las correctas.» PB 10572
 * llevó claves de camisa a una bata, una gorra y un overol: `Usp_InsPedidoPv`
 * inserta lo que llega. El NT sólo ofrece las de la clase de la prenda
 * (`Spu_RegionesPrendaPosic_Sel`: `pt.Id_Clase = @pClase`); aquí se revisa lo
 * mismo contra el ERP vivo antes de escribir. */
export type PosicionDeBordado = { modelo: string; linea: string; sublinea: string; posic: string };
export function posicionesDelPedido(j: JsonPedidoPv): PosicionDeBordado[] {
  const m = new Map<string, PosicionDeBordado>();
  for (const k of j.Pedlogos) {
    const x = {
      modelo: k.clave.trim().toUpperCase(),
      linea: k.cve_linea.trim(),
      sublinea: k.cve_sublinea.trim(),
      posic: k.cve_posic.trim().toUpperCase(),
    };
    m.set(`${x.modelo}|${x.linea}${x.sublinea}${x.posic}`, x);
  }
  return [...m.values()];
}

/* ── C47 · una posición, un bordado (comentario 18, 2026-12-21) ─────────────
 * Espejo de `contrato.ts` (superRefine de `EsquemaRenglon`): dos renglones de
 * `Pedlogos` en el MISMO `num_part` y la MISMA posición (línea+sublínea+posic)
 * con logotipos DISTINTOS son dos bordados encimados. El mismo logotipo
 * repetido no se juzga aquí (un texto puede viajar en más de un renglón). */
export function posicionesRepetidas(j: Pick<JsonPedidoPv, "Pedlogos">): string[] {
  const visto = new Map<string, string>();
  const out = new Set<string>();
  for (const k of j.Pedlogos) {
    const pos = `${k.cve_linea.trim()}${k.cve_sublinea.trim()}${k.cve_posic.trim().toUpperCase()}`;
    const llave = `${k.num_part}|${pos}`;
    const quien = `${(k.ref_logo ?? "").trim()}|${(k.logo ?? "").trim()}|${k.cve_logotipo.trim()}`;
    const antes = visto.get(llave);
    if (antes !== undefined && antes !== quien) out.add(`${pos} (partida ${k.num_part})`);
    else visto.set(llave, quien);
  }
  return [...out];
}

/* ── Logotipos que ya existen (auditoría 2026-12-09, SP v4.8) ───────────────
 * `Usp_InsPedidoPv` graba `pedidoLogos[].logo` como llegue (:784) y recodifica
 * lo que traiga `recodificar` 1 aunque el original sea de la misma tienda
 * (:603-624, clave duplicada). Con la sucursal ya REAL se comprueba antes de
 * escribir, contra `pvcatlogotipos (cve_logo, cve_sucursal)`:
 *   · sin recodificar → el logotipo existe en la sucursal del pedido;
 *   · con recodificar → el original existe en `sucursal_logo` (la condición de
 *     :621-624 y :633-637); puede ser la misma del pedido: recodificación por
 *     cambio de tamaño o de hilos.
 * No se juzga el renglón de un logotipo NUEVO (`ref_logo` de `logotipos[]`) ni
 * el de un texto bordado, que viaja con `logo` = su `cve_logotipo` (LG006A…). */
export type LogotipoDelCatalogo = { logo: string; sucursal: string };
export const llaveDeLogotipo = (logo: string, sucursal: string) =>
  `${logo.trim().toUpperCase()}|${sucursal.trim().toUpperCase()}`;
type LogotipoPorRevisar = LogotipoDelCatalogo & { recodificar: boolean };
function logotiposPorRevisar(j: JsonPedidoPv): LogotipoPorRevisar[] {
  const suc = j.general.cve_sucursal.trim().toUpperCase();
  const nuevos = new Set(j.logotipos.map((l) => l.ref_logo.trim().toUpperCase()));
  const delPedido = j.Pedlogos.filter((k) => {
    const logo = (k.logo ?? "").trim().toUpperCase();
    if (!logo || logo === k.cve_logotipo.trim().toUpperCase()) return false;
    return !nuevos.has((k.ref_logo ?? "").trim().toUpperCase());
  });
  /* El SP recodifica por clave (@recod, GROUP BY logo): si un renglón la marca,
   * todos los de esa clave salen con la clave nueva. */
  const recod = new Set(
    delPedido.filter((k) => k.recodificar === 1).map((k) => k.logo!.trim().toUpperCase()),
  );
  const m = new Map<string, LogotipoPorRevisar>();
  for (const k of delPedido) {
    const logo = k.logo!.trim().toUpperCase();
    const recodificar = recod.has(logo);
    if (recodificar && k.recodificar !== 1) continue;
    const sucursal = recodificar ? (k.sucursal_logo ?? "").trim().toUpperCase() : suc;
    m.set(llaveDeLogotipo(logo, sucursal), { logo, sucursal, recodificar });
  }
  return [...m.values()];
}
/** Lo que hay que leer de `pvcatlogotipos` para juzgar el pedido. */
export function logotiposQueHayQueLeer(j: JsonPedidoPv): LogotipoDelCatalogo[] {
  return logotiposPorRevisar(j)
    .filter((x) => x.sucursal)
    .map(({ logo, sucursal }) => ({ logo, sucursal }));
}
/** Los rechazos, uno por logotipo (vacío = todos valen). `existentes` son las
 *  llaves (`llaveDeLogotipo`) que `pvcatlogotipos` sí tiene. */
export function logotiposFueraDeSucursal(
  j: JsonPedidoPv,
  existentes: ReadonlySet<string>,
): string[] {
  const suc = j.general.cve_sucursal.trim().toUpperCase();
  const out: string[] = [];
  for (const x of logotiposPorRevisar(j)) {
    const esta = existentes.has(llaveDeLogotipo(x.logo, x.sucursal));
    if (!x.recodificar) {
      if (!esta)
        out.push(
          `El logotipo ${x.logo} no está dado de alta en la sucursal ${suc}. Quítalo del bordado y vuelve a elegirlo en los logotipos del cliente.`,
        );
    } else if (!x.sucursal)
      out.push(
        `El logotipo ${x.logo} viene de otra sucursal pero no dice de cuál. Quítalo del bordado y vuelve a elegirlo en los logotipos del cliente.`,
      );
    /* RECODIFICAR DESDE LA MISMA SUCURSAL SÍ VALE (2026-12-15): es la
     * «recodificación por cambio» (Diego, 2026-10-23: otro tamaño u otros
     * hilos sobre un logotipo que ya existe es una NUEVA recodificación,
     * `recodificacion-por-cambio.ts`). Del 9 al 15-dic se rechazaba como «no
     * se copia a sí misma» y el pedido moría después de la firma. La marca
     * equivocada de un logotipo propio ya no nace: la tablet la deriva al
     * armar (`recodificacionAlArmar`). Sólo se exige que el original exista. */
    else if (!esta)
      out.push(
        `El logotipo ${x.logo} no existe en la sucursal ${x.sucursal}, de donde se iba a copiar. Quítalo del bordado y vuelve a elegirlo en los logotipos del cliente.`,
      );
  }
  return out;
}

/* ── Descontinuados (SP :320-326) ───────────────────────────────────────────
 * Lo que cada SKU le pide a ALM PT: el SKU es clave + talla recortadas (:243) y
 * lo solicitado, la suma de `cant_almpt` (:244, :278-282). */
export type PedidoAlAlmacen = { sku: string; solicitado: number };
export type DescontinuadoSinExistencia = PedidoAlAlmacen & { disponible: number };
export function pedidoAlAlmacen(j: JsonPedidoPv): PedidoAlAlmacen[] {
  const m = new Map<string, number>();
  for (const p of j.PedidoPartidas) {
    const sku = `${p.clave.trim()}${p.talla.trim()}`;
    m.set(sku, (m.get(sku) ?? 0) + p.cant_almpt);
  }
  return [...m].map(([sku, solicitado]) => ({ sku, solicitado }));
}

/* ── Acceso al ERP (inyectable para probar sin base) ────────────────────── */

export type ResultadoSp = {
  serie: string;
  folio: number;
  mapa: Map<string, string>;
  /** Tercer recordset del SP v4 (vacío si no hubo recodificación). */
  recodificados?: Recodificado[];
};
export interface AccesoPedidoPv {
  precios(items: { articulo: string; lista: string }[]): Promise<Map<string, number>>;
  /** Recargo SuperFast sin IVA (pvPrecioSF) por artículo; sin él, un pedido
   *  Fast sólo pasa a precio de lista. Opcional para los accesos de prueba. */
  recargosFast?(articulos: string[]): Promise<Map<string, number>>;
  /** Las posiciones de bordado que el ERP NO tiene para la clase de su prenda
   *  (vacío = todas valen). Opcional para los accesos de prueba. */
  posicionesInvalidas?(items: PosicionDeBordado[]): Promise<string[]>;
  /** Prioridad del cliente en el ERP (RM00101.CUSTPRIORITY) y si su RFC es
   *  distribuidor autorizado. Sin ficha (cliente nuevo) → prioridad null. */
  clasificacion?(
    clave: string,
    sucursal?: string,
    /** Subtotal del pedido: `fncClasifCli` lo suma a las ventas de 6 meses. */
    monto?: number,
  ): Promise<ClasificacionDelCliente>;
  /** Lo que el ERP dice HOY de quien levanta, de la sucursal y del vendedor
   *  (`pvcatusuarios`, `pvcatusu_suc`, `pvcatsucfolio`), y si el
   *  `Usp_InsPedidoPv` instalado ya escribe en la sucursal que se le manda. */
  identidad?(usuario: string, sucursal: string, agente: string): Promise<IdentidadEnElErp>;
  /** De los (logotipo, sucursal) que se le preguntan, las llaves
   *  (`llaveDeLogotipo`) que `pvcatlogotipos` sí tiene. Sólo lectura. */
  logotiposDelCatalogo?(items: LogotipoDelCatalogo[]): Promise<Set<string>>;
  /** Los SKU descontinuados que piden a ALM PT más de lo que hay, con la
   *  condición de `Usp_InsPedidoPv` :320 (vacío = ninguno). Sólo lectura. */
  descontinuadosSinExistencia?(items: PedidoAlAlmacen[]): Promise<DescontinuadoSinExistencia[]>;
  /** Los pedidos de la plataforma (Id_Origen 6) que `pvpedidos` tiene de esa
   *  sucursal, persona y cliente, generados en los últimos `segundos`.
   *  Sólo lectura: con esto se resuelve un pedido dudoso (`resolverDudoso`). */
  pedidosRecientes?(b: BusquedaDePedido): Promise<PedidoEncontrado[]>;
  ejecutar(json: string): Promise<ResultadoSp>;
}

export type BusquedaDePedido = {
  sucursal: string;
  qgenera: string;
  cve_cte: string;
  segundos: number;
};
export type PedidoEncontrado = { serie: string; folio: number; total: number };

export type IdentidadEnElErp = {
  usuarioActivo: boolean;
  sucursalConSerie: boolean;
  usuarioEnSucursal: boolean;
  agenteActivo: boolean;
  agenteEnSucursal: boolean;
  spConSucursalReal: boolean;
  /** `pvcatsucfolio` tipo 'L' con serie (SP :155-163). Opcional: un acceso que
   *  no lo lee no lo juzga. */
  sucursalConSerieDeLogotipos?: boolean;
};

const SQL_IDENTIDAD = `
SELECT
  (SELECT COUNT(*) FROM pvcatusuarios WHERE cve_usuario = @u AND status = 'S') AS usuario_activo,
  (SELECT COUNT(*) FROM pvcatsucfolio WHERE cve_sucursal = @s AND tipo_docto = 'P'
      AND NULLIF(LTRIM(RTRIM(serie)), '') IS NOT NULL) AS sucursal_con_serie,
  (SELECT COUNT(*) FROM pvcatusu_suc WHERE cve_usuario = @u AND cve_sucursal = @s) AS usuario_en_sucursal,
  (SELECT COUNT(*) FROM pvcatusuarios WHERE cve_usuario = @a AND status = 'S' AND agente = 'S') AS agente_activo,
  (SELECT COUNT(*) FROM pvcatusu_suc WHERE cve_usuario = @a AND cve_sucursal = @s) AS agente_en_sucursal,
  (SELECT COUNT(*) FROM pvcatsucfolio WHERE cve_sucursal = @s AND tipo_docto = 'L'
      AND NULLIF(LTRIM(RTRIM(serie)), '') IS NOT NULL) AS sucursal_con_serie_logo,
  CASE WHEN OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv')) IS NULL THEN NULL
    WHEN OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv')) LIKE '%${MARCA_SUCURSAL_REAL}%'
    THEN 1 ELSE 0 END AS sp_real`;

/** `spu_Agentes_Sucursal_Lkp` (y `Usp_InsPedidoPv` :200-209): estos dos sólo
 *  son vendedores en estas dos sucursales. */
const AGENTES_SOLO_DE_MATRIZ = ["DISTPEDIDOS", "JBARRIOS"];
const SUCURSALES_DE_ESOS_AGENTES = ["MATRIZ", "PRUEBAS"];

export class AccesoPedidoPvSql implements AccesoPedidoPv {
  /** Pool de escritura propio que se tira y reconecta solo (bridge/pool-firme.ts). */
  readonly firme: PoolFirme<sql.ConnectionPool>;
  constructor(cfg: ConfigSql) {
    this.firme = poolFirmeSql(cfg, 2, "pedido-pv");
  }

  async precios(items: { articulo: string; lista: string }[]): Promise<Map<string, number>> {
    const m = new Map<string, number>();
    if (!items.length) return m;
    const r = await this.firme.leer((pool) => {
      const req = pool.request();
      const arts = [...new Set(items.map((i) => i.articulo))];
      const listas = [...new Set(items.map((i) => i.lista))];
      arts.forEach((a, i) => req.input(`a${i}`, sql.VarChar(31), a));
      listas.forEach((l, i) => req.input(`l${i}`, sql.VarChar(11), l));
      return req.query<{ i: string; l: string; p: number }>(
        `SELECT RTRIM(ITEMNMBR) AS i, RTRIM(PRCLEVEL) AS l, MIN(UOMPRICE) AS p
         FROM UNITA..IV00108 WITH (NOLOCK)
        WHERE CURNCYID = 'MXP' AND UOMPRICE > 0
          AND RTRIM(ITEMNMBR) IN (${arts.map((_, i) => `@a${i}`).join(",")})
          AND RTRIM(PRCLEVEL) IN (${listas.map((_, i) => `@l${i}`).join(",")})
        GROUP BY RTRIM(ITEMNMBR), RTRIM(PRCLEVEL)`,
      );
    });
    for (const f of r.recordset) m.set(llavePrecio(f.i, f.l), Number(f.p));
    return m;
  }

  /** pvPrecioSF por artículo, con la condición de
   *  `spu_Pedidos_Precios_Logos_SuperFast` (NT-ventas, BD/Stored Procedures)
   *  para los bordados y IdTamano 9 para DIGITALIZACION
   *  (`spu_Pedidos_ObtenerListaPreciosSF`). Sólo SELECT. */
  async recargosFast(articulos: string[]): Promise<Map<string, number>> {
    const m = new Map<string, number>();
    if (!articulos.length) return m;
    const r = await this.firme.leer((pool) => {
      const req = pool.request();
      articulos.forEach((a, i) => req.input(`a${i}`, sql.VarChar(31), a));
      const lista = articulos.map((_, i) => `@a${i}`).join(",");
      return req.query<{ i: string; p: number }>(
        `SELECT RTRIM(pv.cve_logotipo) AS i, MAX(ISNULL(sf.Precio, 0)) AS p
         FROM pvcatborimp pv WITH (NOLOCK)
         LEFT JOIN pvPrecioSF sf WITH (NOLOCK) ON sf.IdTamano = pv.IdTamano
        WHERE RTRIM(pv.cve_logotipo) IN (${lista})
          AND ((pv.activo = 'S' AND pv.Nombre_depto = 'N' AND pv.TIPO NOT IN ('D', 'P'))
               OR (pv.IdTamano IN (5, 6)) AND pv.IdTamano IS NOT NULL
                  AND pv.cve_logotipo <> 'LG020A' AND pv.activo = 'S' AND pv.IdTamano <> 1)
        GROUP BY RTRIM(pv.cve_logotipo)
       UNION ALL
       SELECT 'DIGITALIZACION', MAX(Precio) FROM pvPrecioSF WITH (NOLOCK) WHERE IdTamano = 9`,
      );
    });
    for (const f of r.recordset) m.set(f.i.trim().toUpperCase(), Number(f.p ?? 0));
    return m;
  }

  /** La misma lectura que la API v1 usa para las listas del cliente. */
  async identidad(usuario: string, sucursal: string, agente: string): Promise<IdentidadEnElErp> {
    const r = await this.firme.leer((pool) =>
      pool
        .request()
        .input("u", sql.VarChar(15), usuario)
        .input("s", sql.VarChar(15), sucursal)
        .input("a", sql.VarChar(15), agente.slice(0, 15))
        .query<Record<string, number>>(SQL_IDENTIDAD),
    );
    const f = r.recordset[0];
    /* Sin fila o sin poder leer la definición del SP NO es «todavía fija
     * PRUEBAS»: es no saber, y no se decide nada con eso. */
    if (!f || f["sp_real"] == null)
      throw new Error("No se pudo leer del ERP si Usp_InsPedidoPv ya guarda en la sucursal real");
    const si = (k: string) => Number(f[k] ?? 0) > 0;
    return {
      sucursalConSerieDeLogotipos: si("sucursal_con_serie_logo"),
      usuarioActivo: si("usuario_activo"),
      sucursalConSerie: si("sucursal_con_serie"),
      usuarioEnSucursal: si("usuario_en_sucursal"),
      agenteActivo: si("agente_activo"),
      agenteEnSucursal: si("agente_en_sucursal"),
      spConSucursalReal: si("sp_real"),
    };
  }

  /* LA PRIORIDAD CON QUE EL ERP JUZGA EL PEDIDO (Diego, 2026-12-14). El guardado
   * del NT no usa CUSTPRIORITY a secas: `spu_Pedidos_Ins_Upd.sql:180-182` hace
   * `@Distr = fncClasifCli(cliente, SUBTOTAL DEL PEDIDO, CUSTPRIORITY)`, que
   * suma el subtotal a las ventas de 6 meses del RFC (≥ 50 000 → 20,
   * ≥ 35 000 → 19) y nunca baja un 19 o un 20. Hasta hoy aquí se leía sólo
   * CUSTPRIORITY y se rechazaba MAYOREO/DISTRIBUIDOR a clientes que el ERP sí
   * deja guardar. Sólo SELECT. */
  async clasificacion(
    clave: string,
    sucursal?: string,
    monto = 0,
  ): Promise<ClasificacionDelCliente> {
    const r = await this.firme.leer((pool) =>
      pool
        .request()
        .input("clave", sql.VarChar(15), clave.trim())
        .input("suc", sql.VarChar(20), (sucursal ?? SUCURSAL_DE_ENVIO).trim().toUpperCase())
        .input("monto", sql.Numeric(18, 2), Number.isFinite(monto) && monto > 0 ? monto : 0)
        .query<{
          prioridadGp: number | null;
          prioridadClasif: number | null;
          rfcAutorizados: number | null;
          ventasPropias: number | null;
          claveGp: string | null;
          nombreGp: string | null;
        }>(SQL_CLASIFICACION_DEL_PEDIDO),
    );
    const f = r.recordset[0];
    if (!f) return { prioridad: null, distribuidorAutorizado: false };
    /* 2026-12-28 · también por sus compras propias de 6 meses + este pedido
     * (`prioridadPorCompras`): con RFC genérico `fncClasifCli` no las cuenta. */
    const porCompras = esCuentaDeMostrador(f.claveGp, f.nombreGp)
      ? 0
      : prioridadPorCompras(f.ventasPropias, monto);
    return {
      prioridad: prioridadDelGuardado(f.prioridadGp, f.prioridadClasif, porCompras || null),
      distribuidorAutorizado: Number(f.rfcAutorizados ?? 0) > 0,
    };
  }

  /** Cada (modelo, posición) contra pvuPosicionPrenda de la clase del modelo
   *  en IV00101. Un modelo sin clase en IV00101 no se juzga (no hay con qué). */
  async posicionesInvalidas(items: PosicionDeBordado[]): Promise<string[]> {
    if (!items.length) return [];
    const r = await this.firme.leer((pool) => {
      const req = pool.request();
      const filas = items
        .map((x, i) => {
          req.input(`m${i}`, sql.VarChar(15), x.modelo);
          req.input(`l${i}`, sql.VarChar(2), x.linea);
          req.input(`s${i}`, sql.VarChar(2), x.sublinea);
          req.input(`p${i}`, sql.VarChar(2), x.posic);
          return `SELECT @m${i} AS modelo, @l${i} AS l, @s${i} AS s, @p${i} AS p`;
        })
        .join(" UNION ALL ");
      return req.query<{ modelo: string; pos: string; clase: string | null; vale: number }>(
        `WITH x AS (${filas})
       SELECT x.modelo, x.l + x.s + x.p AS pos, c.clase,
              CASE WHEN EXISTS (SELECT 1 FROM pvuPosicionPrenda pp WITH (NOLOCK)
                                 WHERE pp.Lin = x.l AND pp.SubLin = x.s AND pp.ClavePosic = x.p
                                   AND pp.Id_Clase = c.clase) THEN 1 ELSE 0 END AS vale
         FROM x
         OUTER APPLY (SELECT TOP 1 RTRIM(i.ITMCLSCD) AS clase FROM UNITA..IV00101 i WITH (NOLOCK)
                       WHERE RTRIM(i.ITEMNMBR) LIKE RTRIM(x.modelo) + '%') c`,
      );
    });
    return r.recordset
      .filter((f) => f.clase && !f.vale)
      .map((f) => `${f.modelo}: la posición ${f.pos} no existe para su clase ${f.clase} en el ERP`);
  }

  async logotiposDelCatalogo(items: LogotipoDelCatalogo[]): Promise<Set<string>> {
    const hay = new Set<string>();
    if (!items.length) return hay;
    const r = await this.firme.leer((pool) => {
      const req = pool.request();
      const cond = items
        .map((x, i) => {
          req.input(`l${i}`, sql.VarChar(20), x.logo);
          req.input(`s${i}`, sql.VarChar(15), x.sucursal);
          return `(cve_logo = @l${i} AND cve_sucursal = @s${i})`;
        })
        .join(" OR ");
      return req.query<{ logo: string; suc: string }>(
        `SELECT DISTINCT RTRIM(cve_logo) AS logo, RTRIM(cve_sucursal) AS suc
           FROM dbo.pvcatlogotipos WITH (NOLOCK) WHERE ${cond}`,
      );
    });
    for (const f of r.recordset) hay.add(llaveDeLogotipo(f.logo, f.suc));
    return hay;
  }

  /** La condición de `Usp_InsPedidoPv` :262-295 y :320: descontinuado =
   *  IV00101.ITEMTYPE 2, los servicios (PT_CONCEPT o ITEMTYPE 5) no cuentan,
   *  disponible = QTYONHND − ATYALLOC de ALM PT (RCRDTYPE 2), y se rechaza si
   *  lo solicitado a almacén es MAYOR que lo disponible. */
  async descontinuadosSinExistencia(
    items: PedidoAlAlmacen[],
  ): Promise<DescontinuadoSinExistencia[]> {
    if (!items.length) return [];
    const r = await this.firme.leer((pool) => {
      const req = pool.request();
      const filas = items
        .map((x, i) => {
          req.input(`k${i}`, sql.VarChar(65), x.sku);
          req.input(`c${i}`, sql.Int, x.solicitado);
          return `SELECT @k${i} AS sku, @c${i} AS solicitado`;
        })
        .join(" UNION ALL ");
      return req.query<{ sku: string; solicitado: number; disponible: number }>(
        `WITH x AS (${filas})
       SELECT x.sku, x.solicitado, ISNULL(e.almacen - ISNULL(e.apartado, 0), 0) AS disponible
         FROM x
         JOIN UNITA..IV00101 art WITH (NOLOCK) ON art.ITEMNMBR = x.sku
         OUTER APPLY (SELECT SUM(iv.QTYONHND) AS almacen, SUM(iv.ATYALLOC) AS apartado
                        FROM UNITA..IV00102 iv WITH (NOLOCK)
                       WHERE iv.ITEMNMBR = x.sku AND iv.LOCNCODE = 'ALM PT' AND iv.RCRDTYPE = 2) e
        WHERE art.ITEMTYPE = 2
          AND ISNULL(art.ITMCLSCD, '') <> 'PT_CONCEPT' AND art.ITEMTYPE <> 5
          AND x.solicitado > ISNULL(e.almacen - ISNULL(e.apartado, 0), 0)`,
      );
    });
    return r.recordset.map((f) => ({
      sku: String(f.sku).trim(),
      solicitado: Number(f.solicitado),
      disponible: Number(f.disponible),
    }));
  }

  /** Sin NOLOCK a propósito: un pedido a medio escribir (sin COMMIT) no cuenta.
   *  La ventana se mide con el reloj del SQL Server (GETDATE, el mismo de
   *  `fechagen`), no con el del bridge. */
  async pedidosRecientes(b: BusquedaDePedido): Promise<PedidoEncontrado[]> {
    const r = await this.firme.leer((pool) =>
      pool
        .request()
        .input("s", sql.VarChar(15), b.sucursal)
        .input("q", sql.VarChar(15), b.qgenera)
        .input("c", sql.VarChar(15), b.cve_cte)
        .input("seg", sql.Int, b.segundos)
        .query<{ serie: string; numero: number; total: number }>(
          `SELECT TOP (20) RTRIM(serie) AS serie, numero, total
             FROM dbo.pvpedidos
            WHERE cve_sucursal = @s AND qgenera = @q AND cve_cte = @c AND Id_Origen = 6
              AND fechagen >= DATEADD(SECOND, -@seg, GETDATE())`,
        ),
    );
    return r.recordset.map((f) => ({
      serie: String(f.serie).trim(),
      folio: Number(f.numero),
      total: Number(f.total),
    }));
  }

  async ejecutar(json: string): Promise<ResultadoSp> {
    /* NUNCA se reintenta: si se cortó a media ejecución, es «dudoso». */
    const r = await this.firme.escribir((pool) =>
      pool.request().input("json", sql.NVarChar(sql.MAX), json).execute("dbo.Usp_InsPedidoPv"),
    );
    const sets = r.recordsets as unknown as Record<string, unknown>[][];
    const c = sets[0]?.[0] as { seriePedido?: string; foliopedido?: number } | undefined;
    if (!c?.seriePedido || c.foliopedido == null)
      throw new Error("Usp_InsPedidoPv no regresó serie y folio");
    const mapa = new Map<string, string>();
    /* El SP vivo regresa `refLogo` desde 2026-10-13 (antes `ref_logo`). */
    for (const f of (sets[1] ?? []) as Record<string, unknown>[]) {
      const ref = refDelResultado(f);
      const cve = String(f["cve_logotipo"] ?? f["cveLogotipo"] ?? "").trim();
      if (ref && cve) mapa.set(ref, cve);
    }
    const recodificados: Recodificado[] = [];
    for (const f of (sets[2] ?? []) as Record<string, unknown>[]) {
      const logo = String(f["logo"] ?? "").trim();
      const sucursalLogo = String(f["sucursalLogo"] ?? "").trim();
      const cveLogo = String(f["cveLogo"] ?? "").trim();
      if (logo && cveLogo) recodificados.push({ logo, sucursalLogo, cveLogo });
    }
    return { serie: c.seriePedido.trim(), folio: Number(c.foliopedido), mapa, recodificados };
  }
}

/* ── El envío ───────────────────────────────────────────────────────────── */

/** ¿El error del EXEC deja seguro que el pedido NO quedó en el ERP?
 *  Sí: no hubo conexión (ConnectionError) o el SQL Server rechazó la petición
 *  (RequestError EREQUEST: RAISERROR/validación, la transacción se revierte).
 *  No (dudoso): corte de red o tope de tiempo a media ejecución, o un SP que
 *  no regresó folio. Usp_InsPedidoPv hace COMMIT ANTES de mandar serie y
 *  folio, y no guarda la llave de idempotencia en ninguna tabla, así que el
 *  bridge no puede preguntarle al ERP si el pedido ya existe. */
export function errorDelSpEsSeguro(e: unknown): boolean {
  const x = e as { name?: unknown; code?: unknown } | null;
  if (!x || typeof x !== "object") return false;
  if (x.name === "ConnectionError") return true;
  return x.name === "RequestError" && x.code === "EREQUEST";
}

/** Lo que se le dice a la tablet cuando el ERP rechaza: sólo el texto que el
 *  procedimiento levantó A PROPÓSITO (RAISERROR, número ≥ 50000: «el cliente
 *  no existe»…). Cualquier otro error del SQL Server (nombres de tablas, de
 *  columnas, del servidor) se queda en la bitácora local y sale una referencia. */
export function mensajeDelErp(que: string, e: unknown, saneado: string): string {
  const n = Number((e as { number?: unknown } | null)?.number);
  if (errorDelSpEsSeguro(e) && Number.isFinite(n) && n >= 50000) return `${que}: ${saneado}`;
  const r = randomUUID().slice(0, 8);
  console.error(`[pedido-pv] ref=${r} ${que}: ${saneado}`);
  return `${que} (ref ${r}). Avisa a Sistemas con esta referencia.`;
}

/** Un dudoso sin rastro en `pvpedidos` se libera para reintento sólo pasado
 *  este tiempo desde que empezó su EXEC (el tope de una petición es 60 s). */
export const ESPERA_PARA_LIBERAR_DUDOSO_MS = 120_000;
/** Holgura de la ventana de búsqueda (el INSERT ocurre después del inicio). */
const HOLGURA_DE_BUSQUEDA_S = 10;
export const MENSAJE_SIN_BITACORA =
  "El enlace con el ERP no pudo anotar este pedido en su bitácora (disco lleno o sin permiso) y, para no arriesgar un pedido doble, no lo mandó. No se guardó nada: avisa a Sistemas y vuelve a mandarlo.";

export const MENSAJE_PEDIDO_DUDOSO =
  "Se cortó la comunicación con el ERP mientras guardaba este pedido y no sabemos si quedó. Búscalo en el punto de venta antes de volver a mandarlo; si no aparece, avisa a Sistemas.";

export const rutaRegistroPedidosPv = () =>
  join(
    process.env["ProgramData"]?.trim() || process.env["PROGRAMDATA"]?.trim() || "C:\\ProgramData",
    "unitam-bridge",
    "pedidos-pv.jsonl",
  );

export interface OpcionesEnvio {
  acceso: AccesoPedidoPv;
  imagen: () => ConfigImagen;
  fetch?: typeof fetch;
  /** null = sin archivo (pruebas). */
  registro?: string | null;
  sql?: ConfigSql | null;
  /** Alta del cliente nuevo (`bridge/alta-cliente.ts`). Sin esto, ensayo sin lecturas. */
  alta?: { acceso: AccesoAltaCliente | null; real: boolean };
  /** El pedido mismo es ensayo (buzón con ERP_BUZON_ENSAYO): su SP no se ejecuta. */
  ensayo?: boolean;
  /** Con esto, cada pedido debe traer la sesión firmada de quien lo levanta y
   *  se le pregunta al ERP si esa persona puede escribir en esa sucursal
   *  (`autorizar`). Sin esto (pruebas viejas) vale la regla anterior: sólo
   *  PRUEBAS y sin identidad. */
  sesiones?: { secreto: string };
}

export interface EnvioPedidoPv {
  manejar(crudo: unknown): Promise<SalidaPedidoPv>;
  /** LA REVISIÓN SIN ESCRITURA (bitácora 4-dic-2026, CIE-02): lo mismo que
   *  `manejar` revisa antes del EXEC (forma, sucursal, listas del cliente,
   *  montos contra IV00108 y posiciones), para saberlo ANTES de cobrar y firmar.
   *  Sólo lecturas: no llama `acceso.ejecutar`, no da de alta al cliente, no
   *  sube imágenes, no anota en pedidos-pv.jsonl y no toca la idempotencia. */
  revisar(crudo: unknown): Promise<SalidaRevisionPv>;
  /** Quién levanta y en qué sucursal: la MISMA compuerta del pedido, para la
   *  solicitud de logotipo sin pedido. null = pasa. Sólo lecturas. */
  autorizar(j: ParaAutorizar, sesion?: string): Promise<SalidaPedidoPv | null>;
}

/** El cuerpo de la revisión: el JSON del pedido, sin llave ni imágenes (lo
 *  demás que llegue se descarta). */
export const CuerpoRevisionPvZ = z.object({
  json: JsonPedidoPvZ,
  sesion: z.string().max(600).optional(),
  /** Si viene, el pedido es de un cliente NUEVO (comentario 14, 2026-12-21). */
  clienteNuevo: z.unknown().optional(),
});

export function crearEnvioPedidoPv(op: OpcionesEnvio): EnvioPedidoPv {
  const registro = op.registro === undefined ? rutaRegistroPedidosPv() : op.registro;
  const hechos = new Map<string, Extract<RespuestaPedidoPv, { ok: true }>>();
  const enVuelo = new Map<string, Promise<SalidaPedidoPv>>();
  /* Clientes ya dados de alta por llave: un reintento no los duplica. */
  const altasHechas = new Map<string, string>();
  /* Llaves cuyo EXEC empezó y no se sabe cómo terminó (corte a media
   * ejecución o bridge caído): NO se vuelven a ejecutar. */
  const dudosos = new Set<string>();
  /* De cada EXEC que empezó: cuándo y con qué datos, para buscarlo en
   * `pvpedidos` si quedó dudoso (`resolverDudoso`). */
  type EnCurso = {
    inicio: number;
    sucursal: string;
    qgenera: string;
    cve_cte: string;
    total: number;
  };
  const enCursoDe = new Map<string, EnCurso>();
  /* La sucursal donde quedó cada pedido hecho: de ahí salen sus imágenes si
   * hay que reintentarlas (`reintentarImagenes`). */
  const sucursalDe = new Map<string, string>();
  /* De quién es cada llave (el usuario que la mandó): sólo esa persona vuelve
   * a ver su serie y folio o resube sus imágenes (auditoría 2026-12-14). */
  const duenoDe = new Map<string, string>();
  /** El detalle de un error nunca sale al cliente (trae URL internas y texto
   *  del SQL): va a la bitácora local con una referencia para buscarlo. */
  const detallePublico = (que: string, e: unknown): string => {
    const r = randomUUID().slice(0, 8);
    console.error(
      `[pedido-pv] ref=${r} ${que}: ${sanearMensaje(e instanceof Error ? e.message : String(e), op.sql ?? null)}`,
    );
    return `${que} (ref ${r}). Avisa a Sistemas con esta referencia.`;
  };

  /* Lo ya levantado sobrevive a un reinicio del bridge. */
  if (registro && existsSync(registro))
    for (const linea of readFileSync(registro, "utf8").split(/\r?\n/)) {
      try {
        const e = JSON.parse(linea) as {
          idempotencia?: string;
          resultado?: unknown;
          alta?: { clave?: string; mismos?: string };
          enCurso?: boolean;
          dudoso?: string;
          error?: string;
          al?: string;
          sucursal?: unknown;
          qgenera?: unknown;
          cve_cte?: unknown;
          total?: unknown;
        };
        const r = e.resultado as Extract<RespuestaPedidoPv, { ok: true }> | undefined;
        if (e.idempotencia && r?.ok) hechos.set(e.idempotencia, r);
        /* Un «en curso» sin cierre posterior = el bridge se cayó a media ejecución. */
        if (e.idempotencia && (e.enCurso || e.dudoso)) dudosos.add(e.idempotencia);
        if (e.idempotencia && (r?.ok || e.error !== undefined)) dudosos.delete(e.idempotencia);
        if (e.idempotencia && e.alta?.clave) altasHechas.set(e.idempotencia, e.alta.clave);
        /* La huella «mismo cliente» también (comentario 12): tras un reinicio,
         * «Corregir pedido» con otra llave no lo da de alta otra vez. */
        if (e.alta?.clave && e.alta.mismos) altasHechas.set(e.alta.mismos, e.alta.clave);
        if (e.idempotencia && typeof e.sucursal === "string")
          sucursalDe.set(e.idempotencia, e.sucursal);
        if (e.idempotencia && typeof e.qgenera === "string" && e.qgenera)
          duenoDe.set(e.idempotencia, e.qgenera.trim().toUpperCase());
        const inicio = e.enCurso && e.al ? Date.parse(e.al) : NaN;
        if (
          e.idempotencia &&
          Number.isFinite(inicio) &&
          typeof e.sucursal === "string" &&
          typeof e.qgenera === "string" &&
          typeof e.cve_cte === "string" &&
          typeof e.total === "number"
        )
          enCursoDe.set(e.idempotencia, {
            inicio,
            sucursal: e.sucursal,
            qgenera: e.qgenera,
            cve_cte: e.cve_cte,
            total: e.total,
          });
      } catch {
        /* línea vacía o rota: se ignora */
      }
    }

  /** false = no se pudo escribir en el registro (sin archivo, pruebas: true). */
  const anotar = (entrada: Record<string, unknown>): boolean => {
    if (!registro) return true;
    try {
      mkdirSync(dirname(registro), { recursive: true });
      appendFileSync(registro, JSON.stringify({ al: new Date().toISOString(), ...entrada }) + "\n");
      return true;
    } catch (e) {
      console.error(`[bridge] no se pudo anotar pedidos-pv.jsonl: ${String(e)}`);
      return false;
    }
  };

  /* LO QUE SE REVISA ANTES DE ESCRIBIR, y nada más: sólo lecturas del acceso
   * (`clasificacion`, `precios`, `recargosFast`, `posicionesInvalidas`). La
   * comparten el envío y `revisar`; null = el pedido pasa. */
  /* QUIÉN LEVANTA Y EN QUÉ SUCURSAL (2026-12-07 · «ya todo va a ser REAL»).
   * Sustituye el candado «sólo PRUEBAS» del 2026-10-13. Un pedido se escribe si:
   *   1. trae la sesión firmada de quien lo levanta, y `qgenera` es esa persona;
   *   2. el ERP dice HOY que esa persona está activa y tiene esa sucursal;
   *   3. el vendedor es vendedor activo de esa sucursal;
   *   4. el `Usp_InsPedidoPv` instalado ya escribe en la sucursal que se le
   *      manda (v4.8). Mientras no, sólo se acepta PRUEBAS —que es donde el
   *      procedimiento lo dejaría de todos modos— y no se le exige a nadie
   *      tener PRUEBAS asignada: es el destino transitorio de todos. */
  async function autorizar(j: ParaAutorizar, sesion?: string): Promise<SalidaPedidoPv | null> {
    if (!op.sesiones) return validarSucursal(j);
    const alto = (v: string) => v.trim().toUpperCase();
    const suc = alto(j.general.cve_sucursal);
    const usuario = usuarioDeSesionFirmada(sesion, op.sesiones.secreto);
    if (!usuario)
      return falla(
        401,
        "sesion",
        "Tu sesión venció o no es válida. Cierra sesión, vuelve a entrar y manda el pedido otra vez: no se duplica.",
      );
    if (alto(j.general.qgenera) !== usuario)
      return falla(
        403,
        "sesion",
        `El pedido viene a nombre de «${alto(j.general.qgenera)}» y la sesión es de «${usuario}». Cierra sesión y vuelve a entrar.`,
      );
    /* El ensayo (buzón con ERP_BUZON_ENSAYO) sin SQL no tiene a quién
     * preguntarle: no escribe nada, así que la sucursal real pasa. */
    if (!op.acceso.identidad) return op.ensayo ? null : validarSucursal(j);
    const agente = alto(j.general.agente);
    const id = await op.acceso.identidad(usuario, suc, agente);
    if (!id.usuarioActivo)
      return falla(403, "sesion", `El usuario ${usuario} ya no está activo en el ERP.`);
    if (!id.agenteActivo)
      return falla(
        403,
        "sesion",
        `«${agente}» no es vendedor activo en el ERP. Elige al vendedor en «Atiende», abajo a la derecha.`,
      );
    if (!id.spConSucursalReal) {
      return suc === SUCURSAL_DE_ENVIO
        ? null
        : falla(
            409,
            "sucursal",
            `El ERP todavía no guarda pedidos fuera de ${SUCURSAL_DE_ENVIO}: Sistemas tiene que instalar Usp_InsPedidoPv v4.8 (llegó «${suc}»).`,
          );
    }
    if (!id.sucursalConSerie)
      return falla(403, "sucursal", `La sucursal ${suc} no tiene serie de pedidos en el ERP.`);
    if (!id.usuarioEnSucursal)
      return falla(
        403,
        "sucursal",
        `El usuario ${usuario} no tiene asignada la sucursal ${suc} en el ERP.`,
      );
    if (!id.agenteEnSucursal)
      return falla(
        403,
        "sesion",
        `«${agente}» no es vendedor de la sucursal ${suc}. Elige al vendedor en «Atiende», abajo a la derecha.`,
      );
    /* Lo que el SP v4.8 rechazaría después de cobrar y firmar (:200-209 y :155-163). */
    if (AGENTES_SOLO_DE_MATRIZ.includes(agente) && !SUCURSALES_DE_ESOS_AGENTES.includes(suc))
      return falla(
        403,
        "sesion",
        `«${agente}» sólo es vendedor en ${SUCURSALES_DE_ESOS_AGENTES.join(" y ")}, no en ${suc}. Elige a otro vendedor en «Atiende», abajo a la derecha.`,
      );
    if (
      id.sucursalConSerieDeLogotipos === false &&
      (j.logotipos.length > 0 || j.Pedlogos.some((k) => k.recodificar === 1))
    )
      return falla(
        403,
        "sucursal",
        `La sucursal ${suc} no tiene serie de logotipos en el ERP: ahí no se puede dar de alta un logotipo nuevo ni copiar uno de otra sucursal. Avisa a Sistemas; mientras tanto el pedido sólo puede llevar logotipos que ya sean de ${suc}.`,
      );
    return null;
  }

  async function revisarSinEscribir(
    j: JsonPedidoPv,
    sesion?: string,
    /* ¿Trae el alta de un cliente nuevo? null = quien pregunta no lo dijo
     * (una tablet anterior en la revisión sin escritura): no se juzga. */
    conAlta: boolean | null = null,
  ): Promise<SalidaPedidoPv | null> {
    const suc = await autorizar(j, sesion);
    if (suc) return suc;

    /* C41: espejo de `contrato.ts` y `cierre.ts`. Con prendas, la digitalización
     * sigue viajando como servicio del pedido. */
    if (esSoloDigitalizacion(j)) return falla(422, "validacion", MENSAJE_DIGITALIZACION_SOLA);

    /* C47: una posición, un bordado (espejo de `contrato.ts`). */
    const repetidas = posicionesRepetidas(j);
    if (repetidas.length)
      return falla(
        422,
        "validacion",
        `Una posición lleva un solo bordado: ${repetidas.join(", ")} trae dos.`,
      );

    /* NUNCA UN PEDIDO COLGADO DE UNA CLAVE QUE NO EXISTE (comentario 14,
     * 2026-12-21): `Usp_InsPedidoPv` no valida al cliente. Sin alta, la clave
     * del pedido tiene que existir ya en el ERP. */
    if (conAlta === false && op.alta?.acceso) {
      const clave = j.general.cve_cte.trim();
      if (!clave || !(await op.alta.acceso.claveExiste(clave)))
        return falla(422, "cliente", MOTIVO_SIN_ALTA_DEL_CLIENTE);
    }

    if (op.acceso.clasificacion) {
      const fuera = listasNoPermitidas(
        j,
        /* Cliente nuevo: su clave es una base que el alta puede cambiar y que
         * hoy puede ser de OTRO cliente; nace sin prioridad (MENUDEO). */
        conAlta === true
          ? { prioridad: null, distribuidorAutorizado: false }
          : await op.acceso.clasificacion(
              j.general.cve_cte,
              j.general.cve_sucursal,
              Number(j.pedidoEnc.subtotal) || 0,
            ),
      );
      if (fuera.length)
        return falla(
          422,
          "montos",
          "El pedido usa una lista de precios que este cliente no tiene; no se mandó nada.",
          fuera,
        );
    }

    const precios = await op.acceso.precios(preciosQueHacenFalta(j));
    const conRecargo = articulosConRecargoPosible(j);
    const recargos =
      conRecargo.length && op.acceso.recargosFast
        ? await op.acceso.recargosFast(conRecargo)
        : new Map<string, number>();
    const dif = diferenciasDeMontos(j, precios, recargos);
    if (dif.length)
      return falla(
        422,
        "montos",
        "Los montos del pedido no cuadran con las listas de precios del ERP; no se mandó nada.",
        dif,
      );
    /* APAGADA POR OMISIÓN (2026-12-14): sólo con ERP_PEDIDO_EXIGIR_DIGITALIZACION=1. No está
     * comprobado con un pedido real que el plan de la app mande SIEMPRE la digitalización de
     * un logotipo nuevo en la forma que esta revisión reconoce; encendida a ciegas rechazaría
     * pedidos legítimos. Se enciende cuando se haya probado con pedidos reales. */
    const sinDigit =
      (process.env["ERP_PEDIDO_EXIGIR_DIGITALIZACION"] ?? "").trim() === "1"
        ? digitalizacionesFaltantes(j)
        : [];
    if (sinDigit.length)
      return falla(
        422,
        "montos",
        "El pedido trae un logotipo nuevo sin su digitalización cobrada; no se mandó nada.",
        sinDigit,
      );

    if (op.acceso.posicionesInvalidas) {
      const malas = await op.acceso.posicionesInvalidas(posicionesDelPedido(j));
      if (malas.length)
        return falla(
          422,
          "posiciones",
          "Hay bordados en posiciones que el ERP no tiene para esa prenda; no se mandó nada.",
          malas,
        );
    }

    /* Logotipos que ya existen: de la sucursal del pedido, o de OTRA si se
     * recodifican (`logotiposFueraDeSucursal`). */
    if (op.acceso.logotiposDelCatalogo) {
      const porLeer = logotiposQueHayQueLeer(j);
      const hay = porLeer.length
        ? await op.acceso.logotiposDelCatalogo(porLeer)
        : new Set<string>();
      const fuera = logotiposFueraDeSucursal(j, hay);
      if (fuera.length)
        return falla(
          422,
          "logotipo",
          "Hay un logotipo que el punto de venta no puede usar en esta sucursal; no se mandó nada. Vuelve a elegirlo en el pedido.",
          fuera,
        );
    }

    /* Descontinuado sin existencia en ALM PT (SP :320-326). */
    if (op.acceso.descontinuadosSinExistencia) {
      const sin = await op.acceso.descontinuadosSinExistencia(pedidoAlAlmacen(j));
      if (sin.length)
        return falla(
          422,
          "existencia",
          "Hay prendas descontinuadas que el almacén ya no alcanza a surtir; no se mandó nada. Baja la cantidad a lo que hay o quita esa prenda del pedido.",
          sin.map(
            (x) =>
              `${x.sku}: descontinuado; el pedido le pide ${x.solicitado} al almacén y hay ${Math.max(0, x.disponible)}`,
          ),
        );
    }
    return null;
  }

  const altaEnEnsayo = (clave: string) =>
    falla(
      409,
      "cliente",
      `El cliente nuevo ${clave} pasó todas las revisiones, pero su alta en el NT está en ensayo (la primera alta real la autoriza Diego: ERP_ALTA_CLIENTE_REAL=1). No se mandó el pedido.`,
    );

  /* EL ALTA TAMBIÉN SE REVISA ANTES DE COBRAR (2026-12-30): `revisar` aprobaba
   * el pedido de un cliente nuevo sin mirar si se podía dar de alta, y el
   * rechazo salía con la venta cobrada y firmada. Mismo código del alta, sin EXEC. */
  async function revisarAlta(j: JsonPedidoPv, nuevo: unknown): Promise<SalidaPedidoPv | null> {
    const a = await darDeAltaAntesDelPedido(
      "revision",
      nuevo,
      j.general.cve_cte,
      { acceso: op.alta?.acceso ?? null, real: op.alta?.real ?? false, hechas: altasHechas },
      true,
    );
    if (!a.ok) return falla(a.status, "cliente", a.mensaje, a.detalles);
    return a.modo === "ensayo" && !op.ensayo ? altaEnEnsayo(a.clave) : null;
  }

  async function enviar(c: CuerpoPedidoPv): Promise<SalidaPedidoPv> {
    let j = c.json;
    const rechazo = await revisarSinEscribir(j, c.sesion, c.clienteNuevo !== undefined);
    if (rechazo) return rechazo;
    /* La sucursal del pedido, ya autorizada: de aquí salen sus imágenes. */
    const sucursalDelPedido = j.general.cve_sucursal.trim().toUpperCase();

    /* Cliente nuevo: primero el alta en el NT (spu_GuardaCliente), con la
     * misma llave; el pedido cuelga de la clave que quedó. */
    let cliente: Extract<RespuestaPedidoPv, { ok: true }>["cliente"];
    if (c.clienteNuevo !== undefined) {
      let a: Awaited<ReturnType<typeof darDeAltaAntesDelPedido>>;
      try {
        a = await darDeAltaAntesDelPedido(c.idempotencia, c.clienteNuevo, j.general.cve_cte, {
          acceso: op.alta?.acceso ?? null,
          real: op.alta?.real ?? false,
          hechas: altasHechas,
        });
      } catch (e) {
        const msg = sanearMensaje(e instanceof Error ? e.message : String(e), op.sql ?? null);
        anotar({ idempotencia: c.idempotencia, errorAlta: msg });
        return falla(502, "sql", mensajeDelErp("El ERP no dio de alta al cliente", e, msg));
      }
      if (!a.ok) {
        /* Queda en la bitácora (sin datos del cliente): hasta el 2026-12-30 un
         * alta rechazada no dejaba rastro y no se veía que fallaban todas. */
        if (a.status >= 500)
          anotar({ idempotencia: c.idempotencia, errorAlta: a.mensaje, detalles: a.detalles });
        console.error(`[pedido-pv] ${c.idempotencia}: alta de cliente rechazada (${a.status})`);
        return falla(a.status, "cliente", a.mensaje, a.detalles);
      }
      if (a.modo === "real" || a.modo === "repetido")
        anotar({
          idempotencia: c.idempotencia,
          alta: { clave: a.clave, ...(a.mismos ? { mismos: a.mismos } : {}) },
        });
      if (a.modo === "ensayo" && !op.ensayo) return altaEnEnsayo(a.clave);
      cliente = { clave: a.clave, alta: a.modo };
      /* El pedido cuelga de la clave que el ERP dejó libre, no de la base. */
      j = conClaveDelCliente(j, j.general.cve_cte, a.clave);
    }

    const refs = new Set(j.logotipos.map((l) => l.ref_logo));
    const conImagen = new Set(c.imagenes.map((i) => i.ref_logo).filter((r) => refs.has(r)));
    /* FechaImagen sólo si de verdad viaja el JPG (v3 del SP). */
    const json = {
      ...j,
      logotipos: j.logotipos.map((l) => ({ ...l, tieneImagen: conImagen.has(l.ref_logo) ? 1 : 0 })),
    };

    let r: ResultadoSp;
    /* Antes del EXEC: si el bridge muere en medio, al volver sabe que es dudoso. */
    if (!op.ensayo) {
      const curso: EnCurso = {
        inicio: Date.now(),
        sucursal: sucursalDelPedido,
        qgenera: j.general.qgenera.trim().toUpperCase(),
        cve_cte: j.general.cve_cte.trim(),
        total: j.pedidoEnc.total,
      };
      duenoDe.set(c.idempotencia, curso.qgenera);
      const { inicio: _inicio, ...datos } = curso;
      /* Sin poder anotar no hay idempotencia que sobreviva a un reinicio: no se ejecuta. */
      if (!anotar({ idempotencia: c.idempotencia, enCurso: true, ...datos }))
        return falla(503, "sql", MENSAJE_SIN_BITACORA);
      enCursoDe.set(c.idempotencia, curso);
    }
    try {
      /* Las llaves del SP vivo (camelCase, Sistemas 2026-10-13): aquí y sólo aquí. */
      r = await op.acceso.ejecutar(JSON.stringify(aLlavesDelSp(json)));
    } catch (e) {
      const msg = sanearMensaje(e instanceof Error ? e.message : String(e), op.sql ?? null);
      if (!errorDelSpEsSeguro(e)) {
        dudosos.add(c.idempotencia);
        anotar({ idempotencia: c.idempotencia, dudoso: msg });
        console.error(`[pedido-pv] ${c.idempotencia}: EXEC dudoso (${msg}); no se reintenta solo`);
        return falla(502, "dudoso", MENSAJE_PEDIDO_DUDOSO);
      }
      anotar({ idempotencia: c.idempotencia, error: msg });
      return falla(502, "sql", mensajeDelErp("El ERP no aceptó el pedido", e, msg));
    }

    const cfgImg = op.imagen();
    const logos: LogoEnviado[] = [];
    for (const l of j.logotipos) {
      const cve = r.mapa.get(l.ref_logo);
      if (!cve) continue;
      const img = c.imagenes.find((i) => i.ref_logo === l.ref_logo);
      if (!img) {
        logos.push({ ref_logo: l.ref_logo, cve_logo: cve, imagen: "sin-imagen" });
        continue;
      }
      /* La imagen se sube a la carpeta de la sucursal donde quedó el pedido
       * (antes sólo PRUEBAS; el pedido ya pasó `autorizar`). */
      const config = cfgImg;
      try {
        const s = await subirImagenDeLogotipo(
          { cve_sucursal: sucursalDelPedido, cve_logo: cve, jpg: img.jpg },
          config,
          op.fetch,
        );
        logos.push({
          ref_logo: l.ref_logo,
          cve_logo: cve,
          imagen: s.simulado ? "simulada" : "subida",
          ...(s.simulado ? { detalle: "ERP_LOGOTIPOS_SIMULAR no está en 0" } : {}),
        });
      } catch (e) {
        logos.push({
          ref_logo: l.ref_logo,
          cve_logo: cve,
          imagen: "error",
          detalle: detallePublico("No se pudo dejar la imagen del logotipo", e),
        });
      }
    }

    /* v4: la imagen del recodificado se copia del original (POST sin archivo) y se comprueba. */
    const recodificados: NonNullable<Extract<RespuestaPedidoPv, { ok: true }>["recodificados"]> =
      [];
    const simularRecod = cfgImg.simular;
    for (const x of r.recodificados ?? []) {
      try {
        const s = await copiarImagenRecodificada(
          sucursalDelPedido,
          x,
          { ...cfgImg, simular: simularRecod },
          op.fetch,
        );
        recodificados.push({ ...x, imagen: s.simulado ? "simulada" : "copiada" });
      } catch (e) {
        recodificados.push({
          ...x,
          imagen: "error",
          detalle: detallePublico("No se pudo dejar la imagen del logotipo", e),
        });
      }
    }

    const resultado: Extract<RespuestaPedidoPv, { ok: true }> = {
      ok: true,
      repetido: false,
      serie: r.serie,
      folio: r.folio,
      folioLargo: String(r.folio).padStart(15, "0"),
      logos,
      ...(cliente ? { cliente } : {}),
      ...(recodificados.length ? { recodificados } : {}),
    };
    hechos.set(c.idempotencia, resultado);
    sucursalDe.set(c.idempotencia, sucursalDelPedido);
    anotar({
      idempotencia: c.idempotencia,
      sucursal: sucursalDelPedido,
      cve_cte: j.general.cve_cte,
      partidas: j.PedidoPartidas.length,
      bordados: j.Pedlogos.length,
      total: j.pedidoEnc.total,
      resultado,
    });
    return { status: 200, cuerpo: resultado };
  }

  type Hecho = Extract<RespuestaPedidoPv, { ok: true }>;
  const repetido = (ya: Hecho): SalidaPedidoPv => ({
    status: 200,
    cuerpo: { ...ya, repetido: true },
  });
  const faltanImagenes = (ya: Hecho) =>
    ya.logos.some((l) => l.imagen === "error") ||
    (ya.recodificados ?? []).some((x) => x.imagen === "error");

  /* LA IMAGEN QUE FALLÓ DESPUÉS DEL COMMIT (auditoría 2026-12-09): el pedido ya
   * existe y su logotipo quedó con FechaImagen pero sin archivo. Un reenvío de
   * la misma llave reintenta SÓLO esas subidas (la clave está en lo guardado y
   * el JPG viene en el reenvío). El SP no se vuelve a ejecutar nunca. */
  async function reintentarImagenes(c: CuerpoPedidoPv, ya: Hecho): Promise<SalidaPedidoPv> {
    const suc = sucursalDe.get(c.idempotencia);
    if (!suc) return repetido(ya);
    const cfg = op.imagen();
    let cambio = false;
    const logos: LogoEnviado[] = [];
    for (const l of ya.logos) {
      const img =
        l.imagen === "error" ? c.imagenes.find((i) => i.ref_logo === l.ref_logo) : undefined;
      if (!img) {
        logos.push(l);
        continue;
      }
      try {
        const s = await subirImagenDeLogotipo(
          { cve_sucursal: suc, cve_logo: l.cve_logo, jpg: img.jpg },
          cfg,
          op.fetch,
        );
        logos.push({
          ref_logo: l.ref_logo,
          cve_logo: l.cve_logo,
          imagen: s.simulado ? "simulada" : "subida",
        });
        cambio = true;
      } catch (e) {
        logos.push({ ...l, detalle: detallePublico("No se pudo dejar la imagen del logotipo", e) });
      }
    }
    const recodificados: NonNullable<Hecho["recodificados"]> = [];
    for (const x of ya.recodificados ?? []) {
      if (x.imagen !== "error") {
        recodificados.push(x);
        continue;
      }
      const { imagen: _imagen, detalle: _detalle, ...original } = x;
      try {
        const s = await copiarImagenRecodificada(suc, original, cfg, op.fetch);
        recodificados.push({ ...original, imagen: s.simulado ? "simulada" : "copiada" });
        cambio = true;
      } catch (e) {
        recodificados.push({
          ...x,
          detalle: detallePublico("No se pudo copiar la imagen del logotipo", e),
        });
      }
    }
    if (!cambio) return repetido(ya);
    const nuevo: Hecho = {
      ...ya,
      logos,
      ...(recodificados.length ? { recodificados } : {}),
    };
    hechos.set(c.idempotencia, nuevo);
    anotar({
      idempotencia: c.idempotencia,
      sucursal: suc,
      reintentoDeImagen: true,
      resultado: nuevo,
    });
    return repetido(nuevo);
  }

  /* EL DUDOSO SE RESUELVE LEYENDO (auditoría 2026-12-09). El EXEC se cortó y no
   * se supo si el pedido quedó; antes la llave quedaba vetada para siempre. En
   * un reenvío se busca en `pvpedidos` lo que esa persona le levantó a ese
   * cliente en esa sucursal desde que empezó el EXEC (Id_Origen 6), quitando
   * los pedidos que este bridge ya tiene por hechos con otra llave:
   *   · exactamente uno, y con el total del pedido → la llave se cierra con su
   *     serie y folio (`resueltoPorLectura`);
   *   · ninguno, y ya pasó ESPERA_PARA_LIBERAR_DUDOSO_MS → no quedó: la llave
   *     se libera y este reenvío se manda como nuevo;
   *   · cualquier otra cosa (varios, total distinto, no se pudo leer, registro
   *     viejo sin datos) → sigue dudoso. */
  async function resolverDudoso(c: CuerpoPedidoPv): Promise<SalidaPedidoPv> {
    const dudoso = () => falla(409, "dudoso", MENSAJE_PEDIDO_DUDOSO);
    const d = enCursoDe.get(c.idempotencia);
    if (!d || !op.acceso.pedidosRecientes) return dudoso();
    const pasados = Date.now() - d.inicio;
    if (!(pasados >= 0)) return dudoso();
    let vistos: PedidoEncontrado[];
    try {
      vistos = await op.acceso.pedidosRecientes({
        sucursal: d.sucursal,
        qgenera: d.qgenera,
        cve_cte: d.cve_cte,
        segundos: Math.ceil(pasados / 1000) + HOLGURA_DE_BUSQUEDA_S,
      });
    } catch (e) {
      console.error(
        `[pedido-pv] ${c.idempotencia}: no se pudo resolver el dudoso (${sanearMensaje(String(e), op.sql ?? null)})`,
      );
      return dudoso();
    }
    const conocidos = new Set([...hechos.values()].map((h) => `${h.serie}|${h.folio}`));
    const candidatos = vistos.filter((p) => !conocidos.has(`${p.serie}|${p.folio}`));
    const unico = candidatos.length === 1 ? candidatos[0]! : null;
    if (unico && cerca(unico.total, d.total, 0.02) && unico.serie && Number.isFinite(unico.folio)) {
      const alta = altasHechas.get(c.idempotencia);
      const resultado: Hecho = {
        ok: true,
        repetido: false,
        serie: unico.serie,
        folio: unico.folio,
        folioLargo: String(unico.folio).padStart(15, "0"),
        logos: [],
        ...(alta ? { cliente: { clave: alta, alta: "repetido" as const } } : {}),
        resueltoPorLectura: true,
      };
      hechos.set(c.idempotencia, resultado);
      sucursalDe.set(c.idempotencia, d.sucursal);
      dudosos.delete(c.idempotencia);
      anotar({
        idempotencia: c.idempotencia,
        sucursal: d.sucursal,
        resueltoPorLectura: true,
        resultado,
      });
      console.log(
        `[pedido-pv] ${c.idempotencia}: dudoso resuelto por lectura → ${unico.serie} ${unico.folio}`,
      );
      return { status: 200, cuerpo: resultado };
    }
    if (candidatos.length === 0 && pasados >= ESPERA_PARA_LIBERAR_DUDOSO_MS) {
      /* Si no se puede anotar la liberación, tras un reinicio volvería a ser
       * dudoso: no pasa nada malo, pero tampoco se manda sin bitácora. */
      if (
        !anotar({ idempotencia: c.idempotencia, error: "dudoso liberado: no quedó en pvpedidos" })
      )
        return falla(503, "sql", MENSAJE_SIN_BITACORA);
      dudosos.delete(c.idempotencia);
      enCursoDe.delete(c.idempotencia);
      console.log(`[pedido-pv] ${c.idempotencia}: dudoso liberado (no quedó en pvpedidos)`);
      return enviar(c);
    }
    return dudoso();
  }

  return {
    async manejar(crudo) {
      const f = validarForma(crudo);
      if (!f.ok) return f.salida;
      const c = f.datos;
      /* LA SESIÓN PRIMERO, LA IDEMPOTENCIA DESPUÉS (auditoría 2026-12-14).
       * Antes, con la llave de otro pedido y sin sesión se obtenían serie,
       * folio y clave del cliente, y se podía resubir la imagen de un
       * logotipo ajeno. Ahora nada de lo ya hecho se contesta sin una sesión
       * vigente, y sólo a quien lo levantó. */
      if (op.sesiones) {
        const usuario = usuarioDeSesionFirmada(c.sesion, op.sesiones.secreto);
        if (!usuario)
          return falla(
            401,
            "sesion",
            "Tu sesión venció o no es válida. Cierra sesión, vuelve a entrar y manda el pedido otra vez: no se duplica.",
          );
        const dueno = duenoDe.get(c.idempotencia);
        if (dueno && dueno !== usuario)
          return falla(
            403,
            "sesion",
            "Este envío lo levantó otra persona; no se puede consultar ni repetir con tu sesión.",
          );
      }
      const enUno = (hacer: () => Promise<SalidaPedidoPv>) => {
        const p = hacer().finally(() => enVuelo.delete(c.idempotencia));
        enVuelo.set(c.idempotencia, p);
        return p;
      };
      const vuelo = enVuelo.get(c.idempotencia);
      if (vuelo) return vuelo;
      const ya = hechos.get(c.idempotencia);
      if (ya) return faltanImagenes(ya) ? enUno(() => reintentarImagenes(c, ya)) : repetido(ya);
      if (dudosos.has(c.idempotencia)) return enUno(() => resolverDudoso(c));
      return enUno(() => enviar(c));
    },
    autorizar,
    async revisar(crudo) {
      const p = CuerpoRevisionPvZ.safeParse(crudo);
      if (!p.success)
        return falla(
          400,
          "validacion",
          "El pedido no tiene la forma que espera el punto de venta.",
          p.error.issues.slice(0, 12).map((i) => `${i.path.join(".")}: ${i.message}`),
        ) as SalidaRevisionPv;
      const rechazo =
        (await revisarSinEscribir(
          p.data.json,
          p.data.sesion,
          p.data.clienteNuevo !== undefined ? true : null,
        )) ??
        (p.data.clienteNuevo !== undefined
          ? await revisarAlta(p.data.json, p.data.clienteNuevo)
          : null);
      if (rechazo) return rechazo as SalidaRevisionPv;
      return { status: 200, cuerpo: { ok: true, revisado: true } };
    },
  };
}
