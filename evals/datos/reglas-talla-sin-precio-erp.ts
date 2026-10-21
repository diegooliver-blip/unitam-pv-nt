import preciosErp from "@/../datos-reales/derivados/precios-iv00108.json";
import { PRENDAS, seOfrece, tallaSeOfrece, tallasQueSeOfrecen } from "@/lib/catalogo-oficial";
import { tallasDelModelo, tallasQueSeOfrecenDelModelo } from "@/lib/edicion-pedido";

/* TALLA SIN PRECIO DEL ERP, ESCONDIDA (2026-10-21).
 *
 * Desde el 2026-10-15 se cobra con el precio por talla de IV00108. Una talla
 * que el ERP no cotiza no se ofrece (ficha del paso Prendas, «Agregar talla»,
 * cambio de modelo), pero sigue en `Prenda.tallas` para el historial.
 * Caso conocido: PLCSTPCJ6316C se ofrecía en XS sin precio en el ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const PRECIOS = (preciosErp as { precios: Record<string, unknown> }).precios;

const polo = PRENDAS.find((p) => p.sku === "PLCSTPCJ6316C");
comprobar("existe el polo PLCSTPCJ6316C", Boolean(polo));
if (polo) {
  comprobar("IV00108 no trae PLCSTPCJ6316CXS", PRECIOS["PLCSTPCJ6316CXS"] === undefined);
  comprobar(
    "XS sigue en el catálogo (historial)",
    polo.tallas.includes("XS"),
    polo.tallas.join(","),
  );
  comprobar("XS no se ofrece", !tallasQueSeOfrecen(polo).includes("XS"));
  comprobar(
    "«Agregar talla» tampoco la ofrece; `tallasDelModelo` la conserva",
    !tallasQueSeOfrecenDelModelo(polo.sku).includes("XS") &&
      tallasDelModelo(polo.sku).includes("XS"),
  );
  comprobar(
    "las que el ERP cotiza sí se ofrecen",
    ["CH", "0M", "0L", "XL", "2L"].every((t) => tallasQueSeOfrecen(polo).includes(t)),
    tallasQueSeOfrecen(polo).join(","),
  );
}

/* El invariante, sobre todo el catálogo: toda talla ofrecida de un modelo con
 * SKUs en IV00108 tiene su SKU de 15 con precio. */
const conSkusErp = (sku: string) =>
  Object.keys(PRECIOS).some((k) => k.startsWith(sku.slice(0, 10)));
let escondidas = 0;
let escondidasOfrecidas = 0;
let malas = 0;
for (const p of PRENDAS) {
  const ofrecidas = tallasQueSeOfrecen(p);
  const n = p.tallas.length - ofrecidas.length;
  escondidas += n;
  if (seOfrece(p)) escondidasOfrecidas += n;
  if (p.sku.length === 13 && Object.keys(PRECIOS).some((k) => k.startsWith(p.sku)))
    for (const t of ofrecidas) if (PRECIOS[`${p.sku}${t}`] === undefined) malas += 1;
  if (!conSkusErp(p.sku) && n > 0) malas += 1;
}
comprobar(
  "ninguna talla ofrecida sin precio en IV00108, y sin SKUs en IV00108 no se esconde nada",
  malas === 0,
  `${malas}`,
);
comprobar("tallaSeOfrece no distingue mayúsculas", tallaSeOfrece("plcstpcj6316c", "ch"));
console.log(
  `\n  Combinaciones prenda×talla escondidas: ${escondidas} en todo PRENDAS, ` +
    `${escondidasOfrecidas} en prendas que se ofrecen (con foto).`,
);

if (fallas > 0) {
  console.log(`\n${fallas} falla(s).`);
  process.exit(1);
}
console.log("\nTodo en orden.");
