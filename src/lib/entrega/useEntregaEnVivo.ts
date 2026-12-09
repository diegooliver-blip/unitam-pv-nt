import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import type { Partida } from "@/lib/calculo";
import { superFastDelPedido } from "@/lib/erp/marca-super-fast";
import { sucursalDelEnvio } from "@/lib/erp/identidad";
import { plazoPorOmisionDeSucursal } from "@/lib/erp/plazos-de-entrega";
import { revisarEntrega } from "@/server/entrega/revisar-entrega";
import { partidasParaEntrega, type EntradaRevisarEntrega } from "./contrato";
import type { EntregaEnVivo } from "./en-vivo";
import type { Modalidad } from "./temporada";

/* LA ÚNICA COPIA EN LA TABLET de la respuesta del servicio de entrega
 * (v44 · P8B). El panel «Revisar entrega», el comprobante y el plan del envío
 * (`fechaent`) leen de aquí, así que no pueden enseñar fechas distintas. Se
 * guarda por pedido (prendas + modalidad + plazo): si el pedido cambia, la
 * respuesta vieja no se usa. */

type Estado = {
  respuesta: EntregaEnVivo | null;
  cargando: boolean;
  /** El servicio no contestó (red, sesión): distinto de «ERP caído», que sí
   *  contesta con estado «por-confirmar». */
  error: string | null;
  /** La fecha del rayito capturada a mano para este pedido. */
  capturada: string | null;
};

const VACIO: Estado = { respuesta: null, cargando: false, error: null, capturada: null };
const estados = new Map<string, Estado>();
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((o) => o());
const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => oyentes.delete(o);
};

function poner(llave: string, cambio: Partial<Estado>) {
  estados.set(llave, { ...(estados.get(llave) ?? VACIO), ...cambio });
  if (estados.size > 20) estados.delete(estados.keys().next().value as string);
  avisar();
}

async function consultar(llave: string, entrada: EntradaRevisarEntrega) {
  poner(llave, { cargando: true, error: null });
  try {
    const respuesta = await revisarEntrega({ data: entrada });
    poner(llave, { respuesta, cargando: false });
  } catch {
    poner(llave, {
      cargando: false,
      error: "No se pudo revisar la entrega ahora. Intenta de nuevo en un momento.",
    });
  }
}

/** La entrada del servicio para el pedido, o `null` si no hay prendas del ERP. */
export function entradaDeEntrega(
  partidas: readonly Partida[],
  cveEntrega: string | null | undefined,
  modalidad?: Modalidad,
): EntradaRevisarEntrega | null {
  const ps = partidasParaEntrega(partidas);
  if (ps.length === 0) return null;
  return {
    modalidad: modalidad ?? (superFastDelPedido(partidas) === "S" ? "super-fast" : "normal"),
    /* Sin plazo elegido, el plazo por omisión de la sucursal DEL PEDIDO
     * (2026-12-09; antes, siempre el «01» de PRUEBAS): la misma llave en el
     * panel y en el plan. Si esa sucursal no tiene plazos, `null`: sin plazo. */
    cveEntrega: cveEntrega ?? plazoPorOmisionDeSucursal(sucursalDelEnvio()),
    partidas: ps.slice(0, 40),
  };
}

/** La revisión de entrega del pedido. `auto` la pide sola al montar (el plan
 *  del envío lo hace para que `fechaent` salga del servicio). */
export function useEntregaEnVivo(
  partidas: readonly Partida[],
  cveEntrega: string | null | undefined,
  op: { auto?: boolean; modalidad?: Modalidad } = {},
) {
  const entrada = useMemo(
    () => entradaDeEntrega(partidas, cveEntrega, op.modalidad),
    [partidas, cveEntrega, op.modalidad],
  );
  const llave = entrada ? JSON.stringify(entrada) : "";
  const estado = useSyncExternalStore(
    suscribir,
    () => estados.get(llave) ?? VACIO,
    () => VACIO,
  );
  useEffect(() => {
    if (!op.auto || !entrada || estados.has(llave)) return;
    void consultar(llave, entrada);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la llave resume la entrada
  }, [llave, op.auto]);

  const revisar = useCallback(() => {
    if (!entrada) return;
    const capturada = estados.get(llave)?.capturada ?? null;
    void consultar(llave, { ...entrada, fechaCapturada: capturada });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la llave resume la entrada
  }, [llave]);

  const capturarRayito = useCallback(
    (fecha: string | null) => {
      if (!entrada) return;
      poner(llave, { capturada: fecha });
      void consultar(llave, { ...entrada, fechaCapturada: fecha });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la llave resume la entrada
    [llave],
  );

  return { ...estado, hayPrendas: entrada !== null, revisar, capturarRayito };
}
