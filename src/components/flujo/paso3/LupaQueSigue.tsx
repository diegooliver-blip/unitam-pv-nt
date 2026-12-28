import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { Search } from "lucide-react";
import { BordadoCompuesto } from "./BordadoCompuesto";

/* LA LUPA QUE SIGUE AL CURSOR (Diego, 2026-10-19, 4.3 Tamaño: «agrega una
 * animación para verlos de cerca con lupa o alguna herramienta así con el
 * cursor»).
 *
 * Al pasar el ratón —o apoyar el dedo— sobre la prenda aparece un círculo con
 * la prenda y sus bordados a ×2.5, centrado en el puntero. Lo de adentro es la
 * MISMA composición que la vista ampliada y las miniaturas (`BordadoCompuesto`,
 * caja 2:3 con la franja 3:4 de coordenadas), así que el logotipo cae en el
 * mismo punto que en la prenda, y como recibe el mismo renglón, cada ajuste del
 * menú se ve en la lupa en tiempo real.
 *
 * `LupaDelBordado.tsx` (la de botones +/− en pantalla completa) no sirve aquí:
 * es un diálogo aparte, y lo que se pidió es ver de cerca SIN dejar el menú.
 *
 * No captura toques: escucha los eventos de la caja de la prenda (su padre), y
 * el círculo es `pointer-events: none`, así que tocar un bordado sigue
 * enfocándolo. Con `prefers-reduced-motion` aparece sin animación (CSS). */

const AUMENTO = 2.5;
/** Diámetro del círculo, en fracción del ancho de la prenda. */
const DIAMETRO = 0.46;

export function LupaQueSigue(props: Omit<ComponentProps<typeof BordadoCompuesto>, "completa">) {
  const ref = useRef<HTMLSpanElement>(null);
  const [punto, setPunto] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
    const caja = ref.current?.parentElement;
    if (!caja) return;
    const mover = (ev: PointerEvent) => {
      /* Con el dedo sólo mientras está apoyado; con ratón o pluma, al pasar. */
      if (ev.pointerType === "touch" && ev.buttons === 0 && ev.type !== "pointerdown") return;
      const r = caja.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) return setPunto(null);
      setPunto({ x, y, w: r.width, h: r.height });
    };
    const salir = () => setPunto(null);
    const alSoltar = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") setPunto(null);
    };
    caja.addEventListener("pointermove", mover);
    caja.addEventListener("pointerdown", mover);
    caja.addEventListener("pointerleave", salir);
    caja.addEventListener("pointerup", alSoltar);
    caja.addEventListener("pointercancel", salir);
    return () => {
      caja.removeEventListener("pointermove", mover);
      caja.removeEventListener("pointerdown", mover);
      caja.removeEventListener("pointerleave", salir);
      caja.removeEventListener("pointerup", alSoltar);
      caja.removeEventListener("pointercancel", salir);
    };
  }, []);

  const d = punto ? punto.w * DIAMETRO : 0;
  return (
    <span ref={ref} className="lupa-sigue" aria-hidden data-testid="lupa-que-sigue">
      {punto && (
        <span
          className="lupa-sigue__circulo"
          data-visible="si"
          style={{
            width: d,
            height: d,
            left: punto.x - d / 2,
            top: punto.y - d / 2,
          }}
        >
          <span
            className="lupa-sigue__contenido"
            style={{
              width: punto.w * AUMENTO,
              left: d / 2 - punto.x * AUMENTO,
              top: d / 2 - punto.y * AUMENTO,
            }}
          >
            <BordadoCompuesto {...props} completa mini />
          </span>
          <span className="lupa-sigue__aumento">×{AUMENTO}</span>
        </span>
      )}
    </span>
  );
}

/* ENCENDER Y APAGAR LA LUPA (Diego, 2026-11-24 noche: «un mini botón para
 * activar y apagar la LUPA, escondido en clic derecho»). Hasta hoy la lupa del
 * estudio salía siempre al pasar el cursor por la prenda y no había forma de
 * quitarla. Por omisión sigue ENCENDIDA (como siempre); el interruptor vive en
 * el menú del clic derecho / presión larga (prenda, punto verde o bordado) y la
 * elección se recuerda en este navegador. Sin almacenamiento (ventana privada,
 * datos bloqueados) funciona igual, sólo no se recuerda. */
const LLAVE_LUPA = "unitam.estudio.lupa";

/* APAGADA POR OMISIÓN (Diego, 2026-12-28, comentario 7: «quita la lupa por
 * default, solo deja una opción para activarla»). Sólo se enciende si alguien la
 * encendió en este equipo. */
function leerLupa(): boolean {
  try {
    return window.localStorage.getItem(LLAVE_LUPA) === "encendida";
  } catch {
    return false;
  }
}

export function useLupaEncendida(): [boolean, () => void] {
  const [encendida, setEncendida] = useState(false);
  useEffect(() => setEncendida(leerLupa()), []);
  const alternar = useCallback(() => {
    setEncendida((v) => {
      const n = !v;
      try {
        window.localStorage.setItem(LLAVE_LUPA, n ? "encendida" : "apagada");
      } catch {
        /* sin almacenamiento: vale para esta vista */
      }
      return n;
    });
  }, []);
  return [encendida, alternar];
}

/** El botón visible bajo las vistas (touch no tiene clic derecho). */
export function BotonDeLupa({
  encendida,
  onAlternar,
}: {
  encendida: boolean;
  onAlternar: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={encendida}
      data-testid="boton-lupa"
      className="estudio-boton-lupa"
      data-encendida={encendida ? "si" : "no"}
      title={encendida ? "Apagar la lupa" : "Encender la lupa ×2.5 que sigue al dedo"}
      onClick={onAlternar}
    >
      <Search className="size-4" aria-hidden />
      <span>{encendida ? "Lupa encendida" : "Lupa"}</span>
    </button>
  );
}

/** El renglón compacto del menú contextual: icono de lupa + estado. */
export function InterruptorDeLupa({
  encendida,
  onAlternar,
}: {
  encendida: boolean;
  onAlternar: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={encendida}
      data-testid="ctx-lupa"
      className="estudio-ctx__lupa"
      title={encendida ? "Apagar la lupa que sigue al cursor" : "Encender la lupa ×2.5"}
      onClick={onAlternar}
    >
      <Search className="size-4" aria-hidden />
      <span>Lupa</span>
      <span className="estudio-ctx__lupa-estado" data-encendida={encendida ? "si" : "no"}>
        {encendida ? "Encendida" : "Apagada"}
      </span>
    </button>
  );
}
