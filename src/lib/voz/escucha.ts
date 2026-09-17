import { useCallback, useEffect, useRef, useState } from "react";

/* La entrada de voz de RENO.
 *
 * QUÉ ES. El micrófono del mostrador, aislado del chat. Reconocimiento EN EL
 * DISPOSITIVO: `SpeechRecognition` del propio navegador. No sale audio de la
 * tablet, no hay endpoint, no hay token efímero que caduque a media frase y no
 * hay latencia de red. Si algún día entra un motor remoto, entra detrás de esta
 * misma interfaz —`{ estado, alternar, disponible }`— y nadie más se entera.
 *
 * EL DEFECTO QUE ESTO ARREGLA. En `Reno.tsx` el dictado se monta con
 * `r.onerror = () => setDictando(false)`: el error se traga entero. Si la
 * trabajadora niega el micrófono, el botón se apaga solo, sin decir nada, y ella
 * lo vuelve a tocar tres veces creyendo que la tablet está lenta. Aquí el error
 * SE LEE: negar el permiso no es lo mismo que no haber hablado, y el estado lo
 * distingue para que la pantalla pueda decirlo.
 *
 * R7 · RUTA DE ESCAPE. Este hook no bloquea nada nunca. Micrófono negado,
 * sucursal ruidosa, navegador sin soporte: reporta su estado y se calla. No hay
 * modal de disculpa, no hay reintento forzado, no hay pantalla muerta. Todo el
 * pedido se levanta al tacto igual que si la voz no existiera; la voz es un
 * atajo, no un requisito.
 */

export type EstadoEscucha =
  /** Ni escuchando ni fallando. El botón está listo. */
  | "inactiva"
  /** El micrófono está abierto ahora mismo. */
  | "escuchando"
  /** Ya se dijo algo y se está entregando. Dura un parpadeo. */
  | "procesando"
  /** El permiso no está dado. Se dice, no se esconde. */
  | "negada"
  /** Este navegador no trae reconocimiento. Nada que ofrecer. */
  | "sin-soporte";

/** La forma mínima de `SpeechRecognition` que de verdad se usa. Se declara
 * aquí porque los tipos del DOM no la traen en todas las versiones. */
type Reconocedor = {
  start: () => void;
  stop: () => void;
  abort: () => void;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onstart: (() => void) | null;
};

type FabricaDeReconocedor = new () => Reconocedor;

/** Los dos errores que significan "no tengo permiso". Cualquier otro es ruido
 * de la vida: no se oyó nada, se cayó la red, el micrófono lo tomó otra app. */
const NEGACION = new Set(["not-allowed", "service-not-allowed"]);

function fabrica(): FabricaDeReconocedor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: FabricaDeReconocedor;
    webkitSpeechRecognition?: FabricaDeReconocedor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** ¿Este dispositivo puede oír? Puro, sin React, para que la UI lo consulte
 * fuera de un componente si le hace falta. */
export function hayEscucha(): boolean {
  return fabrica() !== null;
}

/** Traduce el código del error a estado. Público porque es la regla que el
 * defecto de `Reno.tsx` no tenía, y una regla sin prueba no existe. */
export function estadoDeError(codigo: string | undefined): EstadoEscucha {
  return NEGACION.has(codigo ?? "") ? "negada" : "inactiva";
}

export function useEscucha({ onDicho }: { onDicho: (texto: string) => void }): {
  estado: EstadoEscucha;
  alternar: () => void;
  disponible: boolean;
} {
  /* `null` mientras no se sabe: en el servidor no hay `window` y pintar
   * "sin-soporte" antes de hidratar haría parpadear el botón. */
  const [soporte, setSoporte] = useState<boolean | null>(null);
  const [estado, setEstado] = useState<EstadoEscucha>("inactiva");
  const reconocedor = useRef<Reconocedor | null>(null);
  const alDecir = useRef(onDicho);
  alDecir.current = onDicho;

  useEffect(() => {
    setSoporte(hayEscucha());
  }, []);

  useEffect(
    () => () => {
      reconocedor.current?.abort();
      reconocedor.current = null;
    },
    [],
  );

  const alternar = useCallback(() => {
    if (estado === "escuchando") {
      reconocedor.current?.stop();
      setEstado("inactiva");
      return;
    }
    const C = fabrica();
    if (!C) {
      setSoporte(false);
      return;
    }
    /* Desde "negada" se vuelve a intentar: el permiso se puede haber dado en
     * los ajustes del navegador entre un pedido y otro, y obligar a recargar la
     * tablet por eso sería castigar a quien ya lo arregló. */
    const r = new C();
    r.lang = "es-MX";
    r.continuous = false;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onstart = () => setEstado("escuchando");
    r.onresult = (ev) => {
      const dicho = ev.results[0]?.[0]?.transcript ?? "";
      setEstado("procesando");
      if (dicho.trim()) alDecir.current(dicho.trim());
    };
    r.onerror = (ev) => setEstado(estadoDeError(ev?.error));
    /* `onend` llega siempre, también después de un error. No pisa a "negada":
     * ese estado es información que la pantalla necesita conservar. */
    r.onend = () => setEstado((x) => (x === "negada" ? x : "inactiva"));
    reconocedor.current = r;
    setEstado("escuchando");
    try {
      r.start();
    } catch {
      /* `start()` sobre un reconocedor ya arrancado tira. No es un problema
       * del cliente: se vuelve al reposo y el botón queda usable. */
      setEstado("inactiva");
    }
  }, [estado]);

  return {
    estado: soporte === false ? "sin-soporte" : estado,
    alternar,
    disponible: soporte === true,
  };
}
