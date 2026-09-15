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
 *
 * POR QUÉ DICE "EXISTENCIA" Y NO SOLO "SIN VERIFICAR". Esta etiqueta va pegada
 * al precio de la talla, y ahí decía únicamente "sin verificar": se leía como si
 * el PRECIO no estuviera verificado. Los precios salen de la lista oficial y
 * están verificados; lo que no se puede verificar es la existencia, porque no
 * hay conexión con el inventario del ERP. La palabra que faltaba era el sujeto
 * de la frase.
 */

const ESTILO: Record<EstadoTalla, { clase: string; texto: string; ayuda: string }> = {
  "sin-verificar": {
    clase: "border-border bg-secondary text-muted-foreground",
    texto: "existencia sin verificar",
    ayuda:
      "Todavía no hay conexión con el inventario del ERP, así que no se pudo consultar cuántas piezas hay de esta talla. El precio sí es el de la lista oficial.",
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
