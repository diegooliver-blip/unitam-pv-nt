import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cargarEnvLocal, leerConfig } from "../bridge/config";
import { crearConsultorSql } from "../bridge/consultar-catalogo";

/* PRINCIPAL Y SECUNDARIAS POR TIPO DE PRENDA · `npx tsx scripts/generar-principales-por-tipo.ts`
 *
 * Plan de calibración v2 §3.1 (decisión D2 de Diego, 2026-11-18). Lee la base
 * viva (VPN + .env.local, sólo SELECT con TOP) y escribe
 * `src/lib/erp/principales-por-tipo.generado.ts`, que consume
 * `src/lib/posicion-principal.ts`. Sin VPN el archivo no se toca.
 *
 * POR QUÉ NO `EnListado`: en el ERP es la casilla «Principal» del catálogo de
 * Bordados y admite hasta 5 por lista (NT `UscPosicionesEdit.cs:72`,
 * `:1121-1145`, `:1165-1175`); ningún código del NT decide nada con ella
 * (`UscImagenPrendaPosicion.cs:236,333,349,368`). 893 de 1 040 grupos
 * (clase, tipo, región) no tienen ninguna y 102 tienen 5. Los SP ordenan por
 * clave (`spu_RegionesPrendaPosic_Sel` líneas 181/277/364). El ERP no tiene un
 * orden de negocio: la principal sale del USO REAL.
 *
 * LA REGLA (por Id_TipoPrenda y zona):
 *  1. Sólo posiciones de LOGOTIPO: fuera TEXTO, 3D, girada y NO USAR.
 *  2. Candidatas = las de la región (pvuRegionPrenda.NombreRegion) de la zona:
 *     pecho = Pecho Lado X / Arriba de la Bolsa X / Lado X / Frente X;
 *     manga = Manga X; espalda = el CUERPO de atrás (vista de espalda sin
 *     cuello, pantalón, pierna, bolsa ni gorro), la misma zona única que usa
 *     el Editor (`posicionesDelCuerpoDeAtras`, Diego 2026-11-14).
 *  3. Espalda: «LOGOTIPO ESPALDA CENTRADO» gana si existe (DEFINIDO 13 y
 *     14-nov; la exacta antes que «SM: … CENTRADO A 8.5CM»).
 *  4. Si no, la de MÁS USO del tipo en 6 meses (pvPedKitLog ⨝ pvpedidos ⨝
 *     DISTINCT pvuTiposPrendaDetalle, sin PRUEBAS).
 *  5. Desempates: uso en los 43 tipos → EnListado → clave más baja.
 *  Secundarias (todas las demás de logotipo del tipo, cualquier región):
 *  uso del tipo 6 m → EnListado → uso general → clave.
 *  Zona sin posición de logotipo = hueco con motivo (placeholder honesto). */

cargarEnvLocal(process.env.UNITAM_ENV_LOCAL);
const cfg = leerConfig();
if (!cfg.sql) {
  console.error("Faltan variables UNITAM_SQL_* en .env.local: el archivo se queda como está.");
  process.exit(1);
}
const q = crearConsultorSql(cfg.sql);
const corre = (nombre: string, texto: string) =>
  q({ nombre, texto, parametros: [], timeoutMs: 240_000 });

/** Los tipos de prenda que tienen modelos en el catálogo de la app: los 43 del 2026-11-18 y
 * los 4 que llegaron con las fotos del 2026-12-11 (83/84 Polo Prime, 118/119 Polo Fort Lauder). */
export const TIPOS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 19, 20, 21, 22, 24, 29, 34, 35, 36, 37, 39,
  40, 46, 53, 54, 66, 74, 79, 82, 83, 84, 86, 87, 89, 91, 92, 93, 95, 97, 118, 119,
  /* 2026-12-23 · tanda «4 lados»: camisas y blusas Fort Lauder (King Ranch, pescador MC/ML,
   * Ultra Light), tipos de `tipo-de-prenda-por-sku.generado.ts`. */
  98, 99, 102, 103, 111, 117,
];
const EN = TIPOS.join(",");
/* `--sumar 83,84,118,119`: calcula SÓLO esos tipos y los agrega al archivo; los que ya estaban
 * quedan letra por letra (el uso de 6 meses se mueve cada día: regenerar todo cambiaría
 * principales ya entregadas). Sin la bandera se regenera todo, como siempre. */
const iSumar = process.argv.indexOf("--sumar");
const SUMAR =
  iSumar >= 0
    ? (process.argv[iSumar + 1] ?? "")
        .split(",")
        .map(Number)
        .filter((n) => TIPOS.includes(n))
    : null;
if (SUMAR && SUMAR.length === 0) {
  console.error("--sumar necesita tipos de la lista TIPOS, separados por coma.");
  process.exit(1);
}
const previo = SUMAR ? await import("../src/lib/erp/principales-por-tipo.generado") : null;

export const SQL_POSICIONES = `SELECT TOP 20000 pt.Id_PosicionPrenda id, pt.Id_TipoPrenda tipo, pt.Id_Clase clase, pt.Id_Region reg, RTRIM(r.NombreRegion) region, RTRIM(r.vista_nombre) vista, pt.Lin+pt.SubLin+pt.ClavePosic cl, RTRIM(lin.descr) descr, RTRIM(lin.obs) obs, pt.EnListado enl, ISNULL(pt.Girado,0) gir
FROM UNITAM.dbo.pvuPosicionPrenda pt WITH (NOLOCK)
JOIN UNITAM.dbo.pvcatloxlin lin WITH (NOLOCK) ON pt.Lin=lin.lin AND pt.SubLin=lin.sblin AND pt.ClavePosic=lin.posc AND pt.Id_Clase=lin.cve_gpo_gp
JOIN UNITAM.dbo.pvuRegionPrenda r WITH (NOLOCK) ON r.Id_Region=pt.Id_Region
WHERE pt.Estatus=1 AND lin.sblin NOT IN ('05','09') AND pt.Lin='08' AND pt.Id_TipoPrenda IN (${EN})`;

export const SQL_USO_TIPO = `WITH k AS (
 SELECT LEFT(UPPER(RTRIM(k.clave)),10) sku, RTRIM(k.cve_linea)+RTRIM(k.cve_sublinea)+RTRIM(k.cve_posic) cl
 FROM UNITAM.dbo.pvPedKitLog k WITH (NOLOCK) JOIN UNITAM.dbo.pvpedidos p WITH (NOLOCK) ON p.cve_sucursal=k.cve_sucursal AND p.serie=k.serie AND p.folio=k.folio
 WHERE p.fechagen >= DATEADD(month,-6,CAST(GETDATE() AS date)) AND p.cve_sucursal<>'PRUEBAS' AND RTRIM(k.cve_linea)='08')
SELECT TOP 50000 d.Id_TipoPrenda tipo, k.cl, COUNT(*) n FROM k JOIN (SELECT DISTINCT Id_TipoPrenda, UPPER(RTRIM(SKU)) SKU FROM UNITAM.dbo.pvuTiposPrendaDetalle WITH (NOLOCK)) d ON d.SKU=k.sku
WHERE d.Id_TipoPrenda IN (${EN}) GROUP BY d.Id_TipoPrenda, k.cl`;

export const SQL_SKU_TIPO = `SELECT TOP 20000 Id_TipoPrenda tipo, UPPER(RTRIM(SKU)) sku FROM UNITAM.dbo.pvuTiposPrendaDetalle WITH (NOLOCK) WHERE Id_TipoPrenda IN (${EN}) GROUP BY Id_TipoPrenda, UPPER(RTRIM(SKU))`;

export const SQL_TIPOS = `SELECT TOP 500 Id_TipoPrenda tipo, RTRIM(Id_Clase) clase, RTRIM(Descripcion) descripcion FROM UNITAM.dbo.pvuTiposPrenda WITH (NOLOCK) WHERE Id_TipoPrenda IN (${EN})`;

type Pos = {
  tipo: number;
  reg: number;
  region: string;
  vista: string;
  cl: string;
  descr: string;
  obs: string;
  enl: number | null;
  gir: boolean | number;
};

const N = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

export const ZONAS = ["pechoIzq", "pechoDer", "espalda", "mangaDer", "mangaIzq"] as const;
type Zona = (typeof ZONAS)[number];
const DE_ZONA: Record<Zona, (p: Pos) => boolean> = {
  pechoIzq: (p) =>
    /^(PECHO LADO IZQUIERDO|ARRIBA DE LA BOLSA IZQUIERD[OA]|LADO IZQUIERDO|FRENTE IZQUIERDO)$/.test(
      N(p.region),
    ),
  pechoDer: (p) =>
    /^(PECHO LADO DERECHO|ARRIBA DE LA BOLSA DERECH[OA]|LADO DERECHO|FRENTE DERECHO)$/.test(
      N(p.region),
    ),
  espalda: (p) =>
    /ESPALDA/.test(N(p.vista)) && !/CUELLO|PANTALON|PIERNA|BOLSA|GORRO/.test(N(p.region)),
  mangaDer: (p) => /^MANGA DERECH[OA]$/.test(N(p.region)),
  mangaIzq: (p) => /^MANGA IZQUIERD[OA]$/.test(N(p.region)),
};
/** Misma lectura que `varianteDe` (posicion-principal.ts) + «NO USAR». */
const variante = (p: Pos) => {
  const t = `${N(p.descr)} ${N(p.obs)}`;
  if (/TEXTO/.test(t)) return "texto";
  if (/(^|[^0-9A-Z])3D([^0-9A-Z]|$)/.test(t)) return "3D";
  if (p.gir === true || p.gir === 1 || /GIRAD/.test(t)) return "girada";
  if (/NO USAR/.test(t) || N(p.descr) === ".") return "no-usar";
  return null;
};
const CENTRADO = "LOGOTIPO ESPALDA CENTRADO";
const esCentrado = (d: string) => {
  const x = N(d);
  return (
    x === CENTRADO ||
    (x.includes("LOGOTIPO") &&
      x.includes("ESPALDA") &&
      /CENTRAD[OA]/.test(x) &&
      !/3D|GIRAD|TEXTO/.test(x) &&
      !/LADO|COSTAD|IZQ|DER/.test(x))
  );
};

const [pos, uso, skus, tipos] = (await Promise.all([
  corre("principales_posiciones", SQL_POSICIONES),
  corre("principales_uso_tipo", SQL_USO_TIPO),
  corre("principales_sku_tipo", SQL_SKU_TIPO),
  corre("principales_tipos", SQL_TIPOS),
])) as unknown as [
  Pos[],
  { tipo: number; cl: string; n: number }[],
  { tipo: number; sku: string }[],
  { tipo: number; clase: string; descripcion: string }[],
];

const U = new Map<number, Map<string, number>>();
const UG = new Map<string, number>();
for (const r of uso) {
  const m = U.get(r.tipo) ?? new Map<string, number>();
  m.set(r.cl, Number(r.n));
  U.set(r.tipo, m);
  UG.set(r.cl, (UG.get(r.cl) ?? 0) + Number(r.n));
}
const marca = (p: Pos) => (p.enl != null && Number(p.enl) > 0 ? 1 : 0);

type Principal =
  | { clave: string; descripcion: string; region: string; usos6m: number; criterio: string }
  | { clave: null; motivo: string };
const tabla: Record<
  number,
  { clase: string; descripcion: string; zonas: Record<Zona, Principal>; secundarias: string[] }
> = {};
let huecos = 0;
for (const tipo of SUMAR ?? TIPOS) {
  const t = tipos.find((x) => Number(x.tipo) === tipo);
  const u = U.get(tipo) ?? new Map<string, number>();
  const ut = (c: string) => u.get(c) ?? 0;
  const ug = (c: string) => UG.get(c) ?? 0;
  /* Una por clave (el ERP repite clave con dos Id_PosicionPrenda): se junta la marca. */
  const porClave = new Map<string, Pos>();
  for (const p of pos.filter((x) => Number(x.tipo) === tipo && !variante(x))) {
    const ya = porClave.get(p.cl);
    if (!ya || marca(p) > marca(ya)) porClave.set(p.cl, p);
  }
  const logos = pos.filter((x) => Number(x.tipo) === tipo && !variante(x));
  const rank = (a: Pos, b: Pos) =>
    ut(b.cl) - ut(a.cl) ||
    ug(b.cl) - ug(a.cl) ||
    marca(porClave.get(b.cl)!) - marca(porClave.get(a.cl)!) ||
    a.cl.localeCompare(b.cl);
  const zonas = {} as Record<Zona, Principal>;
  const usadas = new Set<string>();
  for (const z of ZONAS) {
    const cand = [
      ...new Map(logos.filter(DE_ZONA[z]).map((p) => [p.cl, porClave.get(p.cl)!])).values(),
    ];
    if (cand.length === 0) {
      zonas[z] = {
        clave: null,
        motivo: `El ERP no tiene posición de logotipo en la zona ${z} del tipo ${tipo}.`,
      };
      huecos++;
      continue;
    }
    let base = cand;
    let criterio = "mas-uso-del-tipo-6m";
    if (z === "espalda") {
      const ec = cand.filter((p) => esCentrado(p.descr));
      const ex = ec.filter((p) => N(p.descr) === CENTRADO);
      if (ec.length > 0) {
        base = ex.length > 0 ? ex : ec;
        criterio = "espalda-centrado";
      }
    }
    if (!base.some((p) => ut(p.cl) > 0)) criterio += "+sin-uso-en-el-tipo";
    const g = [...base].sort(rank)[0]!;
    usadas.add(g.cl);
    zonas[z] = {
      clave: g.cl,
      descripcion: N(g.descr),
      region: g.region,
      usos6m: ut(g.cl),
      criterio,
    };
  }
  const secundarias = [...porClave.values()]
    .filter((p) => !usadas.has(p.cl))
    .sort(
      (a, b) =>
        ut(b.cl) - ut(a.cl) ||
        marca(b) - marca(a) ||
        ug(b.cl) - ug(a.cl) ||
        a.cl.localeCompare(b.cl),
    )
    .map((p) => p.cl);
  tabla[tipo] = { clase: t?.clase ?? "", descripcion: t?.descripcion ?? "", zonas, secundarias };
}

/* SKU padre (10) → tipo: el de id más bajo, como `tipoDePrenda` (la primera
 * coincidencia en `tiposPrenda`, ordenados por id). */
const tipoDeSku: Record<string, number> = {};
if (previo) {
  /* Lo de antes, intacto; de lo nuevo sólo entran los tipos pedidos y los SKU sin tipo. */
  for (const [k, v] of Object.entries(previo.PRINCIPALES_POR_TIPO))
    if (!SUMAR!.includes(Number(k))) tabla[Number(k)] = v as (typeof tabla)[number];
  Object.assign(tipoDeSku, previo.TIPO_DE_SKU_PADRE);
  for (const r of [...skus].sort((a, b) => Number(a.tipo) - Number(b.tipo)))
    if (SUMAR!.includes(Number(r.tipo))) tipoDeSku[String(r.sku)] ??= Number(r.tipo);
} else
  for (const r of [...skus].sort((a, b) => Number(a.tipo) - Number(b.tipo)))
    tipoDeSku[String(r.sku)] ??= Number(r.tipo);

const hoy = previo?.PRINCIPALES_GENERADO_EL ?? new Date().toISOString().slice(0, 10);
const sumados = SUMAR
  ? ` Los tipos ${SUMAR.join(", ")} se sumaron el ${new Date().toISOString().slice(0, 10)} sin recalcular los demás.`
  : "";
const destino = fileURLToPath(
  new URL("../src/lib/erp/principales-por-tipo.generado.ts", import.meta.url),
);
const texto = `/* GENERADO por scripts/generar-principales-por-tipo.ts el ${hoy} con el ERP vivo. NO EDITAR A MANO.
 * Plan de calibración v2 §3.1 (D2, Diego 2026-11-18): la principal de cada zona es la posición de
 * LOGOTIPO más usada del tipo de prenda en 6 meses; «LOGOTIPO ESPALDA CENTRADO» gana en la espalda;
 * desempates: uso en los ${TIPOS.length} tipos → EnListado → clave más baja. \`clave: null\` = hueco
 * declarado (el ERP no tiene posición de logotipo en esa zona del tipo).${sumados} */

export const PRINCIPALES_GENERADO_EL = ${JSON.stringify(hoy)};
export const ZONAS_PRINCIPALES = ${JSON.stringify(ZONAS)} as const;
export type ZonaPrincipal = (typeof ZONAS_PRINCIPALES)[number];
export type PrincipalDelTipo =
  | { clave: string; descripcion: string; region: string; usos6m: number; criterio: string }
  | { clave: null; motivo: string };
export type PrincipalesDeUnTipo = {
  clase: string;
  descripcion: string;
  zonas: Record<ZonaPrincipal, PrincipalDelTipo>;
  /** Las demás posiciones de logotipo del tipo, en orden (uso 6 m → EnListado → uso general → clave). */
  secundarias: readonly string[];
};

export const PRINCIPALES_POR_TIPO: Readonly<Record<number, PrincipalesDeUnTipo>> = ${JSON.stringify(tabla, null, 1)};

/** SKU padre (10 caracteres) → Id_TipoPrenda (pvuTiposPrendaDetalle; el de id más bajo si hay dos). */
export const TIPO_DE_SKU_PADRE: Readonly<Record<string, number>> = ${JSON.stringify(tipoDeSku)};
`;
writeFileSync(destino, texto);
/* Mismo formato que el repo, para que regenerar sólo cambie datos. */
execFileSync(
  process.execPath,
  [
    fileURLToPath(new URL("../node_modules/prettier/bin/prettier.cjs", import.meta.url)),
    "--write",
    destino,
  ],
  { stdio: "ignore" },
);
console.log(
  `principales: ${TIPOS.length} tipos, ${huecos} zonas hueco, ${Object.keys(tipoDeSku).length} SKU padre → ${destino}`,
);
for (const tipo of SUMAR ?? TIPOS) {
  const e = tabla[tipo]!;
  console.log(
    [tipo, e.descripcion, ...ZONAS.map((z) => e.zonas[z].clave ?? "—"), e.secundarias.length].join(
      " | ",
    ),
  );
}
process.exit(0);
