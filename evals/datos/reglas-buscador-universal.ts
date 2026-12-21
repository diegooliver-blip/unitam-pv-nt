import {
  buscar,
  NIVEL,
  paraComparar,
  partirResaltado,
  prepararIndice,
  type CamposDeBusqueda,
} from "@/lib/buscador/motor";
import { paraCompararConMapa } from "@/lib/buscador/normalizar";
import { paraComparar as deLaBusquedaRapida } from "@/lib/busqueda-rapida";
import { distanciaEdicion as deLaSemantica } from "@/lib/busqueda-semantica";
import { distanciaEdicion } from "@/lib/buscador/distancia";
import { telasDelTipo } from "@/lib/erp/telas-de-muestra";
import { camposDeTela } from "@/lib/erp/sugerir-tela-de-muestra";

/* EL BUSCADOR UNIVERSAL (comentario 4 de sucursal, 2026-12-21): las reglas del
 * motor `src/lib/buscador/motor.ts`, las mismas para toda lista. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type Fila = { nombre: string; clave: string; nota?: string };
const campos = (f: Fila): CamposDeBusqueda => ({
  nombre: f.nombre,
  clave: f.clave,
  extras: f.nota ? [f.nota] : [],
});
const TELAS: Fila[] = [
  { nombre: "Gabardina azul marino", clave: "GAB-0310", nota: "100 % algodón" },
  { nombre: "Piqué blanco", clave: "PIQ-0101", nota: "polo" },
  { nombre: "Oxford celeste", clave: "OXF-0207" },
  { nombre: "Tela piqué negra", clave: "PIQ-0102" },
  { nombre: "Algodón peinado", clave: "ALG-0001" },
  { nombre: "Mezclilla 14 oz", clave: "MEZ-0014" },
  { nombre: "PIQ", clave: "X-1" },
];
const indice = prepararIndice(TELAS, { campos });
const nombres = (q: string, o?: { tolerancia?: boolean }) =>
  buscar(indice, q, o).map((r) => r.item.nombre);

console.log("\nUn solo normalizador y una sola distancia");
comprobar("busqueda-rapida reexporta el del motor", deLaBusquedaRapida === paraComparar);
comprobar("busqueda-semantica reexporta la distancia", deLaSemantica === distanciaEdicion);
comprobar(
  "el mapa carácter por carácter da el mismo texto plano",
  ["Piqué", "PUÑO BAMBÚ", "Algodón 100 %", "cafe\u0301 con e\u0301"].every(
    (t) => paraCompararConMapa(t).plano === paraComparar(t),
  ),
);

console.log("\nMayúsculas, acentos y parte de palabra");
comprobar("«pique» encuentra «Piqué»", nombres("pique").includes("Piqué blanco"));
comprobar("«PIQUÉ» también", nombres("PIQUÉ").includes("Tela piqué negra"));
comprobar(
  "«algodon» encuentra «Algodón»",
  nombres("algodon").join() === "Algodón peinado,Gabardina azul marino",
);
comprobar("parte de palabra: «bardin»", nombres("bardin").join() === "Gabardina azul marino");
comprobar(
  "por lo que dice el extra: «polo»",
  nombres("polo").join() === "Piqué blanco",
  nombres("polo").join(),
);

console.log("\nPor clave");
comprobar("clave parcial «0310»", nombres("0310").join() === "Gabardina azul marino");
comprobar("clave parcial «oxf-02»", nombres("oxf-02").join() === "Oxford celeste");
comprobar(
  "clave exacta va primero aunque llegue al final",
  (() => {
    const r = buscar(indice, "x-1");
    return r[0]?.item.nombre === "PIQ" && r[0].nivel === NIVEL.claveExacta;
  })(),
);

console.log("\nVarias palabras");
comprobar(
  "invertidas: «marino gabardina»",
  nombres("marino gabardina").join() === "Gabardina azul marino",
);
comprobar("todas deben aparecer: «gabardina celeste»", nombres("gabardina celeste").length === 0);
comprobar("nombre + clave: «negra 0102»", nombres("negra 0102").join() === "Tela piqué negra");

console.log("\nError de dedo");
comprobar(
  "«gabradina» → Gabardina",
  (() => {
    const r = buscar(indice, "gabradina");
    return (
      r.length === 1 &&
      r[0]!.nivel === NIVEL.corregida &&
      r[0]!.corregidas[0]?.a === "gabardina" &&
      r[0]!.item.nombre === "Gabardina azul marino"
    );
  })(),
  nombres("gabradina").join(),
);
comprobar("«oxfrod» → Oxford", nombres("oxfrod").join() === "Oxford celeste");
comprobar("a medio escribir: «gabrad»", nombres("gabrad").join() === "Gabardina azul marino");
comprobar("menos de 4 letras no se corrige: «oxg»", nombres("oxg").length === 0);
comprobar("dos errores no pasan: «gabradima»", nombres("gabradima").length === 0);
comprobar(
  "si la palabra aparece tal cual, no se corrige hacia otras",
  (() => {
    const i = prepararIndice([{ n: "Bota" }, { n: "Bata" }], { campos: (x) => ({ nombre: x.n }) });
    return (
      buscar(i, "bota")
        .map((r) => r.item.n)
        .join() === "Bota"
    );
  })(),
);
comprobar("0 resultados: «zzzz»", nombres("zzzz").length === 0);
comprobar(
  "consulta vacía: toda la lista en su orden",
  nombres("  ").join() === TELAS.map((t) => t.nombre).join(),
);

console.log("\nTolerancia apagada (listas que replican al ERP)");
const HILOS = [
  { n: "NARANJA 1254", c: "1254" },
  { n: "ROJO 1018", c: "1018" },
  { n: "ROJA 1147", c: "1147" },
  { n: "CAFE 1189", c: "1189" },
];
const hilos = prepararIndice(HILOS, { campos: (h) => ({ nombre: h.n, clave: h.c }) });
comprobar(
  "«rojo» sólo trae ROJO",
  buscar(hilos, "rojo", { tolerancia: false })
    .map((r) => r.item.n)
    .join() === "ROJO 1018",
);
comprobar("«rojp» no trae nada", buscar(hilos, "rojp", { tolerancia: false }).length === 0);
comprobar(
  "«naranga» no trae NARANJA",
  buscar(hilos, "naranga", { tolerancia: false }).length === 0,
);
comprobar(
  "con tolerancia, «naranga» sí",
  buscar(hilos, "naranga")
    .map((r) => r.item.n)
    .join() === "NARANJA 1254",
);
comprobar(
  "ni con tolerancia «rojo» trae NARANJA",
  !buscar(hilos, "rojo").some((r) => r.item.n.startsWith("NARANJA")),
);

console.log("\nRangos de resaltado sobre el texto original");
const pinta = (texto: string, q: string) => {
  const i = prepararIndice([texto], { campos: (t) => ({ nombre: t }) });
  const r = buscar(i, q)[0];
  return r
    ? partirResaltado(texto, r.resaltes.nombre)
        .filter((t) => t.marcado)
        .map((t) => t.texto)
        .join("|")
    : "(nada)";
};
comprobar(
  "«pique» pinta «piqué»",
  pinta("Tela piqué negra", "pique") === "piqué",
  pinta("Tela piqué negra", "pique"),
);
comprobar("«algod» pinta «Algod»", pinta("Algodón peinado", "algod") === "Algod");
comprobar(
  "«don pei» pinta dos tramos",
  pinta("Algodón peinado", "don pei") === "dón|pei",
  pinta("Algodón peinado", "don pei"),
);
comprobar(
  "acento descompuesto (e + ´) se pinta entero",
  pinta("Pique\u0301 blanco", "pique") === "Pique\u0301",
  JSON.stringify(pinta("Pique\u0301 blanco", "pique")),
);
comprobar(
  "la corregida pinta la palabra buena",
  pinta("Gabardina azul", "gabradina") === "Gabardina",
);
comprobar(
  "la clave trae sus propios rangos",
  (() => {
    const r = buscar(indice, "0310")[0]!;
    return r.resaltes.clave.join() === "4,8" && r.resaltes.nombre.length === 0;
  })(),
);
comprobar(
  "partirResaltado devuelve el texto completo",
  partirResaltado("Tela piqué negra", [[5, 10]])
    .map((t) => t.texto)
    .join("") === "Tela piqué negra",
);

console.log("\nOrden");
comprobar(
  "empieza por > contiene",
  (() => {
    const i = prepararIndice(["Contrapiqué", "Piqué liso", "Tela piqué"], {
      campos: (t) => ({ nombre: t }),
    });
    return (
      buscar(i, "pique")
        .map((r) => r.item)
        .join() === "Piqué liso,Tela piqué,Contrapiqué"
    );
  })(),
);
comprobar(
  "dentro de un nivel manda el orden original",
  (() => {
    const lista = Array.from({ length: 50 }, (_, k) => `Polo ${String(50 - k).padStart(2, "0")}`);
    const i = prepararIndice(lista, { campos: (t) => ({ nombre: t }) });
    return (
      buscar(i, "polo")
        .map((r) => r.item)
        .join() === lista.join()
    );
  })(),
);

console.log("\nNombre o clave antes que sólo extras");
comprobar(
  "«pique»: primero los que lo dicen en el nombre, aunque lleguen después",
  (() => {
    const lista = [
      { n: "Playera polo", x: "tejido piqué 50/50" },
      { n: "Contrapiqué", x: "" },
      { n: "Piqué blanco", x: "" },
      { n: "Camisa", x: "piqué" },
    ];
    const i = prepararIndice(lista, { campos: (f) => ({ nombre: f.n, extras: [f.x] }) });
    const r = buscar(i, "pique");
    return (
      r.map((f) => f.item.n).join() === "Piqué blanco,Contrapiqué,Playera polo,Camisa" &&
      r.map((f) => f.soloEnExtras).join() === "false,false,true,true"
    );
  })(),
);
comprobar(
  "varias palabras: basta una sólo en extras para ir después",
  (() => {
    const lista = [
      { n: "Gabardina", x: "azul marino" },
      { n: "Gabardina azul", x: "" },
    ];
    const i = prepararIndice(lista, { campos: (f) => ({ nombre: f.n, extras: [f.x] }) });
    return (
      buscar(i, "azul gabardina")
        .map((f) => f.item.n)
        .join() === "Gabardina azul,Gabardina"
    );
  })(),
);
comprobar(
  "una corregida en el nombre va antes que una exacta sólo en extras",
  (() => {
    const lista = [
      { n: "Bata", x: "tela oxford gruesa" },
      { n: "Oxford celeste gabardina", x: "" },
    ];
    const i = prepararIndice(lista, { campos: (f) => ({ nombre: f.n, extras: [f.x] }) });
    return buscar(i, "oxford gabradina")[0]?.item.n === "Oxford celeste gabardina";
  })(),
);

console.log("\nLas telas de muestra reales");
const reales = telasDelTipo(1);
const iReales = prepararIndice(reales, { campos: camposDeTela });
comprobar(`hay telas del tipo 1 (${reales.length})`, reales.length > 8);
comprobar(
  "un artículo completo deja primero esa tela",
  buscar(iReales, reales[reales.length - 1]!.art)[0]?.item.art === reales[reales.length - 1]!.art,
);
comprobar(
  "«pique» y «oxford» dejan primero una tela que lo dice en su nombre o artículo",
  ["pique", "oxford", "gabardina", "mezclilla"].every((q) => {
    const r = buscar(iReales, q);
    const conNombre = r.filter((x) => !x.soloEnExtras).length;
    return (
      r.slice(0, conNombre).every((x) => !x.soloEnExtras) &&
      r.slice(conNombre).every((x) => x.soloEnExtras)
    );
  }),
);
comprobar(
  "«gabradina» encuentra lo mismo que «gabardina»",
  (() => {
    const bien = buscar(iReales, "gabardina").length;
    return bien === 0 || buscar(iReales, "gabradina").length > 0;
  })(),
);

console.log("\nRendimiento");
const PAL = [
  "gabardina",
  "piqué",
  "oxford",
  "algodón",
  "mezclilla",
  "popelina",
  "dry",
  "azul",
  "marino",
  "blanco",
  "negro",
  "rojo",
  "celeste",
  "caballero",
  "dama",
  "manga",
  "larga",
  "corta",
];
const muchos = Array.from({ length: 5000 }, (_, k) => ({
  nombre: `${PAL[k % 18]} ${PAL[(k * 7 + 3) % 18]} ${PAL[(k * 11 + 5) % 18]} modelo${k}`,
  clave: `ART${String(k).padStart(6, "0")}C`,
  nota: `${PAL[(k * 5 + 1) % 18]} ${PAL[(k * 13 + 2) % 18]} linea${k % 97}`,
}));
const t0 = performance.now();
const iMuchos = prepararIndice(muchos, { campos });
const tIndice = performance.now() - t0;
comprobar(`preparar 5 000 elementos < 500 ms (${tIndice.toFixed(0)} ms)`, tIndice < 500);
let peor = 0;
let cual = "";
for (const q of [
  "g",
  "ga",
  "gab",
  "gabardina",
  "gabardina azul",
  "marino pique larga",
  "art0012",
  "gabradina",
  "gabradina azl marino",
  "mezcliya",
  "zzzzzz",
  "modelo4999",
]) {
  buscar(iMuchos, q);
  const t = performance.now();
  buscar(iMuchos, q);
  const d = performance.now() - t;
  if (d > peor) {
    peor = d;
    cual = q;
  }
}
comprobar(`cada tecla < 100 ms con 5 000 (peor: ${peor.toFixed(1)} ms en «${cual}»)`, peor < 100);
comprobar("con 5 000 sigue encontrando: «modelo4999»", buscar(iMuchos, "modelo4999").length === 1);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
