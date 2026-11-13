import sql from "mssql";
import { sanearMensaje, type ConfigSql } from "./config";
import { GuardaDeSoloLectura } from "./guarda";
import type { Fila } from "./adaptadores";

/* EL ACCESO AL SQL DEL ERP (v41 · 7-A) · solo lectura, solo lista blanca.
 *
 * Decisiones para el SQL Server legacy de UNITAM (172.16.0.12, base UNITAM):
 *  - `encrypt` en false por omisión (UNITAM_SQL_ENCRYPT): los SQL viejos (2008/
 *    2012 sin parches) no hablan TLS 1.2, y tedious falla el handshake si se
 *    exige cifrado. Por la VPN el canal ya va cifrado.
 *  - `trustServerCertificate` en true por omisión (UNITAM_SQL_TRUST_CERT): el
 *    certificado autofirmado de un SQL viejo no valida contra ninguna CA.
 *  - Si el cifrado es obligatorio y el servidor solo sabe TLS 1.0, Node 17+ lo
 *    rechaza: UNITAM_SQL_TLS_MIN=TLSv1 baja el mínimo (solo si hace falta).
 *  - `instanceName` si viene UNITAM_SQL_INSTANCE: tedious pregunta el puerto al
 *    SQL Browser (UDP 1434). Si la VPN no deja pasar UDP, fijar UNITAM_SQL_PORT
 *    (el puerto gana sobre la instancia).
 *  - `connectionTimeout` 15 s y `requestTimeout` 30 s explícitos (los default de
 *    tedious son más cortos y spu_ConsultaArticulo cruza 4 veces IV00102).
 *  - Pool de 5 conexiones como máximo: es un piloto de una sucursal y el ERP
 *    atiende a todas las demás.
 */

type Parametro =
  | { nombre: string; tipo: "varchar"; largo: number; nulo?: true }
  | { nombre: string; tipo: "int" }
  | { nombre: string; tipo: "xml"; largo: number };

/** La lista blanca: los únicos SP que el bridge ejecuta, con su firma real
 *  (mapa-erp.md, con archivo:línea del checkout). Nada fuera de aquí corre. */
export const SP_PERMITIDOS = {
  // spu_pvuClientes_Lkp.sql:7-8
  spu_pvuClientes_Lkp: [
    { nombre: "pTextoBusqueda", tipo: "varchar", largo: 100 },
    { nombre: "pSucursal", tipo: "varchar", largo: 20 },
  ],
  // spu_pvuClientes_Sel.sql:7
  spu_pvuClientes_Sel: [{ nombre: "pCUSTNMBR", tipo: "varchar", largo: 15 }],
  // spu_pvCatSucursal_Lkp.sql:5-6 (sin parámetros)
  spu_pvCatSucursal_Lkp: [],
  // spu_Productos_Pedidos_Grd.sql:9-11
  spu_Productos_Pedidos_Grd: [{ nombre: "Modulo", tipo: "int" }],
  // spu_FamiliasDisponibles_Grd.sql:5-16 (sin parámetros): el nombre oficial
  // de cada clase PT_* (IV40400.ITMCLSDC). Excluye CONCEPT, PIN, ESCOLAR, BOLSAS.
  spu_FamiliasDisponibles_Grd: [],
  // spu_ConsultaArticulo.sql:4-7 (es @Sucursal, no @pSucursal)
  spu_ConsultaArticulo: [
    { nombre: "Articulo", tipo: "varchar", largo: 20 },
    { nombre: "Sucursal", tipo: "varchar", largo: 20 },
  ],
  // spu_PedidoPartida_Sel.sql:6-13; fechas y pedido se dejan en su default
  // (fechas iguales = sin «respetar precio», :26-31).
  spu_PedidoPartida_Sel: [
    { nombre: "pCve_Sucursal", tipo: "varchar", largo: 15 },
    { nombre: "pITEMNMBR", tipo: "varchar", largo: 31 },
  ],
  // v42 · firmas leídas de sys.parameters en vivo (2026-10-05); veredicto de la
  // guarda: solo lectura. Mapa: docs/erp/mapa-erp.md, «R10».
  // Sin parámetros: devuelve TODO el catálogo de tipos de prenda.
  Spu_Tipos_Productos_Pedidos_Grd: [],
  Spu_VistasClase_Lkp: [
    { nombre: "pClase", tipo: "varchar", largo: 50 },
    { nombre: "pIdTipoPrenda", tipo: "int" },
    { nombre: "pGirado", tipo: "int" },
    { nombre: "pBordado3D", tipo: "int" },
  ],
  // Tres result sets: regiones, posiciones y medidas por talla.
  // OJO: @pGirado aquí es VARCHAR(1), no int como en Spu_VistasClase_Lkp.
  Spu_RegionesPrendaPosic_Sel: [
    { nombre: "pVista_Nombre", tipo: "varchar", largo: 50 },
    { nombre: "pClase", tipo: "varchar", largo: 50 },
    { nombre: "pIdTipoPrenda", tipo: "int" },
    { nombre: "pTipoMediano", tipo: "int" },
    { nombre: "pIdTipoLogo", tipo: "int" },
    { nombre: "pGirado", tipo: "varchar", largo: 1 },
    { nombre: "pBordado3D", tipo: "int" },
  ],
  // v43 · firma leída de sys.parameters en vivo (2026-10-05); veredicto de la
  // guarda: solo lectura (SELECT de pvcatborimp + unita..iv00108). Paso 1a de
  // la cadena del NT (conocimiento/negocio/transacciones-del-pedido.md T3-T5).
  // La versión con «ñ» (Spu_SolLogObtieneTamañoLogo) NO existe en producción.
  Spu_SolLogObtieneTamanoLogo: [
    { nombre: "tamano", tipo: "int" },
    { nombre: "bordado", tipo: "varchar", largo: 1 },
    { nombre: "bordado3D", tipo: "int" },
  ],
  // spu_Posiciones_Grd · el grid de «agregar posiciones» del NT: por clave de
  // posición + línea + sublínea, `Agregado` = en cuántas prendas está dada de
  // alta (COUNT sobre pvuPosicionPrenda). Solo lectura: sólo escribe #Grupos.
  // @pGrupos XML: '<Partidas><Partida ID="PT_CAMISA"/></Partidas>'.
  spu_Posiciones_Grd: [{ nombre: "pGrupos", tipo: "xml", largo: 200 }],
  // v44 · logotipos YA dados de alta (pvcatlogotipos). Firma de sys.parameters
  // en vivo (2026-10-05); guarda: solo lectura (sólo escribe #TmpLogosGrd).
  // Filtra `status <> 'C'`: NO filtra por autorización (restricciones-logotipos.md).
  spu_pvCatLogotipos_Grd: [
    { nombre: "pCve_Sucursal", tipo: "varchar", largo: 15 },
    { nombre: "pCve_Cte", tipo: "varchar", largo: 15 },
    { nombre: "pBusqueda", tipo: "varchar", largo: 58 },
  ],
  // v45 · HISTORIAL DE COMPRAS (2026-10-06). Los tres son del NT y pasan la
  // guarda en vivo (spu_Pedidos_Sel llama a spu_PesoComplemento, que también
  // pasa). Firmas de sys.parameters en vivo; mapa-erp.md «R13».
  // Spu_Pedidos_Lkp: el buscador de «Consulta pedido» del NT
  // (BuscadorPedidosRepository.cs:17-20). @TextoBusqueda NULL = todos los
  // folios; @Cliente = la clave; @Usuario limita a sus sucursales (pvcatusu_suc).
  Spu_Pedidos_Lkp: [
    { nombre: "TextoBusqueda", tipo: "varchar", largo: 30, nulo: true },
    { nombre: "Cliente", tipo: "varchar", largo: 20 },
    { nombre: "Usuario", tipo: "varchar", largo: 20 },
  ],
  // La serie de pedido (pvcatsucfolio tipo 'P') de cada sucursal del usuario:
  // Spu_Pedidos_Lkp no trae la sucursal y spu_Pedidos_Sel la exige.
  spu_pvCatSucursal_Usuario_Lkp: [{ nombre: "pCve_Usuario", tipo: "varchar", largo: 15 }],
  // spu_Pedidos_Sel: lo que el NT carga al abrir un pedido (Unitam.DataEntities/
  // Pedidos/Spu_Pedidos_Sel.cs). 13 result sets: encabezado, nombres, partidas,
  // pvPedNomMod, bordados (pvPedKitLog), cintas, … El bridge sólo usa 0-4.
  spu_Pedidos_Sel: [
    { nombre: "pCve_Sucursal", tipo: "varchar", largo: 15 },
    { nombre: "pSerie", tipo: "varchar", largo: 2 },
    { nombre: "pFolio", tipo: "varchar", largo: 15 },
  ],
} as const satisfies Record<string, readonly Parametro[]>;

export type SpPermitido = keyof typeof SP_PERMITIDOS;
export type Valores = Record<string, string | number | null>;

/** Lo que el servicio necesita del ERP; el modo simulado implementa lo mismo. */
export interface Ejecutor {
  version(): Promise<string>;
  ejecutar(sp: SpPermitido, valores: Valores): Promise<Fila[][]>;
}

export class ErrorDeRed extends Error {}
/** El SP pasó su tiempo máximo (`TIMEOUT_POR_SP`). Es «de red» para el
 *  servicio (sirve snapshot) pero NO se reintenta: repetir una consulta lenta
 *  solo triplica la carga sobre el ERP. */
export class ErrorDeTiempoDeSp extends ErrorDeRed {}

/** Tiempo máximo por SP (ms). Medidos en vivo el 2026-10-05: ConsultaArticulo
 *  cruza 4 veces IV00102 y Spu_RegionesPrendaPosic_Sel devuelve ~13 600 filas
 *  en la camisa 13; los catálogos chicos contestan en < 1 s. */
export const TIMEOUT_POR_SP: Record<string, number> = {
  spu_ConsultaArticulo: 45_000,
  Spu_RegionesPrendaPosic_Sel: 45_000,
  spu_Posiciones_Grd: 30_000,
  spu_Productos_Pedidos_Grd: 30_000,
  Spu_Pedidos_Lkp: 20_000,
};
export const TIMEOUT_SP_POR_OMISION = 15_000;
export class ErrorDeGuarda extends Error {}
export class ErrorDeParametro extends Error {}

/** Revisa que los valores correspondan exactamente a la firma del SP. */
export function validarValores(sp: SpPermitido, valores: Valores): void {
  if (!(sp in SP_PERMITIDOS)) throw new ErrorDeGuarda(`SP fuera de la lista blanca: ${sp}`);
  const firma: readonly Parametro[] = SP_PERMITIDOS[sp];
  const nombres = new Set(firma.map((p) => p.nombre));
  for (const k of Object.keys(valores)) {
    if (!nombres.has(k)) throw new ErrorDeParametro(`${sp} no recibe @${k}`);
  }
  for (const p of firma) {
    const v = valores[p.nombre];
    if (v === undefined) throw new ErrorDeParametro(`${sp} requiere @${p.nombre}`);
    if (v === null) {
      if (p.tipo === "varchar" && p.nulo) continue;
      throw new ErrorDeParametro(`@${p.nombre} no admite NULL`);
    }
    if (p.tipo === "int" && (typeof v !== "number" || !Number.isInteger(v))) {
      throw new ErrorDeParametro(`@${p.nombre} debe ser entero`);
    }
    if (p.tipo === "xml" && (typeof v !== "string" || v.length > p.largo)) {
      throw new ErrorDeParametro(`@${p.nombre} debe ser XML de hasta ${p.largo} caracteres`);
    }
    if (p.tipo === "varchar" && (typeof v !== "string" || v.length > p.largo)) {
      // Rechazar en vez de truncar: un VarChar(n) truncado cambia la búsqueda.
      throw new ErrorDeParametro(`@${p.nombre} debe ser texto de hasta ${p.largo} caracteres`);
    }
  }
}

const CODIGOS_DE_RED = new Set([
  "ESOCKET",
  "ETIMEOUT",
  "ECONNCLOSED",
  "ECONNRESET",
  "ENOTOPEN",
  "EINSTLOOKUP",
]);

export function esDeRed(e: unknown): boolean {
  const c = (e as { code?: string } | null)?.code;
  return (c !== undefined && CODIGOS_DE_RED.has(c)) || e instanceof sql.ConnectionError;
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** La configuración del pool del ERP; la comparte el envío del pedido
 *  (`pedido-pv.ts`), que escribe y por eso no pasa por la lista blanca. */
export function configDelPool(c: ConfigSql): sql.config {
  return {
    server: c.server,
    database: c.database,
    user: c.user,
    password: c.password,
    connectionTimeout: 15_000,
    // El tope real lo pone TIMEOUT_POR_SP por consulta (con cancel()).
    requestTimeout: 60_000,
    pool: { max: 5, min: 0, idleTimeoutMillis: 30_000 },
    options: {
      encrypt: c.encrypt,
      trustServerCertificate: c.trustServerCertificate,
      enableArithAbort: true,
      appName: "unitam-erp-bridge",
      ...(c.puerto ? {} : c.instancia ? { instanceName: c.instancia } : {}),
      ...(c.tlsMinimo ? { cryptoCredentialsDetails: { minVersion: c.tlsMinimo as "TLSv1" } } : {}),
    },
    ...(c.puerto ? { port: c.puerto } : {}),
  };
}

export class EjecutorSql implements Ejecutor {
  private pool: Promise<sql.ConnectionPool> | null = null;
  private readonly guarda: GuardaDeSoloLectura;

  constructor(private readonly cfg: ConfigSql) {
    this.guarda = new GuardaDeSoloLectura((sp) => this.leerDefinicion(sp));
  }

  private conectar(): Promise<sql.ConnectionPool> {
    if (!this.pool) {
      const config = configDelPool(this.cfg);
      const pool = new sql.ConnectionPool(config);
      pool.on("error", () => {
        this.pool = null;
      });
      this.pool = pool.connect().catch((e: unknown) => {
        this.pool = null;
        throw e;
      });
    }
    return this.pool;
  }

  /** Reintenta solo errores de red, con espera creciente (2 reintentos). */
  private async conReintentos<T>(
    etiqueta: string,
    fn: (p: sql.ConnectionPool) => Promise<T>,
  ): Promise<T> {
    let ultimo: unknown;
    for (let intento = 0; intento <= 2; intento++) {
      try {
        return await fn(await this.conectar());
      } catch (e) {
        ultimo = e;
        if (!esDeRed(e) || e instanceof ErrorDeTiempoDeSp) break;
        this.pool = null;
        if (intento < 2) await esperar(300 * 3 ** intento);
      }
    }
    const msg = sanearMensaje(ultimo instanceof Error ? ultimo.message : String(ultimo), this.cfg);
    console.error(`[erp] ${etiqueta} falló: ${msg}`);
    if (ultimo instanceof ErrorDeTiempoDeSp) throw ultimo;
    if (esDeRed(ultimo)) throw new ErrorDeRed(msg);
    throw new Error(msg);
  }

  private leerDefinicion(sp: string): Promise<string | null> {
    return this.conReintentos(`definición de ${sp}`, async (p) => {
      const r = await p
        .request()
        .input("nombre", sql.NVarChar(256), sp)
        .query<{ definition: string | null }>(
          "SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(@nombre)",
        );
      return r.recordset[0]?.definition ?? null;
    });
  }

  async version(): Promise<string> {
    return this.conReintentos("@@VERSION", async (p) => {
      const r = await p.request().query<{ v: string }>("SELECT @@VERSION AS v");
      return (r.recordset[0]?.v ?? "").split("\n")[0]?.trim() ?? "";
    });
  }

  async ejecutar(sp: SpPermitido, valores: Valores): Promise<Fila[][]> {
    validarValores(sp, valores);
    const veredicto = await this.guarda.revisar(sp);
    if (!veredicto.ok)
      throw new ErrorDeGuarda(`${sp} rechazado por la guarda de solo lectura: ${veredicto.motivo}`);

    const inicio = Date.now();
    const recordsets = await this.conReintentos(sp, async (p) => {
      const req = p.request();
      for (const par of SP_PERMITIDOS[sp] as readonly Parametro[]) {
        const v = valores[par.nombre];
        if (par.tipo === "int") req.input(par.nombre, sql.Int, v);
        else if (par.tipo === "xml") req.input(par.nombre, sql.Xml, v);
        else req.input(par.nombre, sql.VarChar(par.largo), v);
      }
      const tope = TIMEOUT_POR_SP[sp] ?? TIMEOUT_SP_POR_OMISION;
      let reloj: ReturnType<typeof setTimeout> | undefined;
      const corte = new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => {
          req.cancel();
          rechazar(new ErrorDeTiempoDeSp(`${sp} pasó ${tope} ms`));
        }, tope);
      });
      try {
        const r = await Promise.race([req.execute(sp), corte]);
        return r.recordsets as unknown as Fila[][];
      } finally {
        clearTimeout(reloj);
      }
    });
    // Log: nombre, tiempo y filas. Nunca valores de parámetros ni de columnas.
    console.log(
      `[erp] ${sp} ${Date.now() - inicio} ms · ${recordsets.map((r) => r.length).join("/")} filas`,
    );
    return recordsets;
  }
}
