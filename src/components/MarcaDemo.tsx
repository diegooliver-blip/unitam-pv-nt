import { FlaskConical } from "lucide-react";

/* La marca de dato DEMO.
 *
 * Un dato inventado que llega al cliente sin decirlo es la única falla que este
 * proyecto no se puede permitir: el cliente firma sobre lo que ve. Esta marca
 * es discreta —no interrumpe el mostrador— pero inequívoca, y se imprime: en el
 * papel que el cliente se lleva tiene que seguir ahí.
 *
 * Se define UNA vez y se reutiliza. Si aparece un segundo estilo de marca en el
 * repo, este patrón se rompió.
 */
export function MarcaDemo({ que }: { que: string }) {
  return (
    <span
      title={`${que}: dato de demostración, sin fuente documentada de UNITAM. Ver datos-reales/REGISTRO-DE-DATOS.md`}
      className="ml-1.5 inline-flex items-center gap-1 rounded border border-destructive/40 bg-destructive/10 px-1 py-px align-middle text-[9px] font-bold tracking-wide text-destructive uppercase"
    >
      <FlaskConical className="size-2.5" strokeWidth={2.5} />
      demo
    </span>
  );
}
