import {
  catalogoDeListas,
  claveDeCliente,
  clienteEncontrado,
  detalleDeCliente,
  entradaBusquedaClientes,
  entradaPrecios,
  listasDelCliente,
  paginaDeClientes,
  preciosDelModelo,
  TOPE_BUSQUEDA,
  type ClienteEncontrado,
  type ListasDelCliente,
  type PrecioPorTalla,
  type TipoDeCliente,
} from "@/lib/erp/api-v1/clientes";
import {
  consultorCatalogo,
  type ConsultaSql,
  type Consultor,
  type FilaSql,
} from "./consultar-catalogo";
import { ErrorDeApi, type Ruta } from "./rutas";
import { ErrorDeRed } from "./sql";

/* API v1 · CLIENTES, LISTAS Y PRECIOS · SELECT parametrizados, solo lectura.
 *
 * Reemplaza a `spu_pvuClientes_Lkp`, que hace `LIKE '%q%'` sin TOP sobre
 * RM00101 (~830 000 filas) y devuelve RFC, correo y teléfono. Aquí:
 *  1. clave exacta (PK) + prefijo de nombre (índice AK2RM00101), TOP 21;
 *  2. sólo si hubo < 20, «contiene» como respaldo (5 s; si se pasa, se
 *     devuelve lo del paso 1 y se anota en la bitácora, sin datos);
 *  3. la sucursal de la llave primero (`SALSTERR`), como el `order by 8 desc`
 *     del SP; sólo campos mínimos.
 * Medido en vivo (VPN, 2026-10-07): ver `MEDIDO_MS`.
 *
 * Las listas siguen al guardado del NT (`spu_Pedidos_Ins_Upd`, definición
 * viva): :173 CUSTPRIORITY → :175 fncClasifCli (con subtotal 0: aquí no hay
 * pedido) → :177-181 Torreón sin RFC autorizado = 19 → :183 CATALOGO = 20;
 * :366 PLATINO sólo FORTLAUDER/PRUEBAS; :432 DISTRIBUID exige 20; :439
 * MAYOREO exige 19 o 20. El combo de la sucursal es `spu_ListaPrecio_Lkp`.
 * Diferencia con `src/lib/erp/listas-del-cliente.ts`: allí NO se aplica
 * fncClasifCli (las ventas de 6 meses pueden subir a 19/20); aquí sí.
 */

/** ms medidos una vez en vivo por la VPN el 2026-10-07 (incluye red). */
export const MEDIDO_MS = {
  buscar_prefijo: 189, // 189–371 ms (TOP 21, clave exacta + AK2)
  buscar_contiene: 1156, // 1 047–1 156 ms; sólo corre si el prefijo dio < 20
  detalle: 46,
  listas_cliente: 73, // incluye fncClasifCli (ventas de 6 meses)
  listas: 45, // 423 ms en frío
  precios: 58, // modelo de 10; 51 ms con 13
} as const;

const TIMEOUT_BUSQUEDA_MS = 5_000;
const TIMEOUT_MS = 10_000;

let consultorPropio: Consultor | null = null;
/** El router o una eval inyectan el consultor; sin inyección se comparte el
 *  del catálogo (mismo pool, misma guarda de SELECT con TOP). */
export function configurarConsultorClientes(c: Consultor | null): void {
  consultorPropio = c;
}
const consultor = async (): Promise<Consultor> => consultorPropio ?? consultorCatalogo();

const q = async (c: ConsultaSql): Promise<FilaSql[]> => (await consultor())(c);

const txt = (v: unknown): string => (v == null ? "" : String(v).trim());
const txtONull = (v: unknown): string | null => txt(v) || null;
const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);

export function tipoPorPrioridad(prioridad: number): TipoDeCliente {
  if (prioridad === 20) return "Distribuidor";
  if (prioridad === 19) return "Mayoreo";
  return "Menudeo";
}

/** `XAX…000`: lo justo para reconocerlo de vista, nunca el RFC completo. */
export function enmascararRfc(rfc: unknown): string | null {
  const r = txt(rfc).toUpperCase();
  if (!r) return null;
  if (r.length <= 6) return "…";
  return `${r.slice(0, 3)}…${r.slice(-3)}`;
}

/** Escapa los comodines de LIKE: el texto del usuario nunca es patrón. */
export const escaparLike = (s: string): string => s.replace(/[[%_]/g, (m) => `[${m}]`);

// ─── Búsqueda ───────────────────────────────────────────────────────────────

const COLUMNAS_BUSQUEDA = `r.CUSTNMBR AS clave, r.CUSTNAME AS nombre, r.CUSTPRIORITY AS prioridad,
  d.ListaPrecio AS listaPreferida, CASE WHEN r.SALSTERR = @suc THEN 1 ELSE 0 END AS propia`;

export const SQL_BUSCAR_PREFIJO = `SELECT TOP 21 ${COLUMNAS_BUSQUEDA},
  CASE WHEN r.CUSTNMBR = @q THEN 0 ELSE 1 END AS rango
FROM UNITA..RM00101 r LEFT JOIN pvcatclientes d ON d.id_cte = r.CUSTNMBR
WHERE r.HOLD = 0 AND (r.CUSTNMBR = @q OR r.CUSTNAME LIKE @prefijo)
ORDER BY rango, propia DESC, r.CUSTNAME`;

export const SQL_BUSCAR_CONTIENE = `SELECT TOP 21 ${COLUMNAS_BUSQUEDA}
FROM UNITA..RM00101 r LEFT JOIN pvcatclientes d ON d.id_cte = r.CUSTNMBR
WHERE r.HOLD = 0 AND r.CUSTNAME LIKE @contiene AND r.CUSTNAME NOT LIKE @prefijo AND r.CUSTNMBR <> @q
ORDER BY propia DESC, r.CUSTNAME`;

const aEncontrado = (f: FilaSql): ClienteEncontrado =>
  clienteEncontrado.parse({
    clave: txt(f["clave"]),
    nombre: txt(f["nombre"]),
    tipo: tipoPorPrioridad(num(f["prioridad"])),
    listaPreferida: txtONull(f["listaPreferida"]),
  });

export async function buscarClientes(texto: string, sucursal: string) {
  const { q: limpio } = entradaBusquedaClientes.parse({ q: texto });
  const t = limpio.toUpperCase();
  const parametros = [
    { nombre: "q", tipo: "varchar" as const, largo: 60, valor: t },
    { nombre: "prefijo", tipo: "varchar" as const, largo: 70, valor: `${escaparLike(t)}%` },
    { nombre: "suc", tipo: "varchar" as const, largo: 20, valor: sucursal },
  ];
  const filas = await q({
    nombre: "clientes_buscar_prefijo",
    texto: SQL_BUSCAR_PREFIJO,
    parametros,
    timeoutMs: TIMEOUT_BUSQUEDA_MS,
  });
  if (filas.length < TOPE_BUSQUEDA) {
    try {
      const resp = await q({
        nombre: "clientes_buscar_contiene",
        texto: SQL_BUSCAR_CONTIENE,
        parametros: [
          ...parametros,
          { nombre: "contiene", tipo: "varchar", largo: 130, valor: `%${escaparLike(t)}%` },
        ],
        timeoutMs: TIMEOUT_BUSQUEDA_MS,
      });
      filas.push(...resp);
    } catch (e) {
      // El respaldo es opcional: si el ERP tarda, basta con exacta + prefijo.
      if (!(e instanceof ErrorDeRed)) throw e;
      console.warn("[api-v1] clientes_buscar_contiene excedió el tiempo; sólo prefijo");
    }
  }
  const vistos = new Set<string>();
  const unicas = filas.filter((f) => {
    const k = txt(f["clave"]);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  const datos = unicas.slice(0, TOPE_BUSQUEDA).map(aEncontrado);
  return paginaDeClientes.parse({ datos, total: datos.length, mas: unicas.length > TOPE_BUSQUEDA });
}

// ─── Detalle ────────────────────────────────────────────────────────────────

/** Las 11 columnas de `spu_pvuClientes_Sel` + ListaPrecio + SALSTERR. */
export const SQL_DETALLE = `SELECT TOP 1 r.CUSTNAME, r.CUSTNMBR, r.TXRGNNUM, r.SLPRSNID, r.PYMTRMID, r.HOLD,
  r.CNTCPRSN, d.pagina AS C_USOCFDI, ISNULL(d.regimen, 0) AS regimen, r.CUSTPRIORITY,
  d.ListaPrecio, r.SALSTERR
FROM UNITA..RM00101 r LEFT JOIN pvcatclientes d ON d.id_cte = r.CUSTNMBR
WHERE r.CUSTNMBR = @clave`;

export async function detalleCliente(clave: string) {
  const c = claveDeCliente.parse(clave);
  const [f] = await q({
    nombre: "clientes_detalle",
    texto: SQL_DETALLE,
    parametros: [{ nombre: "clave", tipo: "varchar", largo: 15, valor: c }],
    timeoutMs: TIMEOUT_MS,
  });
  if (!f) throw new ErrorDeApi(404, "no_encontrado", "No existe un cliente con esa clave");
  const prioridad = num(f["CUSTPRIORITY"]);
  return detalleDeCliente.parse({
    clave: txt(f["CUSTNMBR"]),
    nombre: txt(f["CUSTNAME"]),
    rfcEnmascarado: enmascararRfc(f["TXRGNNUM"]),
    vendedor: txtONull(f["SLPRSNID"]),
    condicionDePago: txtONull(f["PYMTRMID"]),
    retenido: num(f["HOLD"]) === 1 || f["HOLD"] === true,
    contacto: txtONull(f["CNTCPRSN"]),
    usoCfdi: txtONull(f["C_USOCFDI"]),
    regimen: num(f["regimen"]),
    tipo: tipoPorPrioridad(prioridad),
    prioridad,
    listaPreferida: txtONull(f["ListaPrecio"]),
    sucursal: txtONull(f["SALSTERR"]),
  });
}

// ─── Listas del cliente ─────────────────────────────────────────────────────

export const SQL_CLASIFICACION = `SELECT TOP 1 r.CUSTPRIORITY AS prioridadGp, c.TipoCliente AS prioridadClasif,
  RTRIM(r.CUSTNMBR) AS claveGp, RTRIM(r.CUSTNAME) AS nombreGp,
  (SELECT COUNT(a.DexDist) FROM pvDistRFCs a INNER JOIN pvDistribuidor b
     ON b.DexDist = a.DexDist AND b.qAutoriza = 'X' WHERE a.Clave = r.CUSTNMBR) AS rfcAutorizados,
  d.ListaPrecio AS listaPreferida,
  (SELECT COUNT(p.Sucursal) FROM pvListaPrecioPla p WHERE p.Sucursal = @suc) AS sucursalPla,
  (SELECT SUM(CASE WHEN v.tipo_docto = 'N' THEN v.subtotal * -1 ELSE v.subtotal END) FROM pvventas v WITH (NOLOCK)
     WHERE v.id_cte = r.CUSTNMBR AND v.fecha BETWEEN DATEADD(MM, -6, GETDATE()) AND GETDATE()
       AND v.tipo_fac NOT IN ('G', 'I')) AS ventasPropias
FROM UNITA..RM00101 r
LEFT JOIN pvcatclientes d ON d.id_cte = r.CUSTNMBR
OUTER APPLY dbo.fncClasifCli(r.CUSTNMBR, 0, r.CUSTPRIORITY) c
WHERE r.CUSTNMBR = @clave`;

/** La misma clasificación con el subtotal del pedido en `fncClasifCli` (como
 *  `spu_Pedidos_Ins_Upd:180-182` al guardar). `@monto` = 0 cuando aún no hay pedido. */
export const SQL_CLASIFICACION_CON_MONTO = SQL_CLASIFICACION.replace(
  "fncClasifCli(r.CUSTNMBR, 0, r.CUSTPRIORITY)",
  "fncClasifCli(r.CUSTNMBR, @monto, r.CUSTPRIORITY)",
);

/* DISTRIBUIDOR POR SUS COMPRAS (Diego, 2026-12-28: «debe de dejarme levantar el
 * pedido si ese cliente SÍ es distribuidor, con base en sus compras de los
 * últimos 6 meses, así de fácil»).
 *
 * Causa raíz medida en vivo el 28-dic: `fncClasifCli` devuelve la prioridad tal
 * cual, SIN contar compras, cuando el RFC es el genérico XAXX010101000. Ocho de
 * los diez primeros clientes con más de $50,000 propios en 6 meses tenían RFC
 * genérico y salían con prioridad 0: la hoja «Ventas acumuladas» decía «ya
 * alcanza DISTRIBUIDOR» y los tres candados (pantalla, servidor, bridge) lo
 * rechazaban. `Usp_InsPedidoPv` no tiene candado de lista: sólo los nuestros.
 *
 * Regla: además de `fncClasifCli`, cuentan las compras PROPIAS de esa clave en 6
 * meses (misma fórmula: notas de crédito restan, sin facturas G ni I) más el
 * subtotal del pedido: ≥ 50 000 → 20, ≥ 35 000 → 19. Sólo sube; nunca baja lo que
 * diga el ERP. El candado de RFC autorizado de Torreón se sigue aplicando. */
/* Las cuentas GENÉRICAS de mostrador no suben por compras: juntan a cientos de
 * clientes de paso (medido el 28-dic: 1-EJE «CLIENTE MOSTRADOR EJERCITO» 3 028
 * ventas y $2 M en 6 meses; así las ~80 de las sucursales). Por eso el ERP no
 * suma compras con RFC genérico. Se reconocen por cómo las nombra el ERP: clave
 * «1-…» o «MOST…», nombre con MOSTRADOR / GENERICO / SIN RFC / CLIENTES NUEVOS /
 * A QUIEN CORRESPONDA, o nombre igual a la clave (CLIENTEPRV, 1-CUE). */
export function esCuentaDeMostrador(
  clave: string | null | undefined,
  nombre: string | null | undefined,
): boolean {
  const c = (clave ?? "").trim().toUpperCase();
  const n = (nombre ?? "")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!c) return true;
  if (/^1-/.test(c) || /^MOST/.test(c)) return true;
  if (!n || n === c) return true;
  return /MOSTRADOR|GENERICO|SIN RFC|^CLIENTES? NUEVOS?|^A QUIEN CORRESPONDA|PUBLICO EN GENERAL/.test(
    n,
  );
}

export const UMBRAL_DISTRIBUIDOR = 50_000;
export const UMBRAL_MAYOREO = 35_000;
export function prioridadPorCompras(
  ventasPropias: number | null | undefined,
  monto = 0,
): 0 | 19 | 20 {
  const total = (Number(ventasPropias) || 0) + (Number.isFinite(monto) && monto > 0 ? monto : 0);
  return total >= UMBRAL_DISTRIBUIDOR ? 20 : total >= UMBRAL_MAYOREO ? 19 : 0;
}

/** Las listas con precio en IV00108 (lo que `spu_ListaPrecio_Lkp` recorre con
 *  DISTINCT), resuelto sobre IV40800 con EXISTS para no barrer IV00108. */
export const SQL_LISTAS = `SELECT TOP 50 l.PRCLEVEL AS clave, l.DSCRIPTN AS descripcion, o.orden,
  CASE WHEN EXISTS (SELECT 1 FROM UNITA..IV00108 b WHERE b.PRCLEVEL = l.PRCLEVEL) THEN 1 ELSE 0 END AS conPrecio
FROM UNITA..IV40800 l LEFT JOIN pvOrdenLista o ON o.Lista = l.PRCLEVEL
ORDER BY CASE WHEN o.orden IS NULL THEN 1 ELSE 0 END, o.orden, l.PRCLEVEL`;

const SUCURSALES_PLATINO = ["FORTLAUDER", "PRUEBAS"]; // :366
const SUCURSALES_RFC_AUTORIZADO = ["TORREON", "CTORREON2"]; // :177

export type EntradaDecision = {
  sucursal: string;
  /** Listas con precio en IV00108, en orden de `pvOrdenLista`. */
  listasConPrecio: string[];
  /** ¿La sucursal está en `pvListaPrecioPla`? */
  sucursalPla: boolean;
  prioridadGp: number;
  /** `fncClasifCli(clave, 0, CUSTPRIORITY)`; null si la función no contestó. */
  prioridadClasif: number | null;
  rfcAutorizados: number;
  listaPreferida: string | null;
  /** Compras propias de 6 meses (ver `prioridadPorCompras`); null = sin dato. */
  ventasPropias?: number | null;
  /** Subtotal del pedido en curso; 0 si aún no hay. */
  monto?: number;
  /** Cuenta genérica de mostrador (`esCuentaDeMostrador`): no sube por compras. */
  cuentaDeMostrador?: boolean;
};

/** La regla pura: combo de la sucursal ∩ candados del guardado. */
export function decidirListas(e: EntradaDecision): ListasDelCliente {
  const suc = e.sucursal.trim().toUpperCase();
  let p: number = Math.max(
    e.prioridadClasif ?? e.prioridadGp, // :173-175
    e.cuentaDeMostrador ? 0 : prioridadPorCompras(e.ventasPropias, e.monto),
  );
  if (SUCURSALES_RFC_AUTORIZADO.includes(suc) && p === 20 && e.rfcAutorizados === 0) p = 19; // :177-181
  if (suc === "CATALOGO") p = 20; // :183-184
  const motivos: Record<string, string> = {};
  const habilitadas: string[] = [];
  for (const lista of e.listasConPrecio) {
    // spu_ListaPrecio_Lkp:6-13 — lo que el combo de la sucursal ofrece.
    if (suc === "OUTLET" && lista !== "APROMOCION" && lista !== "MENUDEO") {
      motivos[lista] = "Outlet sólo vende menudeo y promoción (spu_ListaPrecio_Lkp)";
      continue;
    }
    if (suc !== "OUTLET" && !e.sucursalPla && (lista === "PLATINO" || lista === "FLDISTRIBU")) {
      motivos[lista] = "La sucursal no está en pvListaPrecioPla (spu_ListaPrecio_Lkp)";
      continue;
    }
    // spu_Pedidos_Ins_Upd — candados al guardar.
    if (lista === "PLATINO" && !SUCURSALES_PLATINO.includes(suc)) {
      motivos[lista] = "PLATINO sólo se guarda en FORTLAUDER y PRUEBAS (spu_Pedidos_Ins_Upd:366)";
      continue;
    }
    if (lista === "DISTRIBUID" && p !== 20) {
      motivos[lista] =
        e.prioridadGp === 20 || e.prioridadClasif === 20
          ? "Distribuidor sin RFC autorizado en esta sucursal (spu_Pedidos_Ins_Upd:177-181, :432)"
          : "Requiere cliente distribuidor, prioridad 20 (spu_Pedidos_Ins_Upd:432)";
      continue;
    }
    if (lista === "MAYOREO" && p !== 19 && p !== 20) {
      motivos[lista] = "Requiere cliente mayoreo, prioridad 19 o 20 (spu_Pedidos_Ins_Upd:439)";
      continue;
    }
    habilitadas.push(lista);
  }
  const pref = e.listaPreferida?.trim().toUpperCase() ?? "";
  const preferida = pref && habilitadas.includes(pref) ? pref : "MENUDEO";
  return listasDelCliente.parse({ sucursal: suc, prioridad: p, habilitadas, preferida, motivos });
}

async function leerListas(): Promise<FilaSql[]> {
  return q({ nombre: "listas_catalogo", texto: SQL_LISTAS, parametros: [], timeoutMs: TIMEOUT_MS });
}

export async function listasDeCliente(clave: string, sucursal: string, montoCrudo?: string | null) {
  const c = claveDeCliente.parse(clave);
  const m = Number(montoCrudo);
  /* Pesos enteros hacia abajo (el consultor sólo maneja varchar e int): nunca
   * sube a nadie por centavos. */
  const monto = Number.isFinite(m) && m > 0 && m < 100_000_000 ? Math.floor(m) : 0;
  const [f] = await q({
    nombre: "clientes_clasificacion",
    texto: SQL_CLASIFICACION_CON_MONTO,
    parametros: [
      { nombre: "clave", tipo: "varchar", largo: 15, valor: c },
      { nombre: "suc", tipo: "varchar", largo: 20, valor: sucursal },
      { nombre: "monto", tipo: "int", valor: monto },
    ],
    timeoutMs: TIMEOUT_MS,
  });
  if (!f) throw new ErrorDeApi(404, "no_encontrado", "No existe un cliente con esa clave");
  const listas = await leerListas();
  return decidirListas({
    sucursal,
    listasConPrecio: listas.filter((l) => num(l["conPrecio"]) === 1).map((l) => txt(l["clave"])),
    sucursalPla: num(f["sucursalPla"]) > 0,
    prioridadGp: num(f["prioridadGp"]),
    prioridadClasif: f["prioridadClasif"] == null ? null : num(f["prioridadClasif"]),
    rfcAutorizados: num(f["rfcAutorizados"]),
    listaPreferida: txtONull(f["listaPreferida"]),
    ventasPropias: f["ventasPropias"] == null ? null : num(f["ventasPropias"]),
    monto,
    cuentaDeMostrador: esCuentaDeMostrador(txtONull(f["claveGp"]), txtONull(f["nombreGp"])),
  });
}

export async function catalogoListas() {
  const filas = await leerListas();
  return catalogoDeListas.parse({
    datos: filas.map((l) => ({
      clave: txt(l["clave"]),
      descripcion: txt(l["descripcion"]),
      orden: l["orden"] == null ? null : num(l["orden"]),
      conPrecio: num(l["conPrecio"]) === 1,
    })),
  });
}

// ─── Precios ────────────────────────────────────────────────────────────────

/** El ERP NO recalcula el precio al guardar (`spu_Pedidos_Ins_Upd:253`
 *  comentada): este precio es el que se cobra. */
export const SQL_PRECIOS = `SELECT TOP 3000 b.ITEMNMBR, b.UOMPRICE, i.ITEMTYPE, i.ITEMDESC
FROM UNITA..IV00108 b JOIN UNITA..IV00101 i ON i.ITEMNMBR = b.ITEMNMBR
WHERE b.CURNCYID = 'MXP' AND b.UOMPRICE > 0 AND LEFT(b.ITEMNMBR, LEN(@m)) = @m AND b.PRCLEVEL = @l
ORDER BY b.ITEMNMBR`;

/** «CHAMARRA … POL-AZUL MARINO-XL» → «AZUL MARINO». */
export function colorDeDescripcion(desc: string): string | null {
  const partes = desc.trim().split("-");
  return partes.length >= 3 ? (partes[partes.length - 2]?.trim() ?? null) || null : null;
}

export function aPrecio(f: FilaSql): PrecioPorTalla {
  const sku = txt(f["ITEMNMBR"]);
  return {
    sku,
    color: sku.slice(10, 13),
    colorNombre: colorDeDescripcion(txt(f["ITEMDESC"])),
    talla: sku.slice(13).trim(),
    precio: Math.round(num(f["UOMPRICE"]) * 100) / 100,
    vigente: num(f["ITEMTYPE"]) === 1,
  };
}

export async function preciosDeModelo(modelo: string | null, lista: string | null) {
  const e = entradaPrecios.parse({ modelo: modelo ?? "", lista: lista ?? "" });
  const filas = await q({
    nombre: "precios_modelo",
    texto: SQL_PRECIOS,
    parametros: [
      { nombre: "m", tipo: "varchar", largo: 13, valor: e.modelo },
      { nombre: "l", tipo: "varchar", largo: 11, valor: e.lista },
    ],
    timeoutMs: TIMEOUT_MS,
  });
  const todas = filas.map(aPrecio);
  return preciosDelModelo.parse({
    modelo: e.modelo,
    lista: e.lista,
    moneda: "MXP",
    precios: todas.filter((p) => p.vigente),
    descontinuadas: todas.filter((p) => !p.vigente),
  });
}

// ─── Rutas ──────────────────────────────────────────────────────────────────

export const rutas: Ruta[] = [
  {
    plantilla: "/clientes",
    scope: "clientes:buscar",
    ttlMs: 0, // clientes nunca a caché ni a snapshot
    manejar: (ctx) => buscarClientes(ctx.query.get("q") ?? "", ctx.sucursal),
  },
  {
    plantilla: "/clientes/:clave",
    scope: "clientes:leer",
    ttlMs: 0,
    manejar: (ctx) => detalleCliente(ctx.params["clave"] ?? ""),
  },
  {
    plantilla: "/clientes/:clave/listas",
    scope: "listas:leer",
    ttlMs: 0,
    manejar: (ctx) =>
      listasDeCliente(ctx.params["clave"] ?? "", ctx.sucursal, ctx.query.get("monto")),
  },
  {
    plantilla: "/listas",
    scope: "listas:leer",
    ttlMs: 60 * 60_000,
    manejar: () => catalogoListas(),
  },
  {
    plantilla: "/precios",
    scope: "precios:leer",
    ttlMs: 10 * 60_000,
    manejar: (ctx) => preciosDeModelo(ctx.query.get("modelo"), ctx.query.get("lista")),
  },
];
