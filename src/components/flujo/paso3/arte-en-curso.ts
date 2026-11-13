import { createContext, useCallback, useContext, useEffect, useId, useState } from "react";

/* EL ARTE EN CURSO, DICHO POR QUIEN LO TIENE (auditoría 2026-11-14).
 * Un logotipo subido que todavía está en «Arreglo del logotipo», «¿Así está
 * bien?» o el estudio de hilos aún no es un bordado del pedido, pero tampoco es
 * «nada elegido». Cada `<Logo>` avisa aquí qué tiene entre manos y la barra de
 * acciones del paso decide con ese dato (no con selectores CSS sobre la página):
 *  · `arte`: hay un arte en curso → no se pide «Elige al menos un logotipo…».
 *  · `hilos`: está abierto el estudio de hilos → su «Volver» es el único regreso. */
export type ArteEnCurso = { arte: boolean; hilos: boolean };
type Reportar = (id: string, estado: ArteEnCurso | null) => void;

const Contexto = createContext<Reportar>(() => {});
export const ProveedorArteEnCurso = Contexto.Provider;

/** Lo usa el paso: junta lo que reporta cada `<Logo>` montado. */
export function useArteEnCursoDelPaso() {
  const [porLogo, setPorLogo] = useState<Record<string, ArteEnCurso>>({});
  const reportar = useCallback<Reportar>((id, estado) => {
    setPorLogo((prev) => {
      const actual = prev[id];
      if (!estado) {
        if (!actual) return prev;
        const { [id]: _fuera, ...resto } = prev;
        return resto;
      }
      if (actual && actual.arte === estado.arte && actual.hilos === estado.hilos) return prev;
      return { ...prev, [id]: estado };
    });
  }, []);
  const valores = Object.values(porLogo);
  return {
    reportar,
    arteEnCurso: valores.some((v) => v.arte),
    enHilos: valores.some((v) => v.hilos),
  };
}

/** Lo usa cada `<Logo>`: reporta mientras está montado y se borra al irse. */
export function useReportarArteEnCurso(arte: boolean, hilos: boolean) {
  const reportar = useContext(Contexto);
  const id = useId();
  useEffect(() => {
    reportar(id, { arte, hilos });
  }, [reportar, id, arte, hilos]);
  useEffect(() => () => reportar(id, null), [reportar, id]);
}
