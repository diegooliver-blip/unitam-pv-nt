import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  avisoDeCaducado,
  leerCaducado,
  leerPorEnviar,
  olvidarCaducado,
  type PendienteCaducado,
} from "@/lib/pedido-levantado";

/* UN PEDIDO PENDIENTE CADUCÓ EN ESTA TABLET (2026-12-14 · seguridad).
 * `pedido-levantado.ts` retira a las 72 h el pedido levantado que nunca se
 * mandó (trae la firma y los datos del cliente; la tablet es compartida), y
 * deja una constancia sin esos datos. Aquí se enseña hasta que alguien la da
 * por vista: un pedido nunca se pierde sin decirlo. */
export function AvisoDePedidoCaducado() {
  const [caducado, setCaducado] = useState<PendienteCaducado | null>(null);
  useEffect(() => {
    /* Leer el pendiente es lo que lo hace caducar si ya le tocaba. */
    leerPorEnviar();
    setCaducado(leerCaducado());
  }, []);
  if (!caducado) return null;
  return (
    <div
      role="alert"
      data-testid="pedido-caducado"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-2xl items-start gap-3 rounded-xl border border-destructive bg-card px-4 py-3 text-sm text-foreground shadow-lg"
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
      <p className="flex-1 font-semibold">{avisoDeCaducado(caducado)}</p>
      <button
        type="button"
        data-testid="pedido-caducado-entendido"
        onClick={() => {
          olvidarCaducado();
          setCaducado(null);
        }}
        className="press inline-flex min-h-11 items-center rounded-xl border border-border px-3 font-bold text-foreground"
      >
        Entendido
      </button>
    </div>
  );
}
