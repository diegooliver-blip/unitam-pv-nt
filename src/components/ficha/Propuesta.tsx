import { Check, Pencil } from "lucide-react";
import { MarcaDeEstado, REJILLA_RENGLON } from "@/components/ficha/RenglonFicha";

/* R4 · Escuchar es una propuesta, no un hecho.
 *
 * POR QUÉ LO DICTADO NO ENTRA SOLO.
 *
 * El reconocimiento de voz falla exactamente donde este pedido no se puede
 * permitir fallar: los apellidos de la zona, los números de teléfono y las
 * cantidades. "Sánchez" sale "Sánchez" o "Sánchez" según el ruido del
 * mostrador, y un 16 se oye como 60. Si lo entendido entrara directo al
 * pedido, el error se descubriría en la entrega, con la prenda ya bordada.
 *
 * POR QUÉ SE PINTA DONDE VA A QUEDAR GUARDADO.
 *
 * Un cuadro de "¿dijiste esto?" aparte del documento obliga a leer dos veces y
 * a imaginar dónde caerá el dato. Aquí la propuesta usa la misma rejilla del
 * renglón —misma columna, misma línea base— y se marca como propuesta: se lee
 * como el pedido ya escrito, con un subrayado punteado que dice que todavía no
 * lo está. Confirmar es un toque; corregir, otro.
 */

export type CampoPropuesto = {
  id: string;
  titulo: string;
  valor: string;
};

export function Propuesta({
  campos,
  onConfirmar,
  onCorregir,
}: {
  campos: readonly CampoPropuesto[];
  onConfirmar: () => void;
  onCorregir: () => void;
}) {
  return (
    <div>
      <ul className="space-y-1.5">
        {campos.map((c) => (
          <li key={c.id} className={REJILLA_RENGLON}>
            <MarcaDeEstado estado="propuesto" />
            <span className="text-[13px] leading-6 text-muted-foreground">{c.titulo}</span>
            <span className="block min-w-0 text-[15px] leading-6 font-semibold tabular-nums text-foreground">
              <span className="border-b-2 border-dotted border-azure pb-px">{c.valor}</span>
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-2.5 max-w-[48ch] text-[13px] leading-snug text-muted-foreground">
        Así lo entendí. Léelo con el cliente antes de guardarlo: los apellidos y los números se oyen
        mal.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {/* Confirmar va primero y va lleno: es la respuesta de casi siempre. */}
        <button
          type="button"
          onClick={onConfirmar}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 text-base font-bold text-primary-foreground"
        >
          <Check className="size-5" strokeWidth={3} />
          Así está bien
        </button>
        <button
          type="button"
          onClick={onCorregir}
          className="touch press inline-flex items-center justify-center gap-2 rounded-xl border-2 border-input bg-card px-4 text-sm font-bold text-foreground"
        >
          <Pencil className="size-4" />
          Corregir
        </button>
      </div>
    </div>
  );
}
