import { z } from "zod";
import { LISTAS } from "@/lib/precios";

/* EL CONTRATO DEL BRIDGE DEL ERP (v41) · lo que la plataforma recibe.
 *
 * El bridge (carpeta `bridge/`) corre DENTRO de la red de UNITAM o con la VPN
 * activa, llama a los stored procedures del ERP con parámetros tipados y
 * devuelve ESTAS formas, ya traducidas al lenguaje de la plataforma. La UI
 * nunca ve un nombre de columna del ERP: el mapeo columna → campo vive en los
 * adaptadores del bridge (`bridge/adaptadores.ts`), y aquí solo la forma final.
 *
 * Cada forma se valida con Zod en los DOS lados: el bridge no manda nada que no
 * cumpla, y la plataforma rechaza con un error claro lo que llegue torcido.
 *
 * Origen de cada campo: docs/erp/mapa-erp.md (R2-R9). Lo que el ERP no
 * confirma todavía viaja como `null`, nunca rellenado.
 */

const lista = z.enum(LISTAS);

/** GET /erp/health */
export const SaludDelErp = z.object({
  ok: z.boolean(),
  /** ¿Alcanza el SQL Server? (la VPN es la causa más común de `false`). */
  sql: z.boolean(),
  /** `SELECT @@VERSION`, primera línea. */
  version: z.string().nullable(),
  latenciaMs: z.number().nullable(),
  /** Si el bridge está sirviendo el último snapshot en vez de datos vivos. */
  desdeSnapshot: z.boolean(),
  revisado: z.string(),
  aviso: z.string().nullable(),
});
export type SaludDelErp = z.infer<typeof SaludDelErp>;

/** GET /erp/clientes?q=  (spu_pvuClientes_Lkp / Sel) */
export const ClienteDelErp = z.object({
  /** `CUSTNMBR` */
  clave: z.string(),
  nombre: z.string(),
  rfc: z.string().nullable(),
  /** `RM00101.CUSTPRIORITY` (19 mayoreo, 20 distribuidor). `null` = no vino. */
  prioridad: z.number().nullable(),
  /** `pvcatclientes.ListaPrecio`: la preferida, ya traducida a la plataforma. */
  listaPreferida: lista.nullable(),
  /** Etiqueta corta para mostrar: «Distribuidor», «Mayoreo», «Menudeo». */
  tipo: z.string(),
});
export type ClienteDelErp = z.infer<typeof ClienteDelErp>;

/** GET /erp/sucursales  (spu_pvCatSucursal_Lkp, filtrado a NORTE y PRUEBAS).
 *  La columna `PassOrig` del SP (una contraseña en claro) NUNCA sale del bridge. */
export const SucursalDelErp = z.object({
  clave: z.string(),
  nombre: z.string(),
});
export type SucursalDelErp = z.infer<typeof SucursalDelErp>;

/** GET /erp/productos  (spu_Productos_Pedidos_Grd @Modulo=0) — un modelo de 13. */
export const ProductoDelErp = z.object({
  /** SKU de 13: modelo + color. */
  sku: z.string(),
  descripcion: z.string(),
  /** `ITMCLSCD` (PT_PLAYERA, PT_OVEROL…). */
  clase: z.string(),
  genero: z.string().nullable(),
  color: z.string().nullable(),
  /** Todas sus tallas con `ITEMTYPE = 2`. El bridge los MANDA marcados; la
   *  plataforma los saca del catálogo pero no de la base de RENO. */
  descontinuado: z.boolean(),
  /** `PermiteMC` del `CASE`: 0 no, 1 sí, 2 línea de oro. `null` = sin regla. */
  permiteMC: z.union([z.literal(0), z.literal(1), z.literal(2)]).nullable(),
  precioMaximo: z.number().nullable(),
});
export type ProductoDelErp = z.infer<typeof ProductoDelErp>;

/** Una talla de un artículo (SKU de 15) con existencias y precio por lista. */
export const TallaDelErp = z.object({
  /** SKU de 15. */
  sku: z.string(),
  talla: z.string(),
  /** Existencia en la tienda (0 si la sucursal está en conteo físico). */
  tienda: z.number(),
  /** Existencia en `ALM PT`. */
  almacen: z.number(),
  /** Precio SIN IVA por lista (`IV00108`); solo las listas con precio > 0.
   *  `partialRecord`: en Zod 4, `z.record` con llaves de enum exige TODAS las
   *  listas, y una talla casi nunca tiene precio en las 7 (lo detectó el bridge). */
  precios: z.partialRecord(lista, z.number()),
  /** `ITEMTYPE = 2`. */
  descontinuada: z.boolean(),
});
export type TallaDelErp = z.infer<typeof TallaDelErp>;

/** GET /erp/articulo/:sku  (spu_ConsultaArticulo @Articulo, @Sucursal='NORTE') */
export const ArticuloDelErp = z.object({
  sku: z.string(),
  sucursal: z.string(),
  tallas: z.array(TallaDelErp),
  consultado: z.string(),
});
export type ArticuloDelErp = z.infer<typeof ArticuloDelErp>;

/** GET /erp/reglas/mangas — `PermiteMC` por modelo (y la tabla 0/1 si aparece). */
export const ReglaDeMangas = z.object({
  sku: z.string(),
  /** `null` = el ERP no tiene regla: la plataforma NO ofrece el corte. */
  permiteMC: z.union([z.literal(0), z.literal(1), z.literal(2)]).nullable(),
  fuente: z.string(),
});
export type ReglaDeMangas = z.infer<typeof ReglaDeMangas>;

/** La envoltura de toda respuesta: los datos y de dónde salieron. */
export function respuesta<T extends z.ZodTypeAny>(datos: T) {
  return z.object({
    datos,
    /** `vivo` = del SQL ahora; `snapshot` = la última copia buena (el ERP no
     *  respondió); `simulado` = fixtures del modo de prueba, nunca en producción. */
    origen: z.enum(["vivo", "snapshot", "simulado"]),
    /** Cuándo se obtuvieron (ISO). */
    al: z.string(),
  });
}

/** Estado de existencia de una talla, como lo enseña la UI (7-D). */
export type EstadoDeTalla = "disponible" | "solo-almacen" | "agotada" | "sin-verificar";

export function estadoDeTalla(t: Pick<TallaDelErp, "tienda" | "almacen"> | null): EstadoDeTalla {
  if (!t) return "sin-verificar";
  if (t.tienda > 0) return "disponible";
  if (t.almacen > 0) return "solo-almacen";
  return "agotada";
}
