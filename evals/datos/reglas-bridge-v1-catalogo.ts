import { readFileSync } from "node:fs";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { Sucursal } from "@/lib/erp/api-v1/catalogo";
import {
  configurarConsultorCatalogo,
  crearConsultorSimulado,
  revisarConsulta,
  type ConsultaSql,
  type FilaSql,
} from "../../bridge/consultar-catalogo";
import * as C from "../../bridge/consultas-catalogo";
import { ErrorDeApi } from "../../bridge/rutas";

/* API v1 · catálogo, existencias, sucursales e hilos, con ejecutor SIMULADO
 * (fixtures sintéticos bridge/fixtures/api-v1-catalogo.json; sin VPN).
 * Correr: npx tsx evals/datos/reglas-bridge-v1-catalogo.ts
 */

let fallas = 0;
let pasan = 0;
function ok(cond: unknown, regla: string) {
  if (cond) pasan++;
  else {
    fallas++;
    console.error(`✗ ${regla}`);
  }
}

const fx = JSON.parse(
  readFileSync(new URL("../../bridge/fixtures/api-v1-catalogo.json", import.meta.url), "utf8"),
) as { consultas: Record<string, FilaSql[]> };
const vistas: ConsultaSql[] = [];
const simulado = crearConsultorSimulado(fx.consultas);
configurarConsultorCatalogo(async (c) => {
  vistas.push(c);
  return simulado(c);
});

// 1. Toda consulta: SELECT/WITH, TOP, sin EXEC, sin #temp, parámetros con @.
const textos = {
  SQL_FAMILIAS: C.SQL_FAMILIAS,
  SQL_MODELOS: C.SQL_MODELOS,
  SQL_TALLAS: C.SQL_TALLAS,
  SQL_PRECIOS: C.SQL_PRECIOS,
  SQL_EXISTENCIAS: C.SQL_EXISTENCIAS,
  SQL_EXISTENCIAS_CONTEO: C.SQL_EXISTENCIAS_CONTEO,
  SQL_EXISTENCIAS_TRASPASOS: C.SQL_EXISTENCIAS_TRASPASOS,
  SQL_SUCURSALES: C.SQL_SUCURSALES,
  SQL_HILOS: C.SQL_HILOS,
};
for (const [n, t] of Object.entries(textos)) {
  let paso = true;
  try {
    revisarConsulta({ nombre: n, texto: t, parametros: [], timeoutMs: 1 });
  } catch {
    paso = false;
  }
  ok(paso, `${n} pasa la guarda (SELECT, TOP, sin EXEC/#temp)`);
}
for (const malo of [
  "EXEC spu_x",
  "SELECT * INTO #t FROM a",
  "SELECT a FROM b",
  "SELECT TOP 1 a FROM b; DELETE FROM b",
]) {
  let rechazada = false;
  try {
    revisarConsulta({ nombre: "malo", texto: malo, parametros: [], timeoutMs: 1 });
  } catch {
    rechazada = true;
  }
  ok(rechazada, `la guarda rechaza «${malo}»`);
}

// 2. Modelos vigentes / descontinuados (MIN(ITEMTYPE)=2) y tallas vigentes (ITEMTYPE=1).
ok(
  /MIN\(iv\.ITEMTYPE\) = 2/.test(C.SQL_MODELOS),
  "descontinuado = MIN(ITEMTYPE)=2, como spu_Productos_Pedidos_Grd",
);
ok(
  /ITEMTYPE = 1 THEN SUBSTRING\(iv\.ITEMNMBR, 14, 2\)/.test(C.SQL_MODELOS),
  "tallas vigentes cuentan sólo ITEMTYPE=1",
);
const mods = await C.modelos({ query: new URLSearchParams() });
ok(
  mods.datos.find((m) => m.sku13 === "DEMO000001AAD")?.descontinuado === false,
  "modelo vigente sale vigente",
);
ok(
  mods.datos.find((m) => m.sku13 === "DEMO000002BBC")?.descontinuado === true,
  "modelo descontinuado sale descontinuado",
);
ok(
  mods.total === mods.datos.length && mods.mas === false,
  "modelos responde página {datos,total,mas}",
);
await C.modelos({ query: new URLSearchParams("clase=pt_demoa") });
ok(
  vistas.at(-1)?.parametros.find((p) => p.nombre === "clase")?.valor === "PT_DEMOA",
  "?clase= viaja como @clase normalizado",
);
let claseMala = false;
try {
  await C.modelos({ query: new URLSearchParams("clase=x' OR 1=1--") });
} catch (e) {
  claseMala = e instanceof ErrorDeApi && e.status === 400;
}
ok(claseMala, "clase inválida → 400, nunca llega al SQL");

// 3. Detalle: tallas en orden de pvTallasOrder, precio × lista con el IVA de la sucursal, sucursal de la llave.
ok(
  /ORDER BY orden, talla/.test(C.SQL_TALLAS),
  "tallas ORDER BY pvTallasOrder.Orden, talla (como el SP)",
);
const det = await C.detalleDelModelo({
  params: { sku13: "demo000001aad" },
  sucursal: "DEMO-SUC-A",
});
const ordenes = det.tallas.map((t) => t.orden);
ok(
  ordenes.every((o, i) => i === 0 || o >= (ordenes[i - 1] as number)),
  "tallas salen en orden ascendente",
);
ok(det.tallas.map((t) => t.talla).join() === "CH,MD,2X", "tallas CH, MD, 2X");
ok(
  det.tallas.find((t) => t.talla === "2X")?.vigente === false,
  "talla ITEMTYPE=2 marcada no vigente",
);
const ch = det.tallas.find((t) => t.talla === "CH");
ok(ch?.precios.length === 2, "CH trae sus dos listas");
ok(
  ch?.precios.every((p) => p.conIva === Math.round(p.sinIva * (1 + 0.16) * 100) / 100),
  "conIva = sinIva × (1 + tasa): sucursal sin esquema en el ERP → 16 % declarado",
);
ok(
  det.ivaAplicado === 0.16 && tasaIvaDeSucursal("DEMO-SUC-A").inferida,
  "el detalle declara el IVA aplicado",
);
ok(
  det.tallas.find((t) => t.talla === "MD")?.existencia.fechaProgramada === "2026-11-01",
  "fncPlaneado: fecha programada",
);
ok(
  det.tallas.find((t) => t.talla === "2X")?.existencia.fechaProgramada === null,
  "fecha 1900 del SP → null",
);
const consultaTallas = vistas.filter((v) => v.nombre === "modelo-tallas").at(-1);
ok(
  consultaTallas?.parametros.find((p) => p.nombre === "sucursal")?.valor === "DEMO-SUC-A",
  "la sucursal de la consulta es la de la llave (ctx.sucursal), no la URL",
);
ok(
  !/@Sucursal|query\.get\("sucursal"\)/.test(C.detalleDelModelo.toString()),
  "el detalle no lee ?sucursal= de la URL",
);
const det8 = await C.detalleDelModelo({ params: { sku13: det.sku13 }, sucursal: "TIJUANA" });
ok(
  det8.ivaAplicado === 0.08 &&
    det8.tallas.every((t) =>
      t.precios.every((p) => p.conIva === Math.round(p.sinIva * 1.08 * 100) / 100),
    ),
  "en TIJUANA el detalle va al 8 % del ERP (Diego, 2026-12-07)",
);
let skuMalo = false;
try {
  await C.detalleDelModelo({ params: { sku13: "ABC%" }, sucursal: "DEMO-SUC-A" });
} catch (e) {
  skuMalo = e instanceof ErrorDeApi && e.status === 400;
}
ok(skuMalo, "SKU con comodín → 400");
let noExiste = false;
try {
  await C.detalleDelModelo({ params: { sku13: "ZZZZZZZZZZZZZ" }, sucursal: "DEMO-SUC-A" });
} catch (e) {
  noExiste = e instanceof ErrorDeApi && e.status === 404;
}
ok(noExiste, "modelo inexistente → 404");

// 4. Existencia 0 cuando la sucursal está en conteo físico.
const enConteo = await C.detalleDelModelo({
  params: { sku13: "DEMO000001AAD" },
  sucursal: "DEMO-SUC-CONTEO",
});
const chc = enConteo.tallas[0];
ok(
  chc?.existencia.enConteo === true && chc.existencia.tienda === 0,
  "sucursal en conteo → existencia de tienda 0",
);
ok(chc?.existencia.almacen === 10, "en conteo, ALM PT se sigue reportando");
const ex = await C.existencias({ params: { sku13: "DEMO000001AAD" } });
const exC = ex.datos.find((e) => e.sucursal === "DEMO-SUC-CONTEO");
ok(
  exC?.enConteo === true && exC.existencia === 0 && exC.disponible === 0,
  "existencias: en conteo → 0 (Spu_ExistenciaxSuc)",
);
const exMd = ex.datos.find((e) => e.sucursal === "DEMO-SUC-A" && e.sku.endsWith("MD"));
ok(
  exMd?.asignado === 4 && exMd.disponible === 0,
  "asignado = ATYALLOC + traspasos A/E1; disponible nunca negativo",
);
const exCh = ex.datos.find((e) => e.sucursal === "DEMO-SUC-A" && e.sku.endsWith("CH"));
ok(exCh?.disponible === 5, "disponible = existencia − asignado");
ok(/Estatus IN \('A', 'E1'\)/.test(C.SQL_EXISTENCIAS_TRASPASOS), "traspasos sólo A/E1");
ok(/<> 'INV'/.test(C.SQL_EXISTENCIAS_CONTEO), "conteo excluye STCKCNTID INV (como el SP)");

// 5. Sucursales sin la columna de contraseña.
ok(!/PassOrig/i.test(C.SQL_SUCURSALES), "el SELECT de sucursales no pide la columna de contraseña");
const sucs = await C.sucursales();
ok(
  sucs.length === 2 && sucs.every((s) => Object.keys(s).join() === "clave,nombre"),
  "sucursales: sólo clave y nombre",
);
ok(!JSON.stringify(sucs).includes("NO-DEBE-SALIR"), "aunque la fila traiga la contraseña, no sale");
ok(
  !Sucursal.safeParse({ clave: "X", nombre: "Y", PassOrig: "z" }).success,
  "el esquema Sucursal es estricto",
);

// 6. Hilos: sólo activos, orden por nombre, IRIS del nombre.
ok(/WHERE activo = 1 ORDER BY color/.test(C.SQL_HILOS), "hilos: activo = 1 y ORDER BY nombre");
const hs = await C.hilos();
ok(hs.find((h) => h.clave === "D1")?.iris === "1001", "IRIS al final del nombre");
ok(hs.find((h) => h.clave === "D2")?.iris === "2002", "IRIS en medio del nombre");
ok(
  hs.find((h) => h.clave === "D3")?.iris === null && hs.find((h) => h.clave === "D3")?.rgb === null,
  "sin IRIS / sin RGB → null, no inventado",
);

// 7. Rutas y scopes del contrato.
const esperadas: Record<string, string> = {
  "/catalogo/familias": "catalogo:leer",
  "/catalogo/modelos": "catalogo:leer",
  "/catalogo/modelos/:sku13": "catalogo:leer",
  "/existencias/:sku13": "existencias:leer",
  "/sucursales": "sucursales:leer",
  "/hilos": "hilos:leer",
  "/textos/letras": "catalogo:leer",
  "/textos/ancho-posicion": "catalogo:leer",
};
ok(C.rutas.length === 8, "ocho rutas");
ok(
  /status = 'S'/.test(C.SQL_TEXTO_LETRAS) && /^SELECT/.test(C.SQL_TEXTO_CARACTERES),
  "textos: letras activas y caracteres de pvletrasTamanio, sólo SELECT",
);
ok(
  /Id_PosicionPrenda/.test(C.SQL_TEXTO_ANCHO_POSICION) && /@talla/.test(C.SQL_TEXTO_ANCHO_POSICION),
  "ancho de posición: el subSELECT de Usp_ObtieneCaracteresTextosPrendas, por @parámetro",
);
for (const r of C.rutas)
  ok(esperadas[r.plantilla] === r.scope, `${r.plantilla} con scope ${esperadas[r.plantilla]}`);
const fam = await C.familias();
ok(fam.length === 2, "familias simuladas");

configurarConsultorCatalogo(null);
console.log(`reglas-bridge-v1-catalogo: ${pasan} pasan, ${fallas} fallan`);
process.exit(fallas ? 1 : 0);
