import { useEffect, useState } from "react";
import { useEstadoDeGuardado, useUltimoGuardado } from "@/lib/pedido-erp";
import { textoDelIndicador } from "@/lib/retomar-borrador";

/* EL INDICADOR DISCRETO DE GUARDADO (Diego, 2026-12-28, comentario 9).
 * «Guardado ✓ hace X s» mientras hay conexión; «Sin conexión: se guarda en este
 * equipo» cuando se va el internet, porque el pedido se sigue guardando en la
 * tablet. «No se pudo guardar en este equipo» en rojo: antes ese fallo sólo se
 * veía dentro del estudio de bordado. Texto en `retomar-borrador.ts`.
 * Sólo tokens de `packages/design-system/tokens.css`. */

function useEnLinea(): boolean {
  const [enLinea, setEnLinea] = useState(true);
  useEffect(() => {
    const leer = () => setEnLinea(navigator.onLine !== false);
    leer();
    window.addEventListener("online", leer);
    window.addEventListener("offline", leer);
    return () => {
      window.removeEventListener("online", leer);
      window.removeEventListener("offline", leer);
    };
  }, []);
  return enLinea;
}

export function IndicadorDeGuardado() {
  const estado = useEstadoDeGuardado();
  const guardadoEn = useUltimoGuardado();
  const enLinea = useEnLinea();
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 5_000);
    return () => clearInterval(reloj);
  }, []);
  const { texto, tono } = textoDelIndicador({
    estado,
    guardadoEn,
    enLinea,
    ahora: Math.max(ahora, guardadoEn ?? 0),
  });
  return (
    <span
      role="status"
      aria-live="polite"
      data-testid="indicador-guardado"
      data-estado={enLinea ? estado : "sin-conexion"}
      className={
        tono === "falla"
          ? "font-semibold text-destructive"
          : tono === "aviso"
            ? "font-semibold text-foreground"
            : "text-muted-foreground"
      }
    >
      {texto}
    </span>
  );
}
