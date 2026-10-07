import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";
import {
  ClaseArticulo,
  DetalleDelModelo,
  ExistenciaEnSucursal,
  Familia,
  Hilo,
  ModeloResumen,
  Sku13,
  Sucursal,
} from "@/lib/erp/api-v1/catalogo";
import { consultaConSucursal } from "@/lib/erp/sucursal-de-consulta";

import { usuarioDelContexto } from "./entradas";

/* Entrada con los MISMOS esquemas que valida el bridge (api-v1/catalogo.ts). */
const EntradaModelos = z.strictObject({ clase: ClaseArticulo.optional() });
const EntradaSku = z.strictObject({ sku13: Sku13 });

/* CATÁLOGO, EXISTENCIAS, SUCURSALES E HILOS DEL ERP · API v1 por el túnel.
 * Mismas garantías que `clientes.ts`: contexto de plataforma, cliente cargado
 * dentro del handler, errores traducidos, nunca la key. */

const api = () => import("./cliente-api.server");

/** `GET /catalogo/familias` */
export const familias = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async ({ context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/catalogo/familias", {
      query: consultaConSucursal(usuarioDelContexto(context), "familias"),
      esquema: sobre(z.array(Familia)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /catalogo/modelos?clase=` */
export const modelos = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaModelos))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/catalogo/modelos", {
      query: { ...consultaConSucursal(usuarioDelContexto(context), "modelos"), clase: data.clase },
      esquema: sobre(z.array(ModeloResumen)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /catalogo/modelos/:sku13` — tallas, precio × lista y existencia de la
 *  sucursal de la key. La consulta más pesada: 45 s. `null` si no existe. */
export const modelo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaSku))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/catalogo/modelos/${seg(data.sku13)}`, {
      query: consultaConSucursal(usuarioDelContexto(context), "modelo"),
      esquema: sobre(DetalleDelModelo),
      timeoutMs: TIMEOUTS_MS.articulo,
      nullSi404: true,
    });
  });

/** `GET /existencias/:sku13` — todas las sucursales. */
export const existencias = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaSku))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/existencias/${seg(data.sku13)}`, {
      query: consultaConSucursal(usuarioDelContexto(context), "existencias"),
      esquema: sobre(z.array(ExistenciaEnSucursal)),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /sucursales` — sin `PassOrig`. */
export const sucursales = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async ({ context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/sucursales", {
      query: consultaConSucursal(usuarioDelContexto(context), "sucursales"),
      esquema: sobre(z.array(Sucursal)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /hilos` — `pvcatcolor` activos. */
export const hilos = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async ({ context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/hilos", {
      query: consultaConSucursal(usuarioDelContexto(context), "hilos"),
      esquema: sobre(z.array(Hilo)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });
