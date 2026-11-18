/* eslint-disable @typescript-eslint/no-explicit-any -- lee el JSON crudo del volcado del ERP, sin tipos. */
// Eval: erp-posiciones-por-prenda.json cuadra con sus conteos y con tres casos leídos del ERP.
import assert from "node:assert/strict";
import fs from "node:fs";

const d = JSON.parse(
  fs.readFileSync("datos-reales/derivados/erp-posiciones-por-prenda.json", "utf8"),
);
const tipo = (id: number) => d.tiposPrenda.find((t: { id: number }) => t.id === id);
const pos = (t: any) => t.vistas.flatMap((v: any) => v.regiones.flatMap((r: any) => r.posiciones));
const espalda = (t: any) =>
  t.vistas.flatMap((v: any) => v.regiones).filter((r: any) => r.esEspalda && r.posiciones.length);

assert.equal(d.estado, "REAL");
assert.ok(d.fuente.sp.includes("spu_RegionesPrendaPosic_Sel"));
assert.equal(d.tiposPrenda.length, d.conteo.tiposPrenda);
const todas = d.tiposPrenda.flatMap((t: any) => [...pos(t), ...t.posicionesSinVista]);
assert.equal(todas.length, d.conteo.posicionesActivasBordado, "ninguna posición activa se pierde");
assert.equal(new Set(todas.map((p: any) => p.id)).size, todas.length, "sin duplicados");
assert.equal(d.conteo.filasTallaVaciaExcluidas, 2197);
assert.ok(
  d.series.every((s: any[]) => s.every((m) => m[0] !== "")),
  "talla vacía excluida",
);
assert.ok(!JSON.stringify(d).includes("\uFFFD"), "sin acentos rotos");

// Polo Caballero (7): 3 regiones de espalda. Cuello Espalda (posición 226, B6) trajo CH a 2L hasta el
// volcado del 2026-10-07; el ERP vivo la amplió: el 2026-11-18 pvuPosicionPrendaDetalle tiene 8 tallas
// 0S, XS, CH, 0M, 0L, XL, 2L, 3L (13 × 2.5 cm en todas), leído con SELECT directo. Dato del ERP, no del
// exportador: la regla sigue la cifra viva y fija que 4L sigue fuera.
const polo = tipo(7);
assert.equal(polo.genero, "hombre");
assert.equal(espalda(polo).length, 3);
const bata = espalda(polo).find((r: any) => r.nombre === "Cuello Espalda");
const tallasBata = new Set(
  bata.posiciones.flatMap((p: any) => d.series[p.medidas].map((m: any[]) => m[0])),
);
assert.deepEqual([...tallasBata], ["0S", "XS", "CH", "0M", "0L", "XL", "2L", "3L"]);

// Camisa Casual (13): clase PT_CAMISA, con SKU padre CACSMC0A22.
const camisa = tipo(13);
assert.equal(camisa.clase, "PT_CAMISA");
assert.ok(camisa.skusPadre.includes("CACSMC0A22"));

// Polo Dama (5): mujer, 3 espaldas; cada posición declara cómo se mide.
const dama = tipo(5);
assert.equal(dama.genero, "mujer");
assert.equal(espalda(dama).length, 3);
assert.ok(pos(dama).every((p: any) => p.mide === "diametro" || p.mide === "anchoAlto"));

console.log("reglas-posiciones-por-prenda: ok");
