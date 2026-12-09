/* Alarma de posición poco usada + las 3 al soltar (Diego, 9-dic-2026).
 * Las principales no disparan, una rara sí, el criterio es determinista y sale
 * de datos REALES (uso-por-prenda-6m.json). */
import porPrenda from "../../datos-reales/derivados/uso-por-prenda-6m.json";
import {
  MUESTRA_MINIMA,
  TOPE_AL_SOLTAR,
  UMBRAL_DE_PARTE,
  esClaveDeTexto,
  olvidarPosicionesConfirmadas,
  posicionPocoUsada,
  posicionYaConfirmada,
  recordarPosicionConfirmada,
  tresAlSoltar,
} from "../../src/lib/bordado/posicion-poco-usada";
import { clavePosicion } from "../../src/lib/ajuste-logo";
import { posicionesDeLaPrenda, SUBLINEAS_QUE_NO_SE_BORDAN } from "../../src/lib/posiciones-de-la-prenda";
import { seisMasUsadas, sirvePara } from "../../src/lib/puntos-por-region";
import { clavesPrincipalesDelTipo } from "../../src/lib/posicion-principal";

let fallos = 0;
const caso = (nombre: string, ok: boolean, detalle = "") => {
  if (!ok) fallos++;
  console.log(`${ok ? "OK " : "XX "} ${nombre}${ok ? "" : ` — ${detalle}`}`);
};

const USOS = porPrenda.usos as Record<string, Record<string, number>>;
const total = (g: string) => Object.values(USOS[g] ?? {}).reduce((a, b) => a + b, 0);

caso("umbral y muestra documentados", UMBRAL_DE_PARTE === 0.01 && MUESTRA_MINIMA === 30);

// 1 · Ninguna principal de ningún genérico con usos dispara la alarma.
let principales = 0;
const malas: string[] = [];
for (const g of Object.keys(USOS))
  for (const c of clavesPrincipalesDelTipo(g)) {
    principales++;
    const v = posicionPocoUsada(g, c);
    if (v.pocoUsada || v.nivel !== "principal") malas.push(`${g}/${c}`);
  }
caso(
  `las principales no disparan (${principales} revisadas)`,
  principales > 0 && malas.length === 0,
  malas.slice(0, 5).join(","),
);

// 2 · La más usada de una prenda con muestra no dispara; una con 0 usos, sí.
const SKU = "BACSCC0D03"; // 0801Z3 282 usos (uso-por-prenda-6m.json)
const t = total(SKU);
const mas = posicionPocoUsada(SKU, "0801Z3");
caso(
  "la más usada de la prenda no dispara",
  t >= MUESTRA_MINIMA && !mas.pocoUsada,
  JSON.stringify(mas),
);
const rara = posicionPocoUsada(SKU, "ZZ99ZZ");
caso(
  "una clave con 0 usos en una prenda con muestra dispara, por la prenda",
  rara.pocoUsada && rara.nivel === "prenda" && rara.usos === 0 && rara.total === t,
  JSON.stringify(rara),
);
caso("el motivo trae el número real", rara.motivo.includes(t.toLocaleString("es-MX")), rara.motivo);

// 3 · El corte es exactamente «menos de 1 %» de los bordados de la prenda.
let fuera = 0;
let revisadas = 0;
let alarmas = 0;
let usosConAlarma = 0;
let usosTotales = 0;
for (const [g, u] of Object.entries(USOS)) {
  const tg = total(g);
  if (tg < MUESTRA_MINIMA) continue;
  const princ = clavesPrincipalesDelTipo(g);
  for (const [c, n] of Object.entries(u)) {
    if (esClaveDeTexto(g, c)) continue; // el texto se mide contra el texto (§8)
    revisadas++;
    usosTotales += n;
    const v = posicionPocoUsada(g, c);
    const esperado = !princ.has(c) && n / tg < UMBRAL_DE_PARTE;
    if (v.pocoUsada !== esperado) fuera++;
    if (v.pocoUsada) {
      alarmas++;
      usosConAlarma += n;
    }
  }
}
caso(`logotipo: el corte es < 1 % de la prenda (${revisadas} pares)`, revisadas > 0 && fuera === 0, `${fuera}`);
console.log(
  `    medido: ${alarmas} de ${revisadas} pares prenda×posición con alarma; ` +
    `${usosConAlarma} de ${usosTotales} bordados (${((usosConAlarma / usosTotales) * 100).toFixed(1)} %)`,
);
caso(
  "la alarma no suena en la mayoría de los bordados reales (< 15 %)",
  usosConAlarma / usosTotales < 0.15,
  `${usosConAlarma}/${usosTotales}`,
);

// 4 · Hueco declarado: sin historial de la prenda ni de su clase, regla conservadora.
const hueco = posicionPocoUsada("QQQQQQQQQQ", "0803A0");
caso(
  "sin datos: se dice y se pide revisar",
  hueco.pocoUsada && hueco.nivel === "sin-datos" && hueco.usos === null,
  JSON.stringify(hueco),
);

// 5 · Determinista y sin importar mayúsculas/espacios.
const a = JSON.stringify(posicionPocoUsada(SKU, "0801SE"));
caso(
  "determinista",
  a === JSON.stringify(posicionPocoUsada(SKU, "0801SE")) &&
    a === JSON.stringify(posicionPocoUsada(` ${SKU.toLowerCase()} `, " 0801se ")),
  a,
);

// 6 · Las 3 al soltar: orden intacto, resto oculto, desplegado si la actual está oculta.
const lista = ["a", "b", "c", "d", "e"].map((clave) => ({ clave }));
const p = tresAlSoltar(lista);
caso(
  "3 a la vista en su orden y el resto oculto",
  TOPE_AL_SOLTAR === 3 &&
    p.visibles.map((x) => x.clave).join("") === "abc" &&
    p.ocultas.map((x) => x.clave).join("") === "de" &&
    !p.naceDesplegado,
);
caso("actual oculta: nace desplegado", tresAlSoltar(lista, "e").naceDesplegado);
caso("actual a la vista: nace plegado", !tresAlSoltar(lista, "b").naceDesplegado);
const pocas = tresAlSoltar(lista.slice(0, 3), "c");
caso("3 o menos: sin botón", pocas.ocultas.length === 0 && !pocas.naceDesplegado);

// 7 · LO RESALTADO NO SUENA. Medición: por prenda con historial y por región del
// ERP (posiciones de logotipo que se bordan, ≥ 2 en la región), las 3 primeras en
// el orden de la pantalla (top por tipo y región; sin él, usos de la prenda).
// Aproximación declarada: sin el filtro de medida por talla, que es del ERP vivo.
let prendas = 0;
let prendasConContradiccion = 0;
let resaltadas = 0;
let resaltadasPocoUsadas = 0;
let resaltadasQueSuenan = 0;
for (const g of Object.keys(USOS)) {
  const porRegion = new Map<number, { clave: string; u: number; tipo: number }[]>();
  for (const p of posicionesDeLaPrenda(g).posiciones) {
    if (p.idRegion == null || !sirvePara("logo", p.descripcion)) continue;
    if ((SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(p.sublinea)) continue;
    const k = clavePosicion(p);
    const lista = porRegion.get(p.idRegion) ?? [];
    if (!lista.some((x) => x.clave === k))
      lista.push({ clave: k, u: USOS[g]?.[k] ?? -1, tipo: Number(p.idTipoPrenda) });
    porRegion.set(p.idRegion, lista);
  }
  if (porRegion.size === 0) continue;
  prendas++;
  let contradice = false;
  for (const [idRegion, lista] of porRegion) {
    if (lista.length < 2) continue;
    const porUso = [...lista].sort((a, b) => b.u - a.u);
    const tipo = lista[0]!.tipo;
    const top = seisMasUsadas(porUso, {
      tipo: Number.isFinite(tipo) ? tipo : null,
      idRegion,
      modo: "logo",
    });
    const orden = top.fuente === "clave" ? porUso : top.todas;
    for (const x of tresAlSoltar(orden).visibles) {
      resaltadas++;
      if (posicionPocoUsada(g, x.clave).pocoUsada) {
        resaltadasPocoUsadas++;
        contradice = true;
      }
      if (posicionPocoUsada(g, x.clave, { resaltada: true }).pocoUsada) resaltadasQueSuenan++;
    }
  }
  if (contradice) prendasConContradiccion++;
}
console.log(
  `    medido: sin la exención, ${prendasConContradiccion} de ${prendas} prendas tendrían alguna de sus 3 ` +
    `resaltadas como poco usada (${resaltadasPocoUsadas} de ${resaltadas} resaltadas)`,
);
caso(
  "la contradicción era real (por eso existe la exención)",
  prendas > 0 && prendasConContradiccion > 0,
);
caso(
  `una resaltada al soltar NUNCA suena (${resaltadas} revisadas)`,
  resaltadas > 0 && resaltadasQueSuenan === 0,
  `${resaltadasQueSuenan}`,
);
const res = posicionPocoUsada(SKU, "ZZ99ZZ", { resaltada: true });
caso("resaltada: nivel «recomendada»", !res.pocoUsada && res.nivel === "recomendada");
caso(
  "la MISMA clave tras «Más posiciones» sí suena",
  posicionPocoUsada(SKU, "ZZ99ZZ").pocoUsada,
);

// 8 · EL TEXTO SE MIDE CONTRA EL TEXTO. El JSON sí trae posiciones de texto.
let usosTexto = 0;
let usosTextoAntes = 0; // lo que sonaba midiendo contra todos los bordados
let usosTextoHoy = 0;
let paresTexto = 0;
let paresTextoHoy = 0;
const clavesTexto = new Set<string>();
let ofrecidasTexto = 0;
let ofrecidasTextoHoy = 0;
for (const [g, u] of Object.entries(USOS)) {
  const tg = total(g);
  const princ = clavesPrincipalesDelTipo(g);
  for (const [c, n] of Object.entries(u)) {
    if (!esClaveDeTexto(g, c)) continue;
    clavesTexto.add(c);
    paresTexto++;
    usosTexto += n;
    if (tg >= MUESTRA_MINIMA && !princ.has(c) && n / tg < UMBRAL_DE_PARTE) usosTextoAntes += n;
    if (posicionPocoUsada(g, c).pocoUsada) {
      paresTextoHoy++;
      usosTextoHoy += n;
    }
  }
  for (const p of posicionesDeLaPrenda(g).posiciones) {
    if (sirvePara("logo", p.descripcion)) continue;
    ofrecidasTexto++;
    if (posicionPocoUsada(g, clavePosicion(p)).pocoUsada) ofrecidasTextoHoy++;
  }
}
console.log(
  `    medido: texto = ${clavesTexto.size} claves, ${usosTexto} bordados; contra todos los bordados sonaba en ` +
    `${usosTextoAntes}; contra el texto suena en ${usosTextoHoy} (${((usosTextoHoy / usosTexto) * 100).toFixed(1)} %), ` +
    `${paresTextoHoy} de ${paresTexto} pares; de ${ofrecidasTexto} posiciones de texto ofrecidas suenan ${ofrecidasTextoHoy}`,
);
caso("el JSON trae posiciones de texto con usos", clavesTexto.size > 0 && usosTexto > 0);
caso(
  "texto: suena en menos bordados reales que midiendo contra todos (y < 15 %)",
  usosTextoHoy < usosTextoAntes && usosTextoHoy / usosTexto < 0.15,
  `${usosTextoHoy}/${usosTexto} vs ${usosTextoAntes}`,
);
// La posición de texto más usada de una prenda con muestra de texto no suena.
let masUsadaSuena = 0;
let prendasConTexto = 0;
for (const [g, u] of Object.entries(USOS)) {
  const t = Object.entries(u).filter(([c]) => esClaveDeTexto(g, c));
  if (t.reduce((a, [, n]) => a + n, 0) < MUESTRA_MINIMA) continue;
  prendasConTexto++;
  const [c] = t.sort((a, b) => b[1] - a[1])[0]!;
  if (posicionPocoUsada(g, c).pocoUsada) masUsadaSuena++;
}
caso(
  `texto: la más usada de cada prenda no suena (${prendasConTexto} prendas)`,
  prendasConTexto > 0 && masUsadaSuena === 0,
  `${masUsadaSuena}`,
);

// 9 · Lo confirmado se recuerda por partida + SKU + clave (mover y regresar).
olvidarPosicionesConfirmadas();
caso("sin confirmar: no se recuerda", !posicionYaConfirmada("p1", SKU, "0801SE"));
recordarPosicionConfirmada("p1", SKU, "0801SE");
caso(
  "confirmada: se recuerda (sin importar mayúsculas)",
  posicionYaConfirmada("p1", ` ${SKU.toLowerCase()} `, " 0801se "),
);
caso(
  "otra partida, otro SKU u otra clave: vuelve a preguntar",
  !posicionYaConfirmada("p2", SKU, "0801SE") &&
    !posicionYaConfirmada("p1", "OTROSKU000", "0801SE") &&
    !posicionYaConfirmada("p1", SKU, "0801Z3"),
);
olvidarPosicionesConfirmadas();

if (fallos) {
  console.error(`\n${fallos} regla(s) rotas`);
  process.exit(1);
}
console.log("\nreglas-posicion-poco-usada: todo en orden");
