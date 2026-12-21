import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import sql from "mssql";
import { z } from "zod";
import { aLlavesDelSp, refDelResultado } from "@/lib/erp/pedido-pv/llaves-del-sp";
import { subirImagenDeLogotipo, type ConfigImagen } from "./logotipos-imagen";
import {
  JsonPedidoPvZ,
  LogotipoZ,
  PedlogoZ,
  errorDelSpEsSeguro,
  mensajeDelErp,
  rutaRegistroPedidosPv,
  type LogoEnviado,
  type ParaAutorizar,
  type SalidaPedidoPv,
} from "./pedido-pv";
import { poolFirmeSql, type PoolFirme } from "./pool-firme";
import { sanearMensaje, type ConfigSql } from "./config";

/* LA SOLICITUD DE LOGOTIPO SIN PEDIDO · `POST /erp/solicitud-logotipo`
 * (comentario 12 de sucursal, 2026-12-21).
 *
 * En el NT de escritorio la solicitud nace sin pedido (Spu_SolLogInsertaNvoLog +
 * Spu_SolLogInsertaHilos + imagen; conocimiento/logotipo/06-alta-y-uso-en-pedido.md).
 * Aquí la escribe `Usp_InsSolicitudLogoPv` (docs/erp/Usp_InsSolicitudLogoPv.v1.sql),
 * que son los bloques de alta de `Usp_InsPedidoPv` v4.9 en su propia transacción.
 *
 * - UNA llamada = UN logotipo (un lote parcial no tumba a los demás).
 * - Misma compuerta que el pedido: sesión firmada + `autorizar`.
 * - Idempotencia por llave, en SU registro (solicitudes-logo-pv.jsonl).
 * - Si el SP no está instalado: 501 `SP_NO_INSTALADO`. NUNCA se manda un pedido
 *   en su lugar. */

export const SP_SOLICITUD = "dbo.Usp_InsSolicitudLogoPv";
export const CODIGO_SP_NO_INSTALADO = "SP_NO_INSTALADO";
export const MENSAJE_SP_NO_INSTALADO =
  "Falta instalar la solicitud de logotipo en el punto de venta (Usp_InsSolicitudLogoPv). La solicitud no se envió.";
export const SQL_SOLICITUD_INSTALADA = `SELECT CASE WHEN OBJECT_ID('${SP_SOLICITUD}', 'P') IS NULL THEN 0 ELSE 1 END AS instalado`;

export const rutaRegistroSolicitudes = () =>
  join(dirname(rutaRegistroPedidosPv()), "solicitudes-logo-pv.jsonl");

/** Las posiciones donde irá el logotipo: las MISMAS llaves que lee la v4.9 de
 *  `pedidoLogos[]` para armar pvuPosicionesLogotipos. Opcional. */
const PosicionZ = PedlogoZ.pick({
  clave: true,
  cve_posic: true,
  cve_linea: true,
  cve_sublinea: true,
}).extend({ ref_logo: z.string().trim().min(1).max(10) });

export const JsonSolicitudZ = z.object({
  general: JsonPedidoPvZ.shape.general,
  /** El MISMO esquema de `logotipos[]` del pedido; exactamente uno. */
  logotipos: z.array(LogotipoZ).length(1),
  posiciones: z.array(PosicionZ).max(40).optional(),
});
export type JsonSolicitud = z.infer<typeof JsonSolicitudZ>;

export const CuerpoSolicitudZ = z.object({
  idempotencia: z.string().trim().min(8).max(100),
  json: JsonSolicitudZ,
  /** El JPG del logotipo (base64), si ya está listo. */
  jpg: z.string().min(1).optional(),
  sesion: z.string().max(600).optional(),
});
export type CuerpoSolicitud = z.infer<typeof CuerpoSolicitudZ>;

export type RespuestaSolicitud =
  | { ok: true; repetido: boolean; ref_logo: string; cve_logo: string; logo: LogoEnviado }
  | { ok: true; revisado: true }
  | {
      ok: false;
      error: { tipo: string; codigo?: string; mensaje: string; detalles?: string[] };
    };
export type SalidaSolicitud = { status: number; cuerpo: RespuestaSolicitud };

const falla = (
  status: number,
  tipo: string,
  mensaje: string,
  extra: { codigo?: string; detalles?: string[] } = {},
): SalidaSolicitud => ({ status, cuerpo: { ok: false, error: { tipo, mensaje, ...extra } } });

export interface AccesoSolicitud {
  /** ¿Existe `Usp_InsSolicitudLogoPv` en el ERP? Sólo lectura (OBJECT_ID). */
  instalado(): Promise<boolean>;
  /** EXEC del SP; regresa la clave del logotipo nuevo. Nunca se reintenta. */
  ejecutar(json: string): Promise<{ ref_logo: string; cve_logo: string }>;
}

export class AccesoSolicitudSql implements AccesoSolicitud {
  readonly firme: PoolFirme<sql.ConnectionPool>;
  constructor(cfg: ConfigSql) {
    this.firme = poolFirmeSql(cfg, 1, "solicitud-logo");
  }
  async instalado(): Promise<boolean> {
    const r = await this.firme.leer((pool) =>
      pool.request().query<{ instalado: number }>(SQL_SOLICITUD_INSTALADA),
    );
    return Number(r.recordset[0]?.instalado ?? 0) === 1;
  }
  async ejecutar(json: string): Promise<{ ref_logo: string; cve_logo: string }> {
    const r = await this.firme.escribir((pool) =>
      pool.request().input("json", sql.NVarChar(sql.MAX), json).execute(SP_SOLICITUD),
    );
    const f = (r.recordset?.[0] ?? null) as Record<string, unknown> | null;
    const ref = f ? refDelResultado(f) : "";
    const cve = String(f?.["cve_logotipo"] ?? "").trim();
    if (!ref || !cve) throw new Error("Usp_InsSolicitudLogoPv no regresó la clave del logotipo");
    return { ref_logo: ref, cve_logo: cve };
  }
}

/** El JSON de la plataforma con las llaves que lee el SP (camelCase, como la
 *  v4.9) + `general.idempotencia` + `posiciones[]`. */
export function aLlavesDeLaSolicitud(j: JsonSolicitud, idempotencia: string): unknown {
  const sp = aLlavesDelSp({
    general: j.general,
    logotipos: j.logotipos,
    Pedlogos: j.posiciones ?? [],
  }) as { general: Record<string, unknown>; logotipos: unknown[]; pedidoLogos: unknown[] };
  return {
    general: { ...sp.general, idempotencia },
    logotipos: sp.logotipos,
    ...(sp.pedidoLogos.length ? { posiciones: sp.pedidoLogos } : {}),
  };
}

export interface OpcionesSolicitud {
  acceso: AccesoSolicitud;
  /** La compuerta del pedido (`crearEnvioPedidoPv(...).autorizar`). */
  autorizar: (j: ParaAutorizar, sesion?: string) => Promise<SalidaPedidoPv | null>;
  imagen: () => ConfigImagen;
  fetch?: typeof fetch;
  /** null = sin archivo (pruebas). */
  registro?: string | null;
  sql?: ConfigSql | null;
}

export interface EnvioSolicitud {
  manejar(crudo: unknown): Promise<SalidaSolicitud>;
  /** La misma revisión, sin EXEC, sin imagen y sin anotar. */
  revisar(crudo: unknown): Promise<SalidaSolicitud>;
  instalado(): Promise<boolean>;
}

type Hecha = Extract<RespuestaSolicitud, { ok: true; repetido: boolean }>;

export function crearEnvioSolicitud(op: OpcionesSolicitud): EnvioSolicitud {
  const registro = op.registro === undefined ? rutaRegistroSolicitudes() : op.registro;
  const hechos = new Map<string, Hecha>();
  const enVuelo = new Map<string, Promise<SalidaSolicitud>>();
  /* EXEC que empezó y no se sabe cómo terminó: no se vuelve a ejecutar. */
  const dudosos = new Set<string>();

  if (registro && existsSync(registro))
    for (const linea of readFileSync(registro, "utf8").split(/\r?\n/)) {
      try {
        const e = JSON.parse(linea) as {
          idempotencia?: string;
          resultado?: Hecha;
          enCurso?: boolean;
          dudoso?: string;
          error?: string;
        };
        if (!e.idempotencia) continue;
        if (e.resultado?.ok) hechos.set(e.idempotencia, e.resultado);
        if (e.enCurso || e.dudoso) dudosos.add(e.idempotencia);
        if (e.resultado?.ok || e.error !== undefined) dudosos.delete(e.idempotencia);
      } catch {
        /* línea vacía o rota: se ignora */
      }
    }

  const anotar = (entrada: Record<string, unknown>): boolean => {
    if (!registro) return true;
    try {
      mkdirSync(dirname(registro), { recursive: true });
      appendFileSync(registro, JSON.stringify({ al: new Date().toISOString(), ...entrada }) + "\n");
      return true;
    } catch (e) {
      console.error(`[bridge] no se pudo anotar solicitudes-logo-pv.jsonl: ${String(e)}`);
      return false;
    }
  };

  /* Lo que el SP y el NT exigen, dicho antes de escribir. Sólo lecturas. */
  async function revisarSinEscribir(c: {
    json: JsonSolicitud;
    sesion?: string | undefined;
  }): Promise<SalidaSolicitud | null> {
    const j = c.json;
    const l = j.logotipos[0]!;
    const faltas: string[] = [];
    if (!l.descripcion.trim()) faltas.push("Falta el nombre del logotipo.");
    if (!j.general.cve_cte.trim())
      faltas.push("Falta el cliente: la solicitud no puede ir a nombre de mostrador.");
    if (!(Number(l.ancho) > 0) || !(Number(l.alto) > 0)) faltas.push("Faltan el ancho y el alto.");
    if (!l.tipo_logo?.trim()) faltas.push("Falta la técnica.");
    if (!l.cve_tamano?.trim()) faltas.push("Falta la clave de tamaño.");
    const hilos = l.hilos?.length ?? 0;
    if (hilos < 1 || hilos > 12) faltas.push("El ERP pide de 1 a 12 hilos.");
    const cel = String(l.autorizacion?.Celular ?? "").replace(/\D/g, "");
    const correo = String(l.autorizacion?.Correo ?? "").trim();
    if (cel.length !== 10 && !correo.includes("@"))
      faltas.push("Falta un celular de 10 dígitos o un correo para autorizar el diseño.");
    if ((j.posiciones ?? []).some((p) => p.ref_logo !== l.ref_logo))
      faltas.push("Las posiciones no son del logotipo de la solicitud.");
    if (faltas.length)
      return falla(422, "validacion", "A la solicitud de logotipo le faltan datos.", {
        detalles: faltas,
      });

    const no = await op.autorizar({ general: j.general, logotipos: j.logotipos, Pedlogos: [] }, c.sesion);
    if (no) {
      const e = (no.cuerpo as { error?: { tipo?: string; mensaje?: string } }).error;
      return falla(no.status, e?.tipo ?? "sesion", e?.mensaje ?? "No se pudo autorizar la solicitud.");
    }
    return null;
  }

  async function enviar(c: CuerpoSolicitud): Promise<SalidaSolicitud> {
    const ya = hechos.get(c.idempotencia);
    if (ya) return { status: 200, cuerpo: { ...ya, repetido: true } };
    if (dudosos.has(c.idempotencia))
      return falla(
        502,
        "dudoso",
        "No se sabe si esta solicitud quedó en el ERP. Búscala en el NT antes de mandarla otra vez; avisa a Sistemas.",
      );

    /* ¿Está el SP? Si no, 501 y nada más: nunca un pedido en su lugar. */
    let instalado: boolean;
    try {
      instalado = await op.acceso.instalado();
    } catch (e) {
      const r = randomUUID().slice(0, 8);
      console.error(
        `[solicitud-logo] ref=${r}: ${sanearMensaje(e instanceof Error ? e.message : String(e), op.sql ?? null)}`,
      );
      return falla(503, "sql", `No se pudo hablar con el ERP (ref ${r}).`);
    }
    if (!instalado)
      return falla(501, "sp", MENSAJE_SP_NO_INSTALADO, { codigo: CODIGO_SP_NO_INSTALADO });

    const rechazo = await revisarSinEscribir(c);
    if (rechazo) return rechazo;

    const l = c.json.logotipos[0]!;
    const suc = c.json.general.cve_sucursal.trim().toUpperCase();
    const datos = {
      sucursal: suc,
      qgenera: c.json.general.qgenera.trim().toUpperCase(),
      cve_cte: c.json.general.cve_cte.trim(),
    };
    if (!anotar({ idempotencia: c.idempotencia, enCurso: true, ...datos }))
      return falla(503, "sql", "No se pudo anotar la solicitud en el punto de venta: no se envió.");

    let r: { ref_logo: string; cve_logo: string };
    try {
      r = await op.acceso.ejecutar(JSON.stringify(aLlavesDeLaSolicitud(c.json, c.idempotencia)));
    } catch (e) {
      const msg = sanearMensaje(e instanceof Error ? e.message : String(e), op.sql ?? null);
      if (!errorDelSpEsSeguro(e)) {
        dudosos.add(c.idempotencia);
        anotar({ idempotencia: c.idempotencia, dudoso: msg });
        return falla(
          502,
          "dudoso",
          "No se sabe si esta solicitud quedó en el ERP. Búscala en el NT antes de mandarla otra vez; avisa a Sistemas.",
        );
      }
      anotar({ idempotencia: c.idempotencia, error: msg });
      return falla(502, "sql", mensajeDelErp("El ERP no aceptó la solicitud de logotipo", e, msg));
    }

    let logo: LogoEnviado = { ref_logo: l.ref_logo, cve_logo: r.cve_logo, imagen: "sin-imagen" };
    if (c.jpg) {
      try {
        const s = await subirImagenDeLogotipo(
          { cve_sucursal: suc, cve_logo: r.cve_logo, jpg: c.jpg },
          op.imagen(),
          op.fetch,
        );
        logo = { ...logo, imagen: s.simulado ? "simulada" : "subida" };
      } catch (e) {
        const ref = randomUUID().slice(0, 8);
        console.error(
          `[solicitud-logo] ref=${ref} imagen: ${sanearMensaje(e instanceof Error ? e.message : String(e), op.sql ?? null)}`,
        );
        logo = {
          ...logo,
          imagen: "error",
          detalle: `No se pudo dejar la imagen del logotipo (ref ${ref}). Avisa a Sistemas con esta referencia.`,
        };
      }
    }

    const resultado: Hecha = {
      ok: true,
      repetido: false,
      ref_logo: l.ref_logo,
      cve_logo: r.cve_logo,
      logo,
    };
    hechos.set(c.idempotencia, resultado);
    /* Bitácora: sin datos del cliente más allá de su clave. */
    anotar({ idempotencia: c.idempotencia, ...datos, resultado });
    console.log(`[bridge] solicitud de logotipo ${r.cve_logo} en ${suc} (imagen: ${logo.imagen})`);
    return { status: 200, cuerpo: resultado };
  }

  const forma = <T>(
    esquema: z.ZodType<T>,
    crudo: unknown,
  ): { ok: true; datos: T } | { ok: false; salida: SalidaSolicitud } => {
    const p = esquema.safeParse(crudo);
    if (p.success) return { ok: true, datos: p.data };
    return {
      ok: false,
      salida: falla(400, "validacion", "La solicitud no tiene la forma que espera el punto de venta.", {
        detalles: p.error.issues.slice(0, 12).map((i) => `${i.path.join(".")}: ${i.message}`),
      }),
    };
  };

  return {
    instalado: () => op.acceso.instalado(),
    async manejar(crudo) {
      const f = forma(CuerpoSolicitudZ, crudo);
      if (!f.ok) return f.salida;
      const llave = f.datos.idempotencia;
      const vuelo = enVuelo.get(llave);
      if (vuelo) return vuelo;
      const p = enviar(f.datos).finally(() => enVuelo.delete(llave));
      enVuelo.set(llave, p);
      return p;
    },
    async revisar(crudo) {
      const f = forma(CuerpoSolicitudZ.omit({ idempotencia: true, jpg: true }), crudo);
      if (!f.ok) return f.salida;
      return (await revisarSinEscribir(f.datos)) ?? { status: 200, cuerpo: { ok: true, revisado: true } };
    },
  };
}
