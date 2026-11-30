import { pedirNavegacion, type PasoNavegable } from "@/lib/atras";

/* LA HERRAMIENTA «navegar» DE RENO USA EL MISMO SERVICIO DE NAVEGACIÓN (v44 ·
 * P4). El cerebro (`cerebro.ts`) traduce `navegar` a una acción verde
 * (`irPrendas`, `irBordado`, `irCerrar`); quien la ejecute en la tablet la pasa
 * por aquí y no mueve la pantalla por su cuenta: la ruta la recibe
 * (`NAVEGAR_A`) y usa los caminos del hilo, así que el nodo nuevo entra a la
 * pila de atrás como cualquier avance y el siguiente «Atrás» regresa al nodo
 * de donde se partió. Devuelve si la acción era de navegación. */
const DESTINO: Record<string, PasoNavegable> = {
  irPrendas: "prendas",
  irBordado: "bordado",
  irCerrar: "cerrar",
};

export function navegarConReno(accion: { tipo: string }): boolean {
  const paso = DESTINO[accion.tipo];
  if (!paso) return false;
  pedirNavegacion(paso);
  return true;
}
