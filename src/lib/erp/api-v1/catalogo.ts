import { z } from "zod";

/* API v1 · CATÁLOGO, EXISTENCIAS, SUCURSALES E HILOS (esquemas de entrada y salida).
 * Contrato: docs/erp/api-v1-contrato.md. El bridge valida con estos esquemas
 * a la entrada (parámetros) y a la salida (antes de contestar).
 *
 * SKU de 15 = modelo padre 10 (tela en 8–10) + color 2 + género 1 + talla 2.
 * El «modelo» del NT es el SKU de 13 (sin talla).
 */

// ── Entrada ──────────────────────────────────────────────────────────────
export const Sku13 = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{13}$/, "El modelo es el SKU de 13 caracteres (letras y números).");

/** Clase de artículo del ERP (ITMCLSCD), p. ej. PT_CAMISA. */
export const ClaseArticulo = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^PT_[A-Z0-9_]{1,8}$/, "La clase es ITMCLSCD del ERP (PT_…).");

export const QueryModelos = z.object({ clase: ClaseArticulo.optional() });

// ── Salida ───────────────────────────────────────────────────────────────
/** `spu_FamiliasDisponibles_Grd`: IV40400, PT_% sin CONCEPT, PIN, ESCOLAR, BOLSAS. */
export const Familia = z.object({ clase: z.string().min(1), descripcion: z.string() });

/** Una fila de `spu_Productos_Pedidos_Grd @Modulo=0` + tallas vigentes. */
export const ModeloResumen = z.object({
  sku13: z.string().length(13),
  descripcion: z.string(),
  clase: z.string(),
  genero: z.enum(["Dama", "Caballero", "Unisex"]),
  color: z.string().nullable(),
  /** MAX(UOMPRICE) de cualquier lista, sin IVA (lo que el SP llama Precio). */
  precioMaximo: z.number().nonnegative(),
  /** MIN(ITEMTYPE) = 2 ⇒ todo el modelo está descontinuado. */
  descontinuado: z.boolean(),
  /** Tallas con ITEMTYPE = 1. */
  tallasVigentes: z.number().int().nonnegative(),
});

export const PrecioDeTalla = z.object({
  lista: z.string(),
  /** MAX(UOMPRICE) de IV00108 para esa talla y lista. */
  sinIva: z.number().nonnegative(),
  /** sinIva × (1 + ivaAplicado), redondeado a centavos. */
  conIva: z.number().nonnegative(),
});

export const ExistenciaDeTalla = z.object({
  /** QTYONHND − ATYALLOC del almacén de la sucursal; 0 si la sucursal está en conteo físico. */
  tienda: z.number(),
  enConteo: z.boolean(),
  /** QTYONHND − ATYALLOC en `ALM PT`. */
  almacen: z.number(),
  transito: z.number(),
  muestras: z.number(),
  /** `fncPlaneado`: piezas programadas en producción y su fecha (null si no hay). */
  programada: z.number(),
  fechaProgramada: z.string().nullable(),
});

export const TallaDelModelo = z.object({
  sku: z.string().length(15),
  talla: z.string().min(1).max(2),
  /** pvTallasOrder.Orden (0 si la talla no está en la tabla, como el SP). */
  orden: z.number().int(),
  vigente: z.boolean(),
  tipo: z.number().int(),
  existencia: ExistenciaDeTalla,
  precios: z.array(PrecioDeTalla),
});

export const DetalleDelModelo = z.object({
  sku13: z.string().length(13),
  descripcion: z.string(),
  sucursal: z.string(),
  ivaAplicado: z.number(),
  tallas: z.array(TallaDelModelo),
  /** Partes del SP que la consulta equivalente no replica (declaradas, no calladas). */
  pendientes: z.array(z.string()),
});

/** `Spu_ExistenciaxSuc` (primer resultado): ALM PT + almacenes C-%, con existencia. */
export const ExistenciaEnSucursal = z.object({
  sku: z.string().length(15),
  sucursal: z.string(),
  nombreSucursal: z.string(),
  almacen: z.string(),
  existencia: z.number(),
  asignado: z.number(),
  disponible: z.number(),
  enConteo: z.boolean(),
});

/** `spu_pvCatSucursal_Lkp` SIN la columna de contraseña: sólo clave y nombre. */
export const Sucursal = z.object({ clave: z.string().min(1), nombre: z.string() }).strict();

/** `pvcatcolor` activos. El nombre trae el número IRIS adentro («BLANCO 1160»). */
export const Hilo = z.object({
  clave: z.string().min(1),
  nombre: z.string(),
  iris: z.string().nullable(),
  rgb: z.string().nullable(),
});

export type Familia = z.infer<typeof Familia>;
export type ModeloResumen = z.infer<typeof ModeloResumen>;
export type TallaDelModelo = z.infer<typeof TallaDelModelo>;
export type DetalleDelModelo = z.infer<typeof DetalleDelModelo>;
export type ExistenciaEnSucursal = z.infer<typeof ExistenciaEnSucursal>;
export type Sucursal = z.infer<typeof Sucursal>;
export type Hilo = z.infer<typeof Hilo>;
