/* v44 · P5 · Las 3 posiciones más usadas + «Más». Ranking como dato: sólo
 * válidas, cliente primero, respaldo modelo → clase → orden del ERP,
 * agrupación por región y procedencia con fechas. Datos REALES del repo
 * (uso-por-prenda-talla-6m.json, uso-por-prenda-6m.json). */
import porPrenda from "../../datos-reales/derivados/uso-por-prenda-6m.json";
import {
  MARCA_DEL_CLIENTE,
  nombreCorto,
  posicionesQueUsaElCliente,
  rankingDePosiciones,
  regionDelEstudio,
} from "../../src/lib/posiciones-mas-usadas";

let fallos = 0;
const caso = (nombre: string, ok: boolean, detalle = "") => {
  if (!ok) fallos++;
  console.log(`${ok ? "OK " : "XX "} ${nombre}${ok ? "" : ` — ${detalle}`}`);
};

const SKU = "PLCSTPCJ6301C"; // polo con uso real por modelo: 0803A0 726, 0803A2 109, 0803B2 55…
const v = (clave: string, nombre: string, region?: string) => ({ clave, nombre, region });
const VALIDAS = [
  v("0803B2", "PECHO DERECHO", "Pecho derecho"),
  v("0805U4", "ESPALDA CENTRO", "Espalda"),
  v("0803A0", "PECHO IZQUIERDO", "Pecho izquierdo"),
  v("0801G9", "MANGA IZQUIERDA", "Manga izquierda"),
  v("0803A2", "PECHO IZQUIERDO ARRIBA", "Pecho izquierdo"),
  v("ZZ99ZZ", "CUELLO ATRAS", "Cuello"),
];

// 1 · Nunca devuelve una no válida (ni las del cliente fuera de la lista).
let r = rankingDePosiciones({ sku: SKU, validas: VALIDAS, delCliente: ["0809XX", "0803B2"] });
const todas = [...r.top, ...r.resto].map((p) => p.clave);
caso(
  "sólo válidas, sin repetir",
  todas.length === VALIDAS.length && todas.every((c) => VALIDAS.some((x) => x.clave === c)),
  todas.join(","),
);
caso("top de 3", r.top.length === 3 && r.resto.length === 3, `${r.top.length}/${r.resto.length}`);

// 2 · Cliente primero con marca; luego el modelo por usos.
caso(
  "cliente primero con marca",
  r.top[0]?.clave === "0803B2" &&
    r.top[0]?.marca === MARCA_DEL_CLIENTE &&
    r.top[0]?.origen === "cliente",
  JSON.stringify(r.top[0]),
);
caso(
  "después, más usada del modelo (0803A0 726, 0803A2 109)",
  r.top[1]?.clave === "0803A0" && r.top[2]?.clave === "0803A2" && r.top[1]?.origen === "modelo",
  r.top.map((p) => `${p.clave}:${p.origen}:${p.usos}`).join(" "),
);
caso("procedencia cliente", r.procedencia.nivel === "cliente", r.procedencia.nivel);

// 3 · Sin cliente: modelo; posición sin usos al final como «orden del ERP».
r = rankingDePosiciones({ sku: SKU, validas: VALIDAS });
caso(
  "modelo: 0803A0 > 0803A2 > 0803B2",
  r.top.map((p) => p.clave).join(",") === "0803A0,0803A2,0803B2",
  r.top.map((p) => p.clave).join(","),
);
const ultima = [...r.top, ...r.resto].at(-1)!;
caso(
  "sin usos → orden del ERP al final",
  ultima.clave === "ZZ99ZZ" && ultima.origen === "orden del ERP",
  JSON.stringify(ultima),
);
caso(
  "procedencia con fechas y 6 meses",
  r.procedencia.nivel === "modelo" &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.procedencia.desde ?? "") &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.procedencia.corte ?? "") &&
    r.procedencia.meses === 6 &&
    r.procedencia.fuente.includes("REAL"),
  JSON.stringify(r.procedencia),
);

// 4 · Respaldo a CLASE: una clave con usos en otra prenda de la clase, 0 en el modelo.
let deClase: string | null = null;
for (const [g, usos] of Object.entries(porPrenda.usos as Record<string, Record<string, number>>)) {
  if (!g.startsWith("PL")) continue;
  for (const c of Object.keys(usos)) {
    const x = rankingDePosiciones({ sku: SKU, validas: [v(c, "X")] });
    if (x.top[0]?.origen === "clase") {
      deClase = c;
      break;
    }
  }
  if (deClase) break;
}
caso("hay respaldo por clase", deClase != null);
if (deClase) {
  const x = rankingDePosiciones({ sku: SKU, validas: [v("ZZ99ZZ", "Y"), v(deClase, "X")] });
  caso(
    "clase antes que orden del ERP",
    x.top[0]?.clave === deClase &&
      x.top[1]?.origen === "orden del ERP" &&
      x.procedencia.nivel === "clase",
    JSON.stringify(x.top),
  );
}

// 5 · Prenda sin datos: todo «orden del ERP», en el orden recibido.
const sin = rankingDePosiciones({
  sku: "XXNOEXISTE00X",
  validas: [v("ZZ01ZZ", "A"), v("ZZ02ZZ", "B")],
});
caso(
  "sin datos → orden del ERP, mismo orden",
  sin.top.map((p) => p.clave).join(",") === "ZZ01ZZ,ZZ02ZZ" &&
    sin.top.every((p) => p.origen === "orden del ERP") &&
    sin.procedencia.nivel === "erp",
  JSON.stringify(sin),
);

// 6 · ≤ 3 válidas → resto vacío, sin «Más».
const tres = rankingDePosiciones({ sku: SKU, validas: VALIDAS.slice(0, 3) });
caso(
  "≤3 válidas → resto vacío",
  tres.top.length === 3 && tres.resto.length === 0 && tres.porRegion.length === 0,
);

// 7 · Agrupación por región del resto.
r = rankingDePosiciones({ sku: SKU, validas: VALIDAS });
const regiones = r.porRegion.map((g) => g.region);
caso(
  "resto agrupado por región en orden Frente, Espalda, Mangas, Cuello, Otras",
  regiones.join(",") === "Espalda,Mangas,Cuello" &&
    r.porRegion.reduce((n, g) => n + g.posiciones.length, 0) === r.resto.length,
  regiones.join(","),
);
caso(
  "regiones del estudio",
  regionDelEstudio("Pecho izquierdo") === "Frente" &&
    regionDelEstudio("Puño derecho") === "Mangas" &&
    regionDelEstudio("Espalda alta") === "Espalda" &&
    regionDelEstudio("Cuello") === "Cuello" &&
    regionDelEstudio("Pierna") === "Otras",
);

// 8 · Nombre corto.
const nc = ["PECHO IZQUIERDO", "MANGA DERECHA ARRIBA DEL PUÑO", "Espalda"].map(nombreCorto);
caso(
  "nombre corto ≤ 18",
  nc.every((s) => s.length <= 18) && nc[0] === "Pecho izquierdo",
  nc.join(" | "),
);

// 9 · Historial del cliente: por modelo, luego genérico; sin posición no cuenta.
const logo = (linea: string, sublinea: string, posicion: string) => ({
  logo: "LN1",
  descripcion: "",
  posicion,
  linea,
  sublinea,
  descripcionPosicion: "",
  claveTamano: "LG001A",
  cantidad: 1,
  conNombre: false,
});
const partida = (clave: string, logos: ReturnType<typeof logo>[]) =>
  ({ clave, logos }) as unknown as Parameters<
    typeof posicionesQueUsaElCliente
  >[0][number]["partidas"][number];
const hist = [
  { fecha: "2026-01-01", partidas: [partida("PLCSTPCJ6302C", [logo("08", "03", "A2")])] },
  {
    fecha: "2026-05-01",
    partidas: [partida("PLCSTPCJ6301C", [logo("08", "03", "B2"), logo("", "", "")])],
  },
];
caso(
  "cliente: modelo de 13 primero",
  posicionesQueUsaElCliente(hist, SKU).join(",") === "0803B2",
  posicionesQueUsaElCliente(hist, SKU).join(","),
);
caso(
  "cliente: sin el modelo, genérico de 10",
  posicionesQueUsaElCliente(hist, "PLCSTPCJ6309C").join(",") === "0803B2,0803A2",
  posicionesQueUsaElCliente(hist, "PLCSTPCJ6309C").join(","),
);
caso("cliente: otra prenda → []", posicionesQueUsaElCliente(hist, "CAVSML0F4301C").length === 0);

console.log(fallos === 0 ? "\nTodo bien." : `\n${fallos} fallo(s).`);
process.exit(fallos === 0 ? 0 : 1);
