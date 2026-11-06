/* ═══════════════════════════════════════════════════════════════════════════
 * EL QR DEL PEDIDO SIGUE ESCUCHANDO (Diego, 2026-10-26)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * «Si le pico "agregar otro logotipo", que NO me pida leer otra vez el código
 * QR; que solo me indique que el código QR sigue escuchando por si se suben
 * más logotipos con ese mismo registro del QR.»
 *
 * Antes cada vez que se abría el QR (`LlegaDelCelular`) nacía una sesión nueva
 * (`nuevaSesion()`), y la tablet dejaba de preguntar al recibir la primera
 * imagen: las demás que el cliente eligió se quedaban en Redis hasta caducar.
 *
 * Aquí viven, a nivel de la pestaña, las dos cosas que tienen que sobrevivir a
 * que el 4.1 se monte y desmonte por cada logotipo:
 *   · LA SESIÓN del relevo, reusada mientras le quede vida (10 min, el mismo
 *     TTL que el almacén, `relay-logo.ts`);
 *   · LA COLA de imágenes que ya llegaron y todavía no se revisan con
 *     «¿Así está bien?». Subir NO es asignar: cada una espera su turno en el
 *     4.1 y, una vez tratada, entra a la bandeja «sin posición».
 */
import { nuevaSesion, type TratamientoDelCliente } from "@/lib/destino-de-subida";

export const VIVE_MS = 10 * 60 * 1000;
/** Con menos de esto de vida no se reusa: el cliente no alcanzaría a subir. */
const MARGEN_MS = 45 * 1000;

let actual: { sesion: string; desde: number; usada: boolean } | null = null;

export type SesionDelRelevo = {
  sesion: string;
  desde: number;
  /** `true` = ya se había enseñado este código: sigue escuchando. */
  reusada: boolean;
};

/** La sesión vigente del pedido, o una nueva si no hay o ya casi vence. */
export function sesionDelRelevo(ahora = Date.now()): SesionDelRelevo {
  if (actual && ahora - actual.desde < VIVE_MS - MARGEN_MS) {
    const reusada = actual.usada;
    actual.usada = true;
    return { sesion: actual.sesion, desde: actual.desde, reusada };
  }
  actual = { sesion: nuevaSesion(), desde: ahora, usada: true };
  return { sesion: actual.sesion, desde: actual.desde, reusada: false };
}

/** «Sacar otro código»: el anterior venció o se pidió otro a propósito. */
export function renovarSesionDelRelevo(ahora = Date.now()): SesionDelRelevo {
  actual = null;
  return sesionDelRelevo(ahora);
}

/** ¿Hay un código del pedido vivo? (para abrir «Agregar otro» directo en él). */
export function hayRelevoVivo(ahora = Date.now()): boolean {
  return actual !== null && ahora - actual.desde < VIVE_MS - MARGEN_MS;
}

export type LlegadaDelCelular = {
  dataUrl: string;
  nombre: string;
  /** «Usarla así, como la subí» (Diego, 2026-11-06): la marca sigue a la
   *  imagen en la cola. Sin ella, `automatico`. */
  tratamiento?: TratamientoDelCliente;
};

const cola: LlegadaDelCelular[] = [];

export function ponerEnLaCola(x: LlegadaDelCelular): void {
  cola.push(x);
}
export function tomarDeLaCola(): LlegadaDelCelular | null {
  return cola.shift() ?? null;
}
export function cuantasEnLaCola(): number {
  return cola.length;
}

/** Sólo para pruebas. */
export function _reiniciarRelevoDelPedido(): void {
  actual = null;
  cola.length = 0;
}
