/* LO QUE `spu_GuardaCliente` NECESITA FUERA DE `UNITAM` (2026-12-30).
 *
 * Diego: «si selecciono cliente nuevo y hago todo el proceso, haga lo que haga,
 * no sirve». Causa: el SP borra y escribe SIEMPRE en `SEGURIDAD..pvClienteSAT`
 * (aunque no haya constancia) y el usuario del bridge no podía abrir esa base
 * (error 916). El SP lo atrapa y hace ROLLBACK: ningún cliente nuevo se daba de
 * alta y su pedido moría ya cobrado y firmado. `/erp/salud-escritura` decía que
 * sí se podía porque sólo preguntaba por el EXECUTE del SP.
 *
 * El EXECUTE no basta: con `is_db_chaining_on = 0` (así están UNITAM, UNITA y
 * SEGURIDAD, leído el 2026-12-30) cada objeto de OTRA base pide permiso propio.
 * Los de UNITAM no van aquí: ésos los cubre el EXECUTE (mismo dueño).
 *
 * La lista se coteja contra la definición del SP (`docs/erp/spu_GuardaCliente.vivo.sql`)
 * en `evals/datos/reglas-requisitos-del-alta.ts`. */

export type Requisito = { objeto: string; permiso: "SELECT" | "INSERT" | "DELETE" | "EXECUTE" };

export const REQUISITOS_DEL_ALTA: readonly Requisito[] = [
  { objeto: "UNITAM.dbo.spu_GuardaCliente", permiso: "EXECUTE" },
  { objeto: "UNITA.dbo.RM00101", permiso: "SELECT" },
  { objeto: "UNITA.dbo.RM00101", permiso: "INSERT" },
  { objeto: "UNITA.dbo.RM00102", permiso: "INSERT" },
  { objeto: "UNITA.dbo.RM00106", permiso: "INSERT" },
  { objeto: "UNITA.dbo.zDP_RM00103SI", permiso: "EXECUTE" },
  { objeto: "UNITA.dbo.z_Pkv_CteHistorico_Insert", permiso: "EXECUTE" },
  /* SELECT: el DELETE del SP filtra con WHERE Cliente = @idcliente. */
  { objeto: "SEGURIDAD.dbo.pvClienteSAT", permiso: "SELECT" },
  { objeto: "SEGURIDAD.dbo.pvClienteSAT", permiso: "DELETE" },
  { objeto: "SEGURIDAD.dbo.pvClienteSAT", permiso: "INSERT" },
];

/** Una columna r0…rN por requisito: 1 = lo tiene. Sólo lee. */
export const COLUMNAS_DE_REQUISITOS = REQUISITOS_DEL_ALTA.map(
  (r, i) => `ISNULL(HAS_PERMS_BY_NAME('${r.objeto}', 'OBJECT', '${r.permiso}'), 0) AS r${i}`,
).join(",\n       ");
export const SQL_REQUISITOS_DEL_ALTA = `SELECT ${COLUMNAS_DE_REQUISITOS}`;

/** Los que faltan, «PERMISO en objeto». Sin fila o sin la columna = falta:
 *  lo que no se pudo comprobar nunca se da por bueno. */
export function requisitosFaltantes(fila: Record<string, unknown> | undefined): string[] {
  return REQUISITOS_DEL_ALTA.filter((_, i) => Number(fila?.[`r${i}`] ?? 0) !== 1).map(
    (r) => `${r.permiso} en ${r.objeto}`,
  );
}

/** Lo que lee la colaboradora: qué pasa y cómo sacar la venta hoy. */
export const MENSAJE_ALTA_SIN_PERMISO =
  "El ERP no deja dar de alta clientes nuevos desde la plataforma: falta un permiso que da Sistemas. Mientras tanto, da de alta al cliente en el punto de venta de escritorio y aquí búscalo en «Ya es cliente».";
