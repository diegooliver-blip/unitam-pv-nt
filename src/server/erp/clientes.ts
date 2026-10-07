import { createServerFn } from "@tanstack/react-start";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

import { DATOS_PENDIENTES, EntradaBusqueda, EntradaClave, EntradaPrecios } from "./entradas";

/* CLIENTES, LISTAS Y PRECIOS DEL ERP · API v1 por el túnel.
 *
 * Una función por recurso de `docs/erp/api-v1-contrato.md`. Todas pasan por
 * `contextoDePlataforma` (sesión según AUTH_MODO + límite de frecuencia) y
 * cargan el cliente con `import()` dentro del handler: `cliente-api.server.ts`
 * y la key nunca llegan al paquete del navegador. Ninguna devuelve la key ni la
 * URL del túnel; los errores salen ya traducidos (`cliente-api.server.ts`).
 * Los clientes nunca salen de snapshot: eso lo garantiza el bridge. */

const api = () => import("./cliente-api.server");

/** `GET /clientes?q=` — ≥3 letras, máx 20, `mas` si hay más. */
export const buscarClientes = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaBusqueda))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/clientes", {
      query: { q: data.q },
      esquema: sobre(DATOS_PENDIENTES),
      timeoutMs: TIMEOUTS_MS.busqueda,
    });
  });

/** `GET /clientes/:clave` — ficha con RFC enmascarado; `null` si no existe. */
export const clienteDetalle = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaClave))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/clientes/${seg(data.clave)}`, {
      esquema: sobre(DATOS_PENDIENTES),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /clientes/:clave/listas` — `{habilitadas, preferida, motivos}`. */
export const listasDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaClave))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/clientes/${seg(data.clave)}/listas`, {
      esquema: sobre(DATOS_PENDIENTES),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /listas` — IV40800 en el orden de `pvOrdenLista`. */
export const listas = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/listas", {
      esquema: sobre(DATOS_PENDIENTES),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /precios?modelo=&lista=` — por talla y color, MXP. */
export const precios = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPrecios))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/precios", {
      query: { modelo: data.modelo, lista: data.lista },
      esquema: sobre(DATOS_PENDIENTES),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
  });
