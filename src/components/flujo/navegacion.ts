import { createContext, useContext, useEffect } from "react";
import { useNivelAtras } from "@/lib/atras";

/* NAVEGACIÓN EXACTA DEL FLUJO (orden de Diego, 2026-10-15, docs/FLUJO-2026-10-15.md).
 *
 * «Si le doy para atrás, me va a regresar exactamente a lo que acabo de hacer.»
 * La flecha del encabezado, el «Atrás» de cada pantalla y el atrás del navegador
 * son el MISMO atrás. La flecha y el navegador ya iban juntos (`src/lib/atras.tsx`);
 * los botones de las pantallas, no: cada uno llamaba a su propio «volver al
 * momento» y saltaba los sub-pasos registrados (los del estudio, los del cierre,
 * la hoja de la prenda, la página del catálogo). */

const CENTINELA = "__unitamAtras";

/** El «Atrás» de una pantalla hace lo mismo que el atrás del navegador: saca la
 *  centinela del historial y `useAtrasDelNavegador` pide el `volver()` de la
 *  flecha, que recorre los niveles del más profundo al más superficial. Sin
 *  centinela (fuera del flujo de "/") no se toca el historial: se usa el
 *  respaldo, para no salir nunca de la app. */
export function volverComoElNavegador(respaldo: () => void): void {
  if (typeof window === "undefined") return respaldo();
  const estado = (window.history.state ?? {}) as Record<string, unknown>;
  if (estado[CENTINELA]) window.history.back();
  else respaldo();
}

/** La hoja del carrito vive en el encabezado; abierta, es el nivel más adentro:
 *  atrás la cierra y deja la pantalla de abajo donde estaba. Se lee del DOM
 *  porque su estado es de la ruta, no de los momentos. */
export function useNivelDelCarrito(): void {
  useNivelAtras({
    profundidad: 90,
    puede: () =>
      typeof document !== "undefined" &&
      document.querySelector('[role="dialog"][aria-label="Carrito del pedido"]') !== null,
    volver: () =>
      document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar el carrito"]')?.click(),
  });
}

/* EL PASO VISIBLE (1–5; 4.1–4.4 dentro del bordado). Cada pantalla marca el
 * suyo mientras está montada; quien pinte el encabezado lee la marca con
 * `ProveedorPaso`. Con `Escena`, la pantalla que sale y la que entra conviven un
 * instante: la limpieza solo borra la marca si sigue siendo la suya. */
export const PASOS_DEL_FLUJO: Record<string, string> = {
  "1": "Cliente",
  "2": "Datos del cliente",
  "3": "Prendas",
  "4": "Personalizar bordado",
  "4.1": "Logotipo",
  "4.2": "Dónde va",
  "4.3": "Tamaño",
  "4.4": "Revisar y confirmar",
  "5": "Así va tu pedido",
  "5.1": "Pedido",
  "5.2": "Firma",
  "5.3": "Cobro y levantar",
};

export type MarcaPaso = { id: number; paso: string } | null;
type FijarMarca = (m: (prev: MarcaPaso) => MarcaPaso) => void;
const PasoCtx = createContext<FijarMarca | null>(null);
/** Lo monta la ruta con el `setState` de un `MarcaPaso`. */
export const ProveedorPaso = PasoCtx.Provider;

let siguienteMarca = 0;
export function useMarcarPaso(paso: string | null): void {
  const fijar = useContext(PasoCtx);
  useEffect(() => {
    if (!paso) return;
    /* Para la prueba y para quien depure: el paso vivo queda en el <html>. */
    document.documentElement.dataset["pasoDelFlujo"] = paso;
    if (!fijar) return;
    const id = ++siguienteMarca;
    fijar(() => ({ id, paso }));
    return () => fijar((prev) => (prev?.id === id ? null : prev));
  }, [fijar, paso]);
}
