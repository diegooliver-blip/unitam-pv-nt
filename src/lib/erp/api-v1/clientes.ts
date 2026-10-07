import { z } from "zod";

/* API v1 · CLIENTES, LISTAS Y PRECIOS · esquemas de entrada y salida.
 *
 * Contrato: docs/erp/api-v1-contrato.md. El bridge (`bridge/consultas-clientes.ts`)
 * valida con estos esquemas a la entrada y a la salida; la plataforma los
 * reúsa para leer las respuestas. Las listas viajan con su clave del ERP
 * (`IV40800.PRCLEVEL`: MENUDEO, MED MAYORE, DISTRIBUID…), no con el nombre de
 * pantalla de la plataforma.
 */

/** `?q=`: mínimo 3 caracteres (la búsqueda del NT no tiene mínimo y por eso
 *  barre ~830 000 filas con `LIKE '%q%'`). */
export const entradaBusquedaClientes = z.object({
  q: z
    .string()
    .trim()
    .min(3, "Escribe al menos 3 caracteres para buscar un cliente")
    .max(60, "La búsqueda admite hasta 60 caracteres"),
});

/** Clave del cliente (`RM00101.CUSTNMBR`, char(15) en GP). */
export const claveDeCliente = z
  .string()
  .trim()
  .min(1, "Falta la clave del cliente")
  .max(15, "La clave del cliente tiene hasta 15 caracteres");

/** Prioridad de GP → tipo, igual que las banderas de `spu_pvuClientes_Lkp`
 *  (Distribuidor = 20, Mayoreo = 19 o 20). */
export const tipoDeCliente = z.enum(["Distribuidor", "Mayoreo", "Menudeo"]);
export type TipoDeCliente = z.infer<typeof tipoDeCliente>;

/** Resultado mínimo de búsqueda: sin RFC, teléfono, correo ni domicilio. */
export const clienteEncontrado = z
  .object({
    clave: z.string(),
    nombre: z.string(),
    tipo: tipoDeCliente,
    listaPreferida: z.string().nullable(),
  })
  .strict();
export type ClienteEncontrado = z.infer<typeof clienteEncontrado>;

export const TOPE_BUSQUEDA = 20;

export const paginaDeClientes = z
  .object({
    datos: z.array(clienteEncontrado).max(TOPE_BUSQUEDA),
    total: z.number().int().nonnegative(),
    mas: z.boolean(),
  })
  .strict();
export type PaginaDeClientes = z.infer<typeof paginaDeClientes>;

/** Detalle: `spu_pvuClientes_Sel` (11 columnas) + ListaPrecio + SALSTERR.
 *  El RFC va enmascarado (`XAX…000`) hasta que exista el scope de facturación. */
export const detalleDeCliente = z
  .object({
    clave: z.string(),
    nombre: z.string(),
    rfcEnmascarado: z.string().nullable(),
    vendedor: z.string().nullable(),
    condicionDePago: z.string().nullable(),
    retenido: z.boolean(),
    contacto: z.string().nullable(),
    usoCfdi: z.string().nullable(),
    regimen: z.number().int(),
    tipo: tipoDeCliente,
    prioridad: z.number().int(),
    listaPreferida: z.string().nullable(),
    sucursal: z.string().nullable(),
  })
  .strict();
export type DetalleDeCliente = z.infer<typeof detalleDeCliente>;

export const listasDelCliente = z
  .object({
    sucursal: z.string(),
    /** Prioridad con la que el guardado juzga al cliente (CUSTPRIORITY →
     *  fncClasifCli → candado de Torreón → CATALOGO). */
    prioridad: z.number().int(),
    habilitadas: z.array(z.string()),
    preferida: z.string(),
    /** lista → por qué no se puede usar con este cliente en esta sucursal. */
    motivos: z.record(z.string(), z.string()),
  })
  .strict();
export type ListasDelCliente = z.infer<typeof listasDelCliente>;

export const listaDePrecios = z
  .object({
    clave: z.string(),
    descripcion: z.string(),
    orden: z.number().int().nullable(),
    /** MTO y MAYOREO PL existen en IV40800 pero no tienen precio en IV00108. */
    conPrecio: z.boolean(),
  })
  .strict();
export const catalogoDeListas = z.object({ datos: z.array(listaDePrecios) }).strict();

export const entradaPrecios = z.object({
  modelo: z
    .string()
    .trim()
    .toUpperCase()
    .refine((m) => m.length === 10 || m.length === 13, "El modelo va con 10 o 13 caracteres")
    .refine((m) => /^[A-Z0-9]+$/.test(m), "El modelo sólo lleva letras y números"),
  lista: z.string().trim().toUpperCase().min(2).max(11),
});

export const precioPorTalla = z
  .object({
    sku: z.string(),
    color: z.string(),
    /** Nombre del color tomado de `IV00101.ITEMDESC` (segmento entre guiones). */
    colorNombre: z.string().nullable(),
    talla: z.string(),
    precio: z.number().positive(),
    vigente: z.boolean(),
  })
  .strict();
export type PrecioPorTalla = z.infer<typeof precioPorTalla>;

export const preciosDelModelo = z
  .object({
    modelo: z.string(),
    lista: z.string(),
    moneda: z.literal("MXP"),
    /** Vigentes (ITEMTYPE = 1). */
    precios: z.array(precioPorTalla),
    /** Descontinuadas que aún tienen precio en la lista: aparte, nunca mezcladas. */
    descontinuadas: z.array(precioPorTalla),
  })
  .strict();
export type PreciosDelModelo = z.infer<typeof preciosDelModelo>;
