import { useEffect, useState } from "react";
import { Hand, Mouse } from "lucide-react";
import { LLAVE_DEL_MODO, leerModo, traeTecladoNativo } from "./teclado-logica";
import "./interruptor-de-uso.css";

/* EL INTERRUPTOR «TOUCH / PC» DEL PIE (Diego, 2026-12-16: «lo del teclado y la
 * adaptación a touch, necesito que sea como un interruptor en la barra de abajo
 * del inicio, para que puedan decidir si va a usarse como touch o como PC con
 * teclado y mouse»). Quien atiende lo decide; se recuerda en el equipo
 * (`unitam:teclado` = `touch` | `nunca`). Sin elegir, se enseña lo que el equipo
 * parece ser. En iPad y Android no sale: ya traen su teclado. */

type Uso = "touch" | "pc";

function usoGuardado(): Uso | null {
  try {
    const m = leerModo(localStorage.getItem(LLAVE_DEL_MODO));
    if (m === "touch" || m === "siempre") return "touch";
    if (m === "nunca") return "pc";
  } catch {
    /* sin storage: lo que parezca el equipo */
  }
  return null;
}

export function InterruptorDeUso() {
  const [visible, setVisible] = useState(false);
  const [uso, setUso] = useState<Uso>("pc");

  useEffect(() => {
    const nativo = traeTecladoNativo(
      navigator.userAgent,
      navigator.platform,
      navigator.maxTouchPoints,
    );
    setVisible(!nativo);
    const u = usoGuardado() ?? (navigator.maxTouchPoints > 0 && !nativo ? "touch" : "pc");
    setUso(u);
    document.documentElement.dataset["uso"] = u;
  }, []);

  if (!visible) return null;

  const elegir = (u: Uso) => {
    setUso(u);
    document.documentElement.dataset["uso"] = u;
    try {
      localStorage.setItem(LLAVE_DEL_MODO, u === "touch" ? "touch" : "nunca");
    } catch {
      /* sin storage: vale para esta visita */
    }
  };

  return (
    <span
      className="uso-del-equipo"
      role="radiogroup"
      aria-label="Cómo se usa este equipo"
      data-testid="interruptor-de-uso"
      data-uso={uso}
    >
      <button
        type="button"
        role="radio"
        aria-checked={uso === "touch"}
        data-testid="uso-touch"
        title="Pantalla táctil: teclado en pantalla al tocar un campo"
        onClick={() => elegir("touch")}
      >
        <Hand aria-hidden className="size-3.5" />
        Touch
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={uso === "pc"}
        data-testid="uso-pc"
        title="Computadora con teclado y mouse: sin teclado en pantalla"
        onClick={() => elegir("pc")}
      >
        <Mouse aria-hidden className="size-3.5" />
        PC
      </button>
    </span>
  );
}
