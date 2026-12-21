/* QUÉ SE PINTA MIENTRAS EL PEDIDO VIAJA AL PUNTO DE VENTA (sucursal, 21-dic-2026:
 * «al levantar el pedido sale una pantalla de error un instante»).
 *
 * Lo que se veía un instante era la caja técnica «Punto de venta (SUC)» con sus
 * pendientes y el botón «Mandar al punto de venta», mientras el envío automático
 * esperaba las existencias. Aquí vive, pura, la decisión de qué va en pantalla
 * en cada fase: la caja (sólo cuando hace falta una mano), el aviso del folio de
 * prueba y la pantalla de envío con el reno (`PantallaDeEnvio.tsx`).
 *
 * No decide NADA del envío: ni cuándo sale, ni la idempotencia, ni el buzón. */

export type FaseDeEnvio = "esperando" | "mandando" | "en-cola" | "listo" | "fallo";

/** Lo mínimo que se ve la pantalla de envío, para que no parpadee. */
export const MINIMO_VISIBLE_MS = 1_000;
/** A partir de aquí el mensaje cambia: sigue en camino. */
export const ESPERA_LARGA_MS = 8_000;

export const MENSAJE_ENVIANDO = "Estamos mandando tu pedido al punto de venta…";
export const MENSAJE_ESPERA_LARGA = "Sigue en camino, no cierres esta pantalla";
export const TITULO_LISTO = "¡Felicidades!";
export const MENSAJE_LISTO = "Tu pedido ya está en el punto de venta con el folio";

export type EntradaDePantalla = {
  fase: FaseDeEnvio;
  /** Algo pide una mano y la caja lo dice: pedido de otra cuenta, sin copia en
   *  la tablet, recuperado tras recargar, imagen de un logotipo sin subir. */
  pideUnaMano: boolean;
  /** En `esperando`: el envío automático todavía no se intenta y SÍ va a salir
   *  (hay llave, no es de otra cuenta). Si ya se gastó y la fase sigue en
   *  `esperando`, hace falta el botón. */
  autoSaldra: boolean;
  /** Navegador automatizado (`navigator.webdriver`): el envío nunca sale solo
   *  y queda el botón manual, como siempre. */
  automatizado: boolean;
  /** La capa que sale de la Escena no pinta pantalla ni manda. */
  saliendo: boolean;
  /** La pantalla de envío ya estaba abierta para este intento. */
  veniaAbierta: boolean;
  /** La colaboradora la cerró («Ver el pedido»): no vuelve hasta otro envío. */
  cerradaAMano: boolean;
  /** Milisegundos que lleva abierta. */
  msVisible: number;
  /** El folio REAL del punto de venta («PB 10630»). */
  folio: string | null;
  tipoDeRechazo: string | null;
  /** Reintentar con el mismo pedido sirve (red, tiempo); con un rechazo de datos, no. */
  reintentarSirve: boolean;
};

export type PantallaQueSePinta =
  | {
      estado: "enviando";
      mensaje: string;
      largo: boolean;
      /** Tras la espera larga se puede ver el pedido (no dispara otro envío). */
      puedeVerElPedido: boolean;
    }
  | { estado: "listo"; titulo: string; mensaje: string; folio: string }
  | {
      estado: "fallo";
      titulo: string;
      mensaje: string;
      reintentar: boolean;
      corregir: boolean;
    };

export type QueSePinta = {
  /** La caja técnica «Punto de venta (SUC)». En silencio no pinta lista de
   *  pendientes, plazo, botón ni avisos. */
  caja: "visible" | "silencio";
  /** El aviso ámbar «Folio de prueba» del comprobante. */
  avisoDeAlmacen: boolean;
  pantalla: PantallaQueSePinta | null;
};

/** ¿El pedido va en camino sin que nadie tenga que hacer nada? */
function vaSolo(e: EntradaDePantalla): boolean {
  if (e.fase === "mandando" || e.fase === "en-cola") return true;
  return e.fase === "esperando" && e.autoSaldra && !e.automatizado;
}

/** El mensaje de mostrador de una falla: sin jerga, dice que el pedido se
 *  conserva y qué tocar. La causa técnica va a la consola, no aquí. */
export function mensajeDeMostrador(
  tipoDeRechazo: string | null,
  reintentarSirve: boolean,
): { titulo: string; mensaje: string } {
  if (tipoDeRechazo === "dudoso")
    return {
      titulo: "No sabemos si tu pedido llegó al punto de venta",
      mensaje:
        "Búscalo en el punto de venta antes de volver a mandarlo. Tu pedido sigue guardado en esta tablet.",
    };
  if (!reintentarSirve)
    return {
      titulo: "El punto de venta no aceptó el pedido",
      mensaje:
        "No se perdió nada: toca «Corregir pedido» para regresar con todo lo capturado y ajustar lo que falta.",
    };
  return {
    titulo: "No pudimos mandar tu pedido al punto de venta",
    mensaje: "Tu pedido sigue guardado en esta tablet. Toca «Reintentar»: no se duplica.",
  };
}

export function queSePinta(e: EntradaDePantalla): QueSePinta {
  const enCamino = vaSolo(e);
  /* LA CAJA: como siempre (listo, en cola y mandando van en silencio si nada
   * pide una mano) y, desde hoy, también mientras el envío automático espera. */
  const caja: QueSePinta["caja"] =
    !e.pideUnaMano && (e.fase === "listo" || enCamino) ? "silencio" : "visible";
  /* «Folio de prueba» no se dice mientras el pedido viaja: con el folio real
   * deja de valer, y a media espera sólo asusta. */
  const avisoDeAlmacen = !e.folio && !enCamino;

  const sinPantalla = { caja, avisoDeAlmacen, pantalla: null };
  if (e.saliendo || e.automatizado || e.pideUnaMano || e.cerradaAMano) return sinPantalla;

  const enviando = (): PantallaQueSePinta => {
    const largo = e.msVisible >= ESPERA_LARGA_MS;
    return {
      estado: "enviando",
      mensaje: largo ? MENSAJE_ESPERA_LARGA : MENSAJE_ENVIANDO,
      largo,
      puedeVerElPedido: largo,
    };
  };
  if (enCamino) return { caja, avisoDeAlmacen, pantalla: enviando() };
  /* Listo o fallo sólo cierran una pantalla que ya estaba abierta: un pedido
   * que llega al comprobante con su folio (recarga) no la estrena. */
  if (!e.veniaAbierta) return sinPantalla;
  if (e.fase === "esperando") return sinPantalla;
  if (e.msVisible < MINIMO_VISIBLE_MS) return { caja, avisoDeAlmacen, pantalla: enviando() };
  if (e.fase === "listo") {
    if (!e.folio) return sinPantalla;
    return {
      caja,
      avisoDeAlmacen,
      pantalla: { estado: "listo", titulo: TITULO_LISTO, mensaje: MENSAJE_LISTO, folio: e.folio },
    };
  }
  const m = mensajeDeMostrador(e.tipoDeRechazo, e.reintentarSirve);
  return {
    caja,
    avisoDeAlmacen,
    pantalla: {
      estado: "fallo",
      ...m,
      reintentar: e.reintentarSirve && e.tipoDeRechazo !== "dudoso",
      corregir: !e.reintentarSirve && e.tipoDeRechazo !== "dudoso",
    },
  };
}

/** Las pruebas e2e corren con el bridge vivo: ahí nada sale solo. */
export function navegadorAutomatizado(): boolean {
  return typeof navigator !== "undefined" && navigator.webdriver === true;
}
