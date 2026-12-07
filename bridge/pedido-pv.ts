import { aLlavesDelSp, refDelResultado } from "@/lib/erp/pedido-pv/llaves-del-sp";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sql from "mssql";
import { z } from "zod";
import { cveIvaDeSucursal, tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { TOPE_DE_PUNTOS_DEL_NT } from "@/lib/erp/contorno-nt";
import { listasFueraDelPedido, type PrioridadDeCliente } from "@/lib/erp/listas-del-cliente";
import { ID_DE_LISTA_EN_ERP, listaValida } from "@/lib/precios";
import { SQL_CLASIFICACION } from "./consultas-clientes";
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
import { MARCA_SUCURSAL_REAL, usuarioDeSesionFirmada } from "./sesion";

/* EL PEDIDO, AL PUNTO DE VENTA · `POST /erp/pedido-pv` (Diego, 2026-10-13:
 * «que si le presiono enviar pedido, se mande directamente al ERP»).
 *
 * La ÚNICA ruta del bridge que escribe en el ERP. Por eso, en este orden:
 *   1. Forma: zod estricto sobre lo que lee `Usp_InsPedidoPv` (docs/erp/…vivo.sql).
 *   2. Sucursal: sólo PRUEBAS (403 si no). El SP además la fija a PRUEBAS.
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

const LogotipoZ = z.object({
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
    cantidad: z.number().int().positive(),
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

const PedlogoZ = z.object({
  clave: txt(15),
  cantidad: z.number().int().positive(),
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
  /* v4 del SP: logo de otra sucursal que se recodifica a PRUEBAS. */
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
    cantidad: z.number().int().positive(),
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
  logotipos: z.array(LogotipoZ),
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
  PedidoPartidas: z.array(PartidaZ).min(1),
  Pedlogos: z.array(PedlogoZ),
  PedidoObserv: ObservZ.optional(),
  PedidoNombres: z.array(NombreZ).optional(),
  PedidoNombresPartidas: z.array(NombrePartidaZ).optional(),
  PedidoDigit: z.array(DigitZ).optional(),
});
export type JsonPedidoPv = z.infer<typeof JsonPedidoPvZ>;

export const CuerpoPedidoPvZ = z.object({
  idempotencia: z.string().trim().min(8).max(100),
  json: JsonPedidoPvZ,
  imagenes: z.array(z.object({ ref_logo: txt(10), jpg: z.string().min(1) })).default([]),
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
      /** v4: logo original de otra sucursal -> clave nueva en PRUEBAS, y su imagen copiada. */
      recodificados?: (Recodificado & {
        imagen: "copiada" | "simulada" | "error";
        detalle?: string;
      })[];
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

export function validarSucursal(j: JsonPedidoPv): SalidaPedidoPv | null {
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
  clasificacion?(clave: string, sucursal?: string): Promise<ClasificacionDelCliente>;
  /** Lo que el ERP dice HOY de quien levanta, de la sucursal y del vendedor
   *  (`pvcatusuarios`, `pvcatusu_suc`, `pvcatsucfolio`), y si el
   *  `Usp_InsPedidoPv` instalado ya escribe en la sucursal que se le manda. */
  identidad?(usuario: string, sucursal: string, agente: string): Promise<IdentidadEnElErp>;
  ejecutar(json: string): Promise<ResultadoSp>;
}

export type IdentidadEnElErp = {
  usuarioActivo: boolean;
  sucursalConSerie: boolean;
  usuarioEnSucursal: boolean;
  agenteActivo: boolean;
  agenteEnSucursal: boolean;
  spConSucursalReal: boolean;
};

const SQL_IDENTIDAD = `
SELECT
  (SELECT COUNT(*) FROM pvcatusuarios WHERE cve_usuario = @u AND status = 'S') AS usuario_activo,
  (SELECT COUNT(*) FROM pvcatsucfolio WHERE cve_sucursal = @s AND tipo_docto = 'P') AS sucursal_con_serie,
  (SELECT COUNT(*) FROM pvcatusu_suc WHERE cve_usuario = @u AND cve_sucursal = @s) AS usuario_en_sucursal,
  (SELECT COUNT(*) FROM pvcatusuarios WHERE cve_usuario = @a AND status = 'S' AND agente = 'S') AS agente_activo,
  (SELECT COUNT(*) FROM pvcatusu_suc WHERE cve_usuario = @a AND cve_sucursal = @s) AS agente_en_sucursal,
  CASE WHEN OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv')) LIKE '%${MARCA_SUCURSAL_REAL}%'
    THEN 1 ELSE 0 END AS sp_real`;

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
    const f = r.recordset[0] ?? {};
    const si = (k: string) => Number(f[k] ?? 0) > 0;
    return {
      usuarioActivo: si("usuario_activo"),
      sucursalConSerie: si("sucursal_con_serie"),
      usuarioEnSucursal: si("usuario_en_sucursal"),
      agenteActivo: si("agente_activo"),
      agenteEnSucursal: si("agente_en_sucursal"),
      spConSucursalReal: si("sp_real"),
    };
  }

  async clasificacion(clave: string, sucursal?: string): Promise<ClasificacionDelCliente> {
    const r = await this.firme.leer((pool) =>
      pool
        .request()
        .input("clave", sql.VarChar(15), clave.trim())
        .input("suc", sql.VarChar(20), (sucursal ?? SUCURSAL_DE_ENVIO).trim().toUpperCase())
        .query<{ prioridadGp: number | null; rfcAutorizados: number | null }>(SQL_CLASIFICACION),
    );
    const f = r.recordset[0];
    if (!f) return { prioridad: null, distribuidorAutorizado: false };
    const p = f.prioridadGp == null ? null : Number(f.prioridadGp);
    return {
      prioridad: p != null && Number.isFinite(p) ? p : null,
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
}

/** El cuerpo de la revisión: el JSON del pedido, sin llave ni imágenes (lo
 *  demás que llegue se descarta). */
export const CuerpoRevisionPvZ = z.object({
  json: JsonPedidoPvZ,
  sesion: z.string().max(600).optional(),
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

  /* Lo ya levantado sobrevive a un reinicio del bridge. */
  if (registro && existsSync(registro))
    for (const linea of readFileSync(registro, "utf8").split(/\r?\n/)) {
      try {
        const e = JSON.parse(linea) as {
          idempotencia?: string;
          resultado?: unknown;
          alta?: { clave?: string };
          enCurso?: boolean;
          dudoso?: string;
          error?: string;
        };
        const r = e.resultado as Extract<RespuestaPedidoPv, { ok: true }> | undefined;
        if (e.idempotencia && r?.ok) hechos.set(e.idempotencia, r);
        /* Un «en curso» sin cierre posterior = el bridge se cayó a media ejecución. */
        if (e.idempotencia && (e.enCurso || e.dudoso)) dudosos.add(e.idempotencia);
        if (e.idempotencia && (r?.ok || e.error !== undefined)) dudosos.delete(e.idempotencia);
        if (e.idempotencia && e.alta?.clave) altasHechas.set(e.idempotencia, e.alta.clave);
      } catch {
        /* línea vacía o rota: se ignora */
      }
    }

  const anotar = (entrada: Record<string, unknown>) => {
    if (!registro) return;
    try {
      mkdirSync(dirname(registro), { recursive: true });
      appendFileSync(registro, JSON.stringify({ al: new Date().toISOString(), ...entrada }) + "\n");
    } catch (e) {
      console.error(`[bridge] no se pudo anotar pedidos-pv.jsonl: ${String(e)}`);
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
  async function autorizar(j: JsonPedidoPv, sesion?: string): Promise<SalidaPedidoPv | null> {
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
    if (!op.acceso.identidad) return validarSucursal(j);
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
    return null;
  }

  async function revisarSinEscribir(
    j: JsonPedidoPv,
    sesion?: string,
  ): Promise<SalidaPedidoPv | null> {
    const suc = await autorizar(j, sesion);
    if (suc) return suc;

    if (op.acceso.clasificacion) {
      const fuera = listasNoPermitidas(
        j,
        await op.acceso.clasificacion(j.general.cve_cte, j.general.cve_sucursal),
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
    return null;
  }

  async function enviar(c: CuerpoPedidoPv): Promise<SalidaPedidoPv> {
    const j = c.json;
    const rechazo = await revisarSinEscribir(j, c.sesion);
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
        return falla(502, "sql", `El ERP no dio de alta al cliente: ${msg}`);
      }
      if (!a.ok) return falla(a.status, "cliente", a.mensaje, a.detalles);
      if (a.modo === "real") anotar({ idempotencia: c.idempotencia, alta: { clave: a.clave } });
      if (a.modo === "ensayo" && !op.ensayo)
        return falla(
          409,
          "cliente",
          `El cliente nuevo ${a.clave} pasó todas las revisiones, pero su alta en el NT está en ensayo (la primera alta real la autoriza Diego: ERP_ALTA_CLIENTE_REAL=1). No se mandó el pedido.`,
        );
      cliente = { clave: a.clave, alta: a.modo };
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
    if (!op.ensayo) anotar({ idempotencia: c.idempotencia, enCurso: true });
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
      return falla(502, "sql", `El ERP no aceptó el pedido: ${msg}`);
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
          detalle: e instanceof Error ? e.message : String(e),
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
          detalle: e instanceof Error ? e.message : String(e),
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
    anotar({
      idempotencia: c.idempotencia,
      cve_cte: j.general.cve_cte,
      partidas: j.PedidoPartidas.length,
      bordados: j.Pedlogos.length,
      total: j.pedidoEnc.total,
      resultado,
    });
    return { status: 200, cuerpo: resultado };
  }

  return {
    async manejar(crudo) {
      const f = validarForma(crudo);
      if (!f.ok) return f.salida;
      const c = f.datos;
      const ya = hechos.get(c.idempotencia);
      if (ya) return { status: 200, cuerpo: { ...ya, repetido: true } };
      if (dudosos.has(c.idempotencia)) return falla(409, "dudoso", MENSAJE_PEDIDO_DUDOSO);
      const vuelo = enVuelo.get(c.idempotencia);
      if (vuelo) return vuelo;
      const p = enviar(c).finally(() => enVuelo.delete(c.idempotencia));
      enVuelo.set(c.idempotencia, p);
      return p;
    },
    async revisar(crudo) {
      const p = CuerpoRevisionPvZ.safeParse(crudo);
      if (!p.success)
        return falla(
          400,
          "validacion",
          "El pedido no tiene la forma que espera el punto de venta.",
          p.error.issues.slice(0, 12).map((i) => `${i.path.join(".")}: ${i.message}`),
        ) as SalidaRevisionPv;
      const rechazo = await revisarSinEscribir(p.data.json, p.data.sesion);
      if (rechazo) return rechazo as SalidaRevisionPv;
      return { status: 200, cuerpo: { ok: true, revisado: true } };
    },
  };
}
