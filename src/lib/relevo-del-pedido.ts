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
const oyentesDeLaCola = new Set<() => void>();

export function ponerEnLaCola(x: LlegadaDelCelular): void {
  cola.push(x);
  oyentesDeLaCola.forEach((f) => f());
}
export function tomarDeLaCola(): LlegadaDelCelular | null {
  return cola.shift() ?? null;
}
export function cuantasEnLaCola(): number {
  return cola.length;
}
/** Lo que espera en la cola, sin sacarlo (la rejilla del lote lo enseña). */
export function verLaCola(): readonly LlegadaDelCelular[] {
  return [...cola];
}

/* ── EL LOTE (v46, Diego 2026-12-01 noche) ──────────────────────────────────
 * Con 2 o más logotipos a la vez (QR o varios archivos de esta tablet) se ven
 * todos en una rejilla con un solo [Usar todos]. Al tocarlo, cada `<Logo>` que
 * toma el siguiente de la cola lo usa solo, sin volver a preguntar, hasta que
 * la cola se vacía y se entra al estudio. Los marcados con [Corregir] se
 * detienen en su propia tarjeta. Es del pedido: se olvida con la cola. */
const lote = { activo: false, revisar: new Set<string>() };
export function loteActivo(): boolean {
  return lote.activo;
}
export function activarLote(activo: boolean): void {
  lote.activo = activo;
  if (!activo) lote.revisar.clear();
}
/** [Corregir] de una tarjeta que espera: se detiene en su tarjeta. */
export function marcarParaRevisar(dataUrl: string, revisar: boolean): void {
  if (revisar) lote.revisar.add(dataUrl);
  else lote.revisar.delete(dataUrl);
}
export function seRevisa(dataUrl: string): boolean {
  return lote.revisar.has(dataUrl);
}
/** Avisa cada vez que entra algo a la cola (para el aviso en el estudio). */
export function alLlegarALaCola(f: () => void): () => void {
  oyentesDeLaCola.add(f);
  return () => {
    oyentesDeLaCola.delete(f);
  };
}

/* ── EL ACUSE DE RECIBO (auditoría 2026-11-12) ─────────────────────────────
 * El servidor ya no borra la imagen al entregarla: la borra cuando la tablet
 * dice que la tiene (`acuse` en `consultarLogo`). Aquí se apunta qué ids ya
 * están a salvo en la tablet —enseñados o en la cola— para mandarlos en la
 * siguiente pregunta, y cuáles ya se vieron, para no tomar dos veces la misma
 * si el acuse se perdió en la red. */
const vistas = new Set<string>();
let porAcusar: { sesion: string; ids: string[] } | null = null;

/** `true` si es la primera vez que la tablet ve esta imagen. */
export function primeraVezQueLlega(sesion: string, id: string): boolean {
  const llave = `${sesion}/${id}`;
  if (!porAcusar || porAcusar.sesion !== sesion) porAcusar = { sesion, ids: [] };
  if (!porAcusar.ids.includes(id)) porAcusar.ids.push(id);
  if (vistas.has(llave)) return false;
  vistas.add(llave);
  return true;
}
/** Lo que hay que acusar en la próxima pregunta de esa sesión. */
export function acusesPendientes(sesion: string): string[] {
  return porAcusar && porAcusar.sesion === sesion ? [...porAcusar.ids] : [];
}
/** El servidor contestó: esos ids ya se borraron allá. */
export function acusesEntregados(sesion: string, ids: readonly string[]): void {
  if (!porAcusar || porAcusar.sesion !== sesion) return;
  porAcusar.ids = porAcusar.ids.filter((id) => !ids.includes(id));
}

/* ── QUIÉN ESCUCHA ─────────────────────────────────────────────────────────
 * Mientras el código está en pantalla escucha `LlegaDelCelular`. Cuando se
 * cierra («Sí, continuar al estudio», otra prenda), escucha el oyente de
 * fondo del pedido (`use-oyente-del-relevo.ts`) mientras la sesión viva: lo
 * que el cliente sigue mandando entra a la cola en vez de caducar callado.
 * Nunca los dos a la vez. */
let enPantalla = 0;
export function escuchaEnPantalla(): () => void {
  enPantalla += 1;
  let suelto = false;
  return () => {
    if (suelto) return;
    suelto = true;
    enPantalla -= 1;
  };
}
/** La sesión que debe sondear el oyente de fondo, o `null` si no le toca. */
export function sesionParaElFondo(ahora = Date.now()): string | null {
  if (enPantalla > 0 || !actual) return null;
  return ahora - actual.desde < VIVE_MS ? actual.sesion : null;
}

/** PEDIDO NUEVO, RELEVO NUEVO (auditoría 2026-11-12). Inicio, descartar o
 *  «Siguiente cliente» olvidan el código y la cola: lo que mandó el cliente
 *  anterior nunca aparece en el pedido del siguiente. Dentro del MISMO
 *  pedido el código se reusa (Diego, 2026-10-26). */
export function olvidarRelevoDelPedido(): void {
  actual = null;
  cola.length = 0;
  vistas.clear();
  porAcusar = null;
  activarLote(false);
  oyentesDeLaCola.forEach((f) => f());
}

/** Sólo para pruebas. */
export function _reiniciarRelevoDelPedido(): void {
  olvidarRelevoDelPedido();
  enPantalla = 0;
}

/** La sesión vigente sin tocarla (para saber si una respuesta es de ésta). */
export function sesionActualDelRelevo(): string | null {
  return actual?.sesion ?? null;
}
