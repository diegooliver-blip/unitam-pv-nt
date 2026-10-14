import { useCallback } from "react";
import { usePedido } from "@/lib/pedido-erp";
import {
  registrarCambioDeLista,
  textoDeTotales,
  textoDelCambio,
  type AlcanceDeLista,
  type CambioDeLista,
} from "@/lib/bitacora-de-listas";

/* EL CAMBIO DE LISTA QUEDA A LA VISTA Y EN BITÁCORA (MEJORAS-2026-10-14 §2,
 * D1: sin login ni roles; las listas ya vienen recortadas por cliente). Si el
 * pedido ya tiene prendas, se anota quién, cuándo, de cuál a cuál y los dos
 * totales del carrito (`bitacora-de-listas.ts`); sin prendas no hay nada que
 * comparar y se cambia como siempre. */

/** Anota en `encabezado.bitacoraListas` el cambio que está por aplicarse.
 *  Devuelve el parche del encabezado para fundirlo con el `setEncabezado`
 *  del cambio de lista del pedido, o `null` si no hay nada que anotar. */
export function useAnotarCambioDeLista() {
  const { partidas, opciones, encabezado } = usePedido();
  return useCallback(
    (args: {
      alcance: AlcanceDeLista;
      anterior: string;
      nueva: string;
      partidaId?: string;
    }): { bitacoraListas: CambioDeLista[] } | null => {
      const c = registrarCambioDeLista({
        partidas,
        opciones,
        sucursal: encabezado.sucursal,
        ...args,
      });
      return c ? { bitacoraListas: [...(encabezado.bitacoraListas ?? []), c] } : null;
    },
    [partidas, opciones, encabezado.sucursal, encabezado.bitacoraListas],
  );
}

/** «Total anterior $X → nuevo $Y», el motivo (opcional) del último cambio y
 *  las líneas «Cambió de MENUDEO a MAYOREO · 14 oct 12:40». */
export function BitacoraDeListas({ partidaId }: { partidaId?: string }) {
  const { encabezado, setEncabezado } = usePedido();
  const todas = encabezado.bitacoraListas ?? [];
  const propias = todas
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => (partidaId ? c.partidaId === partidaId : c.alcance === "pedido"));
  if (propias.length === 0) return null;
  const ultimo = propias[propias.length - 1]!;
  const ponerMotivo = (motivo: string) =>
    setEncabezado({
      bitacoraListas: todas.map((c, i) => (i === ultimo.i ? { ...c, motivo } : c)),
    });
  return (
    <div
      className="mt-1.5 space-y-1 text-[11px] text-muted-foreground"
      data-testid="bitacora-de-listas"
    >
      <p className="font-bold text-foreground tabular-nums" data-testid="total-anterior-nuevo">
        {textoDeTotales(ultimo.c)}
      </p>
      <label className="flex items-center gap-1.5">
        <span>Motivo</span>
        <input
          type="text"
          value={ultimo.c.motivo ?? ""}
          maxLength={120}
          placeholder="opcional"
          onChange={(ev) => ponerMotivo(ev.target.value)}
          data-testid="motivo-cambio-de-lista"
          className="min-h-8 flex-1 rounded-lg border border-input bg-card px-2 text-[12px] text-foreground"
        />
      </label>
      <ul>
        {propias.map(({ c, i }) => (
          <li key={i} data-testid="cambio-de-lista">
            {textoDelCambio(c)} · {c.quien}
          </li>
        ))}
      </ul>
    </div>
  );
}
