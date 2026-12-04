import preciosErp from "@/../datos-reales/derivados/precios-iv00108.json";
import {
  articuloErp,
  PRENDAS,
  seOfrece,
  tallaSeOfrece,
  tallasQueSeOfrecen,
} from "@/lib/catalogo-oficial";
import { tallasDelModelo, tallasQueSeOfrecenDelModelo } from "@/lib/edicion-pedido";

/* TALLA SIN PRECIO DEL ERP, ESCONDIDA (2026-10-21).
 *
 * Desde el 2026-10-15 se cobra con el precio por talla de IV00108. Una talla
 * que el ERP no cotiza no se ofrece (ficha del paso Prendas, «Agregar talla»,
 * cambio de modelo), pero sigue en `Prenda.tallas` para el historial.
 * Caso conocido: PLCSTPCJ6316C se ofrecía en XS sin precio en el ERP.
 *
 * 2026-12-04 · bitácora de ingenieros, PRE-01: la corrida del polo sale ya de
 * UNITA..IV00101 y ahí NO existe PLCSTPCJ6316CXS (SELECT de ese día: sólo CH,
 * 0M, 0L, XL, 2L). La XS era de la corrida armada hasta el tope de la Lista
 * OFICIAL, no del ERP, así que ya ni se ofrece ni se guarda: no hay historial
 * posible de una talla que nunca existió. La regla sigue viva y se prueba donde
 * todavía hay corrida armada: el overol OVISMLSB17R4C (28, 30 y 32 sin precio
 * en IV00108) las conserva en `Prenda.tallas` y no las ofrece. */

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
    "la XS no es talla del artículo en IV00101: la corrida del polo es la del ERP",
    !articuloErp(polo.sku)?.vigentes.includes("XS") &&
      !articuloErp(polo.sku)?.descontinuadas.includes("XS") &&
      polo.tallas.join(",") === "CH,0M,0L,XL,2L",
    polo.tallas.join(","),
  );
  comprobar("XS no se ofrece", !tallasQueSeOfrecen(polo).includes("XS"));
  comprobar(
    "«Agregar talla» tampoco la ofrece, y `tallaSeOfrece` la sigue negando",
    !tallasQueSeOfrecenDelModelo(polo.sku).includes("XS") && !tallaSeOfrece(polo.sku, "XS"),
  );
  comprobar(
    "las que el ERP cotiza sí se ofrecen",
    ["CH", "0M", "0L", "XL", "2L"].every((t) => tallasQueSeOfrecen(polo).includes(t)),
    tallasQueSeOfrecen(polo).join(","),
  );
}

/* La regla, viva: sin precio en IV00108 no se ofrece, pero se conserva. */
const overol = PRENDAS.find((p) => p.sku === "OVISMLSB17R4C");
comprobar("existe el overol OVISMLSB17R4C (corrida armada)", Boolean(overol));
if (overol) {
  const sinPrecio = ["28", "30", "32"];
  comprobar(
    "IV00108 no trae 28, 30 ni 32 de ese overol",
    sinPrecio.every((t) => PRECIOS[`${overol.sku}${t}`] === undefined),
  );
  comprobar(
    "28, 30 y 32 siguen en el catálogo (historial)",
    sinPrecio.every((t) => overol.tallas.includes(t)),
    overol.tallas.join(","),
  );
  comprobar(
    "no se ofrecen, ni en la ficha ni en «Agregar talla»",
    sinPrecio.every(
      (t) =>
        !tallasQueSeOfrecen(overol).includes(t) &&
        !tallasQueSeOfrecenDelModelo(overol.sku).includes(t),
    ),
  );
  comprobar(
    "`tallasDelModelo` las conserva para el aviso de un pedido viejo",
    sinPrecio.every((t) => tallasDelModelo(overol.sku).includes(t)),
  );
}
/* Y en todo el catálogo: lo escondido nunca se pierde de `tallasDelModelo`. */
comprobar(
  "toda talla escondida sigue en `tallasDelModelo`",
  PRENDAS.every((p) =>
    p.tallas
      .filter((t) => !tallaSeOfrece(p.sku, t))
      .every(
        (t) =>
          tallasDelModelo(p.sku).includes(t) && !tallasQueSeOfrecenDelModelo(p.sku).includes(t),
      ),
  ),
);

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
    `${escondidasOfrecidas} en prendas que se ofrecen.`,
);

if (fallas > 0) {
  console.log(`\n${fallas} falla(s).`);
  process.exit(1);
}
console.log("\nTodo en orden.");
