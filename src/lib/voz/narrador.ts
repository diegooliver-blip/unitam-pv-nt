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

/** La voz mexicana si existe; si no, cualquiera en español; si no, la del
 * sistema. No se elige por nombre de marca: los catálogos de voces cambian
 * entre tablets y fijar una dejaría mudas a las demás. */
export function vozEnEspanol(voces: ReadonlyArray<{ lang: string }>): number {
  const mx = voces.findIndex((v) => /^es[-_]MX/i.test(v.lang));
  if (mx >= 0) return mx;
  return voces.findIndex((v) => /^es\b|^es[-_]/i.test(v.lang));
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
