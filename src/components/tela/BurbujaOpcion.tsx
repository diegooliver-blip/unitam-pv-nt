import { useEffect, useRef, useState, type ButtonHTMLAttributes, type PointerEvent } from "react";
import { Loader2, type LucideIcon } from "lucide-react";

/* BurbujaOpcion · la opción que flota.
 *
 * Es un <button> de verdad: nombre accesible = etiqueta (+ subtítulo como
 * descripción), foco visible, Enter/Espacio. Flota con un bamboleo desfasado
 * (`desfase` = su índice), se inclina hacia el puntero, al tocar se hunde y
 * «vuela» (se agranda y se va) y SOLO ENTONCES llama a `onElegir` (~440 ms).
 * Con movimiento reducido, `onElegir` corre al instante.
 *
 * `tamano="grande"` ≥ 216 px de alto (bienvenida, `flujo:17` pide > 200 px);
 * `"normal"` ≥ 56 px para el resto de los pasos. */

const VUELO_MS = 440;

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> & {
  etiqueta: string;
  subtitulo?: string | undefined;
  icono?: LucideIcon;
  tamano?: "grande" | "normal";
  desfase?: number;
  onElegir: () => void;
};

export function BurbujaOpcion({
  etiqueta,
  subtitulo,
  icono: Icono,
  tamano = "normal",
  desfase = 0,
  onElegir,
  disabled,
  style,
  ...resto
}: Props) {
  const [estado, setEstado] = useState<"reposo" | "hundida" | "vuela">("reposo");
  const cuerpo = useRef<HTMLSpanElement>(null);
  const reloj = useRef(0);
  useEffect(() => () => window.clearTimeout(reloj.current), []);

  function inclinar(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerType !== "mouse" || !cuerpo.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty("--inclina-y", `${nx * 12}deg`);
    e.currentTarget.style.setProperty("--inclina-x", `${-ny * 12}deg`);
  }
  function soltar(e: PointerEvent<HTMLButtonElement>) {
    e.currentTarget.style.setProperty("--inclina-y", "0deg");
    e.currentTarget.style.setProperty("--inclina-x", "0deg");
    if (estado === "hundida") setEstado("reposo");
  }

  function elegir() {
    if (estado === "vuela" || disabled) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onElegir();
      return;
    }
    setEstado("vuela");
    reloj.current = window.setTimeout(() => {
      setEstado("reposo");
      onElegir();
    }, VUELO_MS);
  }

  const idSub = resto.id ? `${resto.id}-sub` : undefined;

  return (
    <button
      type="button"
      {...resto}
      className={resto.className ? `tela-burbuja ${resto.className}` : "tela-burbuja"}
      data-tamano={tamano}
      data-estado={estado}
      disabled={disabled}
      aria-describedby={subtitulo && idSub ? idSub : resto["aria-describedby"]}
      style={{ ...style, ["--desfase" as string]: desfase }}
      onPointerMove={inclinar}
      onPointerDown={() => setEstado((s) => (s === "reposo" ? "hundida" : s))}
      onPointerLeave={soltar}
      onPointerCancel={soltar}
      onClick={elegir}
    >
      <span ref={cuerpo} className="tela-burbuja__cuerpo">
        {Icono && (
          <span className="tela-burbuja__icono" aria-hidden="true">
            {/* OCUPADA: el círculo va DENTRO del ícono. El genérico de
             * `aria-busy` (un ::before) caía como hijo suelto de la burbuja y
             * salía flotando encima de la tarjeta (auditoría 2026-11-14). */}
            {resto["aria-busy"] === true || resto["aria-busy"] === "true" ? (
              <Loader2
                className="animate-spin"
                size={tamano === "grande" ? 30 : 22}
                strokeWidth={1.8}
              />
            ) : (
              <Icono size={tamano === "grande" ? 30 : 22} strokeWidth={1.8} />
            )}
          </span>
        )}
        <span className="tela-burbuja__texto">
          <span className="tela-burbuja__etiqueta">{etiqueta}</span>
          {subtitulo && (
            <span id={idSub} className="tela-burbuja__sub">
              {subtitulo}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
