import {
  consultorCatalogo,
  type ConsultaSql,
  type Consultor,
  type FilaSql,
} from "./consultar-catalogo";
import { revisarSoloLectura } from "./guarda";
import { ErrorDeApi, type Ruta } from "./rutas";
import { medidaDelLogotipoEnElErp, type OrigenDeLaMedida } from "@/lib/erp/medida-del-logotipo";

/* API v1 · FICHA DE RECODIFICACIÓN DE UN LOGOTIPO · SELECT, sólo lectura.
 *
 * `conocimiento/negocio/recodificacion.md` §d/§f P1. Dada la clave y la
 * sucursal que pide, devuelve lo que `evaluarRecodificacion`
 * (`src/lib/erp/recodificacion.ts`) necesita:
 *  · dueña           `pvcatlogotipos.cve_sucursal` (B1, `LogosRepository.cs:356`)
 *  · estatus         último `pvcatlogstatus.TEst` → texto, igual que
 *                    `Spu_solLogObtieneLogos` (vivo): S/A/C, sin renglón = Solicitado
 *  · tipo            `pvcatlogotipos.tipo_Logo` (Bordado…/Impreso…)
 *  · fecha raíz      `fechagen` del original o, si éste ya era recodificación,
 *                    de su `logo_recod` (SP vivo `Spu_SolLogGeneraRecodificacion:151-157`)
 *  · lista negra     `LogosNoRecod.Logo` (SP vivo `:120-121`, sólo por Logo)
 *  · imagen          `FechaImagen` no nula. NO DECIDE NADA EN PANTALLA (bitácora
 *                    REV-3, 2026-12-04): PB10 de PRUEBAS tiene `FechaImagen` nula y
 *                    su JPG existe. La única fuente de «tiene imagen» es
 *                    `ExistePNG` de `spu_pvCatLogotipos_Grd` (`conImagen`,
 *                    `adaptadores.ts`) y la miniatura misma; aquí sólo viaja como
 *                    dato del alta (`Spu_SolActualizaFechaImagenLog`).
 *  · medida          REV-6 (2026-12-04), en el orden de los ingenieros:
 *                    `pvlogoobserv2.AnchoX`/`AltoY` → X e Y del texto de
 *                    `pvlogoobserv2.observaciones` → `pvcatlogotipos.ancho`/`alto`
 *                    (`src/lib/erp/medida-del-logotipo.ts`). PB326 = 8.0 × 4.5.
 *  · ya recodificado `pvcatlogotipos WHERE logo_recod = raíz AND cve_sucursal = pide`
 *  · medida y escalón `ancho`, `alto`, `tamano`, `cve_tamano` del original (PB 10609,
 *                    2026-10-27): el recodificado de otra tienda nace con ellos y no se
 *                    cambian (`Usp_VerificaModRecos:33-35`, recodificacion.md B9)
 *
 * Doble guarda: `revisarConsulta` del consultor (SELECT con TOP, sin escritura)
 * y `revisarSoloLectura` de `guarda.ts` sobre el texto, al cargar el módulo. */

export const SQL_FICHA_RECOD = `SELECT TOP 1 lo.cve_logo, lo.cve_sucursal, lo.tipo_Logo, lo.tipo, lo.fechagen,
  lo.logo_recod, lo.cobrado, lo.ancho, lo.alto, lo.tamano, lo.cve_tamano, CASE WHEN lo.FechaImagen IS NULL THEN 0 ELSE 1 END AS tieneImagen,
  ISNULL((SELECT TOP 1 CASE s.TEst WHEN 'S' THEN 'Solicitado' WHEN 'A' THEN 'Autorizado' WHEN 'C' THEN 'Cancelado' END
    FROM pvcatlogstatus s WHERE s.cve_logo = lo.cve_logo ORDER BY s.DEX_ROW_ID DESC), 'Solicitado') AS estatus,
  (SELECT TOP 1 o.AnchoX FROM pvlogoobserv2 o WHERE o.cve_logotipo = lo.cve_logo ORDER BY o.DEX_ROW_ID DESC) AS AnchoX,
  (SELECT TOP 1 o.AltoY FROM pvlogoobserv2 o WHERE o.cve_logotipo = lo.cve_logo ORDER BY o.DEX_ROW_ID DESC) AS AltoY,
  (SELECT TOP 1 CAST(o.observaciones AS varchar(2000)) FROM pvlogoobserv2 o WHERE o.cve_logotipo = lo.cve_logo ORDER BY o.DEX_ROW_ID DESC) AS observaciones,
  (SELECT TOP 1 r.fechagen FROM pvcatlogotipos r WHERE r.cve_logo = NULLIF(lo.logo_recod, '')) AS fechaRaiz,
  (SELECT TOP 1 COUNT(n.Logo) FROM LogosNoRecod n WHERE n.Logo = lo.cve_logo) AS enListaNegra,
  (SELECT TOP 1 y.cve_logo FROM pvcatlogotipos y
     WHERE y.logo_recod = ISNULL(NULLIF(lo.logo_recod, ''), lo.cve_logo) AND y.cve_sucursal = @sucursal
     ORDER BY y.fechagen DESC) AS recodificadoAqui
FROM pvcatlogotipos lo WHERE lo.cve_logo = @clave`;

const veredicto = revisarSoloLectura(SQL_FICHA_RECOD);
if (!veredicto.ok) throw new Error(`SQL_FICHA_RECOD no pasa la guarda: ${veredicto.motivo}`);

export type FichaDeRecodificacion = {
  cveLogo: string;
  cveSucursal: string;
  estatus: "Solicitado" | "Autorizado" | "Cancelado";
  tipoLogo: string;
  impreso: boolean;
  /** Tipo de alta del ERP: N nuevo, R recodificación, M modificación. */
  tipoAlta: string;
  fechaOriginal: string | null;
  logoRecod: string | null;
  cobrado: string;
  tieneImagen: boolean;
  enListaNegra: boolean;
  recodificadoAqui: string | null;
  /** La medida registrada del logotipo, en cm; null = sin dato. Orden REV-6:
   *  `pvlogoobserv2.AnchoX`/`AltoY` → X/Y de `observaciones` → `pvcatlogotipos.ancho`/`alto`. */
  anchoCm: number | null;
  altoCm: number | null;
  /** De cuál de las tres salió (`medida-del-logotipo.ts`); null = sin medida. */
  origenDeLaMedida: OrigenDeLaMedida | null;
  /** `pvcatlogotipos.tamano` (Chico/Mediano/Grande…) y `cve_tamano` (LG001A…). */
  tamano: string;
  cveTamano: string;
};

let consultorPropio: Consultor | null = null;
export function configurarConsultorLogotipos(c: Consultor | null): void {
  consultorPropio = c;
}
const q = async (c: ConsultaSql): Promise<FilaSql[]> =>
  (consultorPropio ?? (await consultorCatalogo()))(c);

const txt = (v: unknown) => (v == null ? "" : String(v).trim());
const iso = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const CLAVE = /^[A-Za-z0-9-]{2,15}$/;

export async function fichaDeRecodificacion(
  clave: string,
  sucursal: string,
): Promise<FichaDeRecodificacion> {
  const c = clave.trim().toUpperCase();
  const s = sucursal.trim().toUpperCase();
  if (!CLAVE.test(c)) throw new ErrorDeApi(400, "validacion", "Clave de logotipo inválida.");
  if (!s || s.length > 15) throw new ErrorDeApi(400, "validacion", "Sucursal inválida.");
  const filas = await q({
    nombre: "logotipo_recodificacion",
    texto: SQL_FICHA_RECOD,
    parametros: [
      { nombre: "clave", tipo: "varchar", largo: 15, valor: c },
      { nombre: "sucursal", tipo: "varchar", largo: 15, valor: s },
    ],
    timeoutMs: 10_000,
  });
  const f = filas[0];
  if (!f) throw new ErrorDeApi(404, "no_encontrado", `No existe el logotipo ${c}.`);
  const tipoLogo = txt(f["tipo_Logo"]);
  const logoRecod = txt(f["logo_recod"]) || null;
  const est = txt(f["estatus"]);
  const medida = medidaDelLogotipoEnElErp({
    anchoX: f["AnchoX"],
    altoY: f["AltoY"],
    observaciones: f["observaciones"] == null ? null : String(f["observaciones"]),
    ancho: f["ancho"],
    alto: f["alto"],
  });
  return {
    cveLogo: txt(f["cve_logo"]),
    cveSucursal: txt(f["cve_sucursal"]).toUpperCase(),
    estatus: est === "Cancelado" || est === "Autorizado" ? est : "Solicitado",
    tipoLogo,
    impreso: /^impreso/i.test(tipoLogo),
    tipoAlta: txt(f["tipo"]),
    fechaOriginal: iso(logoRecod ? f["fechaRaiz"] : f["fechagen"]) ?? iso(f["fechagen"]),
    logoRecod,
    cobrado: txt(f["cobrado"]) || "N",
    tieneImagen: Number(f["tieneImagen"]) === 1,
    enListaNegra: Number(f["enListaNegra"]) > 0,
    recodificadoAqui: txt(f["recodificadoAqui"]) || null,
    anchoCm: medida?.anchoCm ?? null,
    altoCm: medida?.altoCm ?? null,
    origenDeLaMedida: medida?.origen ?? null,
    tamano: txt(f["tamano"]),
    cveTamano: txt(f["cve_tamano"]).toUpperCase(),
  };
}

/* ── BUSCADOR DE LOGOTIPOS DE TODAS LAS SUCURSALES (2026-10-18) ────────────
 *
 * Réplica en SELECT de `Spu_solLogObtieneLogos` (vivo), que es el buscador de
 * la pantalla «Recodificación de logotipo» del NT (acción 3):
 *  · rama general (`:36-48`): TOP 200 de la sucursal que pide UNION ALL TOP 100
 *    de las demás, por `cve_logo LIKE` o `descripcion LIKE '%término%'`;
 *  · acciones 2/5/6 (`:25-31`): TOP 300 sólo de la sucursal — aquí sirve para
 *    ver las digitalizaciones de UNA sucursal.
 * Estatus igual que el SP: último `pvcatlogstatus.TEst`, sin renglón = Solicitado.
 * Diferencias declaradas: se ordena por `fechagen DESC` (el SP no ordena: la
 * colaboradora ve primero lo reciente) y se agrega la lista negra
 * `LogosNoRecod` (SP `Spu_SolLogGeneraRecodificacion:120-121`) y el tipo de
 * logotipo para decidir LG012A/LG013A. Sin `cve_cte`: no viaja el cliente. */

const COLUMNAS_BUSQUEDA = `lo.cve_logo, lo.descripcion, lo.cve_sucursal, lo.tipo, lo.tipo_Logo, lo.fechagen,
    ISNULL((SELECT TOP 1 CASE s.TEst WHEN 'S' THEN 'Solicitado' WHEN 'A' THEN 'Autorizado' WHEN 'C' THEN 'Cancelado' END
      FROM pvcatlogstatus s WHERE s.cve_logo = lo.cve_logo ORDER BY s.DEX_ROW_ID DESC), 'Solicitado') AS estatus,
    CASE WHEN EXISTS (SELECT 1 FROM LogosNoRecod n WHERE n.Logo = lo.cve_logo) THEN 1 ELSE 0 END AS enListaNegra`;
const DONDE_TERMINO = `(lo.cve_logo LIKE @patron OR lo.descripcion LIKE @patron) AND lo.cve_logo IS NOT NULL`;

export const SQL_BUSCAR_LOGOS_TODAS = `SELECT * FROM (SELECT TOP 200 ${COLUMNAS_BUSQUEDA}
  FROM pvcatlogotipos lo WHERE ${DONDE_TERMINO} AND lo.cve_sucursal = @sucursal ORDER BY lo.fechagen DESC) propias
UNION ALL
SELECT * FROM (SELECT TOP 100 ${COLUMNAS_BUSQUEDA}
  FROM pvcatlogotipos lo WHERE ${DONDE_TERMINO} AND lo.cve_sucursal <> @sucursal ORDER BY lo.fechagen DESC) ajenas`;

export const SQL_BUSCAR_LOGOS_SUCURSAL = `SELECT TOP 300 ${COLUMNAS_BUSQUEDA}
  FROM pvcatlogotipos lo WHERE ${DONDE_TERMINO} AND lo.cve_sucursal = @sucursal ORDER BY lo.fechagen DESC`;

/** Cuántas digitalizaciones tiene cada sucursal (`pvcatlogotipos` agrupado por
 *  `cve_sucursal`; nombre de `pvcatsucursal`; lista negra por `LogosNoRecod.Sucursal`).
 *  Tipos de alta como `spu_Logotipos_Grd:32`: N nuevo, R recodificación, M modificación. */
export const SQL_LOGOS_POR_SUCURSAL = `SELECT TOP 300 lo.cve_sucursal, MAX(su.sucursal) AS nombre, COUNT(*) AS total,
  SUM(CASE WHEN lo.tipo = 'N' THEN 1 ELSE 0 END) AS nuevos,
  SUM(CASE WHEN lo.tipo = 'R' THEN 1 ELSE 0 END) AS recodificados,
  SUM(CASE WHEN lo.tipo = 'M' THEN 1 ELSE 0 END) AS modificados,
  SUM(CASE WHEN lo.status = 'A' THEN 1 ELSE 0 END) AS autorizados,
  SUM(CASE WHEN lo.status = 'C' THEN 1 ELSE 0 END) AS cancelados,
  MAX(lo.fechagen) AS ultimaAlta,
  (SELECT COUNT(*) FROM LogosNoRecod n WHERE n.Sucursal = lo.cve_sucursal) AS enListaNegra
FROM pvcatlogotipos lo LEFT JOIN pvcatsucursal su ON su.cve_sucursal = lo.cve_sucursal
WHERE lo.cve_logo IS NOT NULL GROUP BY lo.cve_sucursal ORDER BY total DESC`;

for (const [n, s] of Object.entries({
  SQL_BUSCAR_LOGOS_TODAS,
  SQL_BUSCAR_LOGOS_SUCURSAL,
  SQL_LOGOS_POR_SUCURSAL,
})) {
  const v = revisarSoloLectura(s);
  if (!v.ok) throw new Error(`${n} no pasa la guarda: ${v.motivo}`);
}

export type LogotipoEnSucursal = {
  cveLogo: string;
  descripcion: string;
  cveSucursal: string;
  /** N nuevo, R recodificación, M modificación. */
  tipoAlta: string;
  tipoLogo: string;
  impreso: boolean;
  estatus: "Solicitado" | "Autorizado" | "Cancelado";
  enListaNegra: boolean;
  fechaAlta: string | null;
};

export type DigitalizacionesDeSucursal = {
  cveSucursal: string;
  nombre: string;
  total: number;
  nuevos: number;
  recodificados: number;
  modificados: number;
  autorizados: number;
  cancelados: number;
  ultimaAlta: string | null;
  enListaNegra: number;
};

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const estatusDe = (v: unknown): LogotipoEnSucursal["estatus"] => {
  const e = txt(v);
  return e === "Cancelado" || e === "Autorizado" ? e : "Solicitado";
};

/* ── BÚSQUEDA «COMO HABLA LA GENTE» (comentario 4 de sucursal, 2026-12-21) ──
 * Varias palabras en cualquier orden = un AND de LIKE por palabra, cada una
 * sobre clave o descripción. El texto del SQL se arma SÓLO con fragmentos fijos
 * y el número de la palabra (`@patron`, `@patron2`…); lo escrito viaja siempre
 * como parámetro. Tope: 5 palabras de 15 caracteres. Con una palabra el texto
 * es idéntico al de siempre. Acentos: los decide la intercalación de la columna
 * (no se cambia aquí). */
export const MAX_PALABRAS_DE_BUSQUEDA = 5;
export const MAX_LETRAS_POR_PALABRA = 15;

/** Las palabras de lo escrito, en mayúsculas y sin repetir. Lanza 400 si trae
 *  comodines, una palabra demasiado larga o más palabras que el tope. */
export function palabrasDeBusqueda(termino: string): string[] {
  const t = termino.trim().toUpperCase();
  if (/[%_[\]]/.test(t)) throw new ErrorDeApi(400, "validacion", "Término de búsqueda inválido.");
  const palabras = [...new Set(t.split(/\s+/).filter(Boolean))];
  if (
    palabras.length > MAX_PALABRAS_DE_BUSQUEDA ||
    palabras.some((p) => p.length > MAX_LETRAS_POR_PALABRA)
  )
    throw new ErrorDeApi(400, "validacion", "Término de búsqueda inválido.");
  return palabras;
}

const nombreDelPatron = (i: number) => (i === 0 ? "patron" : `patron${i + 1}`);
const dondeDe = (n: number) =>
  Array.from({ length: Math.max(1, n) }, (_, i) =>
    DONDE_TERMINO.split("@patron").join(`@${nombreDelPatron(i)}`),
  ).join(" AND ");
const sqlDeBusqueda = (alcance: "todas" | "sucursal", n: number) =>
  (alcance === "sucursal" ? SQL_BUSCAR_LOGOS_SUCURSAL : SQL_BUSCAR_LOGOS_TODAS)
    .split(DONDE_TERMINO)
    .join(dondeDe(n));

/* Los diez textos posibles (2 alcances × 1..5 palabras) pasan la guarda al cargar. */
for (const alcance of ["todas", "sucursal"] as const)
  for (let n = 1; n <= MAX_PALABRAS_DE_BUSQUEDA; n++) {
    const v = revisarSoloLectura(sqlDeBusqueda(alcance, n));
    if (!v.ok) throw new Error(`Búsqueda ${alcance}×${n} no pasa la guarda: ${v.motivo}`);
  }

/** La consulta parametrizada de una búsqueda. Sin palabras = las más recientes. */
export function consultaDeBusqueda(
  termino: string,
  sucursal: string,
  alcance: "todas" | "sucursal" = "todas",
): ConsultaSql {
  const palabras = palabrasDeBusqueda(termino);
  const s = sucursal.trim().toUpperCase();
  if (!s || s.length > 15) throw new ErrorDeApi(400, "validacion", "Sucursal inválida.");
  const patrones = palabras.length > 0 ? palabras : [""];
  return {
    nombre: alcance === "sucursal" ? "logotipos_de_sucursal" : "logotipos_buscar",
    texto: sqlDeBusqueda(alcance, patrones.length),
    parametros: [
      ...patrones.map((p, i) => ({
        nombre: nombreDelPatron(i),
        tipo: "varchar" as const,
        largo: 20,
        valor: `%${p}%`,
      })),
      { nombre: "sucursal", tipo: "varchar" as const, largo: 15, valor: s },
    ],
    timeoutMs: 15_000,
  };
}

/** `alcance` «todas» = rama general del SP (propias + ajenas); «sucursal» = sólo
 *  las digitalizaciones de `sucursal`. Término vacío = las más recientes. */
export async function buscarLogotiposEnSucursales(
  termino: string,
  sucursal: string,
  alcance: "todas" | "sucursal" = "todas",
): Promise<LogotipoEnSucursal[]> {
  const filas = await q(consultaDeBusqueda(termino, sucursal, alcance));
  return filas.map((f) => {
    const tipoLogo = txt(f["tipo_Logo"]);
    return {
      cveLogo: txt(f["cve_logo"]),
      descripcion: txt(f["descripcion"]),
      cveSucursal: txt(f["cve_sucursal"]).toUpperCase(),
      tipoAlta: txt(f["tipo"]),
      tipoLogo,
      impreso: /^impreso/i.test(tipoLogo),
      estatus: estatusDe(f["estatus"]),
      enListaNegra: num(f["enListaNegra"]) > 0,
      fechaAlta: iso(f["fechagen"]),
    };
  });
}

export async function digitalizacionesPorSucursal(): Promise<DigitalizacionesDeSucursal[]> {
  const filas = await q({
    nombre: "logotipos_por_sucursal",
    texto: SQL_LOGOS_POR_SUCURSAL,
    parametros: [],
    timeoutMs: 30_000,
  });
  return filas.map((f) => ({
    cveSucursal: txt(f["cve_sucursal"]).toUpperCase(),
    nombre: txt(f["nombre"]),
    total: num(f["total"]),
    nuevos: num(f["nuevos"]),
    recodificados: num(f["recodificados"]),
    modificados: num(f["modificados"]),
    autorizados: num(f["autorizados"]),
    cancelados: num(f["cancelados"]),
    ultimaAlta: iso(f["ultimaAlta"]),
    enListaNegra: num(f["enListaNegra"]),
  }));
}

/* ── HILOS DE UN LOGOTIPO QUE YA EXISTE (vista previa, 2026-12-21) ──────────
 * `pvcatlogohil (cve_sucursal, cve_logo, cve_color, num)`: lista numerada, sin
 * área del dibujo (R48.2, `Spu_SolLogInsertaHilos.sql`). `cve_color` es la clave
 * interna de `pvcatcolor`, no la IRIS. Sólo lectura. */
export const SQL_HILOS_DEL_LOGOTIPO = `SELECT TOP 40 h.num, h.cve_color, h.cve_sucursal
FROM pvcatlogohil h WHERE h.cve_logo = @clave ORDER BY h.num`;
{
  const v = revisarSoloLectura(SQL_HILOS_DEL_LOGOTIPO);
  if (!v.ok) throw new Error(`SQL_HILOS_DEL_LOGOTIPO no pasa la guarda: ${v.motivo}`);
}

export type HiloDelLogotipo = { num: number; cveColor: string; cveSucursal: string };

export async function hilosDelLogotipo(clave: string): Promise<HiloDelLogotipo[]> {
  const c = clave.trim().toUpperCase();
  if (!CLAVE.test(c)) throw new ErrorDeApi(400, "validacion", "Clave de logotipo inválida.");
  const filas = await q({
    nombre: "logotipo_hilos",
    texto: SQL_HILOS_DEL_LOGOTIPO,
    parametros: [{ nombre: "clave", tipo: "varchar", largo: 15, valor: c }],
    timeoutMs: 10_000,
  });
  return filas
    .map((f) => ({
      num: num(f["num"]),
      cveColor: txt(f["cve_color"]),
      cveSucursal: txt(f["cve_sucursal"]).toUpperCase(),
    }))
    .filter((x) => x.cveColor !== "");
}

export const rutas: Ruta[] = [
  {
    plantilla: "/logotipos/:clave/hilos",
    scope: "logotipos:leer",
    ttlMs: 60_000,
    manejar: (ctx) => hilosDelLogotipo(ctx.params["clave"] ?? ""),
  },
  {
    plantilla: "/logotipos/:clave/recodificacion",
    scope: "logotipos:leer",
    ttlMs: 0,
    manejar: (ctx) =>
      fichaDeRecodificacion(ctx.params["clave"] ?? "", ctx.query.get("sucursal") || ctx.sucursal),
  },
  {
    plantilla: "/logotipos/buscar",
    scope: "logotipos:leer",
    ttlMs: 60_000,
    manejar: (ctx) =>
      buscarLogotiposEnSucursales(
        ctx.query.get("q") ?? "",
        (ctx.query.get("alcance") === "sucursal" && ctx.query.get("de")) ||
          ctx.query.get("sucursal") ||
          ctx.sucursal,
        ctx.query.get("alcance") === "sucursal" ? "sucursal" : "todas",
      ),
  },
  {
    plantilla: "/logotipos/por-sucursal",
    scope: "logotipos:leer",
    ttlMs: 60 * 60_000,
    manejar: () => digitalizacionesPorSucursal(),
  },
];

/** LOS MISMOS TRES EN `/erp/logotipos/*` (2026-10-18). Producción corre en modo
 *  `directo` (el navegador llama al bridge sin llave, con
 *  ERP_BRIDGE_LEGADO_SIN_LLAVE=1) y ahí `/api/v1/*` contesta 401 por diseño:
 *  sin este alias la ficha de recodificación nunca llegaba en vivo. Misma
 *  consulta, misma guarda y la envoltura de `/erp/*` ({datos, origen, al}).
 *  `null` = la ruta no es de logotipos. */
export async function legadoDeLogotipos(
  ruta: string,
  query: URLSearchParams,
): Promise<{ status: number; cuerpo: unknown } | null> {
  /* Sin llave no hay sucursal de la llave: la manda la pantalla (la del pedido). */
  const suc = query.get("sucursal") ?? "";
  let datos: Promise<unknown> | null = null;
  if (ruta === "/erp/logotipos/buscar")
    datos = buscarLogotiposEnSucursales(
      query.get("q") ?? "",
      (query.get("alcance") === "sucursal" && query.get("de")) || suc,
      query.get("alcance") === "sucursal" ? "sucursal" : "todas",
    );
  else if (ruta === "/erp/logotipos/por-sucursal") datos = digitalizacionesPorSucursal();
  else {
    const m = /^\/erp\/logotipos\/([^/]+)\/recodificacion$/.exec(ruta);
    if (m) datos = fichaDeRecodificacion(decodeURIComponent(m[1] ?? ""), suc);
    const mh = /^\/erp\/logotipos\/([^/]+)\/hilos$/.exec(ruta);
    if (mh) datos = hilosDelLogotipo(decodeURIComponent(mh[1] ?? ""));
  }
  if (!datos) return null;
  try {
    return {
      status: 200,
      cuerpo: { datos: await datos, origen: "vivo", al: new Date().toISOString() },
    };
  } catch (e) {
    if (e instanceof ErrorDeApi) return { status: e.status, cuerpo: { error: e.message } };
    throw e;
  }
}
