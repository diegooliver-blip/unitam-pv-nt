import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { CargandoEnLinea } from "./components/estados/Cargando";

/* Mientras una pantalla tarda en abrir (código partido o loader): un aviso
 * centrado en vez de la pantalla anterior congelada. Aparece hasta los 400 ms
 * para no parpadear en cambios rápidos. */
function PantallaCargando() {
  return (
    <div className="grid min-h-[50vh] place-items-center px-4">
      <CargandoEnLinea texto="Abriendo la pantalla…" />
    </div>
  );
}

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: PantallaCargando,
    defaultPendingMs: 400,
  });

  return router;
};
