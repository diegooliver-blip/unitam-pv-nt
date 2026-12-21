/* LA FUENTE DEL ERP EN MODO «servidor» · el adaptador entre el cliente del
 * ERP del navegador (`bridge-cliente.ts`) y las funciones de servidor de
 * `src/server/erp/*.ts` (una por recurso de `docs/erp/api-v1-contrato.md`).
 *
 * Por qué un adaptador y no imports directos: las server fns se escriben en
 * paralelo a este cliente; aquí se cargan con `import.meta.glob` (perezoso,
 * cada módulo en su chunk) y se buscan POR NOMBRE DE EXPORTACIÓN. Si una no
 * existe todavía, la llamada falla con un error claro y el cliente cae a la
 * copia local, igual que si el bridge no contestara. Los `*.server.ts` quedan
 * fuera del glob: el build falla si el navegador los importa.
 *
 * En el navegador, una server fn importada es sólo un stub RPC: la key del
 * ERP (`ERP_API_KEY`) vive en el servidor y nunca llega aquí.
 *
 * DEPURAR: `[erp] <recurso>: server fn «x» no existe` en la consola = falta
 * esa exportación en `src/server/erp/`. Los nombres esperados están en
 * `NOMBRES_DE_SERVER_FN`.
 */

/** Firma de una server fn de TanStack Start vista desde el cliente. */
type ServerFn = (o: { data: unknown; signal?: AbortSignal }) => Promise<unknown>;

/** Cómo el cliente del ERP pide un recurso en modo «servidor». Inyectable en
 *  las pruebas (`OpcionesDelCliente.fuente`). */
export type FuenteDelErp = (
  recurso: RecursoDelErp,
  entrada: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<unknown>;

/** recurso del cliente → nombres de exportación aceptados (el primero que exista). */
export const NOMBRES_DE_SERVER_FN = {
  salud: ["salud"],
  configurado: ["erpConfigurado"],
  clientes: ["buscarClientes"],
  cliente: ["clienteDetalle"],
  listasDelCliente: ["listasDelCliente"],
  listas: ["listas"],
  precios: ["precios"],
  familias: ["familias"],
  modelos: ["modelos"],
  modelo: ["modelo"],
  existencias: ["existencias"],
  sucursales: ["sucursales"],
  hilos: ["hilos"],
  /* Alias de lo que ya existía en el bridge (`/erp/*`). */
  articulo: ["articulo"],
  productos: ["productos"],
  tiposPrenda: ["tiposPrenda"],
  tipoPrenda: ["tipoPrenda"],
  vistas: ["vistas"],
  posiciones: ["posiciones"],
  posicionesAgregadas: ["posicionesAgregadas"],
  logotiposDelCliente: ["logotiposDelCliente"],
  usoDeLogotiposDelCliente: ["usoDeLogotiposDelCliente"],
  pedidosDelCliente: ["pedidosDelCliente"],
  historialDelCliente: ["historialDelCliente"],
  prendasDelCliente: ["prendasDelCliente"],
  hilosDeTextoDelCliente: ["hilosDeTextoDelCliente"],
  ventasAcumuladasDelCliente: ["ventasAcumuladasDelCliente"],
  pedido: ["pedido"],
  hojaDelPedido: ["hojaDelPedido"],
  tamanoLogo: ["tamanoLogo"],
  fichaRecodificacion: ["fichaRecodificacion"],
  /* 2026-12-21 · sólo en modo directo: por el servidor no hay ruta y no se enseñan hilos. */
  hilosDeLogotipo: [],
  logotiposEnSucursales: ["buscarLogotiposEnSucursales"],
  digitalizacionesPorSucursal: ["digitalizacionesPorSucursal"],
} as const satisfies Record<string, readonly string[]>;

export type RecursoDelErp = keyof typeof NOMBRES_DE_SERVER_FN;

type Cargador = () => Promise<unknown>;

function cargadores(): Record<string, Cargador> {
  try {
    return import.meta.glob(["/src/server/erp/*.ts", "!/src/server/erp/*.server.ts"]);
  } catch {
    /* Fuera de Vite (tsx en las evals) no hay glob: sin server fns. */
    return {};
  }
}

let exportaciones: Promise<Map<string, ServerFn>> | null = null;

function cargarExportaciones(): Promise<Map<string, ServerFn>> {
  exportaciones ??= Promise.all(
    Object.values(cargadores()).map((c) => c().catch(() => ({}) as unknown)),
  ).then((mods) => {
    const m = new Map<string, ServerFn>();
    for (const mod of mods) {
      if (!mod || typeof mod !== "object") continue;
      for (const [nombre, valor] of Object.entries(mod as Record<string, unknown>)) {
        if (typeof valor === "function" && !m.has(nombre)) m.set(nombre, valor as ServerFn);
      }
    }
    return m;
  });
  return exportaciones;
}

/** La fuente por omisión: busca la server fn del recurso y la llama. */
export const fuenteDeServerFns: FuenteDelErp = async (recurso, entrada, signal) => {
  const fns = await cargarExportaciones();
  const nombres: readonly string[] = NOMBRES_DE_SERVER_FN[recurso];
  const fn = nombres.map((n) => fns.get(n)).find((f) => f !== undefined);
  if (!fn) throw new Error(`server fn «${nombres.join("» / «")}» no existe en src/server/erp`);
  return fn(signal ? { data: entrada, signal } : { data: entrada });
};
