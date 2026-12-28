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
  /** v44 · estado del circuito: «abierto» = el bridge dejó de pegarle al SQL
   *  tras fallos de red seguidos y sirve snapshot sin esperar. */
  circuito: z.enum(["cerrado", "abierto", "medio"]).optional(),
  /** v44 · por SP: llamadas, errores, último éxito/error (hora y clase, nunca
   *  el mensaje) y latencia p50/p95. Sin parámetros ni datos. */
  porSp: z
    .array(
      z.object({
        sp: z.string(),
        llamadas: z.number().int(),
        errores: z.number().int(),
        ultimoExito: z.string().nullable(),
        ultimoError: z.string().nullable(),
        ultimaClaseDeError: z.string().nullable(),
        p50Ms: z.number().nullable(),
        p95Ms: z.number().nullable(),
      }),
    )
    .optional(),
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
  /** 2026-12-28 (Diego) · Dónde se dio de alta: `RM00101.SALSTERR`, que
   *  `spu_GuardaCliente` escribe con la sucursal de quien lo registra y que la
   *  edición del cliente ya no toca; el nombre, de `pvcatsucursal.sucursal`.
   *  `null` = el ERP no lo trae; ausente = la fuente no lo consulta. */
  sucursalAlta: z
    .object({ clave: z.string(), nombre: z.string().nullable() })
    .nullable()
    .optional(),
});
export type ClienteDelErp = z.infer<typeof ClienteDelErp>;

/** 2026-12-28 · Una dirección registrada del cliente (`UNITA..RM00102`, lo que
 *  escriben `spu_GuardaCliente` —la PRINCIPAL— y `spu_DireccionCliente_Ins`:
 *  ADDRESS1 calle y núm., ADDRESS2 colonia, ADDRESS3 municipio). */
export const DomicilioDelCliente = z.object({
  /** `ADRSCODE`: «PRINCIPAL» o el alias de 15 que le pusieron. */
  alias: z.string(),
  calle: z.string(),
  colonia: z.string(),
  municipio: z.string(),
  ciudad: z.string(),
  estado: z.string(),
  codigoPostal: z.string(),
  /** `RM00102.SALSTERR`: la sucursal que capturó esa dirección. */
  sucursal: z.string().nullable(),
  sucursalNombre: z.string().nullable(),
});
export type DomicilioDelCliente = z.infer<typeof DomicilioDelCliente>;

/** GET /erp/cliente/:clave · la ficha del cliente elegido. Sale de
 *  `spu_pvuClientes_Sel` (banderas exactas, régimen, uso CFDI, hold) más la
 *  fila de `spu_pvuClientes_Lkp` con esa misma clave (lista preferida,
 *  dirección, correo, teléfono, DistribuidorED, sucursal): el `_Sel` real trae
 *  solo 11 columnas (verificado en vivo, 2026-10-05). Datos personales: solo en
 *  tránsito, nunca en snapshot. */
export const FichaClienteDelErp = ClienteDelErp.extend({
  /** `Sel.Distribuidor` (CUSTPRIORITY = 20) y `Sel.Mayoreo` (= 19 exacto). */
  distribuidor: z.boolean(),
  mayoreo: z.boolean(),
  /** `Lkp.DistribuidorED`: tiene alta en `pvDistribuidor` (bloquea Envío Directo). */
  distribuidorED: z.boolean().nullable(),
  /** `regimen` (pvcatclientes, 0 = sin capturar → null). Clave SAT. */
  regimen: z.string().nullable(),
  /** `C_USOCFDI` (pvcatclientes.pagina). Clave SAT. */
  usoCfdi: z.string().nullable(),
  contacto: z.string().nullable(),
  /** `pymtrmid`: plazo / condición de pago de GP. */
  plazo: z.string().nullable(),
  /** `slprsnid`: agente del cliente. */
  agente: z.string().nullable(),
  /** `hold`: crédito retenido. El `_Lkp` no lista clientes en hold. */
  hold: z.boolean(),
  /** `Lkp.Sucursal` (SALSTERR); vacía si no es de la sucursal consultada. */
  sucursal: z.string().nullable(),
  correo: z.string().nullable(),
  telefono: z.string().nullable(),
  direccion: z
    .object({
      linea1: z.string(),
      linea2: z.string(),
      colonia: z.string(),
      ciudad: z.string(),
      estado: z.string(),
      codigoPostal: z.string(),
    })
    .nullable(),
  /** `RM00101.CREATDDT` (AAAA-MM-DD): el día del alta. */
  fechaAlta: z.string().nullable().optional(),
  /** `RM00101.ZIP`: el C.P. del domicilio fiscal (PRINCIPAL), el que el alta
   *  manda en `@cp` de `spu_GuardaCliente`. Vacío → null. */
  codigoPostalFiscal: z.string().nullable().optional(),
  /** Las direcciones de `RM00102`, PRINCIPAL primero, TOP 20. `null` = no se
   *  pudieron leer (no es «no tiene»); ausente = la fuente no las consulta. */
  domicilios: z.array(DomicilioDelCliente).nullable().optional(),
  /** Hay más de 20 direcciones registradas. */
  masDomicilios: z.boolean().optional(),
});
export type FichaClienteDelErp = z.infer<typeof FichaClienteDelErp>;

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
  /** `MAX(ITEMTYPE)` del modelo (1 vigente, 2 descontinuado, 5 servicio/kit). */
  tipo: z.number().nullable().default(null),
  /** Nombre oficial de la clase (`IV40400.ITMCLSDC`, spu_FamiliasDisponibles_Grd).
   *  `null` = el ERP no le da nombre (PT_PIN, PT_BOLSAS, PT_CONCEPT): la
   *  pantalla enseña el código con marca honesta, no un nombre inventado. */
  nombreClase: z.string().nullable().default(null),
});
export type ProductoDelErp = z.infer<typeof ProductoDelErp>;

/** GET /erp/familias (spu_FamiliasDisponibles_Grd): clase PT_* → nombre oficial. */
export const FamiliaDelErp = z.object({ clase: z.string(), nombre: z.string() });
export type FamiliaDelErp = z.infer<typeof FamiliaDelErp>;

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
  /** v42 · Existencia en el almacén de tránsito de la sucursal (`Transito`,
   *  spu_ConsultaArticulo.sql:48-49). Opcional: un bridge viejo no la manda,
   *  y lo que no llega es `null`, nunca 0. */
  transito: z.number().nullable().optional(),
  /** v42 · Producción planeada (`Programada`, `dbo.fncPlaneado`, :39-46). */
  programada: z.number().nullable().optional(),
  /** v42 · Fecha de esa producción (`Fecha`), tal como la manda el ERP. */
  fechaProgramada: z.string().nullable().optional(),
  /** `Tipo` (ITEMTYPE) tal cual: 1 vigente, 2 descontinuada (rojo en el NT,
   *  UscConsultaArticulo.cs:340-343). */
  tipo: z.number().nullable().optional(),
  /** `Maximo` de la sucursal para esa talla (spu_ConsultaArticulo, RS0). */
  maximo: z.number().nullable().optional(),
  /** `Muestras` (spu_ConsultaArticulo, RS0). */
  muestras: z.number().nullable().optional(),
  /** Órdenes de producción abiertas de esa talla (spu_ConsultaArticulo, RS3:
   *  ITEMNMBR, OP, Fecha, Cantidad). Fecha centinela 1900-01-01 → null. */
  ops: z
    .array(z.object({ op: z.string(), fecha: z.string().nullable(), cantidad: z.number() }))
    .optional(),
  /** Piezas en traspaso ligadas al pedido (`Traspasos`, spu_PedidoPartida_Sel
   *  RS2). Sin pedido el SP manda 0. Un bridge viejo no la manda: `null`. */
  traspasos: z.number().nullable().optional(),
  /** `Clase` de spu_PedidoPartida_Sel RS2 = la familia está en
   *  `pvValidaExiClase`: el NT topa el almacén de la vigente
   *  (UscSelectorProducto.cs:394). `null` = el bridge no lo mandó. */
  validaExistencia: z.boolean().nullable().optional(),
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

/* ── v42 · Tipos de prenda, vistas y posiciones del bordado (mapa-erp.md R10) ── */

/** GET /erp/tipos-prenda  (Spu_Tipos_Productos_Pedidos_Grd, sin parámetros:
 *  devuelve TODO, se filtra después). Una fila por SKU padre de 10. */
export const TipoPrendaDelErp = z.object({
  /** `SKU`: el SKU padre, los primeros 10 caracteres del SKU (CACSMC0A22). */
  skuPadre: z.string(),
  /** `Id_TipoPrenda` (13 = «Casual»). */
  idTipoPrenda: z.number().int(),
  /** `Descripcion` del tipo de prenda. */
  descripcion: z.string(),
  /** `Id_Clase` (= `ITMCLSCD`: PT_CAMISA…). */
  clase: z.string(),
});
export type TipoPrendaDelErp = z.infer<typeof TipoPrendaDelErp>;

/** GET /erp/tipo-prenda/:sku — el tipo de prenda de un SKU (padre, padre+color
 *  o completo). `null` = el SKU padre no está en el catálogo del ERP.
 *  El ERP tiene SKU padre repetido con dos tipos (PLCGTPMA44: Polo Caballero y
 *  Polo Dama): se devuelve el primero y los demás en `otrasCoincidencias`,
 *  nunca se elige en silencio. */
export const TipoPrendaDeSku = TipoPrendaDelErp.extend({
  /** El SKU tal como se pidió. */
  sku: z.string(),
  otrasCoincidencias: z.array(TipoPrendaDelErp),
}).nullable();
export type TipoPrendaDeSku = z.infer<typeof TipoPrendaDeSku>;

/** GET /erp/vistas  (Spu_VistasClase_Lkp) — las vistas (frente, espalda…) de
 *  un tipo de prenda. */
export const VistaDelErp = z.object({
  /** `Id_VistaTipoPrenda` */
  idVista: z.number().int(),
  /** `Id_Clase` */
  clase: z.string(),
  /** `Descripcion` («Vista Frente»). */
  descripcion: z.string(),
  /** `NombreArchivoVista` («vista_frente_camisa»): la imagen de la vista y el
   *  parámetro `vista` de /erp/posiciones. */
  archivo: z.string(),
  /** `Id_TipoPrenda` */
  idTipoPrenda: z.number().int(),
});
export type VistaDelErp = z.infer<typeof VistaDelErp>;

/** GET /erp/tamano-logo  (Spu_SolLogObtieneTamanoLogo) — las claves de tamaño
 *  (LG001A/C/B…) que el ERP acepta para un tipo y un IdTamaño. Solo salen las
 *  activas y con precio MXP vigente (`Spu_SolLogObtieneTamanoLogo.sql:19-35`).
 *  Una fila = se pone sola; varias = la colaboradora elige (`AccionesLogotipos.cs:1361-1367`). */
export const TamanoLogoDelErp = z.object({
  /** `cve_logotipo`: viaja como `@cvetamano` del alta y como
   *  `pvPedKitLog.cve_logotipo` del pedido. */
  clave: z.string(),
  /** `descripcion` del renglón de `pvcatborimp`. */
  descripcion: z.string(),
});
export type TamanoLogoDelErp = z.infer<typeof TamanoLogoDelErp>;

/** GET /erp/cliente-logotipos (spu_pvCatLogotipos_Grd, rs0 + rs1) — los
 *  logotipos que el cliente YA tiene en el ERP. El SP excluye los cancelados
 *  (`status <> 'C'`) y nada más: un logotipo solicitado sin autorizar también
 *  sale, igual que en el NT (`LogotiposRepository.cs:21-56`). */
export const LogotipoDelCliente = z.object({
  /** `cve_logo` (AC148…): la clave que viaja en `pvPedKitLog.logo`. */
  clave: z.string(),
  descripcion: z.string(),
  sucursal: z.string(),
  /** `cve_tamano` (LG001A…): la clave de precio con la que se dio de alta. */
  claveTamano: z.string(),
  descripcionTamano: z.string(),
  /** `IdTamano` (4 Chico, 3 Mediano, 2 Grande); 0 = fuera de la regla de
   *  tamaño del SP (pin, fotobotón, LG020A, Extra Grande). */
  idTamano: z.number().int(),
  /** `Id_TipoLogo` (pvuCatTipoLogotipo); 0 = sin tipo. */
  idTipoLogo: z.number().int(),
  /** `AnchoX`/`AltoY` (cm) de pvlogoobserv2; `null` si diseño no los midió. */
  anchoCm: z.number().nullable(),
  altoCm: z.number().nullable(),
  /** `ValidarNombres`: el logo lleva nombre personalizado (PVCATBORIMP NOMBRE_DEPTO='S'). */
  conNombre: z.boolean(),
  /** `Girado`: ya se bordó girado en una posición girada. */
  girado: z.boolean(),
  /** `ExistePNG`: hay imagen en \serverapps\POS\logos\<suc>\<clave>.jpg. */
  conImagen: z.boolean(),
  /** rs1: los hilos (`cve_color` + `color`) del logotipo. */
  hilos: z.array(z.object({ clave: z.string(), color: z.string() })),
});
export type LogotipoDelCliente = z.infer<typeof LogotipoDelCliente>;

/** GET /erp/cliente-logotipos-uso?cliente= (2026-10-15, orden de Diego) — en
 *  qué pedidos del cliente viajó cada logotipo. SELECT de solo lectura:
 *  `pvPedKitLog.logo` (la `cve_logo`, transacciones-del-pedido.md T17/W7)
 *  unido a `pvpedidos` por sucursal+serie+folio, filtrado por
 *  `pvpedidos.cve_cte`; la fecha es `pvpedidos.fechagen` (alta del pedido).
 *  Un logotipo que nunca viajó en un pedido NO aparece aquí: la pantalla dice
 *  «sin uso registrado», nunca una fecha inventada. */
export const UsoDeLogotipo = z.object({
  /** `pvPedKitLog.logo` = `cve_logo`. */
  clave: z.string(),
  /** MAX(`pvpedidos.fechagen`), ISO. */
  ultimoUso: z.string(),
  /** MIN(`pvpedidos.fechagen`), ISO. */
  primerUso: z.string(),
  /** Pedidos distintos (sucursal+serie+folio) en que viajó. */
  pedidos: z.number().int().nonnegative(),
});
export type UsoDeLogotipo = z.infer<typeof UsoDeLogotipo>;

/** Result set 0 de Spu_RegionesPrendaPosic_Sel: una región de la vista. */
export const RegionDelErp = z.object({
  /** `Id_Region` */
  idRegion: z.number().int(),
  /** `Id_Clase` */
  clase: z.string(),
  /** `PoscTop` / `PoscLeft`: coordenadas (px) en la imagen de la vista. */
  top: z.number().nullable(),
  left: z.number().nullable(),
  /** `NombreRegion` («Manga Izquierda»). */
  nombre: z.string(),
});
export type RegionDelErp = z.infer<typeof RegionDelErp>;

/** Result set 1: una posición de bordado dentro de una región. */
export const PosicionDelErp = z.object({
  /** `Id_PosicionPrenda` */
  idPosicion: z.number().int(),
  /** `Lin` / `SubLin` */
  lin: z.string(),
  subLin: z.string(),
  /** `ClavePosic` (P5, Q6…). */
  clave: z.string(),
  /** `descr`: el texto que lee el NT («BORDAR LOGOTIPO MANGA DERECHA…»). */
  descripcion: z.string(),
  /** `Id_Region` */
  idRegion: z.number().int().nullable(),
  /** `Id_Clase` */
  clase: z.string(),
  /** `Id_TipoPrenda` / `TipoPrenda` */
  idTipoPrenda: z.number().int().nullable(),
  tipoPrenda: z.string().nullable(),
  /** `EnListado` y `Girado` tal cual (en vivo vienen `null` en muchas filas). */
  enListado: z.number().nullable(),
  girado: z.boolean().nullable(),
});
export type PosicionDelErp = z.infer<typeof PosicionDelErp>;

/** Result set 2: la medida de una posición por talla. */
export const MedidaDelErp = z.object({
  idTipoPrenda: z.number().int().nullable(),
  clase: z.string(),
  /** `ClavePosic` (une con `PosicionDelErp.clave`). */
  clave: z.string(),
  lin: z.string(),
  subLin: z.string(),
  /** `C_Diametro` / `V_Diametro` tal cual (S/N…; su regla está por confirmar). */
  cDiametro: z.string().nullable(),
  vDiametro: z.string().nullable(),
  estatus: z.number().nullable(),
  girado: z.boolean().nullable(),
  talla: z.string(),
  /** `Ancho` / `Alto` / `Diametro` (cm). Una medida es o rectángulo o diámetro:
   *  lo que no aplica viaja `null`. */
  ancho: z.number().nullable(),
  alto: z.number().nullable(),
  diametro: z.number().nullable(),
});
export type MedidaDelErp = z.infer<typeof MedidaDelErp>;

/** GET /erp/posiciones  (Spu_RegionesPrendaPosic_Sel, sus 3 result sets). */
export const PosicionesDelErp = z.object({
  regiones: z.array(RegionDelErp),
  posiciones: z.array(PosicionDelErp),
  medidas: z.array(MedidaDelErp),
});
export type PosicionesDelErp = z.infer<typeof PosicionesDelErp>;

/** GET /erp/posiciones-agregadas?clase= · spu_Posiciones_Grd (el grid de
 *  «agregar posiciones» del NT). `agregado` = en cuántas prendas de la clase
 *  está dada de alta esa clave de posición + línea + sublínea: es el «más
 *  usadas» con que se ordenan las 5 de «+posiciones». */
export const PosicionAgregadaDelErp = z.object({
  lin: z.string(),
  subLin: z.string(),
  clave: z.string(),
  descripcion: z.string(),
  agregado: z.number(),
});
export type PosicionAgregadaDelErp = z.infer<typeof PosicionAgregadaDelErp>;

/* v45 · HISTORIAL DE COMPRAS (2026-10-06, «Comprar otra vez»).
 * Lista: Spu_Pedidos_Lkp (@Cliente) + la serie→sucursal de
 * spu_pvCatSucursal_Usuario_Lkp + un resumen de spu_Pedidos_Sel por pedido.
 * Detalle: spu_Pedidos_Sel, result sets 1 (pvPedNombre), 2 (pvPedMod),
 * 3 (pvPedNomMod) y 4 (pvPedKitLog). Sin RFC, sin dirección, sin correos: el
 * bridge sólo copia las columnas de aquí. Nunca se copia a la tablet. */
export const CompraAnterior = z.object({
  serie: z.string(),
  folio: z.string(),
  sucursal: z.string(),
  /** `fechagen` (ISO). */
  fecha: z.string(),
  total: z.number(),
  /** `pvPedidos.status` y su descripción (`Pvcatestatus`). */
  status: z.string(),
  estatus: z.string(),
  /** Piezas de prenda (clases PT_ menos CONCEPT); los servicios no cuentan. */
  piezas: z.number().int(),
  /** Modelos de 13 de las prendas, en orden, para las miniaturas. */
  modelos: z.array(z.string()),
});
export type CompraAnterior = z.infer<typeof CompraAnterior>;

/** 2026-11-24 · Un renglón de la lista TOTAL del historial (`?todos=1`):
 *  sólo lo que trae Spu_Pedidos_Lkp (ID, Fecha, Total) más la sucursal de su
 *  serie. Estatus, piezas y bordados se leen al abrir el pedido. Un bridge
 *  viejo ignora `todos` y manda `CompraAnterior` (superconjunto): pasa igual. */
export const PedidoEnLista = z.object({
  serie: z.string(),
  folio: z.string(),
  sucursal: z.string(),
  fecha: z.string(),
  total: z.number(),
});
export type PedidoEnLista = z.infer<typeof PedidoEnLista>;

/** v44 · «Lo que suele comprar» (Diego, 2026-11-30). `GET /clientes/:clave/prendas?meses=24`:
 *  lo que el cliente compró, agregado por modelo de 13 y talla, en los últimos
 *  `meses` (pvPedidos ⋈ pvPedMod, sin cancelados por `Pvcatestatus.Descripcion`,
 *  sólo clases PT_ menos PT_CONCEPT). `compras` trae cada pedido distinto con
 *  su fecha y sus piezas en esa talla: la afinidad decae por pedido
 *  (`src/lib/habituales.ts`). Sin RFC, sin nombre, sin montos. */
export const PrendaCompradaDelErp = z.object({
  /** `pvPedMod.clave` recortada a 13 (modelo + color). */
  modelo: z.string(),
  talla: z.string(),
  piezas: z.number(),
  /** Pedidos distintos (sucursal + serie + folio) que la contienen. */
  pedidos: z.number().int(),
  /** `MAX(pvPedidos.fechagen)` (ISO). */
  ultimaFecha: z.string(),
  compras: z.array(z.object({ pedido: z.string(), fecha: z.string(), piezas: z.number() })),
});
export type PrendaCompradaDelErp = z.infer<typeof PrendaCompradaDelErp>;

/** 2026-12-09 · «Hilos que más usa este cliente» (Diego).
 *  `GET /clientes/:clave/hilos-de-texto?meses=24`: los colores de sus textos
 *  bordados (`pvPedNombre.cve_colorn/cve_colord/cve_colort3`), agregados por
 *  `cve_color` de pvcatcolor. Sin el texto, sin nombres, sin montos. */
export const HiloDeTextoDelCliente = z.object({
  cveColor: z.string().min(1),
  /** Renglones de texto bordados con ese color. */
  renglones: z.number().int(),
  /** Pedidos distintos (serie + folio) que lo llevan. */
  pedidos: z.number().int(),
  /** `MAX(pvPedidos.fechagen)` (ISO); "" si la fecha no se pudo leer. */
  ultimaFecha: z.string(),
});
export type HiloDeTextoDelCliente = z.infer<typeof HiloDeTextoDelCliente>;

/** 2026-12-09 · «Ventas acumuladas» (Diego).
 *  `GET /clientes/:clave/ventas-acumuladas`: lo que el ERP enseña en «Ventas
 *  de 6 meses» (`spu_VentasRFC`): subtotales SIN IVA de `pvventas`, facturas
 *  menos notas de crédito, todas las sucursales, por mes. Sin RFC. */
export const VentasAcumuladasDelCliente = z.object({
  /** De quién es la suma: su grupo (cliente padre e hijos), sólo esta clave
   *  (RFC genérico) o todos los clientes con su mismo RFC. */
  alcance: z.enum(["grupo", "cliente", "rfc"]),
  /** Todos los meses de la ventana, del más reciente al más viejo. */
  meses: z.array(
    z.object({
      anio: z.number().int(),
      mes: z.number().int().min(1).max(12),
      monto: z.number(),
      /** Facturas menos notas de crédito (cuenta de documentos). */
      ventas: z.number().int(),
      /** Corrido en orden cronológico, hasta este mes. */
      acumulado: z.number(),
      /** El mes más viejo, cuando la ventana no lo cubre entero. */
      parcial: z.boolean(),
    }),
  ),
  total: z.number(),
  /** Inicio de la ventana (AAAA-MM-DD): la fecha del ERP menos 6 meses. */
  desde: z.string(),
  /** La fecha del ERP al consultar (AAAA-MM-DD). */
  al: z.string(),
});
export type VentasAcumuladasDelCliente = z.infer<typeof VentasAcumuladasDelCliente>;

export const LogoDePartidaDelErp = z.object({
  /** `pvPedKitLog.logo` (LN…): la clave del logotipo en `pvCatLogotipos`. */
  logo: z.string(),
  descripcion: z.string(),
  /** `cve_posic` + `cve_linea` + `cve_sublinea`: la posición del ERP. */
  posicion: z.string(),
  linea: z.string(),
  sublinea: z.string(),
  descripcionPosicion: z.string(),
  /** `cve_logotipo` (LG001A…): la clave de tamaño y precio. */
  claveTamano: z.string(),
  cantidad: z.number(),
  /** `ValidarNombres`: el logotipo es de nombre (PVCATBORIMP NOMBRE_DEPTO='S');
   *  ahí van los textos de pvPedNombre. */
  conNombre: z.boolean().default(false),
});
export type LogoDePartidaDelErp = z.infer<typeof LogoDePartidaDelErp>;

export const TextoDePartidaDelErp = z.object({
  /** Renglones de pvPedNombre: nombre, depto y texto3, con letra y color. */
  renglones: z.array(z.object({ texto: z.string(), letra: z.string(), color: z.string() })),
  /** `pvPedNomMod.Cantidad`: piezas de ESTA partida que llevan este nombre
   *  (textos-bordados.md N3). Ausente = el ERP no lo dijo. */
  cantidad: z.number().optional(),
  /** `pvPedNomMod.mc`: esas piezas iban de manga corta (recortada). */
  mangaCorta: z.boolean().optional(),
});

export const PartidaDelPedidoErp = z.object({
  numPart: z.string(),
  /** `pvPedMod.clave`: modelo de 13 (o el servicio, p. ej. DIGITALIZACIO). */
  clave: z.string(),
  descripcion: z.string(),
  talla: z.string(),
  cantidad: z.number(),
  /** `cve_lp`: la lista con que se cobró ENTONCES (sólo informativa). */
  lista: z.string(),
  /** `clase` (ITMCLSCD) recortada. */
  clase: z.string(),
  logos: z.array(LogoDePartidaDelErp),
  textos: z.array(TextoDePartidaDelErp),
  /** Piezas de la partida que iban de manga corta (`pvPedNomMod.mc` o el `mc`
   *  del encabezado, que marca todo el pedido). 0/ausente = ninguna. */
  piezasMangaCorta: z.number().optional(),
});
export type PartidaDelPedidoErp = z.infer<typeof PartidaDelPedidoErp>;

export const PedidoDelErp = z.object({
  serie: z.string(),
  folio: z.string(),
  sucursal: z.string(),
  fecha: z.string(),
  total: z.number(),
  status: z.string(),
  estatus: z.string(),
  partidas: z.array(PartidaDelPedidoErp),
  /** 2026-11-13 · `pvpedidos.paquete`: 'S' = pedido FAST (casilla «Pedido
   *  Fast» → `superFast` del SP). `null` = el ERP no lo trae; ausente = un
   *  bridge viejo o la lectura falló (no se supone 'N'). */
  paquete: z.string().nullable().optional(),
  /** `pvpedobserv.observaciones` (sólo esa columna: la dirección, el CP y los
   *  teléfonos de esa tabla NO se copian). Ausente = no se leyó. */
  observaciones: z.string().nullable().optional(),
  /** `pvlogoobserv.observaciones` de los logotipos del pedido
   *  (`pvPedKitLog.logo`), la nota «¿Algo más específico?» del alta. */
  observacionesDeLogos: z
    .array(z.object({ logo: z.string(), observaciones: z.string() }))
    .optional(),
  /** 2026-11-24 · Encabezado de la hoja OFICIAL (RptPedido del NT), leído
   *  como el primer SELECT de spu_Pedidos_Rpt. Ausente = bridge viejo o la
   *  lectura falló; cada `null` = el ERP no lo trae. */
  hoja: z
    .object({
      sucursal: z.string().nullable(),
      telefonos: z.string().nullable(),
      fechaCaptura: z.string().nullable(),
      fechaEntrega: z.string().nullable(),
      fechaVigencia: z.string().nullable(),
      ordenCompra: z.string().nullable(),
      surtirParcial: z.string().nullable(),
      vendedor: z.string().nullable(),
      apartado: z.number().nullable(),
      subtotal: z.number().nullable(),
      iva: z.number().nullable(),
      total: z.number().nullable(),
      pctIva: z.number().nullable(),
      paqueteria: z.string().nullable(),
      sucursalEnvio: z.string().nullable(),
      prendasDaniadas: z.string().nullable(),
      produccion: z.string().nullable(),
      rastreo: z.string().nullable(),
      comentarios: z.string().nullable(),
      /** Detalle por partida (spu_Pedidos_Rpt.sql:280-307). Ausente = no se leyó. */
      partidas: z
        .array(
          z.object({
            numPart: z.string(),
            precio: z.number(),
            importe: z.number(),
            personalizada: z.boolean(),
            surtida: z.number(),
            porSurtir: z.number(),
          }),
        )
        .optional(),
      /** Precio de cada logotipo por partida (pvPedKitLog; :139-150, :353-357). */
      logos: z
        .array(
          z.object({
            numPart: z.string(),
            logo: z.string(),
            claveTamano: z.string(),
            precio: z.number(),
          }),
        )
        .optional(),
    })
    .optional(),
});
export type PedidoDelErp = z.infer<typeof PedidoDelErp>;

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
