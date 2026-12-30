import sql from "mssql";
import {
  AltaClienteNtZ,
  SP_ALTA_CLIENTE,
  validarRfcComoElNt,
  type AltaClienteNt,
} from "@/lib/erp/pedido-pv/alta-cliente";
import { RFC_MOSTRADOR } from "@/lib/sat";
import { resolverClaveLibre } from "@/lib/clave-cliente";
import { poolFirmeSql, type PoolFirme } from "./pool-firme";
import type { ConfigSql } from "./config";
import {
  MENSAJE_ALTA_SIN_PERMISO,
  requisitosFaltantes,
  SQL_REQUISITOS_DEL_ALTA,
} from "./requisitos-del-alta";

/* EL ALTA DEL CLIENTE NUEVO, ANTES DE SU PEDIDO · `spu_GuardaCliente`.
 *
 * El pedido (`POST /erp/pedido-pv` y el buzón, que procesa el MISMO cuerpo)
 * trae `clienteNuevo` cuando el cliente no tiene clave en el NT. Aquí, en
 * este orden, como el NT:
 *   1. Forma (`AltaClienteNtZ`) y la clave del alta = `general.cve_cte`.
 *   2. NO DOS VECES: si esta misma llave de idempotencia ya dio de alta al
 *      cliente, se reutiliza su clave sin volver a ejecutar nada.
 *   3. La clave no debe existir. El SP, si existe, ACTUALIZA la ficha ajena
 *      (spu_GuardaCliente.sql:202-302); el NT lo evita preguntando antes
 *      (EditorClientes.cs:353-359 «Ya existe un cliente con clave X»).
 *      DESDE EL 2026-12-21 (comentario 14 de sucursal) la clave que trae el
 *      pedido es sólo la BASE: si está ocupada NO se rechaza —el rechazo
 *      llegaba después de cobrar y firmar—, se le busca sufijo libre
 *      (`resolverClaveLibre`: BASE, BASE-2, BASE-3…, 15 caracteres) y el
 *      pedido se reescribe con la clave que quedó (`pedido-pv.ts`).
 *   4. spValidaRFC (ClientesCRUDRepository.cs:18-21), en puro.
 *   5. RFC suspendido en otra sucursal → error 99 del SP (:91-95), leído antes.
 *      RFC real ya registrado con otra clave → se rechaza: es el mismo cliente
 *      y un alta nueva lo duplicaría. Más duro que el NT (que lo deja pasar),
 *      nunca más blando.
 *   6. Sin factura y sin CP: el de la sucursal (pvcatsucursal.PaqCodigoPostal).
 *   7. EXEC spu_GuardaCliente SÓLO con `real`. Sin él es ENSAYO: todo lo
 *      anterior corre (lecturas), el SP no; y un pedido REAL con un alta en
 *      ensayo no sale (quedaría colgado de una clave que no existe).
 * La primera alta real la autoriza Diego: ERP_ALTA_CLIENTE_REAL=1.
 *
 * `soloRevisar` (2026-12-30): lo mismo SIN escribir ni recordar nada, para la
 * revisión previa al cobro (`POST /erp/pedido-pv/revisar`). */

export const esAltaReal = (env: Record<string, string | undefined> = process.env) =>
  ["1", "true", "si", "sí"].includes((env["ERP_ALTA_CLIENTE_REAL"] ?? "").trim().toLowerCase());

export interface AccesoAltaCliente {
  /** ¿Existe ya esa clave en pvCatClientes o en RM00101? */
  claveExiste(clave: string): Promise<boolean>;
  /** Clientes con ese RFC: clave y si están suspendidos (HOLD = 1). */
  clientesConRfc(rfc: string): Promise<{ clave: string; suspendido: boolean }[]>;
  /** pvcatsucursal.PaqCodigoPostal; "" si no hay. */
  cpDeSucursal(sucursal: string): Promise<string>;
  /** Los permisos que el SP necesita y el usuario del bridge no tiene
   *  (`requisitos-del-alta.ts`); vacío = puede. Sólo lee. */
  permisosFaltantes?(): Promise<string[]>;
  /** EXEC spu_GuardaCliente → `@error` y `Mensaje`. */
  guardar(p: AltaClienteNt): Promise<{ error: number; mensaje: string }>;
}

export type ResultadoAlta =
  | {
      ok: true;
      clave: string;
      modo: "real" | "ensayo" | "repetido";
      /** La huella «mismo cliente» (base, nombre, contacto): la bitácora la
       *  guarda para que un reintento tras reiniciar el bridge la reconozca. */
      mismos?: string;
    }
  | { ok: false; status: number; mensaje: string; detalles?: string[] };

export interface OpcionesAlta {
  acceso: AccesoAltaCliente | null;
  real: boolean;
  /** Claves ya dadas de alta por llave de idempotencia (bitácora del envío). */
  hechas: Map<string, string>;
}

export async function darDeAltaAntesDelPedido(
  idempotencia: string,
  crudo: unknown,
  cveCte: string,
  op: OpcionesAlta,
  soloRevisar = false,
): Promise<ResultadoAlta> {
  const f = AltaClienteNtZ.safeParse(crudo);
  if (!f.success)
    return {
      ok: false,
      status: 400,
      mensaje: "El alta del cliente nuevo no tiene la forma que pide spu_GuardaCliente.",
      detalles: f.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    };
  const p = { ...f.data };
  const clave = p.idcliente.toUpperCase();
  if (clave !== cveCte.trim().toUpperCase())
    return {
      ok: false,
      status: 400,
      mensaje: `La clave del alta (${clave}) no es la del pedido (${cveCte}).`,
    };

  const ya = op.hechas.get(idempotencia);
  if (ya) return { ok: true, clave: ya, modo: "repetido" };
  /* El MISMO cliente (base, nombre y contacto) que este bridge ya dio de alta
   * con otra llave —«Corregir pedido» tras un rechazo del pedido—: se reusa su
   * clave en vez de darlo de alta otra vez con sufijo. */
  const mismos = `datos:${clave}|${p.nombre}|${p.tel1}|${p.correo.toLowerCase()}`;
  const yaEsos = op.hechas.get(mismos);
  if (yaEsos) return { ok: true, clave: yaEsos, modo: "repetido" };

  const rfc = validarRfcComoElNt(p.rfc);
  if (!rfc.ok) return { ok: false, status: 422, mensaje: rfc.motivo };

  if (!op.acceso) {
    if (op.real)
      return { ok: false, status: 503, mensaje: "Sin conexión al ERP no se puede dar de alta." };
    return { ok: true, clave, modo: "ensayo" };
  }

  const acceso = op.acceso;
  /* Antes que nada más: sin estos permisos el SP deshace TODA alta. */
  if (op.real && acceso.permisosFaltantes) {
    const faltan = await acceso.permisosFaltantes();
    if (faltan.length)
      return {
        ok: false,
        status: 503,
        mensaje: MENSAJE_ALTA_SIN_PERMISO,
        detalles: faltan.map((f) => `Para Sistemas: al usuario del bridge le falta ${f}`),
      };
  }
  const libre = await resolverClaveLibre(clave, (c) => acceso.claveExiste(c));
  if (!libre)
    return {
      ok: false,
      status: 409,
      mensaje: `No se encontró una clave libre en el punto de venta para dar de alta a este cliente (a partir de ${clave}). Avisa a Sistemas; el pedido no se mandó.`,
    };
  p.idcliente = libre;

  if (p.rfc !== RFC_MOSTRADOR) {
    const otros = await op.acceso.clientesConRfc(p.rfc);
    /* EL MISMO CLIENTE QUE ESTE CAMINO YA DIO DE ALTA (comentario 12,
     * 2026-12-28). «Corregir pedido» tras un pedido rechazado vuelve con otra
     * llave; si el bridge se reinició en medio, ya no lo recuerda y el RFC
     * —que él mismo registró con la clave base o con base-N— lo frenaba con
     * «ya está registrado». Mismo RFC y la clave que sale de su nombre: es él;
     * se reutiliza sin otro EXEC. Cualquier otra clave con ese RFC sigue
     * rechazándose (búscalo en la base). */
    const suyo = otros.find((o) => !o.suspendido && esDeLaBase(o.clave, clave));
    if (suyo) {
      if (!soloRevisar) {
        op.hechas.set(idempotencia, suyo.clave);
        op.hechas.set(mismos, suyo.clave);
      }
      return { ok: true, clave: suyo.clave, modo: "repetido", mismos };
    }
    if (otros.some((o) => o.suspendido))
      return {
        ok: false,
        status: 409,
        mensaje: "El cliente que desea dar de alta está SUSPENDIDO en otra sucursal.",
      };
    if (otros.length)
      return {
        ok: false,
        status: 409,
        mensaje: `El RFC ${p.rfc} ya está registrado: búscalo en la base en vez de darlo de alta otra vez.`,
        detalles: otros.slice(0, 10).map((o) => o.clave),
      };
  }

  if (!p.cp) {
    p.cp = (await op.acceso.cpDeSucursal(p.sucursal)).trim();
    if (!/^\d{5}$/.test(p.cp))
      return {
        ok: false,
        status: 422,
        mensaje: `El NT exige código postal y la sucursal ${p.sucursal} no tiene uno de 5 dígitos: captúralo.`,
      };
  }

  if (!op.real) return { ok: true, clave: libre, modo: "ensayo" };
  if (soloRevisar) return { ok: true, clave: libre, modo: "real" };

  const r = await op.acceso.guardar(p);
  if (r.error !== 0)
    return {
      ok: false,
      status: 502,
      mensaje: `El NT no dio de alta al cliente. Error ${r.error}-${r.mensaje}`,
    };
  op.hechas.set(idempotencia, libre);
  op.hechas.set(mismos, libre);
  return { ok: true, clave: libre, modo: "real", mismos };
}

/** ¿`clave` es la base o una de sus claves con sufijo (`resolverClaveLibre`:
 *  BASE, BASE-2…, recortando la base para caber en 15)? */
export function esDeLaBase(clave: string, base: string): boolean {
  const c = clave.trim().toUpperCase();
  const b = base.trim().toUpperCase();
  if (c === b) return true;
  const m = /^(.+)-(\d+)$/.exec(c);
  return !!m && Number(m[2]) >= 2 && b.startsWith(m[1]!);
}

/* ── Acceso real (lecturas siempre; el EXEC sólo lo llama `real`) ───────── */

export class AccesoAltaClienteSql implements AccesoAltaCliente {
  /** Pool de escritura propio que se tira y reconecta solo (bridge/pool-firme.ts). */
  readonly firme: PoolFirme<sql.ConnectionPool>;
  constructor(cfg: ConfigSql) {
    this.firme = poolFirmeSql(cfg, 1, "alta-cliente");
  }

  async claveExiste(clave: string): Promise<boolean> {
    const r = await this.firme.leer((pool) =>
      pool
        .request()
        .input("c", sql.VarChar(15), clave)
        .query<{ n: number }>(
          `SELECT (SELECT COUNT(*) FROM pvCatClientes WITH (NOLOCK) WHERE id_cte = @c)
              + (SELECT COUNT(*) FROM UNITA..RM00101 WITH (NOLOCK) WHERE CUSTNMBR = @c) AS n`,
        ),
    );
    return Number(r.recordset[0]?.n ?? 0) > 0;
  }

  async clientesConRfc(rfc: string): Promise<{ clave: string; suspendido: boolean }[]> {
    const r = await this.firme.leer((pool) =>
      pool
        .request()
        .input("r", sql.VarChar(25), rfc)
        .query<{ clave: string; hold: number }>(
          `SELECT TOP 20 RTRIM(CUSTNMBR) AS clave, HOLD AS hold
           FROM UNITA..RM00101 WITH (NOLOCK) WHERE TXRGNNUM = @r`,
        ),
    );
    return r.recordset.map((f) => ({ clave: f.clave, suspendido: Number(f.hold) === 1 }));
  }

  async cpDeSucursal(sucursal: string): Promise<string> {
    const r = await this.firme.leer((pool) =>
      pool
        .request()
        .input("s", sql.VarChar(15), sucursal)
        .query<{ cp: string | null }>(
          `SELECT RTRIM(PaqCodigoPostal) AS cp FROM pvcatsucursal WITH (NOLOCK) WHERE cve_sucursal = @s`,
        ),
    );
    return String(r.recordset[0]?.cp ?? "");
  }

  async permisosFaltantes(): Promise<string[]> {
    const r = await this.firme.leer((pool) =>
      pool.request().query<Record<string, unknown>>(SQL_REQUISITOS_DEL_ALTA),
    );
    return requisitosFaltantes(r.recordset[0]);
  }

  async guardar(p: AltaClienteNt): Promise<{ error: number; mensaje: string }> {
    /* NUNCA se reintenta; un error de conexión tira el pool para la próxima. */
    const r = await this.firme.escribir((pool) =>
      this.armarAlta(pool.request(), p).execute(`dbo.${SP_ALTA_CLIENTE}`),
    );
    const f = (r.recordset?.[0] ?? {}) as Record<string, unknown>;
    return { error: Number(f["@error"] ?? -1), mensaje: String(f["Mensaje"] ?? "").trim() };
  }

  private armarAlta(req: sql.Request, p: AltaClienteNt): sql.Request {
    const texto: [keyof AltaClienteNt, number | typeof sql.MAX][] = [
      ["idcliente", 15],
      ["nombre", 500],
      ["sucursal", 15],
      ["nomcorto", 15],
      ["contacto", 61],
      ["iva", 15],
      ["calle", 61],
      ["colonia", 61],
      ["municipio", 61],
      ["pais", 61],
      ["ciudad", 35],
      ["estado", 29],
      ["cp", 11],
      ["tel1", 21],
      ["tel2", 21],
      ["fax", 21],
      ["agente", 15],
      ["rfc", 25],
      ["susuario", 15],
      ["usocfdi", 200],
      ["correo", 81],
      ["correo2", 81],
      ["observac", 3000],
      ["listaPrecio", 20],
      ["observaciones", sql.MAX],
    ];
    for (const [k, n] of texto) req.input(k, sql.VarChar(n), p[k] as string);
    req.input("ctavta", sql.Int, p.ctavta);
    req.input("ctactovta", sql.Int, p.ctactovta);
    req.input("Categoria", sql.Int, p.Categoria);
    req.input("Regimen", sql.Int, p.Regimen);
    req.input("Constancia", sql.Xml, null);
    return req;
  }
}
