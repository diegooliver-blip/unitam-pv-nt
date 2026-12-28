import { listaValida } from "@/lib/precios";
import { SUCURSALES_DEL_PILOTO } from "@/lib/erp/hardcodes";
import { registrarSecreto } from "./config";
import type {
  ArticuloDelErp,
  ClienteDelErp,
  DomicilioDelCliente,
  FichaClienteDelErp,
  FamiliaDelErp,
  MedidaDelErp,
  PosicionDelErp,
  PosicionesDelErp,
  PosicionAgregadaDelErp,
  ProductoDelErp,
  RegionDelErp,
  TipoPrendaDelErp,
  TipoPrendaDeSku,
  VistaDelErp,
  ReglaDeMangas,
  SucursalDelErp,
  TallaDelErp,
  TamanoLogoDelErp,
  LogotipoDelCliente,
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
    sucursalAlta: sucursalDelAlta(f),
  };
}

/* 2026-12-28 · La sucursal donde se dio de alta (`SucursalAlta` =
 * RM00101.SALSTERR, `SucursalAltaNombre` = pvcatsucursal.sucursal). Sin esas
 * columnas (el SP `_Lkp` del modo simulado) se usa su `Sucursal`, que el SP
 * enmascara con '' fuera de la sucursal consultada: vacía → null, no se adivina. */
export function sucursalDelAlta(f: Fila): { clave: string; nombre: string | null } | null {
  const clave = textoONulo(f["SucursalAlta"]) ?? textoONulo(f["Sucursal"]);
  if (!clave) return null;
  return { clave, nombre: textoONulo(f["SucursalAltaNombre"]) };
}

/** 2026-12-28 · Una fila de `SQL_DOMICILIOS_DEL_CLIENTE` (RM00102). */
export function adaptarDomicilio(f: Fila): DomicilioDelCliente {
  return {
    alias: texto(f["ADRSCODE"]),
    calle: texto(f["ADDRESS1"]),
    colonia: texto(f["ADDRESS2"]),
    municipio: texto(f["ADDRESS3"]),
    ciudad: texto(f["CITY"]),
    estado: texto(f["STATE"]),
    codigoPostal: texto(f["ZIP"]),
    sucursal: textoONulo(f["SALSTERR"]),
    sucursalNombre: textoONulo(f["SucursalNombre"]),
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

/* Ficha · spu_pvuClientes_Sel (11 columnas, verificado en vivo 2026-10-05:
 * CUSTNAME, CUSTNMBR, txrgnnum, slprsnid, pymtrmid, hold, cntcprsn,
 * C_USOCFDI, regimen, Distribuidor, Mayoreo) + la fila del _Lkp con la misma
 * CUSTNMBR (ListaPrecio, ADDRESS1-3, CITY, STATE, ZIP, Correo1, PHONE1,
 * DistribuidorED, Sucursal). En el _Sel las banderas son igualdad exacta
 * (:21-22): Distribuidor ⇔ CUSTPRIORITY 20, Mayoreo ⇔ 19. Sin ninguna, la
 * prioridad no es 19 ni 20 (su valor exacto no viene → null). */
export function adaptarFichaCliente(sel: Fila, lkp: Fila | null): FichaClienteDelErp {
  const base = adaptarClienteSel(sel);
  const lista = lkp ? textoONulo(lkp["ListaPrecio"]) : null;
  const regimen = numero(sel["regimen"]);
  const dir = lkp
    ? {
        linea1: texto(lkp["ADDRESS1"]),
        linea2: texto(lkp["ADDRESS2"]),
        colonia: texto(lkp["ADDRESS3"]),
        ciudad: texto(lkp["CITY"]),
        estado: texto(lkp["STATE"]),
        codigoPostal: texto(lkp["ZIP"]),
      }
    : null;
  return {
    ...base,
    listaPreferida: lista ? listaValida(lista) : null,
    distribuidor: bandera(sel["Distribuidor"]),
    mayoreo: bandera(sel["Mayoreo"]),
    distribuidorED: lkp ? bandera(lkp["DistribuidorED"]) : null,
    regimen: regimen ? String(regimen) : null,
    usoCfdi: textoONulo(sel["C_USOCFDI"]),
    contacto: textoONulo(sel["cntcprsn"]),
    plazo: textoONulo(sel["pymtrmid"]),
    agente: textoONulo(sel["slprsnid"]),
    hold: bandera(sel["hold"]),
    sucursal: lkp ? textoONulo(lkp["Sucursal"]) : null,
    correo: lkp ? textoONulo(lkp["Correo1"]) : null,
    telefono: lkp ? textoONulo(lkp["PHONE1"]) : null,
    direccion: dir && Object.values(dir).some(Boolean) ? dir : null,
    sucursalAlta: lkp ? sucursalDelAlta(lkp) : null,
    fechaAlta: lkp ? textoONulo(lkp["FechaAlta"]) : null,
    codigoPostalFiscal: lkp ? textoONulo(lkp["ZIP"]) : null,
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
    // No es cadena de conexión: es la clave que el NT compara para dejar un
    // pedido sin partida de flete (EditorPedido.cs:678, :2558). Solo se registra
    // para que `sanearMensaje` la tache si un error llegara a citarla.
    registrarSecreto(f["PassOrig"]);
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

/** `nombres`: clase PT_* (trim, mayúsculas) → ITMCLSDC de spu_FamiliasDisponibles_Grd.
 *  Sin nombre en el ERP, `nombreClase` viaja null (hueco declarado). */
export function adaptarProducto(
  f: Fila,
  nombres: ReadonlyMap<string, string> = new Map(),
): ProductoDelErp {
  const clase = texto(f["Clasificacion"]);
  return {
    sku: texto(f["SKUaux"]),
    descripcion: texto(f["DescripcionAux"]),
    clase,
    genero: textoONulo(f["Genero"]),
    color: textoONulo(f["Color"]),
    descontinuado: bandera(f["Descontinuado"]),
    permiteMC: permiteMC(f["PermiteMC"]),
    precioMaximo: numero(f["Precio"]),
    tipo: enteroONulo(f["Tipo"]),
    nombreClase: nombres.get(clase.toUpperCase()) ?? null,
  };
}

/* ── Familias · spu_FamiliasDisponibles_Grd.sql:5-16 ──────────────────────
 * ITMCLSCD (clave PT_*) + ITMCLSDC (nombre oficial) de UNITA.dbo.IV40400.
 * El SP excluye PT_CONCEPT, PT_PIN, PT_ESCOLAR y PT_BOLSAS: esas no tienen
 * nombre aquí y la plataforma las enseña con su código y marca honesta. */
export function adaptarFamilia(f: Fila): FamiliaDelErp {
  return { clase: texto(f["ITMCLSCD"]).toUpperCase(), nombre: texto(f["ITMCLSDC"]) };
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
/** Fecha del ERP a `AAAA-MM-DD`. GP usa 1900-01-01 como «sin fecha»
 *  (spu_ConsultaArticulo RS0 la manda así en toda talla sin producción
 *  programada): esa centinela, y cualquier año ≤ 1900, viajan como `null`. */
export function fechaDelErp(v: unknown): string | null {
  let iso: string | null = null;
  if (v instanceof Date) iso = Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  else if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v.trim()))
    iso = v.trim().slice(0, 10);
  if (!iso) return null;
  return Number(iso.slice(0, 4)) <= 1900 ? null : iso;
}

export function adaptarArticulo(
  sku: string,
  sucursal: string,
  existencias: Fila[],
  precios: Fila[],
  consultado: string,
  ordenes: Fila[] = [],
  /** RS2 de spu_PedidoPartida_Sel (la tabla que el NT usa para topar,
   *  ProductosPedido.cs:146-180): `Clase` y `Traspasos` por SKU de 15. */
  inventarioDelPedido: Fila[] = [],
): ArticuloDelErp {
  const delPedido = new Map(inventarioDelPedido.map((f) => [texto(f["SKU"]), f]));
  /* RS3 de spu_ConsultaArticulo: OPs abiertas por SKU de 15 (ITEMNMBR, OP,
   * Fecha, Cantidad); es lo que ProductosPedido.LlenarDetalle cuelga de cada
   * talla (ProductosPedido.cs:184-195). */
  const opsPorSku = new Map<string, { op: string; fecha: string | null; cantidad: number }[]>();
  for (const o of ordenes) {
    const s = texto(o["ITEMNMBR"]);
    const op = texto(o["OP"]);
    if (!s || !op) continue;
    const lista = opsPorSku.get(s) ?? [];
    lista.push({ op, fecha: fechaDelErp(o["Fecha"]), cantidad: numero(o["Cantidad"]) ?? 0 });
    opsPorSku.set(s, lista);
  }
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
      // v42 · columnas de spu_ConsultaArticulo.sql:39-53 (mapa-erp.md R6). Si el
      // SP no las trae, null: el hueco se declara, no se rellena con 0.
      transito: "Transito" in f ? numero(f["Transito"]) : null,
      programada: "Programada" in f ? numero(f["Programada"]) : null,
      fechaProgramada: "Fecha" in f ? fechaDelErp(f["Fecha"]) : null,
      tipo: "Tipo" in f ? numero(f["Tipo"]) : null,
      maximo: "Maximo" in f ? numero(f["Maximo"]) : null,
      muestras: "Muestras" in f ? numero(f["Muestras"]) : null,
      ops: opsPorSku.get(s) ?? [],
      // spu_PedidoPartida_Sel RS2: lo que no llega viaja null, nunca 0/false.
      traspasos: delPedido.has(s) ? (numero(delPedido.get(s)?.["Traspasos"]) ?? null) : null,
      validaExistencia:
        delPedido.has(s) && "Clase" in (delPedido.get(s) as Fila)
          ? (numero(delPedido.get(s)?.["Clase"]) ?? 0) > 0
          : null,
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

/* ── v42 · Tipos de prenda, vistas y posiciones del bordado (mapa-erp.md R10) ──
 * Columnas leídas en vivo (2026-10-05). Strings con trim; booleanos y nulos tal
 * cual (`EnListado`, `Girado`, `Ancho`, `Alto`, `Diametro` vienen null en
 * muchas filas y así viajan). */
function enteroONulo(v: unknown): number | null {
  const n = numero(v);
  return n !== null && Number.isInteger(n) ? n : null;
}
function booleanoONulo(v: unknown): boolean | null {
  if (v === null || v === undefined) return null;
  return bandera(v);
}

/** Spu_Tipos_Productos_Pedidos_Grd: Id_TipoPrenda, Descripcion, Id_Clase, SKU. */
export function adaptarTipoPrenda(f: Fila): TipoPrendaDelErp {
  return {
    skuPadre: texto(f["SKU"]).toUpperCase(),
    idTipoPrenda: numero(f["Id_TipoPrenda"]) as number,
    descripcion: texto(f["Descripcion"]),
    clase: texto(f["Id_Clase"]),
  };
}

/** Largo del SKU padre en Spu_Tipos_Productos_Pedidos_Grd (CACSMC0A22). */
export const LARGO_SKU_PADRE = 10;

/** El tipo de prenda de un SKU (padre, padre+color o completo): se busca por
 *  los primeros 10 caracteres. Si el ERP repite el padre, el primero gana y
 *  los demás se declaran. */
export function tipoPrendaDeSku(sku: string, catalogo: TipoPrendaDelErp[]): TipoPrendaDeSku {
  const padre = sku.slice(0, LARGO_SKU_PADRE);
  const [primero, ...otras] = catalogo.filter((t) => t.skuPadre === padre);
  return primero ? { ...primero, sku, otrasCoincidencias: otras } : null;
}

/** Spu_VistasClase_Lkp: Id_VistaTipoPrenda, Id_Clase, Descripcion,
 *  NombreArchivoVista, Id_TipoPrenda. */
export function adaptarVista(f: Fila): VistaDelErp {
  return {
    idVista: numero(f["Id_VistaTipoPrenda"]) as number,
    clase: texto(f["Id_Clase"]),
    descripcion: texto(f["Descripcion"]),
    archivo: texto(f["NombreArchivoVista"]),
    idTipoPrenda: numero(f["Id_TipoPrenda"]) as number,
  };
}

/** Spu_SolLogObtieneTamanoLogo: `cve_logotipo`, `descripcion`. */
export function adaptarTamanoLogo(f: Fila): TamanoLogoDelErp {
  return { clave: texto(f["cve_logotipo"]).trim(), descripcion: texto(f["descripcion"]).trim() };
}

/** spu_pvCatLogotipos_Grd: rs0 (logotipos) + rs1 (hilos, por `cve_logo`). */
export function adaptarLogotipos(rs: Fila[][]): LogotipoDelCliente[] {
  const hilos = new Map<string, { clave: string; color: string }[]>();
  for (const h of rs[1] ?? []) {
    const k = texto(h["cve_logo"]).trim();
    const l = hilos.get(k) ?? [];
    l.push({ clave: texto(h["cve_color"]).trim(), color: texto(h["color"]).trim() });
    hilos.set(k, l);
  }
  return (rs[0] ?? []).map((f) => {
    const clave = texto(f["cve_logo"]).trim();
    return {
      clave,
      descripcion: texto(f["descripcion"]).trim(),
      sucursal: texto(f["cve_sucursal"]).trim(),
      claveTamano: texto(f["cve_tamano"]).trim(),
      descripcionTamano: texto(f["DescripcionTamanio"]).trim(),
      idTamano: numero(f["IdTamano"]) ?? 0,
      idTipoLogo: numero(f["Id_TipoLogo"]) ?? 0,
      anchoCm: numero(f["AnchoX"]),
      altoCm: numero(f["AltoY"]),
      conNombre: bandera(f["ValidarNombres"]),
      girado: bandera(f["Girado"]),
      conImagen: bandera(f["ExistePNG"]),
      hilos: hilos.get(clave) ?? [],
    };
  });
}

export function adaptarRegion(f: Fila): RegionDelErp {
  return {
    idRegion: numero(f["Id_Region"]) as number,
    clase: texto(f["Id_Clase"]),
    top: numero(f["PoscTop"]),
    left: numero(f["PoscLeft"]),
    nombre: texto(f["NombreRegion"]),
  };
}

export function adaptarPosicion(f: Fila): PosicionDelErp {
  return {
    idPosicion: numero(f["Id_PosicionPrenda"]) as number,
    lin: texto(f["Lin"]),
    subLin: texto(f["SubLin"]),
    clave: texto(f["ClavePosic"]),
    descripcion: texto(f["descr"]),
    idRegion: enteroONulo(f["Id_Region"]),
    clase: texto(f["Id_Clase"]),
    idTipoPrenda: enteroONulo(f["Id_TipoPrenda"]),
    tipoPrenda: textoONulo(f["TipoPrenda"]),
    enListado: numero(f["EnListado"]),
    girado: booleanoONulo(f["Girado"]),
  };
}

export function adaptarMedida(f: Fila): MedidaDelErp {
  return {
    idTipoPrenda: enteroONulo(f["Id_TipoPrenda"]),
    clase: texto(f["Id_Clase"]),
    clave: texto(f["ClavePosic"]),
    lin: texto(f["Lin"]),
    subLin: texto(f["SubLin"]),
    cDiametro: textoONulo(f["C_Diametro"]),
    vDiametro: textoONulo(f["V_Diametro"]),
    estatus: numero(f["Estatus"]),
    girado: booleanoONulo(f["Girado"]),
    talla: texto(f["Talla"]),
    ancho: numero(f["Ancho"]),
    alto: numero(f["Alto"]),
    diametro: numero(f["Diametro"]),
  };
}

/** Spu_RegionesPrendaPosic_Sel devuelve 3 result sets; cada uno se reconoce
 *  por una columna propia (no por su orden). */
export function adaptarPosiciones(rs: Fila[][]): PosicionesDelErp {
  return {
    regiones: tablaCon(rs, "NombreRegion").map(adaptarRegion),
    posiciones: tablaCon(rs, "Id_PosicionPrenda").map(adaptarPosicion),
    medidas: tablaCon(rs, "Talla").map(adaptarMedida),
  };
}

/** Una fila del grid de «agregar posiciones» (spu_Posiciones_Grd, rs0). */
export function adaptarPosicionAgregada(f: Fila): PosicionAgregadaDelErp {
  return {
    lin: texto(f["cve_linea"]),
    subLin: texto(f["cve_sublinea"]),
    clave: texto(f["posc"]),
    descripcion: texto(f["descr"]),
    agregado: numero(f["Agregado"]) ?? 0,
  };
}
