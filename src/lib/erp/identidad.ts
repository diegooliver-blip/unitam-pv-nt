import { AGENTE_FIJO, USUARIO_DEL_ERP } from "@/lib/erp/hardcodes";

/* QUIÉN ESTÁ TRABAJANDO (2026-12-07 · inicio de sesión).
 *
 * Hasta hoy el agente y el usuario que captura eran `AGENTE_FIJO` /
 * `USUARIO_DEL_ERP` (JBARRIOS) en todo lo que se arma en la tablet. Con el
 * inicio de sesión son la persona que entró (`src/lib/sesion.ts` lo fija aquí
 * al entrar, al recargar y al salir).
 *
 * Vive aparte de React porque lo leen módulos puros (`pedido-pv/*`,
 * `alta-nt/*`, `pedido-nt/*`) que arman el JSON del pedido. Donde no hay
 * sesión —el bridge, las funciones de servidor, la batería de reglas— siguen
 * valiendo los fijos del piloto, que por eso no se borran de `hardcodes.ts`.
 *
 * Como en el NT, `@pAgente` y `@pCve_Usuario` viajan por separado
 * (`EditorPedido.cs:2013-2016, 2320`); aquí los dos son quien inició sesión,
 * porque la plataforma no tiene (todavía) un selector de vendedor aparte. */

let actual: string | null = null;

/** `null` = sin sesión: vuelven los fijos del piloto. */
export function fijarIdentidad(usuario: string | null): void {
  const u = (usuario ?? "").trim().toUpperCase();
  /* `cve_usuario` es varchar(15) (y `qgenera` también): nunca más largo. */
  actual = u ? u.slice(0, 15) : null;
}

/** El agente del pedido, del alta de cliente y de la solicitud de logotipo. */
export const agenteDeLaSesion = (): string => actual ?? AGENTE_FIJO;

/** El usuario que captura: `@pCve_Usuario`, `qgenera`, `Usuario` del contorno. */
export const usuarioDeLaSesion = (): string => actual ?? USUARIO_DEL_ERP;
