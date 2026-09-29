import { esPendiente, type Campo } from "@/lib/alta-nt/contrato";

export { conValor, esPendiente, pendiente, type Campo } from "@/lib/alta-nt/contrato";

/* EL PEDIDO EN EL NT · un solo contrato, tipado.
 *
 * Los 51 parámetros de `spu_Pedidos_Ins_Upd` con el tipo y el largo del T-SQL
 *   NT-ventas/BD/Stored Procedures/spu_Pedidos_Ins_Upd.sql:11-64
 * en el orden en que los llena el ERP de escritorio
 *   NT-ventas/Unitam.Repositories/Pedidos/PedidosCRUDRepository.cs:16-106
 * a partir de `EditorPedido.GenerarDTO`
 *   NT-ventas/Unitam.Core/Pedidos/Models/EditorPedido.cs:1967-2200
 * y dentro de la transacción de `UscPedidosEdit.Guardar`
 *   NT-ventas/Unitam.UI/Pedidos/UscPedidosEdit.cs:1343-1363 (Commit / Rollback).
 *
 * NO HAY PROCEDIMIENTOS DE DETALLE APARTE. Partidas, logotipos por renglón,
 * nombres, cintas y digitalizaciones viajan como XML dentro del MISMO `exec`
 * (spu_Pedidos_Ins_Upd.sql:53-58) y el procedimiento los inserta él mismo en
 * pvPedMod (1136), pvPedNombre (1170), pvPedNomMod (1211), pvPedKitLog
 * (1238-1257), pvPedCintas (1263) y pvpeddigit (1411). Los PAGOS tampoco
 * viajan: el SP solo recibe `@pMontoApartado` (línea 22); el desglose por
 * forma de pago no es parte de este contrato.
 *
 * EL NT PONE EL FOLIO. Un alta nueva manda serie y folio en null
 * (spu_Pedidos_Ins_Upd.sql:860) y el SP los saca de pvCatSucFolio
 * (876-885); el ERP los adopta del resultado (PedidosCRUDRepository.cs:108-115).
 *
 * Misma regla que el alta de logotipo (`alta-nt/contrato.ts`): lo que la
 * plataforma no sabe viaja `{ pendiente: true, motivo }`, nunca como valor; el
 * puerto real se niega a mandar un pedido con pendientes. Puro: sin DOM ni red. */

/* ── 1. Tipos del T-SQL ──────────────────────────────────────────────────── */

export type TipoSqlPedido =
  | { tipo: "varchar"; largo: number | "max" }
  | { tipo: "char"; largo: number }
  | { tipo: "int" }
  | { tipo: "tinyint" }
  | { tipo: "numeric"; precision: number; escala: number }
  | { tipo: "money" }
  | { tipo: "datetime" }
  | { tipo: "xml" };

const vc = (largo: number | "max"): TipoSqlPedido => ({ tipo: "varchar", largo });
const ch = (largo: number): TipoSqlPedido => ({ tipo: "char", largo });
const INT: TipoSqlPedido = { tipo: "int" };
const TINY: TipoSqlPedido = { tipo: "tinyint" };
const MONEY: TipoSqlPedido = { tipo: "money" };
const XML: TipoSqlPedido = { tipo: "xml" };

export const NOMBRES_DE_PARAMETRO = [
  "pSerie",
  "pFolio",
  "pCve_Sucursal",
  "pCve_Cte",
  "pProspecto",
  "pAgente",
  "pCve_Usuario",
  "pOrd_Compra",
  "pFechaEnt",
  "pCotizacion",
  "pCve_Entrega",
  "pMontoApartado",
  "pSurtirParcial",
  "pIVAIncluido",
  "pPrendasDaniadas",
  "pIncluirCostoLogo",
  "pIncluirCostoCinta",
  "pSubtotal",
  "pIVA",
  "pTotal",
  "pMangaCorta",
  "pPersonalizaPeso",
  "pFletesCalculados",
  "pPesoCalculado",
  "pEnvioDirecto",
  "pObservaciones",
  "pDir_entrega",
  "pCodigoPostal",
  "pCalle1",
  "pCalle2",
  "pNumExt",
  "pNumInt",
  "pCiudad",
  "pColonia",
  "pEstado",
  "pTelefono",
  "pCelular",
  "pAtencionA",
  "pId_Paqueteria",
  "pRecogeEnSucural",
  "pPartidas",
  "pNombres",
  "pNombresPartidas",
  "pLogotipos",
  "pCintas",
  "pDigitalizaciones",
  "pPedidoComplemento",
  "pSucursalEnvia",
  "pComplementoPropCli",
  "pSuperFast",
  "pRecuperar",
] as const;
export type NombreDeParametro = (typeof NOMBRES_DE_PARAMETRO)[number];

export type RenglonDelPedido = {
  /** Línea del parámetro en spu_Pedidos_Ins_Upd.sql. */
  linea: number;
  campo: NombreDeParametro;
  sql: TipoSqlPedido;
  /** `null` aceptado: el SP lo lee como «no viene» (alta nueva, XML sin filas). */
  aceptaNull: boolean;
};

const r = (
  linea: number,
  campo: NombreDeParametro,
  sql: TipoSqlPedido,
  aceptaNull = false,
): RenglonDelPedido => ({ linea, campo, sql, aceptaNull });

/** spu_Pedidos_Ins_Upd.sql:11-64, parámetro por parámetro. */
export const CONTRATO_DEL_PEDIDO: readonly RenglonDelPedido[] = [
  r(11, "pSerie", vc(2), true),
  r(12, "pFolio", vc(15), true),
  r(13, "pCve_Sucursal", ch(15)),
  r(14, "pCve_Cte", vc(15)),
  r(15, "pProspecto", INT),
  r(16, "pAgente", vc(15)),
  r(17, "pCve_Usuario", vc(15)),
  r(18, "pOrd_Compra", vc(50)),
  r(19, "pFechaEnt", { tipo: "datetime" }),
  r(20, "pCotizacion", vc(17)),
  r(21, "pCve_Entrega", ch(2)),
  r(22, "pMontoApartado", { tipo: "numeric", precision: 18, escala: 2 }),
  r(23, "pSurtirParcial", ch(1)),
  r(24, "pIVAIncluido", ch(1)),
  r(25, "pPrendasDaniadas", ch(1)),
  r(26, "pIncluirCostoLogo", ch(1)),
  r(27, "pIncluirCostoCinta", ch(1)),
  r(28, "pSubtotal", MONEY),
  r(29, "pIVA", MONEY),
  r(30, "pTotal", MONEY),
  r(31, "pMangaCorta", ch(1)),
  r(32, "pPersonalizaPeso", ch(1)),
  r(33, "pFletesCalculados", INT),
  r(34, "pPesoCalculado", { tipo: "numeric", precision: 10, escala: 3 }),
  r(35, "pEnvioDirecto", vc(1)),
  r(37, "pObservaciones", vc("max")),
  r(38, "pDir_entrega", vc("max")),
  r(39, "pCodigoPostal", vc(10)),
  r(40, "pCalle1", vc(30)),
  r(41, "pCalle2", vc(50)),
  r(42, "pNumExt", vc(10)),
  r(43, "pNumInt", vc(10)),
  r(44, "pCiudad", vc(50)),
  r(45, "pColonia", vc(50)),
  r(46, "pEstado", vc(50)),
  r(47, "pTelefono", vc(20)),
  r(48, "pCelular", vc(20)),
  r(49, "pAtencionA", vc(30)),
  r(50, "pId_Paqueteria", TINY),
  r(51, "pRecogeEnSucural", vc(1)),
  r(53, "pPartidas", XML),
  r(54, "pNombres", XML, true),
  r(55, "pNombresPartidas", XML, true),
  r(56, "pLogotipos", XML, true),
  r(57, "pCintas", XML, true),
  r(58, "pDigitalizaciones", XML, true),
  r(60, "pPedidoComplemento", vc(17)),
  r(61, "pSucursalEnvia", vc(20)),
  r(62, "pComplementoPropCli", TINY),
  r(63, "pSuperFast", vc(2)),
  r(64, "pRecuperar", vc(2)),
];

export type ValorSql = string | number | null;
export type ParametrosDelPedido = Record<NombreDeParametro, Campo<ValorSql>>;

/* ── 2. El pedido completo ───────────────────────────────────────────────── */

export type LogoDelPedido = {
  /** `llaveDeLogo(bordado)`: referencia (`logo` o `arte:<huella>`) + tamaño + técnica. */
  referencia: string;
  /** La clave que dio el alta (`ResultadoAlta.cveLogotipo`); null si aún no hay. */
  cveLogotipo: string | null;
};

export type PedidoNT = {
  parametros: ParametrosDelPedido;
  contexto: {
    /** Folio de la plataforma. NO es el del NT (lo asigna el SP): viaja fuera
     *  de los parámetros para amarrar los dos. */
    folioPvNt: string;
    /** = `registro.llaveIdempotencia`: mismo pedido, misma llave. */
    idempotencia: string;
    sucursal: string;
    logos: LogoDelPedido[];
  };
};

/* ── 3. La validación ────────────────────────────────────────────────────── */

export type ErrorDelPedido =
  | { tipo: "desborda"; campo: string; que: string }
  | { tipo: "tipo-sql"; campo: string; que: string }
  | { tipo: "regla-erp"; campo: string; que: string };

export type ValidacionDelPedido = {
  errores: ErrorDelPedido[];
  pendientes: { campo: string; motivo: string }[];
  /** Sin errores ni pendientes: se puede mandar tal cual. */
  lista: boolean;
};

const MONEY_MAX = 922337203685477;

function revisar(rg: RenglonDelPedido, v: ValorSql, errores: ErrorDelPedido[]): void {
  const campo = rg.campo;
  if (v === null) {
    if (!rg.aceptaNull) errores.push({ tipo: "tipo-sql", campo, que: `${campo} no acepta null.` });
    return;
  }
  const sql = rg.sql;
  if (
    sql.tipo === "varchar" ||
    sql.tipo === "char" ||
    sql.tipo === "xml" ||
    sql.tipo === "datetime"
  ) {
    if (typeof v !== "string") {
      errores.push({ tipo: "tipo-sql", campo, que: `${campo} tiene que ser texto.` });
      return;
    }
    if (
      (sql.tipo === "varchar" || sql.tipo === "char") &&
      sql.largo !== "max" &&
      v.length > sql.largo
    ) {
      errores.push({
        tipo: "desborda",
        campo,
        que: `${campo}: ${v.length} caracteres no caben en ${sql.tipo}(${sql.largo}); el NT lo truncaría.`,
      });
    }
    if (sql.tipo === "xml" && !v.trim().startsWith("<")) {
      errores.push({ tipo: "tipo-sql", campo, que: `${campo} tiene que ser XML.` });
    }
    if (sql.tipo === "datetime" && Number.isNaN(Date.parse(v))) {
      errores.push({ tipo: "tipo-sql", campo, que: `${campo} no es una fecha.` });
    }
    return;
  }
  if (typeof v !== "number" || !Number.isFinite(v)) {
    errores.push({ tipo: "tipo-sql", campo, que: `${campo} tiene que ser un número.` });
    return;
  }
  const fuera =
    sql.tipo === "tinyint"
      ? !Number.isInteger(v) || v < 0 || v > 255
      : sql.tipo === "int"
        ? !Number.isInteger(v) || Math.abs(v) > 2147483647
        : sql.tipo === "money"
          ? Math.abs(v) > MONEY_MAX
          : Math.abs(v) >= 10 ** (sql.precision - sql.escala);
  if (fuera)
    errores.push({ tipo: "tipo-sql", campo, que: `${campo}: ${v} no cabe en ${sql.tipo}.` });
}

/** Todo lo que impide mandar el pedido y todo lo que falta saber. Pura. */
export function validarPedidoNT(p: PedidoNT): ValidacionDelPedido {
  const errores: ErrorDelPedido[] = [];
  const pendientes: { campo: string; motivo: string }[] = [];
  for (const rg of CONTRATO_DEL_PEDIDO) {
    const c = p.parametros[rg.campo];
    if (esPendiente(c)) {
      pendientes.push({ campo: rg.campo, motivo: c.motivo });
      continue;
    }
    revisar(rg, c.valor, errores);
  }
  const v = (n: NombreDeParametro): ValorSql | undefined => {
    const c = p.parametros[n];
    return esPendiente(c) ? undefined : c.valor;
  };
  /* spu_Pedidos_Ins_Upd.sql:105-109
   *   IF (ISNULL(@pIVA, 0) = 0) raiserror('No tiene monto de IVA', 16, 1) */
  if (v("pIVA") === 0) {
    errores.push({
      tipo: "regla-erp",
      campo: "pIVA",
      que: "El NT no guarda un pedido con IVA en cero.",
    });
  }
  /* spu_Pedidos_Ins_Upd.sql:111-115
   *   if (isnull(@pCve_Cte, '') = '') raiserror('El cliente no exite', 16, 1) */
  if (v("pCve_Cte") === "") {
    errores.push({
      tipo: "regla-erp",
      campo: "pCve_Cte",
      que: "El NT no guarda un pedido sin clave de cliente.",
    });
  }
  /* spu_Pedidos_Ins_Upd.sql:374-378
   *   if ISNULL(@pAgente, '') = '' raiserror('Favor de seleccionar el agente', 16, 1) */
  if (v("pAgente") === "") {
    errores.push({
      tipo: "regla-erp",
      campo: "pAgente",
      que: "El NT no guarda un pedido sin agente.",
    });
  }
  /* spu_Pedidos_Ins_Upd.sql:81 y 860: serie y folio juntos = edición; los dos
   * en null = alta. Uno solo no es ninguna de las dos. */
  if ((v("pSerie") === null) !== (v("pFolio") === null)) {
    errores.push({
      tipo: "regla-erp",
      campo: "pFolio",
      que: "Serie y folio van los dos o ninguno.",
    });
  }
  /* Un logotipo sin clave no se puede referenciar: pvPedKitLog.logo es la
   * cve_logo del catálogo (spu_Pedidos_Ins_Upd.sql:1238-1257). */
  for (const l of p.contexto.logos) {
    if (!l.cveLogotipo) {
      pendientes.push({
        campo: `logo:${l.referencia}`,
        motivo: `El logotipo «${l.referencia}» todavía no tiene clave en el NT: primero su alta, luego el pedido.`,
      });
    }
  }
  return { errores, pendientes, lista: errores.length === 0 && pendientes.length === 0 };
}
