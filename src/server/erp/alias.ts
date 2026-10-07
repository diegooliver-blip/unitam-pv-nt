import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  ArticuloDelErp,
  CompraAnterior,
  LogotipoDelCliente,
  PedidoDelErp,
  PosicionAgregadaDelErp,
  PosicionesDelErp,
  ProductoDelErp,
  TamanoLogoDelErp,
  TipoPrendaDeSku,
  TipoPrendaDelErp,
  VistaDelErp,
} from "@/lib/erp/contrato-bridge";
import { consultaConSucursal, sucursalDeConsulta } from "@/lib/erp/sucursal-de-consulta";
import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { validarCon } from "@/server/plataforma/errores";

import {
  EntradaArticulo,
  EntradaClase,
  EntradaFlete,
  EntradaLogotipos,
  EntradaPedido,
  EntradaPedidosDelCliente,
  EntradaPosiciones,
  EntradaSkuCorto,
  EntradaTamanoLogo,
  EntradaVistas,
  usuarioDelContexto,
} from "./entradas";

/* ALIAS DE `/erp/*` COMO SERVER FNS · lo que el bridge ya servía (artículo,
 * productos, tipos de prenda, vistas, posiciones, logotipos, historial,
 * tamaño de logo y la autorización del flete), ahora por la API v1 con llave
 * (`bridge/api-v1.ts`, `alias`). Con esto, en modo «servidor» ningún hook del
 * navegador cae a la copia por falta de función: el adaptador
 * (`src/lib/erp/fuente-del-erp.ts`) las busca POR NOMBRE de exportación, así
 * que el nombre de cada `export const` es contrato.
 *
 * Mismas garantías que `clientes.ts`: contexto de plataforma, cliente cargado
 * dentro del handler, errores traducidos, nunca la key, y la sucursal de la
 * SESIÓN (`sucursal-de-consulta.ts`). Las formas son las de `/erp/*`
 * (`contrato-bridge.ts`): el navegador las vuelve a validar con lo mismo. */

const api = () => import("./cliente-api.server");
const suc = (context: unknown, fn: string) => consultaConSucursal(usuarioDelContexto(context), fn);

/** `GET /articulo/:sku` — tallas, precio × lista y existencias (IV00108). */
export const articulo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaArticulo))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/articulo/${seg(data.sku.toUpperCase())}`, {
      query: { ...suc(context, "articulo"), fresco: data.fresco ? 1 : undefined },
      esquema: sobre(ArticuloDelErp),
      timeoutMs: TIMEOUTS_MS.articulo,
      nullSi404: true,
    });
  });

/** `GET /productos` — el catálogo de productos del ERP. */
export const productos = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async ({ context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/productos", {
      query: suc(context, "productos"),
      esquema: sobre(z.array(ProductoDelErp)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /tipos-prenda` */
export const tiposPrenda = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async ({ context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/tipos-prenda", {
      query: suc(context, "tiposPrenda"),
      esquema: sobre(z.array(TipoPrendaDelErp)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /tipos-prenda/:sku` — `null` si no existe. */
export const tipoPrenda = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaSkuCorto))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/tipos-prenda/${seg(data.sku.toUpperCase())}`, {
      query: suc(context, "tipoPrenda"),
      esquema: sobre(TipoPrendaDeSku),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /vistas?clase=&idTipoPrenda=…` */
export const vistas = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaVistas))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/vistas", {
      query: { ...data, ...suc(context, "vistas") },
      esquema: sobre(z.array(VistaDelErp)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /posiciones?vista=&clase=…` — ~13 600 medidas en la camisa: 45 s. */
export const posiciones = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPosiciones))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/posiciones", {
      query: { ...data, ...suc(context, "posiciones") },
      esquema: sobre(PosicionesDelErp),
      timeoutMs: TIMEOUTS_MS.articulo,
    });
  });

/** `GET /posiciones/agregadas?clase=` (spu_Posiciones_Grd). */
export const posicionesAgregadas = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaClase))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/posiciones/agregadas", {
      query: { ...data, ...suc(context, "posicionesAgregadas") },
      esquema: sobre(z.array(PosicionAgregadaDelErp)),
      timeoutMs: TIMEOUTS_MS.catalogo,
    });
  });

/** `GET /posiciones/tamano-logo?tamano=&bordado=` */
export const tamanoLogo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaTamanoLogo))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/posiciones/tamano-logo", {
      query: { ...data, ...suc(context, "tamanoLogo") },
      esquema: sobre(z.array(TamanoLogoDelErp)),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
  });

/** `GET /logotipos?cliente=&q=` (spu_pvCatLogotipos_Grd). Datos de cliente. */
export const logotiposDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaLogotipos))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    return llamarApi("/logotipos", {
      query: { ...data, ...suc(context, "logotiposDelCliente") },
      esquema: sobre(z.array(LogotipoDelCliente)),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
  });

/** `GET /clientes/:clave/pedidos?n=` — las últimas compras. */
export const pedidosDelCliente = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPedidosDelCliente))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/clientes/${seg(data.clave)}/pedidos`, {
      query: { n: data.n, ...suc(context, "pedidosDelCliente") },
      esquema: sobre(z.array(CompraAnterior)),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `GET /pedidos/:serie/:folio` — detalle para «Comprar otra vez». */
export const pedido = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaPedido))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
    return llamarApi(`/pedidos/${seg(data.serie)}/${seg(data.folio)}`, {
      query: suc(context, "pedido"),
      esquema: sobre(PedidoDelErp),
      timeoutMs: TIMEOUTS_MS.detalle,
      nullSi404: true,
    });
  });

/** `POST /flete/autorizar` — sí/no contra `PassOrig`. La sucursal es la de la
 *  SESIÓN; la que manda la pantalla sólo vale sin sesión (modo registrar), y
 *  entonces se declara en el log. La contraseña no se registra ni se reintenta. */
export const autorizarFlete = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaFlete))
  .handler(async ({ data, context }) => {
    const { llamarApi, sobre, TIMEOUTS_MS } = await api();
    const deSesion = sucursalDeConsulta(usuarioDelContexto(context));
    const sucursal = deSesion.deSesion ? deSesion.sucursal : data.sucursal.trim().toUpperCase();
    if (!deSesion.deSesion) {
      console.warn(
        JSON.stringify({
          nivel: "warn",
          evento: "erp-sucursal-de-respaldo",
          fn: "autorizarFlete",
          motivo: "sin sucursal en la sesión: se usa la de la pantalla",
        }),
      );
    }
    return llamarApi("/flete/autorizar", {
      cuerpo: { sucursal, contrasena: data.contrasena },
      esquema: sobre(z.object({ autorizado: z.boolean() })),
      timeoutMs: TIMEOUTS_MS.detalle,
    });
  });
