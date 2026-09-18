import { useCallback, useEffect, useRef, useState } from "react";
import { reducido } from "@/lib/motion";

/* La salida hablada de RENO.
 *
 * LA DECISIÓN DE PRODUCTO. Voz y texto simultáneos: lo que RENO dice se lee, y
 * lo que se lee se puede oír. El texto es el canal principal y siempre está en
 * pantalla; la voz es una segunda vía por el mismo contenido. Por eso perder la
 * síntesis —navegador viejo, modo privado, tablet muda— no pierde ni un dato.
 *
 * ARRANCA APAGADO, Y SE ACUERDA. Un mostrador tiene gente alrededor: una tablet
 * que empieza a hablar sola en medio de la sucursal es un problema, no una
 * función. La voz se enciende con un toque, y la preferencia sobrevive al
 * recargar. `prefers-reduced-motion` se lee como lo que es en este contexto —"no
 * me distraigas"— y fuerza el arranque apagado aunque haya preferencia guardada.
 *
 * Síntesis EN EL DISPOSITIVO: `speechSynthesis`. Cero audio al servidor, cero
 * latencia de red, y funciona con la sucursal sin internet.
 */

/** Dónde se guarda la preferencia. Es lo único que este módulo persiste, y no
 * dice nada de nadie: un "1" o un "0". */
export const LLAVE_VOZ = "unitam.voz.narrador";

function haySintesis(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** localStorage revienta en modo privado y en algunos kioscos. Leer una
 * preferencia jamás puede tumbar el pedido. */
function leerPreferencia(): boolean {
  try {
    return window.localStorage.getItem(LLAVE_VOZ) === "1";
  } catch {
    return false;
  }
}

function guardarPreferencia(v: boolean): void {
  try {
    window.localStorage.setItem(LLAVE_VOZ, v ? "1" : "0");
  } catch {
    /* Sin memoria, la voz vive lo que dure esta sesión. Nada más. */
  }
}

/* NOMBRES DE VOZ FEMENINA, y por qué hay que ir por nombre.
 *
 * `SpeechSynthesisVoice` NO trae el género. El estándar expone `name`, `lang`,
 * `voiceURI`, `localService` y `default`, y nada más: no existe un campo que
 * diga si la voz es de mujer. Así que o se elige por nombre, o no se elige.
 *
 * Esta lista son los nombres reales con los que los sistemas publican sus voces
 * femeninas en español —Paulina y Mónica son las de Apple, Sabina y Helena las
 * de Microsoft, y Google rotula las suyas con "Female"—. No es un catálogo
 * cerrado ni pretende serlo: es una preferencia. */
const NOMBRES_FEMENINOS =
  /paulina|m[oó]nica|sabina|helena|laura|esperanza|marisol|lupe|penelope|isabela|conchita|female|mujer/i;

/** La voz con la que RENO habla, en orden de preferencia:
 *
 *   1. mujer Y mexicana   — lo que se pidió, y el acento de la casa
 *   2. mujer en español   — se conserva el género, se cede el acento
 *   3. mexicana           — se conserva el acento, se cede el género
 *   4. cualquiera en español
 *
 * EL ORDEN NO ES CAPRICHOSO. Entre perder el acento y perder el género pesa más
 * que se entienda a la primera en un mostrador con ruido, y una voz española se
 * entiende igual de bien que una mexicana. Por eso el género va antes que el
 * acento — pero los dos van antes que quedarse sin voz.
 *
 * Devuelve el índice, o -1 si no hay ninguna en español: ahí manda la del
 * sistema. Fijar UNA sola voz por nombre dejaría mudas las tablets que no la
 * tengan instalada, y los catálogos de voces cambian de un equipo a otro. */
export function vozEnEspanol(voces: ReadonlyArray<{ lang: string; name?: string }>): number {
  const esMx = (v: { lang: string }) => /^es[-_]MX/i.test(v.lang);
  const esEs = (v: { lang: string }) => /^es\b|^es[-_]/i.test(v.lang);
  const esMujer = (v: { name?: string }) => NOMBRES_FEMENINOS.test(v.name ?? "");

  const mujerMx = voces.findIndex((v) => esMx(v) && esMujer(v));
  if (mujerMx >= 0) return mujerMx;

  const mujerEs = voces.findIndex((v) => esEs(v) && esMujer(v));
  if (mujerEs >= 0) return mujerEs;

  const mx = voces.findIndex(esMx);
  if (mx >= 0) return mx;

  return voces.findIndex(esEs);
}

export function useNarrador(): {
  decir: (texto: string) => void;
  callar: () => void;
  hablando: boolean;
  encendido: boolean;
  alternar: () => void;
} {
  const [encendido, setEncendido] = useState(false);
  const [hablando, setHablando] = useState(false);
  /* `decir` tiene que ser estable —lo llaman efectos que no deben volver a
   * correr porque cambió un booleano—, así que el interruptor vive en un ref. */
  const prendido = useRef(false);
  prendido.current = encendido;

  useEffect(() => {
    if (!haySintesis()) return;
    /* Movimiento reducido manda sobre la preferencia guardada: quien pidió que
     * no lo distraigan no tiene por qué recibir una tablet hablando. */
    if (reducido()) return;
    if (leerPreferencia()) setEncendido(true);
  }, []);

  const callar = useCallback(() => {
    if (!haySintesis()) return;
    window.speechSynthesis.cancel();
    setHablando(false);
  }, []);

  useEffect(
    () => () => {
      if (haySintesis()) window.speechSynthesis.cancel();
    },
    [],
  );

  const decir = useCallback((texto: string) => {
    const t = texto.trim();
    if (!t || !prendido.current || !haySintesis()) return;
    /* Nunca dos frases encimadas. Lo que se está diciendo ya quedó viejo en
     * cuanto hay algo nuevo que decir: se corta y se dice lo nuevo. */
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = "es-MX";
    const voces = window.speechSynthesis.getVoices();
    const i = vozEnEspanol(voces);
    if (i >= 0 && voces[i]) u.voice = voces[i];
    /* Ritmo de mostrador: ni robot lento ni atropellado. */
    u.rate = 1.02;
    u.pitch = 1;
    u.onstart = () => setHablando(true);
    u.onend = () => setHablando(false);
    u.onerror = () => setHablando(false);
    window.speechSynthesis.speak(u);
  }, []);

  const alternar = useCallback(() => {
    if (!haySintesis()) return;
    setEncendido((x) => {
      const nuevo = !x;
      guardarPreferencia(nuevo);
      if (!nuevo) {
        window.speechSynthesis.cancel();
        setHablando(false);
      }
      return nuevo;
    });
  }, []);

  return { decir, callar, hablando, encendido, alternar };
}
