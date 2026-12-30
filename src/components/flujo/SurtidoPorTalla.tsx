import { useMemo } from "react";
import { Minus, Plus } from "lucide-react";
import { useArticuloDelErp } from "@/lib/erp/bridge-cliente";
import type { Partida } from "@/lib/calculo";
import { usePedido } from "@/lib/pedido-erp";
import {
  hayDeLaTalla,
  limitesDeTienda,
  surtidoDeLaPartida,
  type HayDeLaTalla,
} from "@/lib/surtido";
import "./surtido.css";

/* TIENDA O ALMACÉN, POR TALLA (Diego, 2026-12-30). La regla vive en
 * `lib/surtido.ts`; aquí sólo se enseña y se toca. Se mueve UN número, el de
 * tienda: el de almacén es siempre el resto, así que nunca dejan de cuadrar. */

export function PasoDeTienda({
  talla,
  tienda,
  min,
  max,
  onCambiar,
}: {
  talla: string;
  tienda: number;
  min: number;
  max: number;
  onCambiar: (n: number) => void;
}) {
  const poner = (n: number) => onCambiar(Math.min(max, Math.max(min, n)));
  return (
    <span className="surtido-paso">
      <button
        type="button"
        className="prendas-celda__boton"
        disabled={tienda <= min}
        aria-label={`Una menos de tienda, talla ${talla}`}
        onClick={() => poner(tienda - 1)}
      >
        <Minus className="size-4" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={tienda}
        disabled={max <= min}
        aria-label={`Piezas de tienda, talla ${talla}`}
        data-testid="surtido-tienda"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => poner(Number(e.target.value.replace(/\D/g, "")) || 0)}
        className="surtido-paso__campo tabular-nums"
      />
      <button
        type="button"
        className="prendas-celda__boton"
        disabled={tienda >= max}
        aria-label={`Una más de tienda, talla ${talla}`}
        onClick={() => poner(tienda + 1)}
      >
        <Plus className="size-4" />
      </button>
    </span>
  );
}

export type TallaPorSurtir = {
  sku: string;
  talla: string;
  cantidad: number;
  tienda: number;
  hay: HayDeLaTalla | null;
};

/** La rejilla de la ficha en su segunda cara: mismas celdas, mismo alto. */
export function RejillaDeSurtido({
  tallas,
  onCambiar,
}: {
  tallas: readonly TallaPorSurtir[];
  onCambiar: (sku: string, tienda: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label="De dónde sale cada talla"
      className="prendas-celdas"
      data-testid="rejilla-surtido"
    >
      {tallas.map((t) => {
        const { min, max } = limitesDeTienda(t.cantidad, t.hay);
        return (
          <div key={t.sku} className="prendas-celda surtido-celda" data-con-piezas="">
            <span className="surtido-celda__talla">{t.talla}</span>
            <span className="surtido-celda__tienda">
              <PasoDeTienda
                talla={t.talla}
                tienda={t.tienda}
                min={min}
                max={max}
                onCambiar={(n) => onCambiar(t.sku, n)}
              />
              <small>tienda · hay {t.hay?.tienda ?? 0}</small>
            </span>
            <span className="surtido-celda__almacen">
              <b className="tabular-nums" data-testid="surtido-almacen">
                {t.cantidad - t.tienda}
              </b>
              <small>almacén</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** El surtido de una partida del pedido, con la existencia viva del ERP. */
export function useSurtido(partida: Partida) {
  const { partidas, opciones } = usePedido();
  const { cargando, r } = useArticuloDelErp(partida.modelo);
  const tallas = r?.datos?.tallas ?? null;
  const filas = useMemo(
    () => surtidoDeLaPartida(partidas, partida.id, opciones, (t) => hayDeLaTalla(tallas, t)),
    [partidas, partida.id, opciones, tallas],
  );
  return { filas, cargando, conErp: tallas != null };
}
