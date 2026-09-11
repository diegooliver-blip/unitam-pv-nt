import { CircleHelp, PackageCheck, Store, TriangleAlert } from "lucide-react";
import type { EstadoTalla } from "@/lib/existencia";

/* El semáforo de existencia de una talla.
 *
 * En el ERP esto es un mensaje modal al intentar guardar —"Partida 003 - Talla
 * M: 12/7"— que aparece cuando ya se capturó todo y hay que deshacer. Aquí se
 * ve mientras se captura, junto a la talla, que es cuando sirve.
 *
 * "Sin verificar" no es un estado de error ni de éxito: es la verdad de hoy.
 * No hay feed de inventario, y decir "disponible" sin saberlo sería peor que
 * no decir nada. Ver src/lib/existencia.ts
 */

const ESTILO: Record<EstadoTalla, { clase: string; texto: string; ayuda: string }> = {
  "sin-verificar": {
    clase: "border-border bg-secondary text-muted-foreground",
    texto: "sin verificar",
    ayuda:
      "Todavía no hay conexión con el inventario del ERP. La existencia de esta talla no se pudo consultar.",
  },
  "en-almacen": {
    clase: "border-success/40 bg-success/10 text-success",
    texto: "en almacén",
    ayuda: "Hay existencia en el almacén central para surtir esta talla.",
  },
  "de-tienda": {
    clase: "border-warning bg-warning/15 text-warning-foreground",
    texto: "de tienda",
    ayuda:
      "No alcanza el almacén: estas piezas se toman del piso de la sucursal y quedan apartadas para este pedido.",
  },
  insuficiente: {
    clase: "border-destructive/50 bg-destructive/10 text-destructive",
    texto: "no alcanza",
    ayuda: "Se están pidiendo más piezas de las que hay. El pedido no se puede cerrar así.",
  },
};

const ICONO: Record<EstadoTalla, typeof Store> = {
  "sin-verificar": CircleHelp,
  "en-almacen": PackageCheck,
  "de-tienda": Store,
  insuficiente: TriangleAlert,
};

export function SemaforoExistencia({ estado, hay }: { estado: EstadoTalla; hay?: number | null }) {
  const e = ESTILO[estado];
  const Icono = ICONO[estado];
  return (
    <span
      title={e.ayuda}
      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-[10px] font-bold ${e.clase}`}
    >
      <Icono className="size-2.5" strokeWidth={2.5} />
      {hay != null && estado !== "sin-verificar" ? `${e.texto} · ${hay}` : e.texto}
    </span>
  );
}
