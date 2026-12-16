/* EL TECLADO EN PANTALLA · su lógica pura (2026-12-16).
 *
 * Nada de aquí toca el DOM: qué texto queda al escribir o borrar con una
 * selección, cuándo debe aparecer el teclado y qué distribución le toca al
 * campo. `evals/datos/reglas-teclado.ts` lo comprueba. */

/** El texto de un campo y su selección (cursor = `inicio === fin`). */
export interface EstadoDelCampo {
  valor: string;
  inicio: number;
  fin: number;
}

/** El interruptor manual (`localStorage["unitam:teclado"]`). */
export type ModoDelTeclado = "auto" | "siempre" | "nunca" | "touch";
export const LLAVE_DEL_MODO = "unitam:teclado";

/** Con qué se tocó la pantalla por última vez. */
export type UltimaEntrada = "touch" | "pen" | "mouse" | "teclado" | null;

export function leerModo(crudo: string | null | undefined): ModoDelTeclado {
  return crudo === "siempre" || crudo === "nunca" || crudo === "touch" ? crudo : "auto";
}

/** ¿El equipo ya trae su teclado? iOS, iPadOS (que se anuncia como Mac con
 *  varios puntos de toque) y Android sacan el suyo al tocar un campo. */
export function traeTecladoNativo(agente: string, plataforma: string, puntosDeToque: number) {
  if (/android|iphone|ipad|ipod/i.test(agente)) return true;
  return /mac/i.test(plataforma || agente) && puntosDeToque > 1;
}

/** LA DECISIÓN. `nunca` y `siempre` mandan; en `auto` sólo aparece si lo
 *  último que tocó la pantalla fue un dedo o una pluma y el equipo no trae
 *  teclado propio. Con mouse o teclado físico no aparece. */
export function debeAparecer(
  modo: ModoDelTeclado,
  entrada: UltimaEntrada,
  conTecladoNativo: boolean,
): boolean {
  if (modo === "nunca") return false;
  if (modo === "siempre") return true;
  /* «Touch» del interruptor del pie (Diego, 2026-12-16): el equipo se usa con el
   * dedo aunque no se detecte solo; sale al TOCAR un campo, con lo que se toque. */
  if (modo === "touch") return true;
  if (conTecladoNativo) return false;
  return entrada === "touch" || entrada === "pen";
}

const TIPOS_DE_TEXTO = new Set(["", "text", "search", "number", "tel", "email", "password", "url"]);

/** ¿Este `type` de `<input>` se escribe con teclado? */
export function tipoSeEscribe(tipo: string | null | undefined): boolean {
  return TIPOS_DE_TEXTO.has((tipo ?? "").toLowerCase());
}

export type Distribucion = "texto" | "numerico";

/** Teclado numérico compacto para `type=number|tel` y para `inputMode`
 *  numérico; el completo para todo lo demás. */
export function distribucionDelCampo(
  tipo: string | null | undefined,
  modoDeEntrada: string | null | undefined,
): Distribucion {
  const t = (tipo ?? "").toLowerCase();
  const m = (modoDeEntrada ?? "").toLowerCase();
  if (t === "number" || t === "tel") return "numerico";
  if (m === "numeric" || m === "decimal" || m === "tel") return "numerico";
  return "texto";
}

/** ¿El campo acepta punto decimal? */
export function aceptaDecimal(
  tipo: string | null | undefined,
  modoDeEntrada: string | null | undefined,
): boolean {
  return (
    (tipo ?? "").toLowerCase() === "number" || (modoDeEntrada ?? "").toLowerCase() === "decimal"
  );
}

function acotar(e: EstadoDelCampo): EstadoDelCampo {
  const n = e.valor.length;
  const a = Math.max(0, Math.min(n, Math.min(e.inicio, e.fin)));
  const b = Math.max(0, Math.min(n, Math.max(e.inicio, e.fin)));
  return { valor: e.valor, inicio: a, fin: b };
}

/** Escribe `texto` donde está el cursor, sustituyendo lo seleccionado. Con
 *  `maxLength` (≥ 0) sólo entra lo que cabe, como en un campo de verdad. */
export function escribir(
  estado: EstadoDelCampo,
  texto: string,
  maxLength?: number | null,
): EstadoDelCampo {
  const e = acotar(estado);
  const antes = e.valor.slice(0, e.inicio);
  const despues = e.valor.slice(e.fin);
  let entra = texto;
  if (maxLength != null && maxLength >= 0) {
    const cabe = Math.max(0, maxLength - antes.length - despues.length);
    entra = Array.from(texto).reduce((s, c) => (s.length + c.length <= cabe ? s + c : s), "");
  }
  const cursor = antes.length + entra.length;
  return { valor: antes + entra + despues, inicio: cursor, fin: cursor };
}

/** Borra lo seleccionado o, sin selección, el carácter anterior al cursor
 *  (entero: un emoji de dos unidades se va completo). */
export function borrar(estado: EstadoDelCampo): EstadoDelCampo {
  const e = acotar(estado);
  if (e.inicio !== e.fin) {
    return {
      valor: e.valor.slice(0, e.inicio) + e.valor.slice(e.fin),
      inicio: e.inicio,
      fin: e.inicio,
    };
  }
  if (e.inicio === 0) return e;
  const antes = Array.from(e.valor.slice(0, e.inicio));
  antes.pop();
  const resto = antes.join("");
  return { valor: resto + e.valor.slice(e.fin), inicio: resto.length, fin: resto.length };
}

const ACENTOS: Record<string, string> = {
  a: "á",
  e: "é",
  i: "í",
  o: "ó",
  u: "ú",
  A: "Á",
  E: "É",
  I: "Í",
  O: "Ó",
  U: "Ú",
};

/** La vocal con su acento; lo que no es vocal regresa igual. */
export function acentuar(letra: string): string {
  return ACENTOS[letra] ?? letra;
}

/** MANTENER PRESIONADA UNA VOCAL la cambia por la acentuada. Sólo si lo que
 *  quedó antes del cursor es esa vocal (el campo pudo rechazarla o
 *  transformarla): nunca se lleva un carácter ajeno. */
export function acentuarLaAnterior(
  estado: EstadoDelCampo,
  letra: string,
  maxLength?: number | null,
): EstadoDelCampo | null {
  const e = acotar(estado);
  if (e.inicio !== e.fin || e.inicio === 0) return null;
  const anterior = e.valor[e.inicio - 1] ?? "";
  if (anterior.toLowerCase() !== letra.toLowerCase()) return null;
  const con = acentuar(anterior);
  if (con === anterior) return null;
  return escribir(borrar(e), con, maxLength);
}

/** MAYÚSCULAS: apagadas → una vez → fijas → apagadas. */
export type Mayusculas = "no" | "una" | "fija";
export function siguienteMayusculas(m: Mayusculas): Mayusculas {
  return m === "no" ? "una" : m === "una" ? "fija" : "no";
}
/** Tras escribir una letra, «una vez» se apaga; «fija» se queda. */
export function mayusculasTrasEscribir(m: Mayusculas): Mayusculas {
  return m === "una" ? "no" : m;
}

/** CAMPO `type=number`: el navegador vacía el valor si no es un número
 *  completo («1.» queda en blanco). Dice qué se le puede asentar al campo
 *  para el texto que lleva la persona: el número ya completo, o `null` si
 *  todavía va a medias y el campo se deja como está. */
export function valorParaNumero(texto: string): string | null {
  if (texto === "") return "";
  return /^-?\d+(\.\d+)?$/.test(texto) ? texto : null;
}

/** Lo que el teclado numérico deja escribir en un `type=number`: dígitos y un
 *  solo punto. Devuelve el texto nuevo o el mismo si la tecla no aplica. */
export function escribirEnNumero(texto: string, tecla: string): string {
  if (/^\d$/.test(tecla)) return texto + tecla;
  if (tecla === "." && !texto.includes(".")) return (texto === "" ? "0" : texto) + ".";
  return texto;
}
