import { useEffect, useRef, useState } from "react";

/* Utilidades de motion que CSS no resuelve solo. Todo consulta
 * prefers-reduced-motion por su cuenta: la regla global de CSS no alcanza
 * cuando la animación la maneja JavaScript.
 */

export function reducido(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useReducido(): boolean {
  const [v, setV] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setV(mq.matches);
    const on = () => setV(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return v;
}

/** Cuenta hasta el valor nuevo. Bajo movimiento reducido pinta el final de
 * inmediato. Los montos siempre se muestran con tabular-nums para que el
 * ancho no baile mientras corre la cuenta. */
export function useContador(valor: number, ms?: number): number {
  const [v, setV] = useState(valor);
  const desde = useRef(valor);
  const raf = useRef(0);

  useEffect(() => {
    if (desde.current === valor) return;
    if (reducido()) {
      desde.current = valor;
      setV(valor);
      return;
    }
    const inicio = performance.now();
    const a = desde.current;
    const dur = ms ?? 420; // --duration-slow
    const paso = (t: number) => {
      const p = Math.min(1, (t - inicio) / dur);
      // --ease-out-expo
      const e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      setV(a + (valor - a) * e);
      if (p < 1) raf.current = requestAnimationFrame(paso);
      else desde.current = valor;
    };
    raf.current = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf.current);
  }, [valor, ms]);

  return v;
}

/** Devuelve una llave que cambia cuando cambia el valor, para reiniciar una
 * animación de entrada (flip de dígito, pop del badge, resaltado). */
export function useLlaveDeCambio(valor: unknown): number {
  const [n, setN] = useState(0);
  const previo = useRef(valor);
  useEffect(() => {
    if (previo.current !== valor) {
      previo.current = valor;
      setN((x) => x + 1);
    }
  }, [valor]);
  return n;
}

/** Salida animada real: mantiene el nodo montado el tiempo de la animación
 * antes de desmontarlo. Sin esto los paneles desaparecen en seco. */
export function useSalida(abierto: boolean, ms = 240): { montado: boolean; saliendo: boolean } {
  const [montado, setMontado] = useState(abierto);
  useEffect(() => {
    if (abierto) {
      setMontado(true);
      return;
    }
    if (!montado) return;
    if (reducido()) {
      setMontado(false);
      return;
    }
    const t = setTimeout(() => setMontado(false), ms);
    return () => clearTimeout(t);
  }, [abierto, montado, ms]);
  return { montado, saliendo: montado && !abierto };
}

/** Marca el nodo como visible la primera vez que entra al viewport. Nunca
 * re-anima al volver a entrar. */
export function useRevelar<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducido()) {
      el.dataset["visible"] = "true";
      return;
    }
    const io = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) {
            (e.target as HTMLElement).dataset["visible"] = "true";
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/** La prenda que vuela al carrito. Clona la foto, la manda al ícono del
 * header y la borra al llegar. Bajo movimiento reducido no vuela nada: el
 * badge cambia y ya. */
export function volarAlCarrito(origen: HTMLElement | null, destinoId = "icono-carrito"): void {
  if (!origen || reducido()) return;
  const destino = document.getElementById(destinoId);
  if (!destino) return;

  const a = origen.getBoundingClientRect();
  const b = destino.getBoundingClientRect();
  const clon = origen.cloneNode(true) as HTMLElement;

  clon.style.cssText = [
    "position:fixed",
    `left:${a.left}px`,
    `top:${a.top}px`,
    `width:${a.width}px`,
    `height:${a.height}px`,
    "margin:0",
    "z-index:60",
    "pointer-events:none",
    "border-radius:12px",
    "object-fit:cover",
    "will-change:transform,opacity",
    "transition:transform 700ms cubic-bezier(0.76,0,0.24,1),opacity 700ms cubic-bezier(0.76,0,0.24,1)",
  ].join(";");
  document.body.appendChild(clon);

  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);

  requestAnimationFrame(() => {
    clon.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(0.2)`;
    clon.style.opacity = "0.15";
  });

  clon.addEventListener("transitionend", () => clon.remove(), { once: true });
  setTimeout(() => clon.remove(), 900);
}

/** Textos que rotan mientras se compone el bordado. Un spinner solo no dice
 * qué está pasando. */
export const PASOS_GENERANDO = [
  "Componiendo el arte…",
  "Ajustando la puntada…",
  "Preparando las vistas…",
] as const;

export function useTextoRotando(activo: boolean, textos: readonly string[], ms = 1200): string {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!activo) {
      setI(0);
      return;
    }
    const t = setInterval(() => setI((x) => (x + 1) % textos.length), ms);
    return () => clearInterval(t);
  }, [activo, textos.length, ms]);
  return textos[i] ?? textos[0] ?? "";
}
