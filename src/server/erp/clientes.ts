import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

import {
  clienteEncontrado,
  detalleDeCliente,
  listaDePrecios,
  listasDelCliente as ListasDelCliente,
  preciosDelModelo,
  TOPE_BUSQUEDA,
} from "@/lib/erp/api-v1/clientes";
import { consultaConSucursal } from "@/lib/erp/sucursal-de-consulta";

import { EntradaBusqueda, EntradaClave, EntradaPrecios } from "./entradas";

/* CLIENTES, LISTAS Y PRECIOS DEL ERP · API v1 por el túnel.
 *
 * Una función por recurso de `docs/erp/api-v1-contrato.md`. Todas pasan por
 * `contextoDePlataforma` (sesión según AUTH_MODO + límite de frecuencia) y
 * cargan el cliente con `import()` dentro del handler: `cliente-api.server.ts`
 * y la key nunca llegan al paquete del navegador. Ninguna devuelve la key ni la
 * URL del túnel; los errores salen ya traducidos (`cliente-api.server.ts`).
 * Los clientes nunca salen de snapshot: eso lo garantiza el bridge.
 * La sucursal nunca sale del navegador.
 * HARDCODEADO POR ORDEN DE DIEGO 2026-10-07: sin login; usuario JBARRIOS,
 * sucursal del pedido PRUEBAS (listas y candados) y existencias/artículo de
 * NORTE (`hardcodes.ts`, vía `sucursal-de-consulta.ts`). */

const api = () => import("./cliente-api.server");

/** `GET /clientes?q=` — ≥3 letras, máx 20, `mas` si hay más. */
export const buscarClientes = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaBusqueda))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/clientes", {
      query: { ...consultaConSucursal("buscarClientes"), q: data.q },
      esquema: sobre(z.array(clienteEncontrado).max(TOPE_BUSQUEDA)),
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
      query: consultaConSucursal("clienteDetalle"),
      esquema: sobre(detalleDeCliente),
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
      query: consultaConSucursal("listasDelCliente"),
      esquema: sobre(ListasDelCliente),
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
      query: consultaConSucursal("listas"),
      esquema: sobre(z.array(listaDePrecios)),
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
      query: {
        ...consultaConSucursal("precios"),
        modelo: data.modelo,
        lista: data.lista,
      },
      esquema: sobre(preciosDelModelo),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
  });
