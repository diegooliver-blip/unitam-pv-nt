import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  ArticuloDelErp,
  CompraAnterior,
  PedidoEnLista,
  LogotipoDelCliente,
  PedidoDelErp,
  PosicionAgregadaDelErp,
  PosicionesDelErp,
  PrendaCompradaDelErp,
  HiloDeTextoDelCliente,
  VentasAcumuladasDelCliente,
  ProductoDelErp,
  TamanoLogoDelErp,
  TipoPrendaDeSku,
  TipoPrendaDelErp,
  UsoDeLogotipo,
  VistaDelErp,
} from "@/lib/erp/contrato-bridge";
import { HojaDelPedidoRpt } from "@/lib/erp/hoja-rpt";
import { consultaConSucursal } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

import {
  EntradaArticulo,
  EntradaClase,
  EntradaLogotipos,
  EntradaUsoDeLogotipos,
  EntradaPedido,
  EntradaHistorialDelCliente,
  EntradaPedidosDelCliente,
  EntradaPrendasDelCliente,
  EntradaPosiciones,
  EntradaSkuCorto,
  EntradaTamanoLogo,
  EntradaVistas,
} from "./entradas";

/* ALIAS DE `/erp/*` COMO SERVER FNS · lo que el bridge ya servía (artículo,
 * productos, tipos de prenda, vistas, posiciones, logotipos, historial,
 * tamaño de logo), ahora por la API v1 con llave
 * (`bridge/api-v1.ts`, `alias`). Con esto, en modo «servidor» ningún hook del
 * navegador cae a la copia por falta de función: el adaptador
 * (`src/lib/erp/fuente-del-erp.ts`) las busca POR NOMBRE de exportación, así
 * que el nombre de cada `export const` es contrato.
 *
 * Mismas garantías que `clientes.ts`: contexto de plataforma, cliente cargado
 * dentro del handler, errores traducidos, nunca la key, y la sucursal de la
 * sucursal fija del servidor. Las formas son las de `/erp/*`
 * (`contrato-bridge.ts`): el navegador las vuelve a validar con lo mismo.
 * La autorización del flete NO está aquí: quedó fuera del modo servidor.
 * HARDCODEADO POR ORDEN DE DIEGO 2026-10-07: sin login; usuario JBARRIOS,
 * sucursal del pedido PRUEBAS (listas y candados) y existencias/artículo de
 * NORTE (`hardcodes.ts`, vía `sucursal-de-consulta.ts`). */

const api = () => import("./cliente-api.server");

/** `GET /articulo/:sku` — tallas, precio × lista y existencias (IV00108). */
export const articulo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaArticulo))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/articulo/${seg(data.sku.toUpperCase())}`, {
      query: { ...consultaConSucursal("articulo"), fresco: data.fresco ? 1 : undefined },
      esquema: sobre(ArticuloDelErp),
      timeoutMs: TIMEOUTS_MS.articulo,
      nullSi404: true,
    });
  });

/** `GET /productos` — el catálogo de productos del ERP. */
export const productos = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/productos", {
      query: consultaConSucursal("productos"),
      esquema: sobre(z.array(ProductoDelErp)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /tipos-prenda` */
export const tiposPrenda = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async () => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/tipos-prenda", {
      query: consultaConSucursal("tiposPrenda"),
      esquema: sobre(z.array(TipoPrendaDelErp)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /tipos-prenda/:sku` — `null` si no existe. */
export const tipoPrenda = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaSkuCorto))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/tipos-prenda/${seg(data.sku.toUpperCase())}`, {
      query: consultaConSucursal("tipoPrenda"),
      esquema: sobre(TipoPrendaDeSku),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /vistas?clase=&idTipoPrenda=…` */
export const vistas = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaVistas))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/vistas", {
      query: { ...data, ...consultaConSucursal("vistas") },
      esquema: sobre(z.array(VistaDelErp)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /posiciones?vista=&clase=…` — ~13 600 medidas en la camisa: 45 s. */
export const posiciones = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPosiciones))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/posiciones", {
      query: { ...data, ...consultaConSucursal("posiciones") },
      esquema: sobre(PosicionesDelErp),
      timeoutMs: TIMEOUTS_MS.articulo,
    });
  });

/** `GET /posiciones/agregadas?clase=` (spu_Posiciones_Grd). */
export const posicionesAgregadas = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaClase))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/posiciones/agregadas", {
      query: { ...data, ...consultaConSucursal("posicionesAgregadas") },
      esquema: sobre(z.array(PosicionAgregadaDelErp)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /posiciones/tamano-logo?tamano=&bordado=` */
export const tamanoLogo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaTamanoLogo))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/posiciones/tamano-logo", {
      query: { ...data, ...consultaConSucursal("tamanoLogo") },
      esquema: sobre(z.array(TamanoLogoDelErp)),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
  });

/** `GET /logotipos?cliente=&q=` (spu_pvCatLogotipos_Grd). Datos de cliente. */
export const logotiposDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaLogotipos))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/logotipos", {
      query: { ...data, ...consultaConSucursal("logotiposDelCliente") },
      esquema: sobre(z.array(LogotipoDelCliente)),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
  });

/** `GET /logotipos/uso?cliente=` — último uso y pedidos por logotipo (2026-10-15). */
export const usoDeLogotiposDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaUsoDeLogotipos))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/logotipos/uso", {
      query: { ...data, ...consultaConSucursal("usoDeLogotiposDelCliente") },
      esquema: sobre(z.array(UsoDeLogotipo)),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
  });

/** `GET /clientes/:clave/pedidos?n=` — las últimas compras. */
export const pedidosDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPedidosDelCliente))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/clientes/${seg(data.clave)}/pedidos`, {
      query: { n: data.n, ...consultaConSucursal("pedidosDelCliente") },
      esquema: sobre(z.array(CompraAnterior)),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /clientes/:clave/pedidos?todos=1` — la lista TOTAL del historial. */
export const historialDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaHistorialDelCliente))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/clientes/${seg(data.clave)}/pedidos`, {
      query: { todos: "1", ...consultaConSucursal("pedidosDelCliente") },
      esquema: sobre(z.array(PedidoEnLista)),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** v44 · `GET /clientes/:clave/prendas?meses=` — lo que el cliente suele comprar. */
export const prendasDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPrendasDelCliente))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/clientes/${seg(data.clave)}/prendas`, {
      query: { meses: data.meses ?? 24, ...consultaConSucursal("pedidosDelCliente") },
      esquema: sobre(z.array(PrendaCompradaDelErp)),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** 2026-12-09 · `GET /clientes/:clave/hilos-de-texto?meses=` — los colores de
 *  hilo de texto que más usa el cliente. Misma entrada que las prendas. */
export const hilosDeTextoDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPrendasDelCliente))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/clientes/${seg(data.clave)}/hilos-de-texto`, {
      query: { meses: data.meses ?? 24, ...consultaConSucursal("pedidosDelCliente") },
      esquema: sobre(z.array(HiloDeTextoDelCliente)),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** 2026-12-09 · `GET /clientes/:clave/ventas-acumuladas` — las ventas del
 *  cliente por mes en los últimos 6 meses (`spu_VentasRFC`). */
export const ventasAcumuladasDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaHistorialDelCliente))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/clientes/${seg(data.clave)}/ventas-acumuladas`, {
      query: consultaConSucursal("pedidosDelCliente"),
      esquema: sobre(VentasAcumuladasDelCliente),
      timeoutMs: TIMEOUTS_MS.catalogo,
      nullSi404: true,
    });
  });

/** `GET /pedidos/:serie/:folio` — detalle para «Comprar otra vez». */
export const pedido = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPedido))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/pedidos/${seg(data.serie)}/${seg(data.folio)}`, {
      query: consultaConSucursal("pedido"),
      esquema: sobre(PedidoDelErp),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /pedidos/:serie/:folio/hoja` — la hoja del pedido como «Vista previa»
 *  del NT (lecturas de spu_Pedidos_Rpt). Un bridge que aún no tiene la ruta
 *  contesta 404: `null`, y la hoja se arma con el detalle, como antes. */
export const hojaDelPedido = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPedido))
  .handler(async ({ data }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/pedidos/${seg(data.serie)}/${seg(data.folio)}/hoja`, {
      query: consultaConSucursal("pedido"),
      esquema: sobre(HojaDelPedidoRpt),
      timeoutMs: TIMEOUTS_MS.catalogo,
      nullSi404: true,
    });
  });
