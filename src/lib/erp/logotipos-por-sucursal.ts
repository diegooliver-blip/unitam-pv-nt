/* DE QUÉ SUCURSAL ES CADA LOGOTIPO (Diego, 2026-10-18).
 *
 * «Identificar primero cuáles logotipos son de cuáles sucursales y con eso
 * mantener actualizado el sistema por sucursal y las digitalizaciones que esa
 * sucursal tiene». La dueña de un logotipo es `pvcatlogotipos.cve_sucursal`
 * (B1, `LogosRepository.cs:356`); en la base viva hay 671 494 logotipos de 108
 * sucursales (SELECT del 2026-10-18, `conocimiento/negocio/recodificacion.md` §g).
 *
 * Fuentes, en orden:
 *  1. Bridge en vivo: `/erp/logotipos/buscar` (= `/api/v1/…`; réplica en SELECT de
 *     `Spu_solLogObtieneLogos` acción 3) y `GET /api/v1/logotipos/por-sucursal`
 *     (`bridge/consultas-logotipos.ts`).
 *  2. Copia de conteos por sucursal en `datos-reales/derivados/
 *     logotipos-por-sucursal.json`, que regenera `npm run datos:logotipos-por-sucursal`
 *     (sólo conteos y fechas; ni clientes ni descripciones).
 *  3. Sin ninguna de las dos: el índice estático de NORTE (`SUCURSAL_DEL_INDICE`),
 *     y la pantalla dice que la dueña no se confirmó en el ERP.
 *
 * Puro. Eval: evals/datos/reglas-logotipos-por-sucursal.ts. */

import { z } from "zod";
import copia from "@/../datos-reales/derivados/logotipos-por-sucursal.json";

export const LogotipoEnSucursal = z.object({
  cveLogo: z.string(),
  descripcion: z.string(),
  cveSucursal: z.string(),
  tipoAlta: z.string(),
  tipoLogo: z.string(),
  impreso: z.boolean(),
  estatus: z.enum(["Solicitado", "Autorizado", "Cancelado"]),
  enListaNegra: z.boolean(),
  fechaAlta: z.string().nullable(),
});
export type LogotipoEnSucursal = z.infer<typeof LogotipoEnSucursal>;

export const DigitalizacionesDeSucursal = z.object({
  cveSucursal: z.string(),
  nombre: z.string(),
  total: z.number(),
  nuevos: z.number(),
  recodificados: z.number(),
  modificados: z.number(),
  autorizados: z.number(),
  cancelados: z.number(),
  ultimaAlta: z.string().nullable(),
  enListaNegra: z.number(),
});
export type DigitalizacionesDeSucursal = z.infer<typeof DigitalizacionesDeSucursal>;

const norm = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();

/* ── QUÉ PASA SI ESTA SUCURSAL USA EL LOGOTIPO ─────────────────────────── */

export type EstadoEnLaSucursal =
  | { tipo: "propio"; etiqueta: string }
  | { tipo: "recodificacion"; etiqueta: string; deSucursal: string }
  | { tipo: "bloqueado"; etiqueta: string; motivo: string };

/** El mismo orden que `evaluarRecodificacion` (recodificacion.ts), sin lo que
 *  sólo da la ficha (imagen, fecha raíz, ya recodificado aquí): eso lo decide
 *  el aviso al elegir. Sirve para marcar cada renglón del buscador.
 *   B2 Cancelado (cualquier sucursal) · `AccionesLogotipos.cs:2474-2478`
 *   B1 misma sucursal ⇒ propio · `LogosRepository.cs:356`
 *   B3 Solicitado de otra · `AccionesLogotipos.cs:2480-2484`
 *   B5 lista negra `LogosNoRecod` · SP vivo `Spu_SolLogGeneraRecodificacion:120-121` */
export function estadoEnLaSucursal(
  l: Pick<LogotipoEnSucursal, "cveSucursal" | "estatus" | "enListaNegra">,
  sucursalQuePide: string,
): EstadoEnLaSucursal {
  const dueña = norm(l.cveSucursal);
  const pide = norm(sucursalQuePide);
  if (l.estatus === "Cancelado")
    return {
      tipo: "bloqueado",
      etiqueta: "Cancelado",
      motivo: "Tiene estatus de Cancelado: no se puede usar ni recodificar.",
    };
  if (dueña && dueña === pide) return { tipo: "propio", etiqueta: "De esta sucursal" };
  if (l.estatus === "Solicitado")
    return {
      tipo: "bloqueado",
      etiqueta: "En Diseño",
      motivo: `Es de ${dueña} y sigue Solicitado: Diseño no lo ha terminado, no se puede recodificar.`,
    };
  if (l.enListaNegra)
    return {
      tipo: "bloqueado",
      etiqueta: "No recodificable",
      motivo: `Está en la lista de logotipos que no se recodifican (LogosNoRecod).`,
    };
  return { tipo: "recodificacion", etiqueta: `De ${dueña}`, deSucursal: dueña };
}

/* ── B14 · UNA RECODIFICACIÓN DE OTRA TIENDA SÓLO CAMBIA COLOR ─────────── */

/** Texto literal del ERP (`Usp_VerificaModRecos:36`, vivo 2026-10-18). */
export const SOLO_COLOR_NO_MEDIDAS =
  "Recodificación desde otra tienda, No es posible hacer modificación de medidas";

/** ¿Se le pueden cambiar medidas al logotipo de esta elección? En el ERP una
 *  recodificación de otra tienda sólo admite cambio de color
 *  (`Usp_VerificaModRecos:34-37`). La elección sólo lleva `recodificar` cuando
 *  el logotipo es de otra sucursal (`recodificarDe`, también si ya hay copia
 *  aquí: sigue siendo de otra tienda). La plataforma NO bloquea la medida
 *  libre (definida por Diego el 2026-10-15/16): avisa con el texto del ERP. */
export const admiteCambioDeMedida = (
  recodificar: { deSucursal: string; porCambio?: unknown } | null | undefined,
): boolean => !recodificar || Boolean(recodificar.porCambio) || !norm(recodificar.deSucursal);

/* ── FILTRO DEL BUSCADOR ──────────────────────────────────────────────── */

export type Alcance = "todas" | "esta" | "otras";

export function filtrarPorAlcance<T extends { cveSucursal: string }>(
  filas: readonly T[],
  alcance: Alcance,
  sucursalQuePide: string,
): T[] {
  const pide = norm(sucursalQuePide);
  if (alcance === "esta") return filas.filter((f) => norm(f.cveSucursal) === pide);
  if (alcance === "otras") return filas.filter((f) => norm(f.cveSucursal) !== pide);
  return [...filas];
}

/* ── POR OMISIÓN, SÓLO LA SUCURSAL PROPIA (Diego, 2026-12-14) ──────────────
 * «Primero quiero que muestres SÓLO los de esa sucursal y ya si le pican al
 * botón de TODAS las sucursales, ahí sí que puedan verlas… si el logotipo es
 * de la propia sucursal, NO se maneja como copia o como RECODIFICACIÓN».
 * El interruptor nace apagado en cada apertura del buscador: no se guarda. */

export const TODAS_LAS_SUCURSALES_POR_OMISION = false;
export const ETIQUETA_TODAS_LAS_SUCURSALES = "Todas las sucursales";

/** Qué se le pide al bridge (`/logotipos/buscar?alcance=`): apagado, sólo los
 *  de la sucursal (filtra el SQL, no la tablet); encendido, propias + ajenas. */
export const alcanceDeConsulta = (todas: boolean): "todas" | "sucursal" =>
  todas ? "todas" : "sucursal";

/** Lo que se lista: apagado, sólo los de `sucursalQuePide` (aunque la fuente
 *  traiga más); encendido, todo, cada uno con su dueña. */
export function logotiposALaVista<T extends { cveSucursal: string }>(
  filas: readonly T[],
  todas: boolean,
  sucursalQuePide: string,
): T[] {
  return filtrarPorAlcance(filas, todas ? "todas" : "esta", sucursalQuePide);
}

/** ¿La dueña conocida es la sucursal que pide? Sin dueña no se afirma. */
export const esDeLaSucursal = (dueña: string | null | undefined, sucursalQuePide: string) =>
  norm(dueña) !== "" && norm(dueña) === norm(sucursalQuePide);

/** Nunca una lista vacía muda: se dice de qué sucursal no hay. */
export const avisoSinLogotiposDe = (sucursalQuePide: string, termino = "") =>
  `No hay logotipos de ${norm(sucursalQuePide)}${termino.trim() ? ` con «${termino.trim()}»` : ""}.`;

/* ── DIGITALIZACIONES POR SUCURSAL: VIVO O COPIA ──────────────────────── */

export type ResumenPorSucursal = {
  filas: DigitalizacionesDeSucursal[];
  /** «vivo» = bridge; «copia» = JSON del repo con su fecha. */
  origen: "vivo" | "copia";
  /** ISO de cuándo se leyó la copia; null si es vivo. */
  leidoEl: string | null;
  total: number;
};

const Copia = z.object({
  leidoEl: z.string(),
  fuente: z.string(),
  filas: z.array(DigitalizacionesDeSucursal),
});

export function resumenPorSucursal(vivo: unknown): ResumenPorSucursal {
  const v = z.array(DigitalizacionesDeSucursal).safeParse(vivo);
  if (v.success && v.data.length > 0)
    return {
      filas: v.data,
      origen: "vivo",
      leidoEl: null,
      total: v.data.reduce((s, f) => s + f.total, 0),
    };
  const c = Copia.parse(copia);
  return {
    filas: c.filas,
    origen: "copia",
    leidoEl: c.leidoEl,
    total: c.filas.reduce((s, f) => s + f.total, 0),
  };
}

/** Las digitalizaciones de una sucursal en el resumen; null si no aparece. */
export const deLaSucursal = (r: ResumenPorSucursal, suc: string) =>
  r.filas.find((f) => norm(f.cveSucursal) === norm(suc)) ?? null;
