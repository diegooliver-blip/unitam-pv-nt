import { listaValida } from "@/lib/precios";
import { SUCURSALES_DEL_PILOTO } from "@/lib/erp/hardcodes";
import type {
  ArticuloDelErp,
  ClienteDelErp,
  ProductoDelErp,
  ReglaDeMangas,
  SucursalDelErp,
  TallaDelErp,
} from "@/lib/erp/contrato-bridge";

/* ADAPTADORES COLUMNA-ERP → CONTRATO (v41 · 7-A) · el ÚNICO lugar del bridge
 * que conoce nombres de columna del ERP.
 *
 * Cada nombre sale de docs/erp/mapa-erp.md, que a su vez cita el `.sql` del
 * checkout SVN NT-ventas rev 3956. Lo que el mapa marca como NO VERIFICADO
 * lleva aquí el mismo aviso: se mapea lo más probable y, si la columna no
 * viene, el campo va `null`. Nunca se rellena.
 *
 * Funciones puras: reciben filas (objetos tal como los entrega `mssql`) y
 * devuelven la forma del contrato. La validación Zod la hace el servicio.
 */

export type Fila = Record<string, unknown>;

function texto(v: unknown): string {
  return v === null || v === undefined ? "" : String(v).trim();
}
function textoONulo(v: unknown): string | null {
  const t = texto(v);
  return t ? t : null;
}
function numero(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
function bandera(v: unknown): boolean {
  return v === true || v === 1 || v === "1" || v === "true";
}

/* ── Clientes · spu_pvuClientes_Lkp (spu_pvuClientes_Lkp.sql:15-46) ──────────
 * Columnas: CUSTNAME, CUSTNMBR, txrgnnum (RFC), ListaPrecio, Distribuidor,
 * Mayoreo, … El Lkp NO devuelve CUSTPRIORITY: se reconstruye de las banderas
 * (`Distribuidor` = 20; `Mayoreo` = 19 o 20, :39-44). Un cliente sin bandera
 * puede ser 0 u otro valor que el Lkp no distingue → `null`, no 0.
 * Ojo: en TORREON y CTORREON2 `Distribuidor` exige además RFC autorizado
 * (:40-41); el piloto consulta como NORTE, donde no aplica. */
export function adaptarCliente(f: Fila): ClienteDelErp {
  const distribuidor = bandera(f["Distribuidor"]);
  const mayoreo = bandera(f["Mayoreo"]);
  const prioridad = distribuidor ? 20 : mayoreo ? 19 : null;
  const lista = textoONulo(f["ListaPrecio"]);
  return {
    clave: texto(f["CUSTNMBR"]),
    nombre: texto(f["CUSTNAME"]),
    rfc: textoONulo(f["txrgnnum"]),
    prioridad,
    // `pvcatclientes.ListaPrecio` viene con el ID de 10 del ERP (DISTRIBUID,
    // MED MAYORE, FLDISTRIBU…): `listaValida` lo traduce. Vacía = sin preferida.
    listaPreferida: lista ? listaValida(lista) : null,
    tipo: distribuidor ? "Distribuidor" : mayoreo ? "Mayoreo" : "Menudeo",
  };
}

/* spu_pvuClientes_Sel (spu_pvuClientes_Sel.sql:12-26): mismas columnas de
 * nombre/clave/RFC, pero aquí `Mayoreo` es SOLO prioridad 19 (:22) y no trae
 * `ListaPrecio`. */
export function adaptarClienteSel(f: Fila): ClienteDelErp {
  const distribuidor = bandera(f["Distribuidor"]);
  const mayoreo = bandera(f["Mayoreo"]);
  return {
    clave: texto(f["CUSTNMBR"]),
    nombre: texto(f["CUSTNAME"]),
    rfc: textoONulo(f["txrgnnum"]),
    prioridad: distribuidor ? 20 : mayoreo ? 19 : null,
    listaPreferida: null,
    tipo: distribuidor ? "Distribuidor" : mayoreo ? "Mayoreo" : "Menudeo",
  };
}

/* ── Sucursales · spu_pvCatSucursal_Lkp (spu_pvCatSucursal_Lkp.sql:9-13) ────
 * Columnas: cve_sucursal, sucursal y `PassOrig`, una contraseña en claro
 * (mapa-erp.md §3). Aquí se construye un objeto NUEVO con solo dos campos:
 * `PassOrig` no se copia, no se loguea y no sale del bridge.
 * El SP trae todas, activas e inactivas: se filtra a SUCURSALES_DEL_PILOTO. */
export function adaptarSucursales(filas: Fila[]): SucursalDelErp[] {
  const piloto = new Set(SUCURSALES_DEL_PILOTO.map((s) => s.toUpperCase()));
  const fuera: SucursalDelErp[] = [];
  for (const f of filas) {
    const clave = texto(f["cve_sucursal"]);
    if (!piloto.has(clave.toUpperCase())) continue;
    fuera.push({ clave, nombre: texto(f["sucursal"]) || clave });
  }
  return fuera;
}

/* ── Productos · spu_Productos_Pedidos_Grd @Modulo=0 (:16-30) ────────────────
 * SKUaux (modelo de 13), DescripcionAux, Clasificacion (ITMCLSCD), Precio
 * (MAX UOMPRICE, sin IVA), Descontinuado (MIN(ITEMTYPE)=2), Genero, Color,
 * PermiteMC. Los descontinuados VIENEN y se mandan marcados (contrato). */
function permiteMC(v: unknown): 0 | 1 | 2 | null {
  const n = numero(v);
  return n === 0 || n === 1 || n === 2 ? n : null;
}

export function adaptarProducto(f: Fila): ProductoDelErp {
  return {
    sku: texto(f["SKUaux"]),
    descripcion: texto(f["DescripcionAux"]),
    clase: texto(f["Clasificacion"]),
    genero: textoONulo(f["Genero"]),
    color: textoONulo(f["Color"]),
    descontinuado: bandera(f["Descontinuado"]),
    permiteMC: permiteMC(f["PermiteMC"]),
    precioMaximo: numero(f["Precio"]),
  };
}

/* ── Artículo · spu_ConsultaArticulo + precios de spu_PedidoPartida_Sel ──────
 *
 * Existencias: spu_ConsultaArticulo, result set 1 (spu_ConsultaArticulo.sql:42-59):
 * SKU, Talla, ExiTienda (0 si la sucursal está en conteo físico), ExiAlmacen
 * (ALM PT), Tipo (ITEMTYPE). Ese SP NO acota a 0: puede traer negativos; aquí
 * se acotan como lo hace el SP que usa el pedido (spu_PedidoPartida_Sel :127-167).
 *
 * Precios: el contrato pide precio SIN IVA. spu_ConsultaArticulo devuelve el
 * precio CON IVA (`MAX(UOMPRICE) * @IVAC`, :73) y no expone el factor, así que
 * los precios salen de spu_PedidoPartida_Sel, tabla 2 (`lpListaDePrecio`,
 * `lpSKU`, `lpPrecio` sin IVA, solo UOMPRICE > 0; :81-96), que es además lo que
 * de verdad usa el pedido (ProductosPedido.cs:35-45).
 * NO VERIFICADO: confirmar con SQL que la tabla 2 conserve esos nombres en la
 * versión productiva (el C# del repositorio de artículos no está en el checkout). */
export function adaptarArticulo(
  sku: string,
  sucursal: string,
  existencias: Fila[],
  precios: Fila[],
  consultado: string,
): ArticuloDelErp {
  const porSku = new Map<string, Partial<Record<string, number>>>();
  for (const p of precios) {
    const s = texto(p["lpSKU"]);
    const lista = texto(p["lpListaDePrecio"]);
    const precio = numero(p["lpPrecio"]);
    if (!s || !lista || precio === null || precio <= 0) continue;
    const mapa = porSku.get(s) ?? {};
    // Si el ERP repite lista por talla (varios UOFM, mapa-erp R6), gana el MAX,
    // como en el SP.
    const l = listaValida(lista);
    mapa[l] = Math.max(mapa[l] ?? 0, precio);
    porSku.set(s, mapa);
  }
  const tallas: TallaDelErp[] = existencias.map((f) => {
    const s = texto(f["SKU"]);
    return {
      sku: s,
      talla: texto(f["Talla"]) || s.slice(13, 15),
      tienda: Math.max(0, numero(f["ExiTienda"]) ?? 0),
      almacen: Math.max(0, numero(f["ExiAlmacen"]) ?? 0),
      precios: (porSku.get(s) ?? {}) as TallaDelErp["precios"],
      descontinuada: numero(f["Tipo"]) === 2,
    };
  });
  return { sku, sucursal, tallas, consultado };
}

/** De los result sets de un SP, el primero que trae la columna pedida (los SP
 *  con varias tablas no garantizan el orden entre versiones). */
export function tablaCon(recordsets: Fila[][], columna: string): Fila[] {
  return recordsets.find((rs) => rs.length > 0 && columna in (rs[0] as Fila)) ?? [];
}

/* ── Regla de mangas · PermiteMC del producto ────────────────────────────────
 * No hay tabla 0/1 por modelo en el checkout (mapa-erp.md R7): la regla es el
 * `CASE` de spu_Productos_Pedidos_Grd.sql:24-30. El ERP no excluye overoles;
 * la excepción de Diego (`esOverol`) la aplica la plataforma, no el bridge. */
export function adaptarReglaDeMangas(
  sku: string,
  producto: ProductoDelErp | undefined,
): ReglaDeMangas {
  return {
    sku,
    permiteMC: producto ? producto.permiteMC : null,
    fuente: producto
      ? "spu_Productos_Pedidos_Grd @Modulo=0, columna PermiteMC (.sql:24-30)"
      : "el modelo no está en spu_Productos_Pedidos_Grd: sin regla",
  };
}
