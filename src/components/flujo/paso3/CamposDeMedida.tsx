import { useState } from "react";
import { Lock, LockOpen } from "lucide-react";
import { redondearMedida } from "@/lib/medida-del-logotipo-cm";
import { cmEscrito } from "@/lib/tu-logo";

/* ANCHO × LARGO CON SU CANDADO (comentario 22, P22-R5; sale del arreglo del
 * 21). Un solo par de campos para el arreglo del logotipo y para «Tu logo»:
 * C45 siempre Ancho × Largo (rótulo «Largo»; al ERP viaja en `alto`), y con el
 * candado cerrado escribir uno recalcula el otro con la proporción del arte (un
 * logo no se estira). C46: lo escrito no se reemplaza; el candado sólo toca el
 * campo que NO se está escribiendo. Los `data-testid` llevan el prefijo de
 * quien lo usa («arreglo-ancho», «tu-logo-ancho»…). */
export function CamposDeMedida({
  ancho,
  largo,
  proporcion,
  onCambiar,
  onFoco,
  prefijo,
}: {
  ancho: string;
  largo: string;
  /** Largo ÷ ancho del arte; `null` si no se conoce (el candado no aparece). */
  proporcion: number | null;
  onCambiar: (ancho: string, largo: string) => void;
  /** Avisa si algún campo tiene el foco (para no resincronizar encima). */
  onFoco?: (conFoco: boolean) => void;
  prefijo: string;
}) {
  const [candado, setCandado] = useState(true);
  const conProporcion = candado && !!proporcion;
  const cambiarAncho = (s: string) => {
    const n = cmEscrito(s);
    onCambiar(s, n != null && conProporcion ? String(redondearMedida(n * proporcion!)) : largo);
  };
  const cambiarLargo = (s: string) => {
    const n = cmEscrito(s);
    onCambiar(n != null && conProporcion ? String(redondearMedida(n / proporcion!)) : ancho, s);
  };
  return (
    <div className="arreglo__medida" data-testid={`${prefijo}-medida`}>
      <label className="sr-only" htmlFor={`${prefijo}-ancho`}>
        Ancho
      </label>
      <input
        id={`${prefijo}-ancho`}
        inputMode="decimal"
        value={ancho}
        onChange={(e) => cambiarAncho(e.target.value)}
        onFocus={() => onFoco?.(true)}
        onBlur={() => onFoco?.(false)}
        aria-label="Ancho en centímetros"
        placeholder="Ancho"
        data-testid={`${prefijo}-ancho`}
      />
      <span aria-hidden>×</span>
      <input
        inputMode="decimal"
        value={largo}
        onChange={(e) => cambiarLargo(e.target.value)}
        onFocus={() => onFoco?.(true)}
        onBlur={() => onFoco?.(false)}
        aria-label="Largo en centímetros"
        placeholder="Largo"
        data-testid={`${prefijo}-alto`}
      />
      <span className="arreglo__unidad">cm</span>
      {proporcion ? (
        <button
          type="button"
          className="arreglo__candado"
          data-testid={`${prefijo}-candado`}
          data-cerrado={candado ? "si" : "no"}
          aria-pressed={candado}
          aria-label={candado ? "Proporción fija: tocar para soltarla" : "Proporción libre: tocar para fijarla"}
          title={candado ? "Proporción fija" : "Proporción libre"}
          onClick={() => setCandado((c) => !c)}
        >
          {candado ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
        </button>
      ) : null}
    </div>
  );
}
