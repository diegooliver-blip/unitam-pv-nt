import {
  AGENTE_FIJO,
  SUCURSAL_DE_CONSULTA,
  SUCURSAL_DEL_ENVIO,
  USUARIO_DEL_ERP,
} from "@/lib/erp/hardcodes";

/* QUIÉN ESTÁ TRABAJANDO Y DÓNDE (2026-12-07 · «ya no hay NADA hardcodeado, ya
 * todo va a ser REAL»).
 *
 * Todo lo que la tablet manda al ERP sale de la cuenta con que se inició
 * sesión (`src/lib/sesion.ts` lo fija aquí al entrar, al recargar, al cambiar
 * de sucursal o de vendedor y al salir):
 *
 *   · quién captura (`@pCve_Usuario`, `qgenera`, `Usuario` del contorno):
 *     SIEMPRE quien inició sesión;
 *   · el vendedor (`@pAgente`): quien inició sesión si es vendedor en el ERP;
 *     si no lo es, el vendedor de su sucursal que eligió en «Atiende» (como en
 *     el NT, donde viajan por separado: `EditorPedido.cs:2013-2016, 2320`);
 *   · la sucursal donde se CONSULTA (existencias, precios, clientes, listas):
 *     la de la sesión;
 *   · la sucursal donde se ESCRIBE el pedido: la de la sesión, en cuanto el
 *     `Usp_InsPedidoPv` instalado la respete (v4.8). Mientras siga fijándola,
 *     PRUEBAS: es donde el procedimiento lo dejaría de todos modos, y la
 *     pantalla lo dice.
 *
 * Vive aparte de React porque lo leen módulos puros (`pedido-pv/*`,
 * `alta-nt/*`, `pedido-nt/*`). Donde no hay sesión —el bridge, las funciones de
 * servidor, la batería de reglas— valen los valores del piloto de
 * `hardcodes.ts`, que por eso no se borran. */

export type Identidad = {
  usuario: string;
  esAgente: boolean;
  /** El vendedor elegido cuando quien entró no es vendedor ("" = falta). */
  vendedor: string;
  sucursal: string;
  /** La serie de pedidos que el ERP le tiene a esa sucursal ("" = no vino). */
  serie: string;
  /** ¿El ERP ya guarda el pedido en la sucursal que se le manda? */
  envioReal: boolean;
  /** La sesión firmada por el bridge: autoriza cada pedido. */
  firma: string;
};

let actual: Identidad | null = null;

const alto = (v: string | null | undefined) => (v ?? "").trim().toUpperCase();

/** `null` = sin sesión: vuelven los valores del piloto. Acepta sólo el usuario
 *  (forma vieja) para las reglas que no necesitan más. */
export function fijarIdentidad(id: Partial<Identidad> | string | null): void {
  if (id === null) {
    actual = null;
    return;
  }
  const d: Partial<Identidad> = typeof id === "string" ? { usuario: id } : id;
  const usuario = alto(d.usuario).slice(0, 15); // cve_usuario / qgenera: varchar(15)
  if (!usuario) {
    actual = null;
    return;
  }
  actual = {
    usuario,
    esAgente: d.esAgente ?? true,
    vendedor: alto(d.vendedor).slice(0, 15),
    sucursal: alto(d.sucursal),
    serie: alto(d.serie),
    envioReal: d.envioReal ?? false,
    firma: d.firma ?? "",
  };
}

/** El vendedor del pedido, del alta de cliente y de la solicitud de logotipo.
 *  "" = quien entró no es vendedor y todavía no elige uno (el flujo lo frena:
 *  el ERP no guarda un pedido sin vendedor). */
export const agenteDeLaSesion = (): string =>
  actual ? (actual.esAgente ? actual.usuario : actual.vendedor) : AGENTE_FIJO;

/** Quien captura: `@pCve_Usuario`, `qgenera`, `Usuario` del contorno. */
export const usuarioDeLaSesion = (): string => actual?.usuario ?? USUARIO_DEL_ERP;

/** La sucursal de la cuenta: con ella se consultan existencias, precios,
 *  clientes y listas. */
export const sucursalDeConsulta = (): string =>
  /* PRUEBAS es una cuenta de pruebas sin inventario: el ERP no le tiene
   * existencias ni precios (comprobado 2026-12-07: `spu_ConsultaArticulo` y
   * `spu_PedidoPartida_Sel` devuelven cero tallas). Quien entra en PRUEBAS
   * consulta en la sucursal del piloto, como desde el 2026-10-06. */
  !actual?.sucursal || actual.sucursal === SUCURSAL_DEL_ENVIO
    ? SUCURSAL_DE_CONSULTA
    : actual.sucursal;

/** La sucursal donde queda ESCRITO el pedido (y de la que sale su IVA, su
 *  serie y sus plazos). */
export const sucursalDelEnvio = (): string =>
  actual?.envioReal && actual.sucursal ? actual.sucursal : SUCURSAL_DEL_ENVIO;

/** La serie de pedidos de `sucursal`, como la leyó del ERP el inicio de sesión
 *  (`pvcatsucursal.serie`, `bridge/sesion.ts`). Sólo si `sucursal` es donde va
 *  a quedar el pedido de esta cuenta y la serie tiene forma de serie; si no,
 *  `null`: no se manda una serie ajena ni una adivinada. El servidor la usa
 *  sólo para el folio de una sucursal que no está en su lista estática
 *  (`server/pedidos/servicio.ts`); los montos no dependen de ella. */
export const serieDelEnvio = (sucursal: string): string | null =>
  actual &&
  actual.envioReal &&
  actual.sucursal === alto(sucursal) &&
  /^[A-Z0-9-]{1,4}$/.test(actual.serie)
    ? actual.serie
    : null;

/** ¿El pedido va a quedar en la sucursal de la cuenta? `false` = todavía cae
 *  en PRUEBAS porque el ERP no tiene instalado el procedimiento v4.8. */
export const envioEnLaSucursalDeLaCuenta = (): boolean =>
  !actual || sucursalDelEnvio() === actual.sucursal;

/** La sesión firmada que acompaña a cada pedido ("" = sin sesión). */
export const firmaDeLaSesion = (): string => actual?.firma ?? "";

/** ¿Hay alguien con sesión? (En el bridge, el servidor y la batería, no.) */
export const haySesion = (): boolean => actual !== null;

/* ── LA SESIÓN RECHAZADA (seguridad, 2026-12-14) ─────────────────────────────
 * Desde hoy la firma viaja en CADA llamada al ERP (`ruta-al-bridge.ts`, cabecera
 * `X-Unitam-Sesion`). Si el bridge o la puerta contestan que esa firma ya no
 * vale (venció, o el bridge cambió de secreto), la sesión local se cierra y la
 * pantalla vuelve a pedir quién es. Quien sabe cerrarla es `src/lib/sesion.ts`,
 * que se apunta aquí; este módulo sigue sin conocer React ni `localStorage`.
 *
 * SIN BUCLES: sólo cuenta el rechazo de la firma que HOY está puesta. Cerrada
 * la sesión ya no hay firma, así que las respuestas tardías de otras consultas
 * en vuelo (con la firma vieja) no vuelven a disparar nada. */
let alRechazar: (() => void) | null = null;

/** `sesion.ts` se apunta aquí para cerrar la sesión rechazada. */
export function alRechazarLaSesion(f: (() => void) | null): void {
  alRechazar = f;
}

/** El ERP rechazó `firma`. `true` = era la vigente y se cerró la sesión. */
export function sesionRechazada(firma: string): boolean {
  if (!firma || !actual || actual.firma !== firma) return false;
  actual = null;
  alRechazar?.();
  return true;
}
