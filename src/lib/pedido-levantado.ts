import type { AvisoConfirmado } from "@/lib/avisos-prenda/registro";
import type { Encabezado, Entrega, Opciones, Partida } from "@/lib/calculo";
import type { Pago } from "@/lib/pago";
import type { PedidoLevantado } from "@/server/pedidos/contrato";
import {
  partidasADisco,
  partidasDeDisco,
  sinRecibidaDelCliente,
  sueltasDeDisco,
} from "@/lib/borrador";
import type { DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import { agenteDeLaSesion, sucursalDelEnvio, usuarioDeLaSesion } from "@/lib/erp/identidad";

/* EL PEDIDO LEVANTADO QUE FALTA MANDAR AL PUNTO DE VENTA (bitácora de
 * entrenamiento, 27-oct: PB 10606 se rehízo porque «un pedido levantado cuyo
 * envío falló se pierde al recargar la página»).
 *
 * Al levantar, el borrador se borra (ya no es un borrador) y el pedido vivía
 * sólo en memoria: una recarga —o un deploy que deja los chunks viejos en 404
 * y obliga a recargar— lo tiraba antes de que el NT contestara el folio PB.
 *
 * Aquí se guarda, en localStorage, lo que el comprobante necesita para
 * retomarlo: el pedido (sin `arte.proceso`, salvo el de un logotipo que eligió
 * «Así se va a bordar»: su vista con puntada es la imagen que se firmó y la
 * que el reenvío manda al NT; con la tabla de artes del
 * borrador), la firma ya confirmada, la llave de idempotencia con la que se
 * levantó y EL ESTADO DEL ENVÍO. La llave es la misma que viaja al bridge y al
 * buzón: reenviar con ella no levanta otro pedido en el NT. Y si ya hay folio
 * PB, no se reenvía nada (`queHacerAlRetomar`).
 *
 * Los montos NO se guardan como verdad: el JSON se vuelve a armar del pedido y
 * el bridge los recalcula contra IV00108, como siempre.
 *
 * Cuándo se borra: con «Siguiente cliente» (`reiniciar`). Ya enviado, caduca en
 * ocho horas como el borrador (la tablet es compartida).
 *
 * CADUCIDAD DURA DEL PENDIENTE (2026-12-14 · seguridad). Antes no caducaba
 * nunca: la firma del cliente y sus datos se quedaban en una tablet
 * compartida sin fecha de salida. Ahora dura `HORAS_PENDIENTE` (tres días:
 * cubre un fin de semana sin conexión). Nunca se va callado: desde
 * `HORAS_DE_AVISO` antes la pantalla del envío lo dice
 * (`caducidadDelPendiente`), y al caducar queda una CONSTANCIA sin datos del
 * cliente (folio, quién y cuándo: `leerCaducado`) que la pantalla enseña hasta
 * que alguien la da por vista.
 *
 * LA FIRMA SALE DEL DISCO EN CUANTO EL ERP CONFIRMA (`marcarEnviado`): el
 * pedido ya está en el punto de venta con su evidencia; la copia de la tablet
 * ya no la necesita. Su espejo:
 * `evals/datos/reglas-pedido-levantado-recarga.ts`. */

export const LLAVE_POR_ENVIAR = "unitam:pedido-levantado";
export const VERSION_POR_ENVIAR = 1;
const HORAS_YA_ENVIADO = 8;
/** Lo más que vive un pedido levantado SIN mandar. */
export const HORAS_PENDIENTE = 72;
/** Desde cuántas horas antes de caducar se avisa en pantalla. */
export const HORAS_DE_AVISO = 24;
export const LLAVE_CADUCADO = "unitam:pedido-levantado:caducado";

/** La constancia de un pendiente que caducó: SIN datos del cliente ni firma. */
export type PendienteCaducado = {
  folio: string;
  de: DeQuienEs | null;
  /** Cuándo se levantó y cuándo se retiró de la tablet. */
  en: number;
  caduco: number;
};

/** Cuánto le queda a un pendiente y, si ya falta poco, la frase de pantalla. */
export function caducidadDelPendiente(
  r: Pick<PedidoPorEnviar, "en" | "envio">,
  ahora = Date.now(),
): { horasRestantes: number; aviso: string | null } {
  if (r.envio.estado !== "pendiente") return { horasRestantes: Infinity, aviso: null };
  const horasRestantes = Math.max(0, HORAS_PENDIENTE - (ahora - r.en) / 3_600_000);
  if (horasRestantes > HORAS_DE_AVISO) return { horasRestantes, aviso: null };
  const falta =
    horasRestantes < 1
      ? "menos de una hora"
      : `${Math.ceil(horasRestantes)} ${Math.ceil(horasRestantes) === 1 ? "hora" : "horas"}`;
  return {
    horasRestantes,
    aviso: `Este pedido lleva ${Math.floor((ahora - r.en) / 3_600_000)} horas sin mandarse al punto de venta. En ${falta} se borra de esta tablet: mándalo ya o avisa a Sistemas.`,
  };
}

/** La frase de la constancia, para mostrador. */
export function avisoDeCaducado(c: PendienteCaducado): string {
  const quien = c.de?.usuario?.trim()
    ? ` Lo levantó ${c.de.usuario.trim()}${c.de.sucursal?.trim() ? ` en la sucursal ${c.de.sucursal.trim()}` : ""}.`
    : "";
  const dia = new Date(c.en).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
  return `El pedido ${c.folio}, levantado el ${dia}, pasó ${HORAS_PENDIENTE} horas sin mandarse al punto de venta y se borró de esta tablet.${quien} No llegó al punto de venta: hay que volver a capturarlo. Avisa a Sistemas.`;
}

export function leerCaducado(
  almacen: Almacen | null = almacenDelNavegador(),
): PendienteCaducado | null {
  try {
    const c = JSON.parse(almacen?.getItem(LLAVE_CADUCADO) ?? "null") as PendienteCaducado | null;
    return c && typeof c.folio === "string" && typeof c.en === "number" ? c : null;
  } catch {
    return null;
  }
}

/** La constancia ya se vio: se retira. */
export function olvidarCaducado(almacen: Almacen | null = almacenDelNavegador()): void {
  try {
    almacen?.removeItem(LLAVE_CADUCADO);
  } catch {
    /* sin almacenamiento no hay nada que borrar */
  }
}

export type EnvioDelLevantado =
  | { estado: "pendiente" }
  | {
      estado: "enviado";
      serie: string;
      folio: string | number;
      /** La respuesta completa del bridge (logotipos), tal cual; se valida al leer. */
      respuesta?: unknown;
    };

export type PedidoDelLevantado = {
  encabezado: Encabezado;
  opciones: Opciones;
  partidas: Partida[];
  entrega: Entrega;
  observaciones: string;
  pagos: Pago[];
  /** La firma con la que se confirmó. Se restaura sólo aquí: el pedido ya se
   *  levantó y no se puede editar, así que no hereda ninguna aprobación nueva. */
  firma: string | null;
  /** La digitalización como producto (2026-11-04). Opcional = compatible. */
  digitalizaciones?: DigitalizacionSuelta[] | undefined;
  /** v44 P7 · avisos confirmados al cliente (van al PDF). Opcional = compatible. */
  avisosConfirmados?: AvisoConfirmado[] | undefined;
};

/** QUIÉN LO LEVANTÓ Y DÓNDE (2026-12-09 · el pedido ya queda en la sucursal
 *  real de la cuenta). El JSON al punto de venta se arma con la sesión que
 *  esté abierta (`encabezado.ts`: sucursal, vendedor y quien captura): sin
 *  este dato, un pedido pendiente se mandaba solo con la cuenta de quien
 *  entrara después, a SU sucursal y a SU nombre. */
export type DeQuienEs = { usuario: string; agente: string; sucursal: string };

/** La cuenta que está trabajando ahora, como se guarda en el pendiente. */
export const cuentaDeLaSesion = (): DeQuienEs => ({
  usuario: usuarioDeLaSesion(),
  agente: agenteDeLaSesion(),
  sucursal: sucursalDelEnvio(),
});

const igual = (a: string | undefined, b: string) =>
  typeof a === "string" && a.trim() !== "" && a.trim().toUpperCase() === b.trim().toUpperCase();

/** ¿El pendiente lo levantó esta misma cuenta, en esta misma sucursal? Uno
 *  viejo, sin el dato, NO coincide: no se sabe de quién es. */
export function esDeEstaCuenta(
  r: Pick<PedidoPorEnviar, "de">,
  actual: DeQuienEs = cuentaDeLaSesion(),
): boolean {
  const de = r.de;
  return (
    !!de &&
    igual(de.usuario, actual.usuario) &&
    igual(de.agente, actual.agente) &&
    igual(de.sucursal, actual.sucursal)
  );
}

/** Lo que dice la pantalla cuando el pendiente es de otra cuenta. */
export function avisoDeOtraCuenta(r: Pick<PedidoPorEnviar, "de">): string {
  const de = r.de;
  if (!de || !de.usuario?.trim() || !de.sucursal?.trim())
    return "Este pedido se levantó antes y falta mandarlo al punto de venta, pero la tablet no guardó con qué cuenta ni en qué sucursal se levantó. No se manda solo con otra cuenta: avisa a Sistemas antes de volver a capturarlo.";
  const vendedor =
    de.agente?.trim() && !igual(de.agente, de.usuario) ? ` (vendedor ${de.agente.trim()})` : "";
  return `Este pedido lo levantó ${de.usuario.trim()}${vendedor} en la sucursal ${de.sucursal.trim()} y falta mandarlo al punto de venta. No se manda con otra cuenta: ${de.usuario.trim()} debe iniciar sesión en ${de.sucursal.trim()} para mandarlo.`;
}

export type PedidoPorEnviar = {
  v: number;
  en: number;
  llave: string;
  /** Quién lo levantó y en qué sucursal. Lo pone `guardarPorEnviar` con la
   *  sesión del momento; `null`/ausente = pendiente viejo, no se sabe. */
  de?: DeQuienEs | null;
  /** El folio que dio el servidor al levantar (o el provisional EV del demo). */
  folio: string;
  levantado: PedidoLevantado | null;
  pedido: PedidoDelLevantado;
  envio: EnvioDelLevantado;
};

/** Lo mínimo de `Storage` que se usa: así la eval prueba con un mapa. */
export type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function almacenDelNavegador(): Almacen | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export type QueHacer =
  | { accion: "mostrar-folio"; folioPv: string }
  | { accion: "reenviar"; llave: string }
  | { accion: "esperar-a-su-cuenta"; aviso: string };

/** Al retomar tras una recarga: con folio PB se enseña y NO se reenvía; sin
 *  él se reenvía con LA MISMA llave (el bridge y el buzón la reconocen), pero
 *  SÓLO si la sesión abierta es la de quien lo levantó, en su sucursal: con
 *  otra cuenta no se manda solo, se dice de quién es. */
export function queHacerAlRetomar(
  r: PedidoPorEnviar,
  actual: DeQuienEs = cuentaDeLaSesion(),
): QueHacer {
  if (r.envio.estado === "enviado")
    return { accion: "mostrar-folio", folioPv: `${r.envio.serie} ${Number(r.envio.folio)}` };
  if (!esDeEstaCuenta(r, actual))
    return { accion: "esperar-a-su-cuenta", aviso: avisoDeOtraCuenta(r) };
  return { accion: "reenviar", llave: r.llave };
}

/** El registro con el envío ya contestado. Sólo si la llave coincide: la
 *  respuesta de otro pedido no marca éste. */
export function conEnvio(
  r: PedidoPorEnviar,
  llave: string,
  envio: Extract<EnvioDelLevantado, { estado: "enviado" }>,
): PedidoPorEnviar {
  return r.llave === llave ? { ...r, envio } : r;
}

export function guardarPorEnviar(
  r: Omit<PedidoPorEnviar, "v" | "en">,
  almacen: Almacen | null = almacenDelNavegador(),
  ahora = Date.now(),
): boolean {
  if (!almacen) return false;
  /* Primero con la vista con puntada de «Así se va a bordar» (lo que se
   * firmó); si no cabe, sin ella: mejor el pedido con la otra imagen que
   * ningún pedido. */
  return escribirPorEnviar(r, almacen, ahora, true) || escribirPorEnviar(r, almacen, ahora, false);
}

function escribirPorEnviar(
  r: Omit<PedidoPorEnviar, "v" | "en">,
  almacen: Almacen,
  ahora: number,
  conservarPuntada: boolean,
): boolean {
  try {
    /* La foto ORIGINAL del cliente («Editar logotipo», 2026-11-13) NO viaja
     * al pedido levantado: ya se levantó, no se edita, y puede pesar megas.
     * Con ella el pedido podía no caber y perderse en una recarga. */
    const { partidas, digitalizaciones, artes } = partidasADisco(
      sinRecibidaDelCliente(r.pedido.partidas),
      r.pedido.digitalizaciones ?? [],
      conservarPuntada,
    );
    const { digitalizaciones: _d, ...pedido } = r.pedido;
    void _d;
    const disco = {
      ...r,
      /* Quien lo levanta es quien tiene la sesión al guardarlo. `null` = se
       * reescribe un pendiente viejo: no se le inventa dueño. */
      de: r.de === undefined ? cuentaDeLaSesion() : r.de,
      v: VERSION_POR_ENVIAR,
      en: ahora,
      pedido: { ...pedido, partidas, ...(digitalizaciones ? { digitalizaciones } : {}) },
      ...(artes ? { artes } : {}),
    };
    almacen.setItem(LLAVE_POR_ENVIAR, JSON.stringify(disco));
    return true;
  } catch (e) {
    /* Sin cuota: el pedido sigue en memoria y el envío sigue su curso, pero
     * una recarga ya no lo retoma. Se dice en la consola, no se calla. */
    if (conservarPuntada) return false;
    console.warn(
      `[pedido-levantado] no se pudo guardar ${r.llave}: ${e instanceof Error ? e.message : String(e)}`,
    );
    return false;
  }
}

export function leerPorEnviar(
  almacen: Almacen | null = almacenDelNavegador(),
  ahora = Date.now(),
): PedidoPorEnviar | null {
  if (!almacen) return null;
  let crudo: (PedidoPorEnviar & { artes?: unknown }) | null = null;
  try {
    const t = almacen.getItem(LLAVE_POR_ENVIAR);
    crudo = t ? (JSON.parse(t) as PedidoPorEnviar & { artes?: unknown }) : null;
  } catch {
    crudo = null;
  }
  if (!crudo) return null;
  const valido =
    crudo.v === VERSION_POR_ENVIAR &&
    typeof crudo.llave === "string" &&
    crudo.llave !== "" &&
    typeof crudo.folio === "string" &&
    typeof crudo.en === "number" &&
    crudo.pedido != null &&
    Array.isArray(crudo.pedido.partidas) &&
    Array.isArray(crudo.pedido.pagos) &&
    (crudo.envio?.estado === "pendiente" || crudo.envio?.estado === "enviado");
  const vencido =
    valido && crudo.envio.estado === "enviado" && ahora - crudo.en > HORAS_YA_ENVIADO * 3_600_000;
  const caduco =
    valido && crudo.envio.estado === "pendiente" && ahora - crudo.en > HORAS_PENDIENTE * 3_600_000;
  if (caduco) {
    /* Nunca callado: primero la constancia (sin cliente, sin firma), luego
     * se borra. Si la constancia no se pudo escribir, el pedido NO se borra. */
    try {
      const constancia: PendienteCaducado = {
        folio: crudo.folio,
        de: crudo.de ?? null,
        en: crudo.en,
        caduco: ahora,
      };
      almacen.setItem(LLAVE_CADUCADO, JSON.stringify(constancia));
      olvidarPorEnviar(almacen);
      console.warn(`[pedido-levantado] ${crudo.folio} caducó sin mandarse y se retiró.`);
      return null;
    } catch {
      /* sigue en el disco: se retoma como siempre */
    }
  }
  if (!valido || vencido) {
    olvidarPorEnviar(almacen);
    return null;
  }
  const { artes, ...resto } = crudo;
  return {
    ...resto,
    pedido: {
      ...resto.pedido,
      partidas: partidasDeDisco(resto.pedido.partidas, artes),
      ...(resto.pedido.digitalizaciones
        ? { digitalizaciones: sueltasDeDisco(resto.pedido.digitalizaciones, artes) }
        : {}),
    },
  };
}

/** Anota en el disco que el envío de `llave` ya contestó con folio. */
export function marcarEnviado(
  llave: string,
  envio: Extract<EnvioDelLevantado, { estado: "enviado" }>,
  almacen: Almacen | null = almacenDelNavegador(),
): void {
  const r = leerPorEnviar(almacen);
  if (!r || r.llave !== llave) return;
  /* Se reescribe el mismo pendiente: conserva a su dueño (o que no se sabe).
   * La FIRMA del cliente ya no se guarda: el ERP confirmó el pedido y la
   * tablet es compartida (2026-12-14). La de la pantalla abierta sigue en
   * memoria hasta «Siguiente cliente». */
  const confirmado = conEnvio(r, llave, envio);
  guardarPorEnviar(
    { ...confirmado, pedido: { ...confirmado.pedido, firma: null }, de: r.de ?? null },
    almacen,
  );
}

/** Al cerrar o vencer la sesión: lo YA ENVIADO sale de la tablet. Un pendiente
 *  se queda (perderlo es perder un pedido; tiene su propia caducidad). */
export function olvidarSiYaSeEnvio(almacen: Almacen | null = almacenDelNavegador()): void {
  try {
    const t = almacen?.getItem(LLAVE_POR_ENVIAR);
    const crudo = t ? (JSON.parse(t) as { envio?: { estado?: string } }) : null;
    if (crudo?.envio?.estado === "enviado") olvidarPorEnviar(almacen);
  } catch {
    /* ilegible: `leerPorEnviar` lo retira al siguiente arranque */
  }
}

export function olvidarPorEnviar(almacen: Almacen | null = almacenDelNavegador()): void {
  try {
    almacen?.removeItem(LLAVE_POR_ENVIAR);
  } catch {
    /* sin almacenamiento no hay nada que borrar */
  }
}
