/* CARGAR EN REPOSO. La portada (buscar al cliente) no debe esperar al estudio de
 * bordado ni al cierre: esos pedazos se bajan aparte con `import()`. Para que
 * al llegar a ellos ya estén listos, se piden en cuanto la tablet queda
 * ociosa, sin competir con los toques de la colaboradora.
 *
 * `cargar` es el mismo `() => import(...)` que usa `React.lazy`; el navegador
 * guarda el módulo, así que pedirlo dos veces no lo baja dos veces. */
export function cargarEnReposo(cargar: () => Promise<unknown>): () => void {
  if (typeof window === "undefined") return () => {};
  const correr = () => {
    cargar().catch(() => {
      /* Si falla aquí (red caída), `React.lazy` lo vuelve a pedir al montarse. */
    });
  };
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(correr, { timeout: 3000 });
    return () => window.cancelIdleCallback(id);
  }
  const t = window.setTimeout(correr, 1500);
  return () => window.clearTimeout(t);
}
