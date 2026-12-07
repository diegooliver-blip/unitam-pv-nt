import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import {
  ClaseArticulo,
  DetalleDelModelo,
  ExistenciaEnSucursal,
  Familia,
  Hilo,
  ModeloResumen,
  Sku13,
  Sucursal,
  type TallaDelModelo,
} from "@/lib/erp/api-v1/catalogo";
import { consultorCatalogo, type ConsultaSql } from "./consultar-catalogo";
import { ErrorDeApi, type Peticion, type Ruta } from "./rutas";

/* API v1 · CATÁLOGO, EXISTENCIAS, SUCURSALES E HILOS.
 *
 * Cada consulta es el SELECT equivalente de un SP del ERP (definiciones leídas
 * de sys.sql_modules el 2026-10-07), sin EXEC, sin #temp, con TOP y timeout:
 *  - /catalogo/familias        ← spu_FamiliasDisponibles_Grd
 *  - /catalogo/modelos         ← spu_Productos_Pedidos_Grd @Modulo=0 (+ tallas ITEMTYPE=1)
 *  - /catalogo/modelos/:sku13  ← spu_ConsultaArticulo (resultados 1 y 2), IVA de la sucursal (tasaIvaDeSucursal = TaxSchid → TX00201)
 *  - /existencias/:sku13       ← Spu_ExistenciaxSuc (resultado 1)
 *  - /sucursales               ← spu_pvCatSucursal_Lkp SIN su columna de contraseña
 *  - /hilos                    ← pvcatcolor activo = 1, orden por nombre (AccionesLogotipos.cs:851-853)
 *  - /textos/letras            ← spu_pvCatLetras_Lkp (status='S') + Usp_ObtieneCatLetrasTam (pvletrasTamanio)
 *  - /textos/ancho-posicion?sku10&posicion&talla
 *                              ← el subSELECT de Usp_ObtieneCaracteresTextosPrendas (Ancho ?? Diametro ?? 13)
 * Los #temp de los SP (#ValidaExi = sucursal en conteo físico, #SolTra =
 * traspasos A/E1, #Plan = fncPlaneado) se vuelven EXISTS / subconsulta / OUTER APPLY.
 */

const MIN = 60_000;

// ── Consultas (texto fijo; todo valor entra por @parámetro) ───────────────

export const SQL_FAMILIAS = `SELECT TOP 200 RTRIM(ITMCLSCD) AS clase, RTRIM(ITMCLSDC) AS descripcion
FROM UNITA.dbo.IV40400
WHERE ITMCLSCD LIKE 'PT_%' AND ITMCLSCD <> 'PT_CONCEPT' AND ITMCLSCD <> 'PT_PIN'
  AND ITMCLSCD <> 'PT_ESCOLAR' AND ITMCLSCD <> 'PT_BOLSAS'
ORDER BY ITMCLSCD`;

/** @clase = '' ⇒ todas. HAVING sobre MAX(ITMCLSCD), igual que la columna Clasificacion del SP. */
export const SQL_MODELOS = `SELECT TOP 3000 SUBSTRING(iv.ITEMNMBR, 1, 13) AS sku13,
  SUBSTRING(iv.ITEMDESC, 1, LEN(RTRIM(iv.ITEMDESC)) - 3) AS descripcion,
  RTRIM(MAX(iv.ITMCLSCD)) AS clase,
  MAX(prc.UOMPRICE) AS precio,
  CAST(CASE WHEN MIN(iv.ITEMTYPE) = 2 THEN 1 ELSE 0 END AS bit) AS descontinuado,
  CASE MAX(SUBSTRING(iv.ITEMNMBR, 13, 1)) WHEN 'D' THEN 'Dama' WHEN 'C' THEN 'Caballero' ELSE 'Unisex' END AS genero,
  RTRIM(MAX(col.DSCRIPTN)) AS color,
  COUNT(DISTINCT CASE WHEN iv.ITEMTYPE = 1 THEN SUBSTRING(iv.ITEMNMBR, 14, 2) END) AS tallasVigentes
FROM UNITA..IV00101 iv
INNER JOIN UNITA..IV00108 prc ON iv.ITEMNMBR = prc.ITEMNMBR
LEFT OUTER JOIN UNITA..sol_gck00160 col ON col.COLOR = SUBSTRING(iv.ITEMNMBR, 11, 2)
WHERE iv.ITMCLSCD LIKE 'PT_%' AND iv.ITEMTYPE IN (1, 2, 5)
  AND (RTRIM(iv.ITMCLSCD) NOT IN ('PT_ESCOLAR', 'PT_CONCEPT')
       OR (RTRIM(iv.ITMCLSCD) IN ('PT_CONCEPT') AND iv.ITEMNMBR = 'FOTOBOPROPCLIST'))
  AND LEN(LTRIM(RTRIM(iv.ITEMNMBR))) > 10
GROUP BY SUBSTRING(iv.ITEMNMBR, 1, 13), SUBSTRING(iv.ITEMDESC, 1, LEN(RTRIM(iv.ITEMDESC)) - 3), SUBSTRING(iv.ITEMNMBR, 1, 10)
HAVING (MAX(prc.UOMPRICE) > 0 OR MAX(iv.ITEMNMBR) LIKE '%PROPCLI%')
  AND (@clase = '' OR RTRIM(MAX(iv.ITMCLSCD)) = @clase)
ORDER BY SUBSTRING(iv.ITEMDESC, 1, LEN(RTRIM(iv.ITEMDESC)) - 3)`;

/** Resultado 1 de spu_ConsultaArticulo: por talla, almacenes de la sucursal (pvcatsucursal). */
export const SQL_TALLAS = `SELECT TOP 60 RTRIM(a.ITEMNMBR) AS sku, SUBSTRING(a.ITEMNMBR, 14, 2) AS talla,
  ISNULL(c.Orden, 0) AS orden, d.ITEMTYPE AS tipo,
  SUBSTRING(d.ITEMDESC, 1, LEN(RTRIM(d.ITEMDESC)) - 3) AS descripcion,
  CAST(CASE WHEN EXISTS (SELECT 1 FROM pvConteExist ce INNER JOIN UNITA..IV10301 k ON k.LOCNCODE = s.almacengp
                         WHERE ce.Sucursal = s.cve_sucursal AND k.ITEMNMBR = a.ITEMNMBR) THEN 1 ELSE 0 END AS bit) AS enConteo,
  (a.QTYONHND - a.ATYALLOC) AS tienda,
  (b.QTYONHND - b.ATYALLOC) AS almacen,
  ISNULL(f.QTYONHND - f.ATYALLOC, 0) AS transito,
  ISNULL(g.QTYONHND - g.ATYALLOC, 0) AS muestras,
  ISNULL(x.Cantidad, 0) AS programada, x.Fecha AS fechaProgramada
FROM pvcatsucursal s
INNER JOIN UNITA..IV00102 a ON a.LOCNCODE = s.almacengp
INNER JOIN UNITA..IV00102 b ON b.ITEMNMBR = a.ITEMNMBR AND b.LOCNCODE = 'ALM PT'
INNER JOIN UNITA..IV00102 f ON f.ITEMNMBR = a.ITEMNMBR AND f.LOCNCODE = s.alm_transito
INNER JOIN UNITA..IV00102 g ON g.ITEMNMBR = a.ITEMNMBR AND g.LOCNCODE = s.alm_muestras
INNER JOIN UNITA..IV00101 d ON d.ITEMNMBR = a.ITEMNMBR
LEFT OUTER JOIN pvTallasOrder c ON c.Talla = SUBSTRING(a.ITEMNMBR, 14, 2)
OUTER APPLY (SELECT TOP 1 p.Cantidad, p.Fecha FROM dbo.fncPlaneado(a.ITEMNMBR) p) x
WHERE s.cve_sucursal = @sucursal AND a.ITEMNMBR LIKE @sku13 + '%' AND SUBSTRING(a.ITEMNMBR, 1, 13) = @sku13
ORDER BY orden, talla`;

/** Resultado 2 de spu_ConsultaArticulo (rama no-OUTLET), sin multiplicar por IVA: eso va en TS con la tasa de la sucursal. */
export const SQL_PRECIOS = `SELECT TOP 600 SUBSTRING(a.ITEMNMBR, 14, 2) AS talla,
  CASE a.PRCLEVEL WHEN 'MENUD CALZ' THEN 'MENUDEO' WHEN 'MAYOR CALZ' THEN 'MAYOREO' WHEN 'DISTR CALZ' THEN 'DISTRIBUID'
    WHEN 'MEDMA CALZ' THEN 'MED MAYORE' ELSE RTRIM(a.PRCLEVEL) END AS lista,
  MAX(a.UOMPRICE) AS precio, MAX(b.Orden) AS ordenLista, MAX(ISNULL(c.Orden, 0)) AS ordenTalla
FROM UNITA..IV00108 a
INNER JOIN pvOrdenLista b ON b.Lista = a.PRCLEVEL
LEFT OUTER JOIN pvTallasOrder c ON c.Talla = SUBSTRING(a.ITEMNMBR, 14, 2)
WHERE a.ITEMNMBR LIKE @sku13 + '%' AND SUBSTRING(a.ITEMNMBR, 1, 13) = @sku13 AND a.PRCLEVEL NOT IN ('MAYOREO PL')
GROUP BY SUBSTRING(a.ITEMNMBR, 14, 2),
  CASE a.PRCLEVEL WHEN 'MENUD CALZ' THEN 'MENUDEO' WHEN 'MAYOR CALZ' THEN 'MAYOREO' WHEN 'DISTR CALZ' THEN 'DISTRIBUID'
    WHEN 'MEDMA CALZ' THEN 'MED MAYORE' ELSE RTRIM(a.PRCLEVEL) END
ORDER BY ordenTalla, talla, ordenLista`;

/** Resultado 1 de Spu_ExistenciaxSuc, en tres SELECT que se cruzan en TS: en una sola
 *  consulta (CTE o EXISTS correlacionado) el optimizador repetía IV10301 por renglón y
 *  tardaba 20 s; por separado son < 100 ms cada uno (medido 2026-10-07). */
export const SQL_EXISTENCIAS = `SELECT TOP 3000 RTRIM(a.ITEMNMBR) AS sku, RTRIM(e.cve_sucursal) AS sucursal, RTRIM(e.sucursal) AS nombreSucursal,
  RTRIM(a.LOCNCODE) AS almacen, a.QTYONHND AS existencia, a.ATYALLOC AS asignadoErp
FROM UNITA..IV00102 a
INNER JOIN UNITA..IV00101 b ON a.ITEMNMBR = b.ITEMNMBR
INNER JOIN UNITAM..pvcatsucursal e ON e.almacengp = a.LOCNCODE
WHERE (a.LOCNCODE = 'ALM PT' OR a.LOCNCODE LIKE 'C-%') AND LEN(a.ITEMNMBR) = 15 AND a.QTYONHND > 0
  AND a.ITEMNMBR LIKE @sku13 + '%'
ORDER BY sku, nombreSucursal`;

/** #ValidaExi de Spu_ExistenciaxSuc: sucursal en conteo físico (pvConteExist) con el SKU contado, sin conteos INV. */
export const SQL_EXISTENCIAS_CONTEO = `SELECT DISTINCT TOP 3000 RTRIM(ce.Sucursal) AS sucursal, RTRIM(k.ITEMNMBR) AS sku
FROM pvConteExist ce
INNER JOIN pvcatsucursal cs ON cs.cve_sucursal = ce.Sucursal
INNER JOIN UNITA..IV10301 k ON k.LOCNCODE = cs.almacengp AND SUBSTRING(k.STCKCNTID, 1, 3) <> 'INV'
WHERE k.ITEMNMBR LIKE @sku13 + '%'`;

/** #SolTra de Spu_ExistenciaxSuc: solicitudes de traspaso A/E1 pendientes. */
export const SQL_EXISTENCIAS_TRASPASOS = `SELECT TOP 3000 RTRIM(st.Sucursal) AS sucursal, RTRIM(t.SKU) AS sku, SUM(t.Cantidad) AS cantidad
FROM pvSolTraspasoDet t INNER JOIN pvSolTraspaso st ON st.Folio = t.Folio
WHERE t.SKU LIKE @sku13 + '%' AND st.Estatus IN ('A', 'E1')
GROUP BY st.Sucursal, t.SKU`;

export const SQL_SUCURSALES = `SELECT TOP 500 RTRIM(cve_sucursal) AS clave, RTRIM(sucursal) AS nombre
FROM pvCatSucursal ORDER BY sucursal`;

export const SQL_HILOS = `SELECT TOP 2000 RTRIM(cve_color) AS clave, RTRIM(color) AS nombre, RTRIM(rgb) AS rgb
FROM pvcatcolor WHERE activo = 1 ORDER BY color`;

/* TEXTOS BORDADOS (conocimiento/negocio/textos-bordados.md L1, C1, W3). */
export const SQL_TEXTO_LETRAS = `SELECT TOP 200 RTRIM(cve_letra) AS cve, RTRIM(letra) AS nombre, longitud
FROM pvcatletras WHERE status = 'S' ORDER BY cve_letra`;

export const SQL_TEXTO_CARACTERES = `SELECT TOP 5000 RTRIM(CveLetra) AS cve, Caracter AS caracter, TamanioX AS x, TamanioY AS y
FROM pvletrasTamanio ORDER BY CveLetra, Caracter`;

/** El mismo subSELECT del SP (posicion = Lin+SubLin+ClavePosic, clase de IV00101). */
export const SQL_TEXTO_ANCHO_POSICION = `SELECT TOP 1 f.Ancho AS ancho, f.Diametro AS diametro
FROM UNITAM..pvuTiposPrendaDetalle d
LEFT JOIN UNITAM..pvuPosicionPrenda e ON e.Lin + e.SubLin + e.ClavePosic = @posicion
  AND e.Id_Clase = (SELECT TOP 1 RTRIM(ITMCLSCD) FROM UNITA..IV00101 WHERE ITEMNMBR LIKE @sku10 + '%')
LEFT JOIN UNITAM..pvuPosicionPrendaDetalle f ON f.Id_PosicionPrenda = e.Id_PosicionPrenda AND f.Talla = @talla
WHERE d.sku = @sku10 AND e.Estatus = 1`;

// ── Utilidades ───────────────────────────────────────────────────────────

const num = (v: unknown): number => (v == null ? 0 : Number(v));
const txt = (v: unknown): string => (v == null ? "" : String(v).trim());
const centavos = (n: number): number => Math.round(n * 100) / 100;
const fecha = (v: unknown): string | null => {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) || d.getUTCFullYear() <= 1900
    ? null
    : d.toISOString().slice(0, 10);
};

function consulta(
  nombre: string,
  texto: string,
  parametros: ConsultaSql["parametros"] = [],
  timeoutMs = 15_000,
): ConsultaSql {
  return { nombre, texto, parametros, timeoutMs };
}

/** Las columnas que devuelven los SELECT de este módulo (alias fijos). */
type Columna =
  | "cve"
  | "caracter"
  | "x"
  | "y"
  | "longitud"
  | "ancho"
  | "diametro"
  | "clase"
  | "descripcion"
  | "sku13"
  | "genero"
  | "color"
  | "precio"
  | "descontinuado"
  | "tallasVigentes"
  | "sku"
  | "talla"
  | "orden"
  | "tipo"
  | "enConteo"
  | "tienda"
  | "almacen"
  | "transito"
  | "muestras"
  | "programada"
  | "fechaProgramada"
  | "lista"
  | "sucursal"
  | "nombreSucursal"
  | "existencia"
  | "asignadoErp"
  | "cantidad"
  | "clave"
  | "nombre"
  | "rgb";
type Fila = Partial<Record<Columna, unknown>>;

async function correr(c: ConsultaSql): Promise<Fila[]> {
  return (await (
    await consultorCatalogo()
  )(c)) as Fila[];
}

function validarSku13(v: string | undefined): string {
  const r = Sku13.safeParse(v ?? "");
  if (!r.success)
    throw new ErrorDeApi(400, "validacion", r.error.issues[0]?.message ?? "SKU inválido");
  return r.data;
}

/** IRIS = el primer número de 3–5 cifras del nombre («BLANCO 1160» → «1160»,
 *  «AMARILLO 5823 NEON MADEIRA» → «5823»); null si no trae. */
export function irisDelNombre(nombre: string): string | null {
  const m = /\b(\d{3,5})\b/.exec(nombre);
  return m ? (m[1] as string) : null;
}

// ── Manejadores (exportados para la eval) ────────────────────────────────

export async function familias() {
  const filas = await correr(consulta("familias", SQL_FAMILIAS));
  return Familia.array().parse(
    filas.map((f) => ({ clase: txt(f.clase), descripcion: txt(f.descripcion) })),
  );
}

export async function modelos(ctx: Pick<Peticion, "query">) {
  const crudo = ctx.query.get("clase");
  let clase = "";
  if (crudo) {
    const r = ClaseArticulo.safeParse(crudo);
    if (!r.success)
      throw new ErrorDeApi(400, "validacion", r.error.issues[0]?.message ?? "Clase inválida");
    clase = r.data;
  }
  const filas = await correr(
    consulta(
      "modelos",
      SQL_MODELOS,
      [{ nombre: "clase", tipo: "varchar", largo: 11, valor: clase }],
      30_000,
    ),
  );
  const datos = ModeloResumen.array().parse(
    filas.map((f) => ({
      sku13: txt(f.sku13),
      descripcion: txt(f.descripcion),
      clase: txt(f.clase),
      genero: txt(f.genero),
      color: f.color == null ? null : txt(f.color),
      precioMaximo: num(f.precio),
      descontinuado: Boolean(f.descontinuado),
      tallasVigentes: num(f.tallasVigentes),
    })),
  );
  return { datos, total: datos.length, mas: false };
}

export async function detalleDelModelo(ctx: Pick<Peticion, "params" | "sucursal">) {
  const sku13 = validarSku13(ctx.params["sku13"]);
  const p = [
    { nombre: "sku13", tipo: "varchar" as const, largo: 13, valor: sku13 },
    { nombre: "sucursal", tipo: "varchar" as const, largo: 20, valor: ctx.sucursal },
  ];
  const [tallas, precios] = await Promise.all([
    correr(consulta("modelo-tallas", SQL_TALLAS, p, 20_000)),
    correr(consulta("modelo-precios", SQL_PRECIOS, [p[0]!], 15_000)),
  ]);
  if (tallas.length === 0 && precios.length === 0)
    throw new ErrorDeApi(
      404,
      "no_encontrado",
      `El modelo ${sku13} no existe en el ERP para la sucursal.`,
    );
  /* La tasa del ERP de la sucursal de la consulta (Diego, 2026-12-07). */
  const tasaIva = tasaIvaDeSucursal(ctx.sucursal).tasa;
  const preciosPorTalla = new Map<string, TallaDelModelo["precios"]>();
  for (const f of precios) {
    const t = txt(f.talla);
    const sin = num(f.precio);
    const lista = preciosPorTalla.get(t) ?? [];
    lista.push({ lista: txt(f.lista), sinIva: sin, conIva: centavos(sin * (1 + tasaIva)) });
    preciosPorTalla.set(t, lista);
  }
  const pendientes: string[] = [];
  if (ctx.sucursal === "OUTLET")
    pendientes.push(
      "OUTLET: el SP fija un precio literal y excluye listas de mayoreo; aquí se devuelven los precios de lista sin esa regla.",
    );
  return DetalleDelModelo.parse({
    sku13,
    descripcion: txt(tallas[0]?.descripcion),
    sucursal: ctx.sucursal,
    ivaAplicado: tasaIva,
    pendientes,
    tallas: tallas.map((f) => {
      const enConteo = Boolean(f.enConteo);
      return {
        sku: txt(f.sku),
        talla: txt(f.talla),
        orden: num(f.orden),
        tipo: num(f.tipo),
        vigente: num(f.tipo) === 1,
        existencia: {
          tienda: enConteo ? 0 : num(f.tienda),
          enConteo,
          almacen: num(f.almacen),
          transito: num(f.transito),
          muestras: num(f.muestras),
          programada: num(f.programada),
          fechaProgramada: fecha(f.fechaProgramada),
        },
        precios: preciosPorTalla.get(txt(f.talla)) ?? [],
      };
    }),
  });
}

export async function existencias(ctx: Pick<Peticion, "params">) {
  const sku13 = validarSku13(ctx.params["sku13"]);
  const p = [{ nombre: "sku13", tipo: "varchar" as const, largo: 13, valor: sku13 }];
  const [filas, conteo, traspasos] = await Promise.all([
    correr(consulta("existencias", SQL_EXISTENCIAS, p, 15_000)),
    correr(consulta("existencias-conteo", SQL_EXISTENCIAS_CONTEO, p, 10_000)),
    correr(consulta("existencias-traspasos", SQL_EXISTENCIAS_TRASPASOS, p, 10_000)),
  ]);
  const clave = (suc: unknown, sku: unknown) => `${txt(suc)}|${txt(sku)}`;
  const enConteoSet = new Set(conteo.map((f) => clave(f.sucursal, f.sku)));
  const pendientes = new Map<string, number>();
  for (const f of traspasos) pendientes.set(clave(f.sucursal, f.sku), num(f.cantidad));
  const datos = ExistenciaEnSucursal.array().parse(
    filas.map((f) => {
      const k = clave(f.sucursal, f.sku);
      const enConteo = enConteoSet.has(k);
      const exist = num(f.existencia);
      const asign = num(f.asignadoErp) + (pendientes.get(k) ?? 0);
      return {
        sku: txt(f.sku),
        sucursal: txt(f.sucursal),
        nombreSucursal: txt(f.nombreSucursal),
        almacen: txt(f.almacen),
        existencia: enConteo ? 0 : exist,
        asignado: enConteo ? 0 : asign,
        disponible: enConteo ? 0 : asign > exist ? 0 : exist - asign,
        enConteo,
      };
    }),
  );
  return { datos, total: datos.length, mas: false };
}

export async function sucursales() {
  const filas = await correr(consulta("sucursales", SQL_SUCURSALES));
  // Se arma campo por campo: nada que no sea clave y nombre sale del bridge.
  return Sucursal.array().parse(filas.map((f) => ({ clave: txt(f.clave), nombre: txt(f.nombre) })));
}

export async function hilos() {
  const filas = await correr(consulta("hilos", SQL_HILOS));
  return Hilo.array().parse(
    filas.map((f) => {
      const nombre = txt(f.nombre);
      return {
        clave: txt(f.clave),
        nombre,
        iris: irisDelNombre(nombre),
        rgb: f.rgb == null ? null : txt(f.rgb) || null,
      };
    }),
  );
}

/** Las letras para prenda con sus caracteres (ancho y alto en mm). */
export async function letrasDeTexto() {
  const [letras, chars] = await Promise.all([
    correr(consulta("texto-letras", SQL_TEXTO_LETRAS)),
    correr(consulta("texto-caracteres", SQL_TEXTO_CARACTERES, [], 15_000)),
  ]);
  const porLetra = new Map<string, [string, number, number][]>();
  for (const f of chars) {
    const k = txt(f.cve);
    const l = porLetra.get(k) ?? [];
    l.push([String(f.caracter ?? ""), num(f.x), num(f.y)]);
    porLetra.set(k, l);
  }
  return letras
    .map((f) => ({
      cve: txt(f.cve),
      nombre: txt(f.nombre),
      longitud: num(f.longitud),
      caracteres: porLetra.get(txt(f.cve)) ?? [],
    }))
    .filter((l) => l.caracteres.length > 0);
}

/** W3: ancho de la posición para la talla; Ancho ?? Diametro ?? 13 cm. */
export async function anchoDePosicionParaTexto(ctx: Pick<Peticion, "query">) {
  const sku10 = (ctx.query.get("sku10") ?? "").trim().toUpperCase();
  const posicion = (ctx.query.get("posicion") ?? "").trim().toUpperCase();
  const talla = (ctx.query.get("talla") ?? "").trim().toUpperCase();
  if (
    !/^[A-Z0-9]{10}$/.test(sku10) ||
    !/^[0-9]{4}[A-Z0-9]{2}$/.test(posicion) ||
    !/^[A-Z0-9]{1,2}$/.test(talla)
  )
    throw new ErrorDeApi(
      400,
      "validacion",
      "sku10 (10), posicion (lin+sublin+clave, 6) y talla (≤2) son obligatorios",
    );
  const filas = await correr(
    consulta("texto-ancho-posicion", SQL_TEXTO_ANCHO_POSICION, [
      { nombre: "sku10", tipo: "varchar" as const, largo: 10, valor: sku10 },
      { nombre: "posicion", tipo: "varchar" as const, largo: 10, valor: posicion },
      { nombre: "talla", tipo: "varchar" as const, largo: 2, valor: talla },
    ]),
  );
  const f = filas[0];
  const ancho = f?.ancho == null ? null : num(f.ancho);
  const diametro = f?.diametro == null ? null : num(f.diametro);
  return { sku10, posicion, talla, ancho, diametro, anchoCm: ancho ?? diametro ?? 13 };
}

export const rutas: Ruta[] = [
  {
    plantilla: "/catalogo/familias",
    scope: "catalogo:leer",
    ttlMs: 60 * MIN,
    manejar: () => familias(),
  },
  {
    plantilla: "/catalogo/modelos",
    scope: "catalogo:leer",
    ttlMs: 15 * MIN,
    manejar: (c) => modelos(c),
  },
  {
    plantilla: "/catalogo/modelos/:sku13",
    scope: "catalogo:leer",
    ttlMs: MIN,
    manejar: (c) => detalleDelModelo(c),
  },
  {
    plantilla: "/existencias/:sku13",
    scope: "existencias:leer",
    ttlMs: MIN,
    manejar: (c) => existencias(c),
  },
  {
    plantilla: "/sucursales",
    scope: "sucursales:leer",
    ttlMs: 60 * MIN,
    manejar: () => sucursales(),
  },
  { plantilla: "/hilos", scope: "hilos:leer", ttlMs: 60 * MIN, manejar: () => hilos() },
  {
    plantilla: "/textos/letras",
    scope: "catalogo:leer",
    ttlMs: 60 * MIN,
    manejar: () => letrasDeTexto(),
  },
  {
    plantilla: "/textos/ancho-posicion",
    scope: "catalogo:leer",
    ttlMs: 15 * MIN,
    manejar: (c) => anchoDePosicionParaTexto(c),
  },
];
