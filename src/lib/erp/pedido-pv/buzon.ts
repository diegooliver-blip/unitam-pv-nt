/* EL BUZÓN DEL PEDIDO AL PUNTO DE VENTA · la lógica pura (Diego, 2026-10-24).
 *
 * «Que LEVANTAR PEDIDO sea un trigger para que reciba el JSON de ese pedido,
 * como un webhook, y automáticamente lo mande al NT.» La laptop de Diego no
 * alcanza el bridge (vive en la PC de Sistemas, 127.0.0.1:8787), así que el
 * pedido viaja por relevo:
 *
 *   tablet ──encolarPedidoPv──▶ Redis (Upstash) ◀──sondeo 3 s── bridge
 *   tablet ◀─estadoPedidoPv──── Redis            ──resultado──▶ (mismo registro)
 *
 * El bridge procesa cada envío por el MISMO camino que `POST /erp/pedido-pv`
 * (`bridge/pedido-pv.ts`: Zod, sólo PRUEBAS, montos contra IV00108, SP, JPG,
 * idempotencia). Este archivo es sólo aritmética: llaves, forma del registro,
 * topes y lo que la pantalla dice en cada estado. Lo usan la función de
 * servidor (`server/pedidos/buzon-pv.ts`), el bridge (`bridge/buzon.ts`) y el
 * script `npm run pedido:buzon`. Su espejo: `evals/datos/reglas-buzon-pedido-pv.ts`.
 *
 * LLAVES EN REDIS
 *   pvbuzon:cola            lista  ids en-cola (LPUSH tablet, LMOVE bridge)
 *   pvbuzon:procesando      lista  ids que el bridge sacó y aún no termina; sólo
 *                                  se quitan (LREM) tras guardar el resultado, y
 *                                  el rescate devuelve a la cola lo que se quedó
 *   pvbuzon:recientes       lista  últimos ids (para el script), recortada
 *   pvbuzon:envio:<id>      texto  el registro completo en JSON, TTL 7 días
 * El id ES la llave de idempotencia del pedido: un reintento de la tablet
 * no crea otro envío, y el bridge no levanta dos veces. */

export const LLAVE_COLA = "pvbuzon:cola";
export const LLAVE_RECIENTES = "pvbuzon:recientes";
export const LLAVE_PROCESO = "pvbuzon:procesando";
export const llaveDeEnvio = (id: string) => `pvbuzon:envio:${id}`;
export const TTL_ENVIO_S = 7 * 24 * 60 * 60;
export const MAX_RECIENTES = 200;

/** El cuerpo (JSON + JPG en base64) cabe en una petición de función de Vercel
 *  (~4.5 MB) con medio mega de holgura. */
export const MAX_CUERPO_DEL_BUZON = 4_000_000;

/** La llave de idempotencia es el id: misma forma que pide el bridge
 *  (`CuerpoPedidoPvZ`: 8–100) y sin caracteres que rompan la llave de Redis. */
export const PATRON_ID_DE_ENVIO = /^[A-Za-z0-9_-]{8,100}$/;
export const idDeEnvioValido = (id: unknown): id is string =>
  typeof id === "string" && PATRON_ID_DE_ENVIO.test(id);

/** Cada cuánto pregunta el bridge, y cuánto espera la tablet antes de decir
 *  «quedó en cola». */
export const SONDEO_BRIDGE_MS = 3_000;
export const SONDEO_TABLET_MS = 2_500;
export const ESPERA_TABLET_MS = 60_000;
/** Un envío tomado por el bridge que no terminó en 10 min se reintenta. */
export const TOMADO_VENCE_MS = 10 * 60 * 1000;
/** Cada cuánto el bridge revisa `pvbuzon:procesando` (además de al arrancar). */
export const RESCATE_BRIDGE_MS = 60_000;

export type EstadoDelEnvio = "en-cola" | "tomado" | "enviado" | "ensayo" | "error";

export type LogoDelResultado = {
  ref_logo: string;
  cve_logo: string;
  imagen: string;
  detalle?: string;
};

export type ResultadoDelEnvio =
  | {
      ok: true;
      serie: string;
      folio: string;
      folioLargo?: string;
      repetido?: boolean;
      logos: LogoDelResultado[];
      /** El envío se cortó y el bridge encontró el pedido LEYENDO `pvpedidos`
       *  (`bridge/pedido-pv.ts`, `resolverDudoso`): el folio es el del ERP, pero
       *  `logos` viene vacío y las imágenes de logotipos nuevos no subieron. */
      resueltoPorLectura?: true;
    }
  | { ok: false; tipo: string; mensaje: string; detalles?: string[] };

export type RegistroDelBuzon = {
  id: string;
  creadoEn: string;
  estado: EstadoDelEnvio;
  /** El cuerpo tal cual lo manda `POST /erp/pedido-pv`: { idempotencia, json, imagenes }. */
  cuerpo: unknown;
  tomadoEn?: string;
  terminadoEn?: string;
  resultado?: ResultadoDelEnvio;
  /** Resumen para el script, sin datos personales. */
  resumen: { sucursal: string; partidas: number; total: number | null; imagenes: number };
};

const num = (v: unknown): number | null => (typeof v === "number" && isFinite(v) ? v : null);

/** Lo que el script enseña sin abrir el JSON (sin nombre ni RFC del cliente). */
export function resumirCuerpo(cuerpo: unknown): RegistroDelBuzon["resumen"] {
  /* Las llaves REALES del JSON al punto de venta (`pedido-pv/tipos.ts`,
   * `JsonPedidoPvZ`): la sucursal va en `general.cve_sucursal` y las partidas en
   * `PedidoPartidas`. Hasta el 2026-12-09 se leían `pedidoEnc.sucursal` y
   * `partidas`, que no existen: el resumen decía «?» y 0 partidas. */
  const c = (cuerpo ?? {}) as {
    json?: {
      general?: { cve_sucursal?: unknown };
      pedidoEnc?: { total?: unknown };
      PedidoPartidas?: unknown;
    };
    imagenes?: unknown;
  };
  const enc = c.json?.pedidoEnc ?? {};
  const suc = c.json?.general?.cve_sucursal;
  return {
    sucursal: typeof suc === "string" && suc.trim() ? suc.trim() : "?",
    partidas: Array.isArray(c.json?.PedidoPartidas) ? c.json.PedidoPartidas.length : 0,
    total: num(enc.total),
    imagenes: Array.isArray(c.imagenes) ? c.imagenes.length : 0,
  };
}

export function nuevoRegistro(id: string, cuerpo: unknown, ahora: Date): RegistroDelBuzon {
  return {
    id,
    creadoEn: ahora.toISOString(),
    estado: "en-cola",
    cuerpo,
    resumen: resumirCuerpo(cuerpo),
  };
}

/** ¿Encolar otra vez la misma llave? Si nunca llegó o si terminó en error
 *  (la tablet reintenta tras corregir). Lo enviado no se repite. Con el reloj
 *  (`ahora`), también un «tomado» o un «en-cola» de más de TOMADO_VENCE_MS:
 *  el id pudo perderse entre listas, y meterlo dos veces a la cola no duplica
 *  el pedido (el bridge salta lo terminado y recuerda lo que ya mandó). */
export function puedeEncolar(
  previo: Pick<RegistroDelBuzon, "estado" | "creadoEn" | "tomadoEn"> | null,
  ahora?: number,
): boolean {
  if (previo === null || previo.estado === "error") return true;
  if (ahora === undefined) return false;
  const desde =
    previo.estado === "tomado"
      ? previo.tomadoEn
      : previo.estado === "en-cola"
        ? previo.creadoEn
        : null;
  if (!desde) return false;
  const t = new Date(desde).getTime();
  return Number.isFinite(t) && ahora - t > TOMADO_VENCE_MS;
}

/** ¿El bridge lo toma? En cola siempre; tomado sólo si se quedó colgado. */
export function debeProcesar(r: Pick<RegistroDelBuzon, "estado" | "tomadoEn">, ahora: number) {
  if (r.estado === "en-cola") return true;
  if (r.estado === "tomado" && r.tomadoEn)
    return ahora - new Date(r.tomadoEn).getTime() > TOMADO_VENCE_MS;
  return false;
}

/** El rescate de `pvbuzon:procesando`: qué hacer con un id que el bridge
 *  sacó de la cola y no terminó (se cayó, o Redis/el relevo fallaron a media
 *  vuelta). Terminado o vencido sin registro → se quita; en cola o tomado y
 *  vencido → vuelve a la cola; tomado reciente → se espera. */
export function destinoDelRescate(
  r: Pick<RegistroDelBuzon, "estado" | "tomadoEn"> | null,
  ahora: number,
): "quitar" | "reencolar" | "esperar" {
  if (!r) return "quitar";
  if (debeProcesar(r, ahora)) return "reencolar";
  if (r.estado === "tomado") return r.tomadoEn ? "esperar" : "reencolar";
  return "quitar";
}

/** Del `{status, cuerpo}` de `crearEnvioPedidoPv().manejar` al resultado. */
export function resultadoDeSalida(s: { status: number; cuerpo: unknown }): ResultadoDelEnvio {
  const c = (s.cuerpo ?? {}) as {
    ok?: unknown;
    serie?: unknown;
    folio?: unknown;
    folioLargo?: unknown;
    repetido?: unknown;
    logos?: unknown;
    resueltoPorLectura?: unknown;
    error?: { tipo?: unknown; mensaje?: unknown; detalles?: unknown };
  };
  if (c.ok === true && typeof c.serie === "string" && c.folio != null) {
    return {
      ok: true,
      serie: c.serie,
      folio: String(c.folio),
      ...(typeof c.folioLargo === "string" ? { folioLargo: c.folioLargo } : {}),
      ...(c.repetido === true ? { repetido: true } : {}),
      logos: Array.isArray(c.logos) ? (c.logos as LogoDelResultado[]) : [],
      ...(c.resueltoPorLectura === true ? { resueltoPorLectura: true as const } : {}),
    };
  }
  return {
    ok: false,
    tipo: typeof c.error?.tipo === "string" ? c.error.tipo : `http-${s.status}`,
    mensaje:
      typeof c.error?.mensaje === "string"
        ? c.error.mensaje
        : `El bridge contestó HTTP ${s.status} sin explicación.`,
    ...(detallesEnClaro(c.error?.detalles).length
      ? { detalles: detallesEnClaro(c.error?.detalles) }
      : {}),
  };
}

/* LO QUE REINTENTAR NO ARREGLA (auditoría, 2026-11-12). El bridge rechaza con
 * un `tipo`: la red, el SQL o la subida de una imagen pueden salir bien al
 * segundo intento; montos, posiciones, cliente, forma y sucursal no, porque el
 * mismo JSON con la misma llave choca igual cada vez. En esos casos la caja
 * dice qué está mal (los `detalles` del bridge: qué artículo, qué posición) y
 * a quién avisar, en vez de sólo «Reintentar». */
const NO_SE_ARREGLA_REINTENTANDO: Record<string, string> = {
  montos:
    "Reintentar no lo arregla: los precios del pedido no coinciden con los del ERP. Avisa a Sistemas y enséñales esta lista; no vuelvas a levantar el pedido.",
  posiciones:
    "Reintentar no lo arregla: hay un bordado en una posición que el ERP no acepta para esa prenda. Avisa a Sistemas y enséñales esta lista.",
  cliente:
    "Reintentar no lo arregla: el punto de venta no aceptó los datos del cliente. Revísalos con Sistemas (RFC, nombre, régimen fiscal) y enséñales este mensaje.",
  validacion:
    "Reintentar no lo arregla: el pedido salió incompleto hacia el punto de venta. Avisa a Sistemas y enséñales esta lista.",
  sucursal:
    "Reintentar no lo arregla: la sucursal del pedido no es la que acepta el punto de venta. Avisa a Sistemas.",
  /* Los dos rechazos ANTES de escribir del 2026-12-09 (`bridge/pedido-pv.ts`,
   * 422): el mismo pedido choca igual cada vez; se arregla en el pedido. */
  logotipo:
    "Reintentar no lo arregla: hay un logotipo que el punto de venta no puede usar en esta sucursal. No se mandó nada. Regresa al pedido, quita ese logotipo de la prenda y vuelve a elegirlo en los logotipos del cliente; después vuelve a enviar.",
  existencia:
    "Reintentar no lo arregla: hay una prenda descontinuada que el almacén ya no alcanza a surtir. No se mandó nada. Regresa al pedido, baja la cantidad a lo que hay o quita esa prenda; después vuelve a enviar.",
  /* El ERP se cortó a media escritura (`bridge/pedido-pv.ts`, «dudoso»): el
   * bridge ya no acepta esa llave (409 siempre) porque no sabe si el pedido
   * quedó. «Reintentar» no puede salir bien (2026-12-09). */
  dudoso:
    "Reintentar no lo arregla: el ERP se cortó a la mitad y no se sabe si el pedido quedó guardado. Antes de volver a capturarlo, revisa en el NT si el pedido de este cliente ya está. Avisa a Sistemas y enséñales este mensaje.",
};

/** ¿Vale la pena «Reintentar» con el mismo pedido? */
export function seArreglaReintentando(tipo: string | null | undefined): boolean {
  return !tipo || !(tipo in NO_SE_ARREGLA_REINTENTANDO);
}

/** Qué hacer cuando reintentar no sirve; null si reintentar sí sirve. */
export function queHacerConElRechazo(tipo: string | null | undefined): string | null {
  return tipo && tipo in NO_SE_ARREGLA_REINTENTANDO ? NO_SE_ARREGLA_REINTENTANDO[tipo]! : null;
}

/** LOGOTIPOS CUYA IMAGEN NO QUEDÓ EN EL ERP (2026-12-09): el pedido sí quedó,
 *  pero el bridge contestó `imagen: "error"` (no subió) o `"simulada"` (el
 *  servicio de imágenes no la guardó de verdad). Antes la caja iba en
 *  silencio y Diseño recibía un logotipo sin imagen. */
export function logotiposSinImagenSubida<T extends { imagen: string }>(logos: readonly T[]): T[] {
  return logos.filter((l) => l.imagen === "error" || l.imagen === "simulada");
}

/** Lo que dice la caja en ese caso; `null` si todas las imágenes subieron. */
export function avisoDeImagenesSinSubir(
  logos: readonly { cve_logo: string; imagen: string }[],
): string | null {
  const sin = logotiposSinImagenSubida(logos);
  if (sin.length === 0) return null;
  const claves = sin.map((l) => l.cve_logo.trim() || "sin clave").join(", ");
  return sin.length === 1
    ? `El pedido quedó en el punto de venta, pero la imagen del logotipo ${claves} no subió. Toca «Reintentar el envío de la imagen»: no se levanta otro pedido.`
    : `El pedido quedó en el punto de venta, pero la imagen de los logotipos ${claves} no subió. Toca «Reintentar el envío de la imagen»: no se levanta otro pedido.`;
}

/** PEDIDO CERRADO POR LECTURA (2026-12-09): lo que dice la caja cuando el
 *  bridge encontró el pedido en `pvpedidos` después de un corte. El pedido SÍ
 *  quedó con ese folio; lo que no se sabe es si subieron las imágenes de los
 *  logotipos nuevos (`logos` llega vacío). `null` si no aplica. */
export function avisoDeResueltoPorLectura(
  r: { serie: string; folio: string | number; resueltoPorLectura?: boolean | undefined },
  logotiposNuevos: number,
): string | null {
  if (r.resueltoPorLectura !== true) return null;
  const base = `El pedido SÍ quedó en el punto de venta con el folio ${r.serie} ${Number(r.folio)}: el envío se cortó y se confirmó leyendo el ERP. No lo vuelvas a levantar.`;
  return logotiposNuevos > 0
    ? `${base} Las imágenes de ${logotiposNuevos === 1 ? "su logotipo nuevo" : `sus ${logotiposNuevos} logotipos nuevos`} no se subieron: avisa a Sistemas para que las suban con ese folio.`
    : base;
}

/** Los detalles del bridge (lista de textos) sanos para pantalla: sólo
 *  textos no vacíos, a lo más 12. Lo que no es lista, nada. */
export function detallesEnClaro(detalles: unknown): string[] {
  if (!Array.isArray(detalles)) return [];
  return detalles
    .filter((d): d is string => typeof d === "string" && d.trim().length > 0)
    .slice(0, 12)
    .map((d) => d.trim());
}

/** La red caída nunca se enseña como «Failed to fetch» / «Load failed». */
export const MENSAJE_SIN_CONEXION =
  "Sin conexión con el servidor. Revisa el internet de la tablet y toca Reintentar: no se duplica el pedido.";

/** Lo que dice la pantalla. Nunca culpa a quien captura. */
export function textoDelEstado(
  r: { estado: EstadoDelEnvio; resultado?: ResultadoDelEnvio | null | undefined } | null,
  esperadoMs: number,
): string {
  if (!r) return "Pedido enviado al punto de venta · esperando folio…";
  switch (r.estado) {
    case "en-cola":
    case "tomado":
      return esperadoMs >= ESPERA_TABLET_MS
        ? "El pedido quedó en cola: se enviará al punto de venta en cuanto el enlace con el ERP esté encendido. No hace falta volver a levantarlo."
        : "Pedido enviado al punto de venta · esperando folio…";
    case "enviado":
    case "ensayo":
      return r.resultado?.ok
        ? `Pedido ${r.resultado.serie} ${Number(r.resultado.folio)} en el punto de venta${r.estado === "ensayo" ? " (ENSAYO: no se escribió en el ERP)" : ""}`
        : "Pedido enviado al punto de venta.";
    case "error":
      return r.resultado && !r.resultado.ok
        ? `El punto de venta no aceptó el pedido: ${r.resultado.mensaje}`
        : "El punto de venta no aceptó el pedido.";
  }
}

/** Sin deserialización automática, Upstash contesta texto: se lee aquí. */
export function leerRegistro(texto: unknown): RegistroDelBuzon | null {
  if (typeof texto !== "string") return null;
  try {
    const r = JSON.parse(texto) as RegistroDelBuzon;
    return r && typeof r.id === "string" && typeof r.estado === "string" ? r : null;
  } catch {
    return null;
  }
}
