import { useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { encuadreEnVista } from "@/lib/bordado";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { type Eleccion } from "@/lib/pedido-erp";
import { BordadoCompuesto } from "./BordadoCompuesto";

/* LA LUPA · acercarse al bordado, no a la prenda.
 *
 * POR QUE NO BASTABA CON LO QUE HABIA. Tocar una vista ya abria la prenda en
 * grande, y eso sirve para ver DONDE queda el bordado. Pero la pregunta que se
 * hace el cliente frente al mostrador es otra: "como se va a ver bordado". Para
 * contestarla hay que acercarse al logotipo, no a la playera — a 1x el bordado
 * ocupa un par de centimetros de pantalla y la puntada no se distingue.
 *
 * EL ACERCAMIENTO VA CENTRADO EN EL BORDADO, no en el medio de la foto. La
 * posicion sale de `encuadreEnVista`, la MISMA cuenta con la que se dibuja el
 * logotipo encima de la prenda: acercarse al centro geometrico de la imagen
 * dejaria el bordado fuera de cuadro justo al ampliar, que es cuando mas falta
 * hace tenerlo enfrente.
 *
 * A PARTIR DE 2x SE PUEDE ARRASTRAR, porque ahi ya no cabe todo. Con un dedo,
 * que es como se usa en la tablet; el raton hace lo mismo.
 */
export function LupaDelBordado({
  foto,
  vista,
  renglon,
  onCerrar,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: { elecciones: Record<string, Eleccion>; sku?: string };
  onCerrar: () => void;
}) {
  const [lupa, setLupa] = useState(1);
  const [mov, setMov] = useState({ x: 0, y: 0 });
  const arrastre = useRef<{ x: number; y: number } | null>(null);

  /* Donde esta el bordado en esta vista, en porcentaje sobre la foto. Si la
   * vista no trae ninguno -no deberia pasar, porque solo se ofrecen vistas con
   * bordado-, se cae al centro en vez de tronar. */
  const propia = foto?.vistas.find((v) => v[0] === vista)?.[1];
  const vistaMostrada = propia ? vista : "Frente";
  const primera = posicionesParaDibujar(renglon.elecciones, renglon.sku).find(
    (p) => vistaDeLaPosicion(p) === vista,
  );
  const foco = primera ? encuadreEnVista(primera, vistaMostrada) : { xPct: 50, yPct: 50 };

  const puedeArrastrar = lupa > 1;
  const cambiar = (d: number) => {
    setLupa((v) => {
      const nuevo = Math.min(6, Math.max(1, +(v + d).toFixed(2)));
      if (nuevo === 1) setMov({ x: 0, y: 0 });
      return nuevo;
    });
  };

  return (
    <div
      className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
      role="dialog"
      aria-modal="true"
      aria-label={`Bordado de cerca · ${vista}`}
      data-testid="lupa-del-bordado"
    >
      <div className="w-full max-w-md">
        <div
          className={`overflow-hidden rounded-xl ${puedeArrastrar ? "cursor-grab touch-none" : ""}`}
          onPointerDown={(e) => {
            if (!puedeArrastrar) return;
            arrastre.current = { x: e.clientX - mov.x, y: e.clientY - mov.y };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!arrastre.current) return;
            setMov({ x: e.clientX - arrastre.current.x, y: e.clientY - arrastre.current.y });
          }}
          onPointerUp={() => {
            arrastre.current = null;
          }}
        >
          <div
            style={{
              transform: `translate(${mov.x}px, ${mov.y}px) scale(${lupa})`,
              transformOrigin: `${foco.xPct}% ${foco.yPct}%`,
              transition: arrastre.current ? "none" : "transform 200ms var(--ease-out-expo)",
            }}
          >
            <BordadoCompuesto foto={foto} vista={vista} renglon={renglon} aumento={lupa} />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => cambiar(-0.5)}
            aria-label="Alejar"
            data-testid="lupa-alejar"
            className="touch press grid place-items-center rounded-xl border border-white/30 bg-white/10 px-4 text-white"
          >
            <Minus className="size-5" />
          </button>
          <span
            className="min-w-16 text-center text-sm font-bold text-white tabular-nums"
            data-testid="lupa-nivel"
          >
            {lupa.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => cambiar(0.5)}
            aria-label="Acercar al bordado"
            data-testid="lupa-acercar"
            className="touch press grid place-items-center rounded-xl border border-white/30 bg-white/10 px-4 text-white"
          >
            <Plus className="size-5" />
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="touch press ml-2 rounded-xl bg-white px-5 text-sm font-bold text-navy"
          >
            Cerrar
          </button>
        </div>

        <p className="mt-2 text-center text-[11px] text-white/75">
          {vista}
          {puedeArrastrar
            ? " · arrastra para moverte por la prenda"
            : " · acércate para ver la puntada"}
        </p>
      </div>
    </div>
  );
}
