// Exporta del ERP (solo SELECT) las posiciones de bordado POR TIPO DE PRENDA,
// con regiones, vistas, medidas por talla, SKUs padre y tela.
//
// Reproduce la rama «bordado» de spu_RegionesPrendaPosic_Sel con @pGirado = 3
// (todas) y @pBordado3D = 0 (todas): así el archivo trae el universo completo y
// el que lo lea filtra girado/3D/texto con los campos de cada posición.
//
// Uso (cwd = repo, con VPN):  node datos-reales/derivados/exportar-posiciones-por-prenda.mjs
// Lee UNITAM_SQL_* de .env.local; nunca imprime sus valores.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(path.join(process.cwd(), "package.json"));
const sql = require("mssql");

for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z_]+)\s*=\s*(.*)$/.exec(l);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
}

const pool = await sql.connect({
  server: process.env.UNITAM_SQL_SERVER,
  port: process.env.UNITAM_SQL_PORT ? Number(process.env.UNITAM_SQL_PORT) : undefined,
  database: process.env.UNITAM_SQL_DATABASE,
  user: process.env.UNITAM_SQL_USER,
  password: process.env.UNITAM_SQL_PASSWORD,
  options: { encrypt: false, trustServerCertificate: true },
  connectionTimeout: 15000,
  requestTimeout: 300000,
});
const q = async (s) => {
  if (!/^\s*(SELECT|WITH)\b/i.test(s)) throw new Error("solo SELECT");
  return (await pool.request().query(s)).recordset;
};
const t = (v) => (v == null ? "" : String(v).trim());
const k = (v) => t(v).toUpperCase(); // SQL Server compara sin mayúsculas ni espacios finales
const num = (v) => (v == null ? null : Number(v));

// 1. Tipos de prenda y clase (pvuTiposPrenda + pvuClasesPrendas).
const tipos = await q(`SELECT tp.Id_TipoPrenda, tp.Descripcion, tp.Id_Clase, tp.Grupo, tp.Estatus,
  cp.Descripcion AS DescrClase FROM pvuTiposPrenda tp
  LEFT JOIN pvuClasesPrendas cp ON cp.Id_Clase = tp.Id_Clase`);
// 2. SKU padre -> tipo: el SELECT de Spu_Tipos_Productos_Pedidos_Grd.
const skus = await q(`SELECT tp.Id_TipoPrenda, tp.Descripcion, tp.Id_Clase, pd.SKU
  FROM pvuTiposPrenda tp INNER JOIN pvuTiposPrendaDetalle pd ON pd.Id_TipoPrenda = tp.Id_TipoPrenda`);
// 3. Vistas: el SELECT de Spu_VistasClase_Lkp con @pGirado = 3.
const vistas = await q(`SELECT DISTINCT vp.Id_VistaTipoPrenda, vp.Id_Clase, vp.Descripcion,
  vp.NombreArchivoVista, vp.Id_TipoPrenda FROM pvuVistasTiposPrenda vp
  INNER JOIN pvuRegionPrenda rp ON rp.vista_nombre = vp.NombreArchivoVista AND rp.Id_Clase = vp.Id_Clase`);
// 4. Regiones (resultset 1 de spu_RegionesPrendaPosic_Sel, rama bordado).
const regiones = await q(
  `SELECT Id_Region, NombreRegion, vista_nombre, Id_Clase, PoscTop, PoscLeft FROM pvuRegionPrenda`,
);
// 5. Posiciones: #tmpposiciones3 sin el filtro de girado/3D (@EsGirado = 3, @pBordado3D = 0).
const posiciones =
  await q(`SELECT pt.Id_PosicionPrenda, pt.Lin, pt.SubLin, pt.ClavePosic, lin.descr, lin.obs,
  pt.Id_Region, pt.Id_Clase, pt.Id_TipoPrenda, pt.EnListado, pt.Girado, pt.C_Diametro, pt.V_Diametro
  FROM pvuPosicionPrenda pt
  INNER JOIN pvcatloxlin lin ON pt.Lin = lin.lin AND pt.SubLin = lin.sblin AND pt.ClavePosic = lin.posc AND pt.Id_Clase = lin.cve_gpo_gp
  INNER JOIN pvuTiposPrenda pp ON pp.Id_TipoPrenda = pt.Id_TipoPrenda AND pp.Id_Clase = pt.Id_Clase
  WHERE pt.Estatus = 1 AND lin.sblin NOT IN ('05','09')`);
// 6. Medidas por talla (pvuPosicionPrendaDetalle), en el orden de `Orden`.
//    2026-12-14: de TODAS las posiciones (antes sólo Estatus = 1), porque el
//    catálogo del NT (paso 8) ahora lleva la medida viva de cada una y con ella
//    `compactar-matriz.mjs` pone al día la matriz. `p.Estatus` viaja para que
//    los conteos de talla vacía sigan siendo los de las vigentes.
const detalle =
  await q(`SELECT d.Id_PosicionPrenda, d.Talla, d.Ancho, d.Alto, d.Diametro, d.Orden, p.Estatus
  FROM pvuPosicionPrendaDetalle d INNER JOIN pvuPosicionPrenda p ON p.Id_PosicionPrenda = d.Id_PosicionPrenda
  ORDER BY d.Id_PosicionPrenda, d.Orden, d.Talla`);
// 7. Tela por artículo (viTelasArticulo: Articulo -> Tela, NombreTela, Consumo), agregada a SKU padre.
const telas =
  await q(`SELECT LEFT(v.Articulo,10) AS Sku, RTRIM(v.Tela) AS Tela, RTRIM(v.NombreTela) AS NombreTela,
  COUNT(*) AS Articulos FROM viTelasArticulo v
  WHERE LEFT(v.Articulo,10) IN (SELECT SKU FROM pvuTiposPrendaDetalle)
  GROUP BY LEFT(v.Articulo,10), RTRIM(v.Tela), RTRIM(v.NombreTela)`);
// 8. Catálogo completo de posiciones (TODAS, cualquier estatus y sublínea) con
//    el Estatus vivo y la descripción de pvcatloxlin, con la MISMA liga que el
//    SP (lin + sblin + posc + cve_gpo_gp = Id_Clase). Sirve para aplicar el
//    filtro del NT a la matriz (scripts/compactar-matriz.mjs → enriquecerConCatalogoNt).
const catalogoNt = await q(`SELECT pt.Id_PosicionPrenda, pt.Estatus, lin.descr, lin.obs,
  pt.Lin, pt.SubLin, pt.ClavePosic, pt.Id_Clase, pt.Id_TipoPrenda, pt.Id_Region,
  pt.C_Diametro, pt.V_Diametro, pt.Girado
  FROM pvuPosicionPrenda pt
  LEFT JOIN pvcatloxlin lin ON pt.Lin = lin.lin AND pt.SubLin = lin.sblin AND pt.ClavePosic = lin.posc AND pt.Id_Clase = lin.cve_gpo_gp`);
await pool.close();

// ---------- armado ----------
const textos = [];
const idxTexto = new Map();
const tx = (s) => {
  s = t(s);
  if (!idxTexto.has(s)) {
    idxTexto.set(s, textos.length);
    textos.push(s);
  }
  return idxTexto.get(s);
};
const series = [];
const idxSerie = new Map();

const regionPorId = new Map(regiones.map((r) => [r.Id_Region, r]));
const esEspalda = (n) => /ESPALDA/i.test(n);

const detPorPos = new Map();
let tallasVacias = 0;
const posConTallaVacia = new Set();
for (const d of detalle) {
  if (t(d.Talla) === "") {
    if (d.Estatus === 1) {
      tallasVacias++;
      posConTallaVacia.add(d.Id_PosicionPrenda);
    }
    continue;
  }
  if (!detPorPos.has(d.Id_PosicionPrenda)) detPorPos.set(d.Id_PosicionPrenda, []);
  detPorPos.get(d.Id_PosicionPrenda).push([t(d.Talla), num(d.Ancho), num(d.Alto), num(d.Diametro)]);
}

const genero = (descr) =>
  /\bDAMA\b/i.test(descr)
    ? "mujer"
    : /\bCABALLERO\b/i.test(descr)
      ? "hombre"
      : /\bUNISEX\b/i.test(descr)
        ? "unisex"
        : "";

const salida = [];
let nPos = 0,
  nMedidas = 0,
  sinMedida = 0;
for (const tp of tipos.sort((a, b) => a.Id_TipoPrenda - b.Id_TipoPrenda)) {
  const id = tp.Id_TipoPrenda;
  const misSkus = skus
    .filter((s) => s.Id_TipoPrenda === id)
    .map((s) => t(s.SKU))
    .sort();
  const misPos = posiciones.filter(
    (p) => p.Id_TipoPrenda === id && k(p.Id_Clase) === k(tp.Id_Clase),
  );
  const misVistas = vistas.filter(
    (v) => v.Id_TipoPrenda === id && k(v.Id_Clase) === k(tp.Id_Clase),
  );
  const telaPorSku = {};
  for (const s of misSkus) {
    const ts = telas
      .filter((x) => k(x.Sku) === k(s))
      .map((x) => [t(x.Tela), t(x.NombreTela), x.Articulos]);
    if (ts.length) telaPorSku[s] = ts;
  }
  const vistasOut = misVistas
    .sort((a, b) => a.Id_VistaTipoPrenda - b.Id_VistaTipoPrenda)
    .map((v) => {
      const regs = regiones
        .filter(
          (r) => k(r.vista_nombre) === k(v.NombreArchivoVista) && k(r.Id_Clase) === k(tp.Id_Clase),
        )
        .sort((a, b) => a.Id_Region - b.Id_Region)
        .map((r) => {
          const ps = misPos
            .filter((p) => p.Id_Region === r.Id_Region)
            .sort((a, b) => a.Id_PosicionPrenda - b.Id_PosicionPrenda)
            .map((p) => {
              nPos++;
              return posicionCompleta(p);
            });
          return {
            id: r.Id_Region,
            nombre: t(r.NombreRegion),
            vista: t(r.vista_nombre),
            esEspalda: esEspalda(t(r.NombreRegion)),
            posiciones: ps,
          };
        });
      return {
        id: v.Id_VistaTipoPrenda,
        descripcion: t(v.Descripcion),
        archivo: t(v.NombreArchivoVista),
        regiones: regs,
      };
    });
  function posicionCompleta(p) {
    const med = detPorPos.get(p.Id_PosicionPrenda) ?? [];
    if (!med.length) sinMedida++;
    nMedidas += med.length;
    const k = JSON.stringify(med);
    if (!idxSerie.has(k)) {
      idxSerie.set(k, series.length);
      series.push(med);
    }
    const obs = t(p.obs);
    const mideDiam = t(p.C_Diametro) === "S" && !["W", "H"].includes(t(p.V_Diametro));
    return {
      id: p.Id_PosicionPrenda,
      lin: t(p.Lin),
      sublin: t(p.SubLin),
      clave: t(p.ClavePosic),
      claveCompleta: t(p.Lin) + t(p.SubLin) + t(p.ClavePosic),
      descr: tx(p.descr),
      especificacion: tx(obs),
      girado: Boolean(p.Girado),
      es3D: /3D/i.test(obs),
      esTexto: /TEXTO/i.test(obs),
      enListado: p.EnListado == null ? null : Number(p.EnListado),
      mide: mideDiam ? "diametro" : "anchoAlto",
      cDiametro: t(p.C_Diametro),
      vDiametro: t(p.V_Diametro),
      medidas: idxSerie.get(k),
    };
  }
  // Posiciones cuya región no cae en ninguna vista del tipo: se conservan aparte, no se pierden.
  // 2026-12-14: antes sólo llevaban id y región, y su MEDIDA sí se perdía (30
  // posiciones vigentes sin fila de medida en la copia: mangas de Rompevientos
  // 1345/1346/1353/1354, puños de Sudadera 1360/1364…). Ahora van completas.
  // Siguen sin ofrecerse: el NT las pinta por vista y su región no está en ninguna.
  const enVistas = new Set(
    vistasOut.flatMap((v) => v.regiones.flatMap((r) => r.posiciones.map((p) => p.id))),
  );
  const huerfanas = misPos
    .filter((p) => !enVistas.has(p.Id_PosicionPrenda))
    .sort((a, b) => a.Id_PosicionPrenda - b.Id_PosicionPrenda)
    .map((p) => ({
      ...posicionCompleta(p),
      region: p.Id_Region,
      regionNombre: t(regionPorId.get(p.Id_Region)?.NombreRegion),
    }));
  salida.push({
    id,
    clase: t(tp.Id_Clase),
    familia: t(tp.DescrClase),
    grupo: tp.Grupo,
    activo: tp.Estatus === 1,
    descripcion: t(tp.Descripcion),
    genero: genero(t(tp.Descripcion)),
    skusPadre: misSkus,
    tela: Object.keys(telaPorSku).length
      ? { porSku: telaPorSku }
      : {
          pendiente: misSkus.length
            ? "viTelasArticulo no trae ningún artículo de estos SKU padre"
            : "el tipo no tiene SKU padre en pvuTiposPrendaDetalle",
        },
    vistas: vistasOut,
    posicionesSinVista: huerfanas,
  });
}

const out = {
  estado: "REAL",
  fuente: {
    documento:
      "Base viva UNITAM (SERVERDB), solo SELECT, datos-reales/derivados/exportar-posiciones-por-prenda.mjs",
    sp: "spu_RegionesPrendaPosic_Sel (rama bordado, @pIdTipoLogo <> 2,3,8; @pGirado = 3; @pBordado3D = 0); Spu_Tipos_Productos_Pedidos_Grd; Spu_VistasClase_Lkp (@pGirado = 3)",
    tablas:
      "pvuTiposPrenda, pvuClasesPrendas, pvuTiposPrendaDetalle, pvuVistasTiposPrenda, pvuRegionPrenda, pvuPosicionPrenda (Estatus = 1), pvcatloxlin (sblin NOT IN 05,09), pvuPosicionPrendaDetalle, viTelasArticulo",
  },
  fecha: new Date().toISOString().slice(0, 10),
  regla: {
    filtros:
      "girado, es3D y esTexto vienen por posición: el SP filtra con ISNULL(Girado,0) = @EsGirado OR @EsGirado = 3 OR obs LIKE '%TEXTO%', y obs LIKE '%3D%' (=1) / NOT LIKE (=2) / todas (=0)",
    mide: "diametro si C_Diametro = 'S' y V_Diametro no es W ni H; si no, anchoAlto (mismo CASE que #Medidas del SP)",
    sinVista:
      "tiposPrenda[].posicionesSinVista trae la posición completa (mismos campos que en vistas, más region y regionNombre): su medida es REAL, pero su región no cae en ninguna vista del tipo y por eso no se ofrece",
    medidas:
      "posicion.medidas es índice en `series`; cada serie es [[talla, ancho, alto, diametro], ...] en el orden de pvuPosicionPrendaDetalle.Orden; valores en cm, null si el ERP no trae",
    textos:
      "posicion.descr y posicion.especificacion son índices en `textos` (pvcatloxlin.descr y .obs, recortados)",
    talla:
      "Una talla sin fila en Detalle NO bloquea la posición en el NT: ManualMedidasEditor.cs:2851-2861 la junta en tallasNoEnc y el aviso está comentado; sólo omite la validación de medida para esa talla. Aquí: talla ausente = medida desconocida, no prohibida",
    tallaVacia:
      "Las filas con Talla = '' (todas de la posición 4914, chamarra tipo 104, «BORDAR TEXTO LADO IZQUIERDO», sin Ancho/Alto/Diámetro, una sola carga 2025-10-30) son basura de captura: se excluyen",
    genero:
      "de pvuTiposPrenda.Descripcion: DAMA -> mujer, CABALLERO -> hombre, UNISEX -> unisex; si no lo dice, cadena vacía (hueco declarado, no se adivina)",
    tela: "tela.porSku[skuPadre] = [[claveTela, nombreTela, articulosConEsaTela]] de viTelasArticulo (consumo de tela por artículo terminado); varias telas por SKU = variantes de color o forros. Sin artículos -> tela.pendiente con motivo",
    existencia:
      "NO se congela aquí. En existencia vs cotizar se decide en vivo por artículo y sucursal con spu_ConsultaArticulo (existencia > 0 -> en existencia; si no, cotizar). Lado plataforma: Prenda.cotizable/motivoSinPrecio en src/lib/catalogo-oficial.ts",
    esEspalda: "NombreRegion contiene ESPALDA",
  },
  conteo: {},
  textos,
  series,
  tiposPrenda: salida,
};
const espaldas = (tp) =>
  tp.vistas.flatMap((v) => v.regiones).filter((r) => r.esEspalda && r.posiciones.length).length;
out.conteo = {
  tiposPrenda: salida.length,
  tiposConPosiciones: salida.filter((x) =>
    x.vistas.some((v) => v.regiones.some((r) => r.posiciones.length)),
  ).length,
  posiciones: nPos,
  posicionesSinVista: salida.reduce((a, x) => a + x.posicionesSinVista.length, 0),
  posicionesActivasBordado: posiciones.length,
  filasMedida: nMedidas,
  posicionesSinMedida: sinMedida,
  seriesDistintas: series.length,
  textosDistintos: textos.length,
  filasTallaVaciaExcluidas: tallasVacias,
  posicionesConTallaVacia: [...posConTallaVacia],
  skusPadre: skus.length,
  tiposConTela: salida.filter((x) => x.tela.porSku).length,
  tiposPorRegionesDeEspalda: salida.reduce((a, x) => {
    const n = espaldas(x);
    a[n] = (a[n] ?? 0) + 1;
    return a;
  }, {}),
  tiposPorGenero: salida.reduce((a, x) => {
    a[x.genero || "sinDato"] = (a[x.genero || "sinDato"] ?? 0) + 1;
    return a;
  }, {}),
};
const destino = path.join("datos-reales", "derivados", "erp-posiciones-por-prenda.json");
fs.writeFileSync(destino, JSON.stringify(out));
console.log(destino, fs.statSync(destino).size, JSON.stringify(out.conteo));

// Catálogo para el filtro del NT: [Id_PosicionPrenda, Estatus, descr | null].
// null = la clave no existe en pvcatloxlin para la clase (el NT no la muestra).
const destinoCat = path.join("datos-reales", "derivados", "erp-catalogo-posiciones-nt.json");
const vistos = new Map();
for (const r of catalogoNt)
  if (!vistos.has(r.Id_PosicionPrenda) || r.descr != null) vistos.set(r.Id_PosicionPrenda, r);
const seriesCat = [];
const idxSerieCat = new Map();
const medidasCat = {};
for (const r of [...vistos.values()].sort((a, b) => a.Id_PosicionPrenda - b.Id_PosicionPrenda)) {
  const med = detPorPos.get(r.Id_PosicionPrenda) ?? [];
  const ks = JSON.stringify(med);
  if (!idxSerieCat.has(ks)) {
    idxSerieCat.set(ks, seriesCat.length);
    seriesCat.push(med);
  }
  medidasCat[r.Id_PosicionPrenda] = [
    r.Id_TipoPrenda,
    t(r.Id_Clase),
    t(r.Lin),
    t(r.SubLin),
    t(r.ClavePosic),
    r.Id_Region,
    t(r.C_Diametro),
    t(r.V_Diametro),
    r.Girado ? 1 : 0,
    idxSerieCat.get(ks),
    r.obs == null ? null : t(r.obs),
  ];
}
fs.writeFileSync(
  destinoCat,
  `${JSON.stringify({
    estado: "REAL",
    fuente:
      "pvuPosicionPrenda LEFT JOIN pvcatloxlin (lin, sblin, posc, cve_gpo_gp = Id_Clase), base viva, solo SELECT, exportar-posiciones-por-prenda.mjs",
    fecha: out.fecha,
    esquema:
      "filas: [Id_PosicionPrenda, Estatus, pvcatloxlin.descr recortada | null si no existe en pvcatloxlin]",
    esquemaMedidas:
      "medidas[Id_PosicionPrenda] = [Id_TipoPrenda, Id_Clase, Lin, SubLin, ClavePosic, Id_Region, C_Diametro, V_Diametro, Girado (0/1), índice en seriesMedida, pvcatloxlin.obs | null]; seriesMedida[i] = [[talla, ancho, alto, diametro], ...] por pvuPosicionPrendaDetalle.Orden, cm, null si el ERP no trae; TODAS las posiciones (cualquier estatus y sublínea), sin las filas de Talla = ''. Con esto compactar-matriz.mjs pone al día las medidas de matriz-posiciones.json",
    seriesMedida: seriesCat,
    medidas: medidasCat,
    filas: [...vistos.values()]
      .sort((a, b) => a.Id_PosicionPrenda - b.Id_PosicionPrenda)
      .map((r) => [r.Id_PosicionPrenda, r.Estatus, r.descr == null ? null : t(r.descr)]),
  })}
`,
);
console.log(destinoCat, vistos.size);
