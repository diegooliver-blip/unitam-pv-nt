import { PRENDAS, rangoPrenda, seOfrece, type Prenda } from "@/lib/catalogo-oficial";
import { paraComparar } from "@/lib/busqueda-rapida";
import { compararPrendas } from "@/lib/vitrinas-del-catalogo";
import {
  buscarHibrido,
  coincideTexto,
  consultaCorregida,
  consultaParaElModelo,
  desplegarAbreviaturas,
  distanciaEdicion,
  ordenarHibrido,
  PREFIJOS_E5,
  textoDeLaPrenda,
  vocabularioDe,
  type PuntajesSemanticos,
} from "@/lib/busqueda-semantica";
import {
  carpetaDeModelos,
  cargarExtractor,
  embeber,
  leerIndice,
  similitudes,
} from "@/server/catalogo/modelo-embeddings.server";
import { CONSULTAS, type Consulta } from "./consultas-de-mostrador";

/* v45 · BÚSQUEDA SEMÁNTICA: las reglas puras y la MEDICIÓN.
 *
 *   npm run datos:probar:busqueda-semantica
 *
 * 1. Reglas de `src/lib/busqueda-semantica.ts` (sin modelo).
 * 2. 40 consultas de mostrador (`consultas-de-mostrador.ts`) contra el catálogo
 *    real: la búsqueda de HOY (texto, igual que v44) contra la HÍBRIDA (texto +
 *    dedo + abreviaturas + significado), con el modelo y el índice reales de
 *    `modelos/embeddings`, por el mismo camino que el servidor. Precisión@5 =
 *    de las 5 primeras, cuántas son la prenda esperada; acierto@5 = al menos
 *    una. La híbrida se activa sólo si mejora claramente: aquí se exige. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const cmp = compararPrendas();
const catalogo = PRENDAS.filter(seOfrece)
  .filter((m) => !(m.cotizable && !rangoPrenda(m.sku, "MENUDEO")))
  .sort(cmp);
const desplegado = new Map(catalogo.map((p) => [p.sku, textoDeLaPrenda(p)]));
const vocab = vocabularioDe(catalogo);

console.log("\nAbreviaturas del ERP, desplegadas");
comprobar(
  "OVEROL IND ML GAB … C/CINT REF",
  desplegarAbreviaturas("OVEROL IND ML GAB TEXAS 100%ALG C/CINT REF") ===
    "OVEROL INDUSTRIAL MANGA LARGA GABARDINA TEXAS 100%ALGODÓN CON CINTA REFLEJANTE",
);
comprobar(
  "PANT IND C.RECTO",
  desplegarAbreviaturas("PANT IND C.RECTO").includes("PANTALÓN INDUSTRIAL CORTE RECTO"),
);
comprobar(
  "PLAY C/RED MC",
  desplegarAbreviaturas("PLAY C/RED MC") === "PLAYERA CUELLO REDONDO MANGA CORTA",
);
comprobar("BATA LARGA PARA DRA", desplegarAbreviaturas("BATA LARGA PARA DRA").endsWith("DOCTORA"));
comprobar(
  "no toca palabras que contienen la abreviatura",
  desplegarAbreviaturas("MALLA PLAYERA") === "MALLA PLAYERA",
);
const sinNombre = catalogo.find((p) => p.descripcion.trim().toUpperCase() === p.sku);
comprobar(
  "la prenda sin nombre en el ERP no inventa uno: sólo su familia",
  !sinNombre || !textoDeLaPrenda(sinNombre).includes(sinNombre.sku),
  sinNombre ? textoDeLaPrenda(sinNombre) : "",
);

console.log("\nErrores de dedo");
comprobar(
  "distancia con transposición",
  distanciaEdicion("camiza", "camisa") === 1 && distanciaEdicion("plyaera", "playera") === 1,
);
comprobar("plaera → playera", consultaCorregida("plaera", vocab).texto === "playera");
comprobar("chamara → chamarra", consultaCorregida("chamara", vocab).texto === "chamarra");
comprobar("overrol → overol", consultaCorregida("overrol", vocab).texto === "overol");
comprobar(
  "cami (a media palabra) no se toca",
  consultaCorregida("cami", vocab).cambios.length === 0,
);
comprobar("botas → bota (plural, no batas)", consultaCorregida("botas", vocab).texto === "bota");
comprobar("palabras cortas no se corrigen", consultaCorregida("pol", vocab).cambios.length === 0);
comprobar("los SKU no se corrigen", consultaCorregida("plcsctpd0310c", vocab).cambios.length === 0);
comprobar(
  "al modelo no le llegan las correcciones de dedo",
  consultaParaElModelo("uniforme medico") === "uniforme medico",
);
comprobar(
  "al modelo sí le llegan los sinónimos",
  consultaParaElModelo("cachucha roja") === "gorra roja",
);

console.log("\nEl orden híbrido: el texto de hoy sigue mandando");
{
  const a = { sku: "A" };
  const b = { sku: "B" };
  const c = { sku: "C" };
  const sen = (x: { sku: string }) => ({
    exacta: x.sku === "A",
    amplia: false,
    cobertura: x.sku === "A" ? 1 : 0,
  });
  const p: PuntajesSemanticos = new Map([
    ["A", 0.81],
    ["B", 0.93],
    ["C", 0.7],
  ]);
  const r = ordenarHibrido([a, b, c], sen, p, 2);
  comprobar("la coincidencia de texto va primero aunque el modelo prefiera otra", r.lista[0] === a);
  comprobar(
    "el modelo rescata lo que el texto no encontró",
    r.lista[1] === b && r.rescatadas === 1,
  );
  comprobar("lo poco parecido no se rescata", !r.lista.includes(c));
  const sin = ordenarHibrido([a, b, c], sen, null, 2);
  comprobar(
    "sin modelo, exactamente la búsqueda de texto",
    sin.lista.length === 1 && sin.lista[0] === a,
  );
}
{
  const hoy = catalogo.filter((m) => coincideTexto(m, "polo"));
  const sinModelo = buscarHibrido(catalogo, "polo", vocab, (x) => desplegado.get(x.sku)!, null);
  comprobar(
    "«polo» sin modelo: las mismas prendas y en el mismo orden que hoy",
    hoy.length > 0 && hoy.every((p, i) => sinModelo.lista[i] === p),
  );
}

/* ── La medición ──────────────────────────────────────────────────────── */
const carpeta = carpetaDeModelos();
const indice = carpeta ? leerIndice(carpeta) : null;
if (!carpeta || !indice) {
  comprobar(
    "el modelo y el índice están en modelos/embeddings",
    false,
    "npm run modelo:embeddings && npm run catalogo:embeddings",
  );
  process.exit(1);
}
const t0 = performance.now();
const ext = await cargarExtractor(carpeta);
const cargaMs = performance.now() - t0;
const tiempos: number[] = [];
async function puntajes(q: string): Promise<PuntajesSemanticos> {
  const a = performance.now();
  const [v] = await embeber(ext, [q], PREFIJOS_E5.consulta);
  const s = similitudes(indice!, v!);
  tiempos.push(performance.now() - a);
  return new Map(indice!.skus.map((sku, i) => [sku, s[i]!]));
}
const enIndice = new Set(indice.skus);
comprobar(
  "el índice cubre todo el catálogo que se ofrece",
  catalogo.every((p) => enIndice.has(p.sku)),
  `${catalogo.filter((p) => !enIndice.has(p.sku)).length} sin índice`,
);

type Medida = { hit: number; p5: number };
const medir = (lista: readonly Prenda[], c: Consulta): Medida => {
  const top = lista.slice(0, 5);
  return { hit: top.some(c.es) ? 1 : 0, p5: top.filter(c.es).length / 5 };
};
const variantes = ["hoy", "texto+dedo", "híbrida", "híbrida sin sinónimos"] as const;
type Variante = (typeof variantes)[number];
const suma = new Map<string, Medida>();
const sumar = (k: string, m: Medida) => {
  const s = suma.get(k) ?? { hit: 0, p5: 0 };
  suma.set(k, { hit: s.hit + m.hit, p5: s.p5 + m.p5 });
};
const cuenta = new Map<string, number>();
const filas: string[] = [];
const des = (x: Prenda) => desplegado.get(x.sku)!;
for (const c of CONSULTAS) {
  const t = paraComparar(c.q.trim());
  const listas: Record<Variante, readonly Prenda[]> = {
    hoy: catalogo.filter((m) => coincideTexto(m, t)),
    "texto+dedo": buscarHibrido(catalogo, t, vocab, des, null).lista,
    híbrida: buscarHibrido(catalogo, t, vocab, des, await puntajes(consultaParaElModelo(t))).lista,
    "híbrida sin sinónimos": buscarHibrido(
      catalogo,
      t,
      vocab,
      des,
      await puntajes(consultaParaElModelo(t, {})),
      {},
    ).lista,
  };
  cuenta.set(c.tipo, (cuenta.get(c.tipo) ?? 0) + 1);
  const m = Object.fromEntries(variantes.map((v) => [v, medir(listas[v], c)])) as Record<
    Variante,
    Medida
  >;
  for (const v of variantes) {
    sumar(v, m[v]);
    sumar(`${v}|${c.tipo}`, m[v]);
  }
  filas.push(
    `  ${c.tipo.padEnd(8)} ${c.q.padEnd(33)} hoy ${m.hoy.p5.toFixed(1)} → híbrida ${m.híbrida.p5.toFixed(1)}  | ${listas.híbrida
      .slice(0, 2)
      .map((p) => p.descripcion.slice(0, 30))
      .join(" / ")}`,
  );
  if (c.tipo === "exacta")
    comprobar(
      `«${c.q}» (ya la resolvía el texto) no empeora`,
      m.híbrida.p5 >= m.hoy.p5,
      `${m.hoy.p5} → ${m.híbrida.p5}`,
    );
}
console.log("\nLas 40 consultas (precisión@5)");
console.log(filas.join("\n"));

const n = CONSULTAS.length;
const pct = (x: number, d: number) => `${((x / d) * 100).toFixed(1)} %`;
console.log("\nResumen                     precisión@5   acierto@5");
for (const v of variantes) {
  const s = suma.get(v)!;
  console.log(`  ${v.padEnd(26)} ${pct(s.p5, n).padStart(9)}   ${pct(s.hit, n).padStart(9)}`);
}
console.log("\nPor tipo (precisión@5: hoy → híbrida)");
for (const [tipo, k] of cuenta) {
  const h = suma.get(`hoy|${tipo}`)!;
  const y = suma.get(`híbrida|${tipo}`)!;
  console.log(`  ${tipo.padEnd(9)} (${k})  ${pct(h.p5, k)} → ${pct(y.p5, k)}`);
}
tiempos.sort((a, b) => a - b);
const p50 = tiempos[Math.floor(tiempos.length * 0.5)]!;
const p95 = tiempos[Math.floor(tiempos.length * 0.95)]!;
console.log(
  `\nLatencia de la consulta en CPU (embedding + 593 cosenos): p50 ${p50.toFixed(1)} ms · p95 ${p95.toFixed(1)} ms · carga del modelo ${cargaMs.toFixed(0)} ms`,
);

const hoy = suma.get("hoy")!;
const hib = suma.get("híbrida")!;
comprobar(
  "la híbrida mejora claramente (≥ +25 puntos de precisión@5)",
  hib.p5 - hoy.p5 >= 0.25 * n,
  `${pct(hoy.p5, n)} → ${pct(hib.p5, n)}`,
);
comprobar(
  "y gana también sin la lista de sinónimos",
  suma.get("híbrida sin sinónimos")!.p5 > hoy.p5 + 0.25 * n,
);
comprobar("la consulta cabe en la meta de 60 ms (p95)", p95 < 60, `${p95.toFixed(1)} ms`);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
