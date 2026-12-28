import { consultorCatalogo, type ConsultaSql } from "./consultar-catalogo";
import { ErrorDeApi, type Peticion, type Ruta } from "./rutas";

/* API v1 · ENTREGA EN VIVO (v44 · P8B). SÓLO LECTURA.
 *
 * Lo que la plataforma necesita para decir «en cuánto tiempo llega» igual que
 * el rayito del NT, más lo que el NT no usa:
 *
 *  - /super-fast/calendario  ← Spu_SuperFastInfo @Aplica = 0
 *      (NT-ventas BD/Stored Procedures/Spu_SuperFastInfo.sql:6-20; lo lee
 *      ServiciosRepository.cs:55-76 y lo pinta UscSuperFast.cs:26). El SP
 *      pivotea pvTopeSF(Fecha, Tipo B/I, Tope, Acumulado) desde hoy con
 *      Resta = Tope − Acumulado, y a partir de las 16:00 lo de HOY es 0 (:15).
 *      Aquí sin PIVOT (una fila por día y tipo; el cruce va en TS) y con la
 *      hora del SERVIDOR SQL (GETDATE()), no la de la PC del bridge.
 *      DIFERENCIA DECLARADA: el SP compara `day(Fecha) = day(getdate())` —el
 *      día del MES—, así que después de las 16:00 también pone en 0 el mismo
 *      día del mes siguiente. Aquí se compara la FECHA completa.
 *  - /festivos?desde=YYYY-MM-DD ← Usp_ObtenerFestivos (Usp_ObtenerFestivos.sql:6-9),
 *      pvDiasFestivos(Festivo, Descripcion). El NT no la usa para la fecha de
 *      entrega; la plataforma sí (mejora anotada en docs/decisiones-producto.md).
 *  - /sucursales/contacto     ← spu_pvCatSucursal_Domicilio_Lkp (telefono1/2),
 *      que el SP da de una en una; aquí todas, SÓLO clave, nombre y teléfonos
 *      (nada del domicilio de paquetería ni la contraseña de pvcatsucursal).
 *
 * Mismas garantías que consultas-catalogo.ts: SELECT con TOP, sin EXEC ni
 * #temp, todo valor por @parámetro, timeout por consulta (`revisarConsulta`).
 */

const MIN = 60_000;

/** Hora del servidor SQL (la que usa el SP para el corte de las 16:00). */
export const SQL_HORA_SERVIDOR = `SELECT TOP 1 CONVERT(varchar(19), GETDATE(), 126) AS ahora`;

/** Spu_SuperFastInfo @Aplica = 0, sin PIVOT: Resta por día y tipo desde hoy. */
export const SQL_SUPER_FAST_CALENDARIO = `SELECT TOP 400 CONVERT(varchar(10), t.Fecha, 23) AS fecha, RTRIM(t.Tipo) AS tipo,
  SUM(t.Tope) AS tope, SUM(t.Acumulado) AS acumulado,
  SUM(CASE WHEN DATEPART(hh, GETDATE()) >= 16 AND CONVERT(DATE, t.Fecha) = CONVERT(DATE, GETDATE())
           THEN 0 ELSE t.Tope - t.Acumulado END) AS resta
FROM pvTopeSF t
WHERE t.Fecha >= CONVERT(DATE, GETDATE()) AND RTRIM(t.Tipo) IN ('B', 'I')
GROUP BY CONVERT(varchar(10), t.Fecha, 23), RTRIM(t.Tipo)
ORDER BY fecha, tipo`;

/** Usp_ObtenerFestivos @pFechaIni = @desde (o hoy del servidor si viene vacío), sin @pFechaFin. */
export const SQL_FESTIVOS = `SELECT TOP 400 CONVERT(varchar(10), f.Festivo, 23) AS fecha, RTRIM(f.Descripcion) AS descripcion
FROM dbo.pvDiasFestivos f
WHERE f.Festivo >= ISNULL(TRY_CONVERT(date, NULLIF(@desde, ''), 23), CONVERT(DATE, GETDATE()))
ORDER BY f.Festivo`;

/** spu_pvCatSucursal_Domicilio_Lkp para todas: sólo clave, nombre y teléfonos. */
export const SQL_SUCURSALES_CONTACTO = `SELECT TOP 500 RTRIM(cve_sucursal) AS clave, RTRIM(sucursal) AS nombre,
  RTRIM(telefono1) AS telefono1, RTRIM(telefono2) AS telefono2
FROM pvcatsucursal ORDER BY sucursal`;

/** 2026-12-28 · Ciudad y estado de cada sucursal (pvcatsucursal.ciudadyedo,
 *  el renglón «C.P. · ciudad, estado» de su domicilio) para la tabla de
 *  existencias a nivel nacional. Sólo clave y ese texto: nada de la calle ni
 *  del domicilio de paquetería. Ruta aparte para no tocar /sucursales/contacto. */
export const SQL_SUCURSALES_UBICACION = `SELECT TOP 500 RTRIM(cve_sucursal) AS clave, RTRIM(ciudadyedo) AS ciudad
FROM pvcatsucursal ORDER BY cve_sucursal`;

type Fila = Record<string, unknown>;
const num = (v: unknown): number => (v == null || v === "" ? 0 : Number(v));
const txt = (v: unknown): string => (v == null ? "" : String(v).trim());
const telefono = (v: unknown): string | null => {
  const t = txt(v);
  return /\d{5,}/.test(t.replace(/\D/g, "")) ? t.slice(0, 40) : null;
};

function consulta(
  nombre: string,
  texto: string,
  parametros: ConsultaSql["parametros"] = [],
  timeoutMs = 10_000,
): ConsultaSql {
  return { nombre, texto, parametros, timeoutMs };
}

async function correr(c: ConsultaSql): Promise<Fila[]> {
  return (await (
    await consultorCatalogo()
  )(c)) as Fila[];
}

export type DiaSuperFast = {
  fecha: string;
  tipo: "B" | "I";
  tope: number;
  acumulado: number;
  /** Como la devuelve el SP: con el corte de las 16:00 aplicado a HOY. */
  resta: number;
};

export async function calendarioSuperFast(): Promise<{
  ahoraServidor: string;
  horaDeCorte: number;
  dias: DiaSuperFast[];
}> {
  const [hora, filas] = await Promise.all([
    correr(consulta("hora-servidor", SQL_HORA_SERVIDOR, [], 5_000)),
    correr(consulta("super-fast-calendario", SQL_SUPER_FAST_CALENDARIO)),
  ]);
  const ahora = txt(hora[0]?.["ahora"]);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(ahora))
    throw new Error("hora-servidor: el SQL no devolvió GETDATE()");
  const dias: DiaSuperFast[] = [];
  for (const f of filas) {
    const tipo = txt(f["tipo"]).toUpperCase();
    const fecha = txt(f["fecha"]);
    if ((tipo !== "B" && tipo !== "I") || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) continue;
    dias.push({
      fecha,
      tipo,
      tope: num(f["tope"]),
      acumulado: num(f["acumulado"]),
      resta: num(f["resta"]),
    });
  }
  return { ahoraServidor: ahora.slice(0, 19), horaDeCorte: 16, dias };
}

/* ── EL CUPO SUPER FAST DE HOY (Diego, 2026-12-28) ─────────────────────────
 *
 * El NT NO cuenta pedidos: cuenta PIEZAS. `spValidaSF` (BD viva, leído con
 * sys.sql_modules) suma `pvpedkitlog.cantidad` del pedido por tipo
 * (`pvcatborimp.tipo` B/G/P = bordado; el resto = impresión) y lo compara con
 * `pvTopeSF.Tope − pvTopeSF.Acumulado` del día (`Fecha`, `Tipo` B/I). El cupo
 * es NACIONAL: `pvTopeSF` no tiene sucursal. Lo usado se apunta en
 * `pvTopeSFDet` (Fecha, Pedido, Tipo, Ctd, Aplica) y, al aplicar (`Aplica = 1`),
 * se suma a `Acumulado`. Sin fila de hoy en `pvTopeSF` NO se supone el 500 que
 * el SP tiene escrito a mano al crearla: el límite va `null` («sin dato»). */

/** `pvTopeSF` de HOY (servidor SQL), por tipo, con la hora del servidor. */
export const SQL_SUPER_FAST_HOY = `SELECT TOP 4 RTRIM(t.Tipo) AS tipo, SUM(t.Tope) AS tope, SUM(t.Acumulado) AS acumulado
FROM pvTopeSF t
WHERE t.Fecha = CONVERT(DATE, GETDATE()) AND RTRIM(t.Tipo) IN ('B', 'I')
GROUP BY RTRIM(t.Tipo)`;

/** `pvTopeSFDet` de HOY: pedidos Super Fast aplicados y por confirmar. */
export const SQL_SUPER_FAST_PEDIDOS_HOY = `SELECT TOP 1
  COUNT(DISTINCT CASE WHEN d.Aplica = 1 THEN d.Pedido END) AS aplicados,
  COUNT(DISTINCT CASE WHEN ISNULL(d.Aplica, 0) = 0 THEN d.Pedido END) AS porConfirmar
FROM pvTopeSFDet d
WHERE d.Fecha = CONVERT(DATE, GETDATE())`;

export type CupoDeUnTipo = {
  /** `pvTopeSF.Tope` de hoy; `null` = el ERP no tiene fila de hoy. */
  limiteDelDia: number | null;
  /** `pvTopeSF.Acumulado` de hoy (piezas ya comprometidas). */
  usadosHoy: number;
  /** Tope − Acumulado (nunca < 0), y 0 pasadas las 16:00 como lo pinta el
   *  rayito (`Spu_SuperFastInfo`); `null` si no hay límite. */
  quedan: number | null;
};

export type CupoSuperFastDeHoy = {
  /** Hora del servidor SQL, `YYYY-MM-DDTHH:mm:ss`. */
  consultadoEn: string;
  fecha: string;
  horaDeCorte: number;
  pasoElCorte: boolean;
  unidad: "piezas";
  /** Lo que pidió Diego, del cupo que decide el Super Fast: el de bordados. */
  limiteDelDia: number | null;
  usadosHoy: number;
  quedan: number | null;
  bordados: CupoDeUnTipo;
  impresiones: CupoDeUnTipo;
  /** Pedidos Super Fast de hoy en todo el país (`pvTopeSFDet`). */
  pedidosHoy: number;
  pedidosPorConfirmar: number;
};

/** Pura: arma la respuesta con lo que contestó el SQL. */
export function armarCupoDeHoy(
  ahoraServidor: string,
  topes: readonly Fila[],
  pedidos: Fila | undefined,
): CupoSuperFastDeHoy {
  const ahora = txt(ahoraServidor);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(ahora))
    throw new Error("hora-servidor: el SQL no devolvió GETDATE()");
  const pasoElCorte = Number(ahora.slice(11, 13)) >= 16;
  const deTipo = (t: "B" | "I"): CupoDeUnTipo => {
    const f = topes.find((x) => txt(x["tipo"]).toUpperCase() === t);
    if (!f || f["tope"] == null)
      return { limiteDelDia: null, usadosHoy: num(f?.["acumulado"]), quedan: null };
    const limite = num(f["tope"]);
    const usados = num(f["acumulado"]);
    return {
      limiteDelDia: limite,
      usadosHoy: usados,
      quedan: pasoElCorte ? 0 : Math.max(0, limite - usados),
    };
  };
  const bordados = deTipo("B");
  return {
    consultadoEn: ahora.slice(0, 19),
    fecha: ahora.slice(0, 10),
    horaDeCorte: 16,
    pasoElCorte,
    unidad: "piezas",
    limiteDelDia: bordados.limiteDelDia,
    usadosHoy: bordados.usadosHoy,
    quedan: bordados.quedan,
    bordados,
    impresiones: deTipo("I"),
    pedidosHoy: num(pedidos?.["aplicados"]),
    pedidosPorConfirmar: num(pedidos?.["porConfirmar"]),
  };
}

export async function cupoSuperFastDeHoy(): Promise<CupoSuperFastDeHoy> {
  const [hora, topes, pedidos] = await Promise.all([
    correr(consulta("hora-servidor", SQL_HORA_SERVIDOR, [], 5_000)),
    correr(consulta("super-fast-hoy", SQL_SUPER_FAST_HOY)),
    correr(consulta("super-fast-pedidos-hoy", SQL_SUPER_FAST_PEDIDOS_HOY)),
  ]);
  return armarCupoDeHoy(txt(hora[0]?.["ahora"]), topes, pedidos[0]);
}

export async function festivos(ctx: Pick<Peticion, "query">) {
  const desde = (ctx.query.get("desde") ?? "").trim();
  if (desde && !/^\d{4}-\d{2}-\d{2}$/.test(desde))
    throw new ErrorDeApi(400, "validacion", "desde debe ser YYYY-MM-DD");
  const filas = await correr(
    consulta("festivos", SQL_FESTIVOS, [
      { nombre: "desde", tipo: "varchar", largo: 10, valor: desde },
    ]),
  );
  return filas
    .map((f) => ({ fecha: txt(f["fecha"]), descripcion: txt(f["descripcion"]).slice(0, 120) }))
    .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.fecha));
}

export async function contactoDeSucursales() {
  const filas = await correr(consulta("sucursales-contacto", SQL_SUCURSALES_CONTACTO));
  // Campo por campo: nada que no sea clave, nombre y teléfonos sale del bridge.
  return filas
    .map((f) => ({
      clave: txt(f["clave"]),
      nombre: txt(f["nombre"]),
      telefono1: telefono(f["telefono1"]),
      telefono2: telefono(f["telefono2"]),
    }))
    .filter((s) => s.clave.length > 0);
}

export async function ubicacionDeSucursales() {
  const filas = await correr(consulta("sucursales-ubicacion", SQL_SUCURSALES_UBICACION));
  return filas
    .map((f) => ({ clave: txt(f["clave"]), ciudad: txt(f["ciudad"]).slice(0, 120) || null }))
    .filter((s) => s.clave.length > 0);
}

export const rutas: Ruta[] = [
  {
    plantilla: "/super-fast/calendario",
    scope: "existencias:leer",
    /* Acumulado cambia durante el día: un minuto, como la existencia. */
    ttlMs: MIN,
    manejar: () => calendarioSuperFast(),
  },
  {
    plantilla: "/super-fast/hoy",
    scope: "existencias:leer",
    /* «Revisar» tiene que ver lo de ahora: sin caché del bridge. */
    ttlMs: 0,
    manejar: () => cupoSuperFastDeHoy(),
  },
  {
    plantilla: "/festivos",
    scope: "sucursales:leer",
    ttlMs: 60 * MIN,
    manejar: (c) => festivos(c),
  },
  {
    plantilla: "/sucursales/contacto",
    scope: "sucursales:leer",
    ttlMs: 60 * MIN,
    manejar: () => contactoDeSucursales(),
  },
  {
    plantilla: "/sucursales/ubicacion",
    scope: "sucursales:leer",
    ttlMs: 60 * MIN,
    manejar: () => ubicacionDeSucursales(),
  },
];
