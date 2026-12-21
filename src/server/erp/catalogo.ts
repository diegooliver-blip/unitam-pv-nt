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
import { DigitalizacionesDeSucursal, LogotipoEnSucursal } from "@/lib/erp/logotipos-por-sucursal";

/* Entrada con los MISMOS esquemas que valida el bridge (api-v1/catalogo.ts). */
const EntradaModelos = z.strictObject({ clase: ClaseArticulo.optional() });
const EntradaSku = z.strictObject({ sku13: Sku13 });

/* CATÁLOGO, EXISTENCIAS, SUCURSALES E HILOS DEL ERP · API v1 por el túnel.
 * Mismas garantías que `clientes.ts`: contexto de plataforma, cliente cargado
 * dentro del handler, errores traducidos, nunca la key.
 * HARDCODEADO POR ORDEN DE DIEGO 2026-10-07: sin login; usuario JBARRIOS,
 * sucursal del pedido PRUEBAS (listas y candados) y existencias/artículo de
 * NORTE (`hardcodes.ts`, vía `sucursal-de-consulta.ts`). */

const api = () => import("./cliente-api.server");

/** `GET /catalogo/familias` */
export const familias = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/catalogo/familias", {
      query: consultaConSucursal("familias"),
      esquema: sobre(z.array(Familia)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /catalogo/modelos?clase=` */
export const modelos = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaModelos))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/catalogo/modelos", {
      query: { ...consultaConSucursal("modelos"), clase: data.clase },
      esquema: sobre(z.array(ModeloResumen)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /catalogo/modelos/:sku13` — tallas, precio × lista y existencia de la
 *  sucursal de la key. La consulta más pesada: 45 s. `null` si no existe. */
export const modelo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaSku))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/catalogo/modelos/${seg(data.sku13)}`, {
      query: consultaConSucursal("modelo"),
      esquema: sobre(DetalleDelModelo),
      timeoutMs: TIMEOUTS_MS.articulo,
      nullSi404: true,
    });
  });

/** `GET /existencias/:sku13` — todas las sucursales. */
export const existencias = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaSku))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/existencias/${seg(data.sku13)}`, {
      query: consultaConSucursal("existencias"),
      esquema: sobre(z.array(ExistenciaEnSucursal)),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /logotipos/:clave/recodificacion` — ficha para la recodificación
 *  (`bridge/consultas-logotipos.ts`, sólo SELECT). */
export const fichaRecodificacion = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(
    validarCon(
      z.strictObject({
        clave: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9-]{2,15}$/),
      }),
    ),
  )
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/logotipos/${seg(data.clave)}/recodificacion`, {
      /* La sucursal que pide la pone el servidor: la del pedido (PRUEBAS). */
      query: consultaConSucursal("fichaRecodificacion"),
      esquema: sobre(
        z.object({
          cveLogo: z.string(),
          cveSucursal: z.string(),
          estatus: z.string(),
          tipoLogo: z.string(),
          impreso: z.boolean(),
          tipoAlta: z.string(),
          fechaOriginal: z.string().nullable(),
          logoRecod: z.string().nullable(),
          cobrado: z.string(),
          tieneImagen: z.boolean(),
          enListaNegra: z.boolean(),
          recodificadoAqui: z.string().nullable(),
        }),
      ),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /logotipos/:clave/hilos` — hilos de un logotipo que ya existe
 *  (`pvcatlogohil`; `bridge/consultas-logotipos.ts`, sólo SELECT). 2026-12-21. */
export const hilosDeLogotipo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(
    validarCon(
      z.strictObject({
        clave: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9-]{2,15}$/),
      }),
    ),
  )
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/logotipos/${seg(data.clave)}/hilos`, {
      /* Los hilos no dependen de la sucursal; viaja la fija del servidor como en toda consulta. */
      query: consultaConSucursal("hilosDeLogotipo"),
      esquema: sobre(
        z.array(z.object({ num: z.number(), cveColor: z.string(), cveSucursal: z.string() })),
      ),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /logotipos/buscar?q=&sucursal=&alcance=` — logotipos de todas las
 *  sucursales con su dueña (réplica de `Spu_solLogObtieneLogos` acción 3;
 *  `bridge/consultas-logotipos.ts`, sólo SELECT). */
export const buscarLogotiposEnSucursales = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(
    validarCon(
      z.strictObject({
        q: z
          .string()
          .trim()
          .max(15)
          .regex(/^[^%_[\]]*$/),
        alcance: z.enum(["todas", "sucursal"]),
        /** Con alcance «sucursal»: cuál se está mirando. Es un filtro, no
         *  quién pide; quién pide lo pone el servidor. */
        de: z.string().trim().min(1).max(15).optional(),
      }),
    ),
  )
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/logotipos/buscar", {
      query: {
        ...consultaConSucursal("logotiposEnSucursales"),
        q: data.q,
        alcance: data.alcance,
        de: data.de,
      },
      esquema: sobre(z.array(LogotipoEnSucursal)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /logotipos/por-sucursal` — cuántas digitalizaciones tiene cada sucursal. */
export const digitalizacionesPorSucursal = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/logotipos/por-sucursal", {
      query: consultaConSucursal("digitalizacionesPorSucursal"),
      esquema: sobre(z.array(DigitalizacionesDeSucursal)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /sucursales` — sin `PassOrig`. */
export const sucursales = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/sucursales", {
      query: consultaConSucursal("sucursales"),
      esquema: sobre(z.array(Sucursal)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /hilos` — `pvcatcolor` activos. */
export const hilos = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/hilos", {
      query: consultaConSucursal("hilos"),
      esquema: sobre(z.array(Hilo)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });
