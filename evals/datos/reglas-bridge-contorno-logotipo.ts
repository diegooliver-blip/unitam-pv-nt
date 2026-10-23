/* GET /erp/logotipos/:clave/contorno (2026-10-23) · la lectura del contorno del
 * NT es un SELECT TOP de pvuPuntContornoImgLogo, pasa la guarda de sólo lectura,
 * y el cliente reconstruye el polígono encadenando LinFin → LinIni. Consultor y
 * fetch falsos: este eval nunca toca la base. */

const {
  SQL_CONTORNO_DEL_LOGO,
  claveDeRutaContorno,
  configurarConsultorLectura,
  contornoDelLogotipo,
} = await import("../../bridge/logotipos-lectura");
const { revisarConsulta } = await import("../../bridge/consultar-catalogo");
const { leerContornoDelOriginal, poligonoDeSegmentos } =
  await import("../../src/lib/erp/contorno-del-original");

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

comprobar("la consulta empieza con SELECT TOP", /^SELECT TOP \d+ /.test(SQL_CONTORNO_DEL_LOGO));
let guarda = true;
try {
  revisarConsulta({ nombre: "x", texto: SQL_CONTORNO_DEL_LOGO, parametros: [], timeoutMs: 1 });
} catch {
  guarda = false;
}
comprobar("pasa la guarda del consultor", guarda);
comprobar("ruta → clave", claveDeRutaContorno("/erp/logotipos/BS3938/contorno") === "BS3938");
comprobar("otra ruta → null", claveDeRutaContorno("/erp/logotipos/BS3938/imagen") === null);

/* BS3938 aro 13 (12-contorno-del-nt.md §3), segmentos en desorden, como el _Sel. */
const filas = [
  { LinIniX: 381, LinIniY: 359, LinFinX: 117, LinFinY: 359, Aro: 13 },
  { LinIniX: 117, LinIniY: 133, LinFinX: 381, LinFinY: 133, Aro: 13 },
  { LinIniX: 117, LinIniY: 359, LinFinX: 117, LinFinY: 133, Aro: 13 },
  { LinIniX: 381, LinIniY: 133, LinFinX: 381, LinFinY: 359, Aro: 13 },
];
let pedida = "";
configurarConsultorLectura(async (c) => {
  pedida = String(c.parametros[0]?.valor);
  return pedida === "BS3938" ? filas : [];
});
const c = await contornoDelLogotipo(" bs3938 ");
comprobar(
  "lee 4 segmentos con aro 13",
  c?.segmentos.length === 4 && c.aro === 13 && !c.sinContorno,
);
comprobar("parámetro en mayúsculas", pedida === "BS3938");
const vacio = await contornoDelLogotipo("PB1");
comprobar("sin filas → sinContorno", vacio?.sinContorno === true && vacio.aro === null);
comprobar("clave inválida → null", (await contornoDelLogotipo("x;drop")) === null);

const pol = poligonoDeSegmentos(c!.segmentos);
comprobar("polígono encadenado de 4 vértices", pol.length === 4, JSON.stringify(pol));
const xs = pol.map((p) => p.x);
const ys = pol.map((p) => p.y);
const ancho = Math.trunc(((Math.max(...xs) - Math.min(...xs)) / 32) * 10) / 10;
const alto = Math.trunc(((Math.max(...ys) - Math.min(...ys)) / 32) * 10) / 10;
comprobar("medida = catálogo (8.2 × 7.0)", ancho === 8.2 && alto === 7, `${ancho} × ${alto}`);

const fetchFalso: typeof fetch = async () =>
  new Response(JSON.stringify(c), { status: 200, headers: { "content-type": "application/json" } });
const cli = await leerContornoDelOriginal("BS3938", { base: "http://bridge", f: fetchFalso });
comprobar("cliente lee el contorno", cli.disponible && cli.segmentos.length === 4);
const sinBridge = await leerContornoDelOriginal("BS3938", { base: null });
comprobar("sin bridge → no disponible, con motivo", !sinBridge.disponible);

if (fallas) {
  console.log(`\n${fallas} falla(s).`);
  process.exit(1);
}
console.log("\nContorno del NT por el bridge: todo en orden.");
