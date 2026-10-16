import { PRENDAS, precioPrenda } from "@/lib/catalogo-oficial";

/* LA CORRIDA DE TALLAS · lo que la prenda enseña para capturar.
 *
 * El defecto, reportado desde mostrador: «¿por qué solo muestran tallas 44 y
 * 52?». Sin SKUs del ERP, la prenda enseñaba los TOPES de tramo del Excel de
 * precios como si fueran las únicas tallas. Ahora: la corrida hasta el último
 * tope, con el precio real de cada tramo, y marcada `corridaSinConfirmar`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const cotizables = PRENDAS.filter((p) => p.cotizable);

/* El caso del modal Productos del ERP (MASTER-DATOS-REALES §2.3). */
const camisa = PRENDAS.find((p) => p.sku.startsWith("CACSML0B55"));
comprobar("existe la camisa CACSML0B55 del modal Productos", Boolean(camisa));
if (camisa) {
  comprobar(
    "su corrida va de 28 a 52, no solo 44 y 52",
    camisa.tallas.join(",") === "28,30,32,34,36,38,40,42,44,46,48,50,52",
    camisa.tallas.join(","),
  );
  comprobar("y está marcada sin confirmar con el ERP", camisa.corridaSinConfirmar);
  comprobar(
    "32 y 44 cobran el primer tramo ($276.72 DISTRIBUIDOR)",
    precioPrenda(camisa.sku, "32", "DISTRIBUIDOR") === 276.72 &&
      precioPrenda(camisa.sku, "44", "DISTRIBUIDOR") === 276.72,
  );
  comprobar(
    "46 y 52 cobran el segundo ($293.97)",
    precioPrenda(camisa.sku, "46", "DISTRIBUIDOR") === 293.97 &&
      precioPrenda(camisa.sku, "52", "DISTRIBUIDOR") === 293.97,
  );
}

/* Con un solo tramo, todas las tallas pagan ese precio: corrida entera. */
const filipina = cotizables.find((p) => p.sku === "FICSAIRB55M2U");
comprobar(
  "una filipina de un solo tramo enseña XS…4L, no solo XS",
  filipina?.tallas.join(",") === "XS,CH,0M,0L,XL,2L,3L,4L",
  filipina?.tallas.join(","),
);

/* Lo que el ERP sí trae no se toca ni se marca. */
const playeraErp = cotizables.find((p) => !p.corridaSinConfirmar && p.clase === "PT_PLAYERA");
comprobar(
  "una playera con SKUs del ERP conserva su corrida real, sin marca",
  Boolean(playeraErp) && !playeraErp!.tallas.includes("28"),
  `${playeraErp?.sku} ${playeraErp?.tallas.join(",")}`,
);

/* Ya ninguna prenda cotizable enseña solo dos topes numéricos. */
const soloTopes = cotizables.filter(
  (p) =>
    p.clase !== "PT_CALZADO" && p.tallas.length <= 2 && p.tallas.every((t) => /^\d{2,3}$/.test(t)),
);
/* El calzado se queda con sus topes (otra escala), pero marcado. */
const calzado = cotizables.filter((p) => p.clase === "PT_CALZADO");
comprobar(
  "el calzado no recibe la corrida de ropa y va marcado sin confirmar",
  calzado.length > 0 && calzado.every((p) => !p.tallas.includes("30") || p.corridaSinConfirmar),
  calzado.map((p) => `${p.sku}:${p.tallas.join(",")}`).join(" "),
);
comprobar(
  "ninguna prenda cotizable se queda con solo sus topes numéricos",
  soloTopes.length === 0,
  soloTopes
    .slice(0, 3)
    .map((p) => `${p.sku}:${p.tallas.join(",")}`)
    .join(" "),
);

/* Toda talla que se enseña tiene precio real (no inventado). */
const sinPrecio = cotizables.flatMap((p) =>
  p.tallas.filter((t) => (precioPrenda(p.sku, t, "MENUDEO") ?? 0) <= 0).map((t) => `${p.sku}-${t}`),
);
/* 2026-10-15 · los modelos que sólo cotiza el ERP (IV00108, sin artículo en la
 * Lista OFICIAL) traen tallas reales que el ERP cotiza en unas listas y no en
 * MENUDEO (p. ej. BLCSMMCA2983D 2L sólo DISTRIBUIDOR). Es hueco del ERP, no
 * talla inventada: se exige precio en ALGUNA lista y se fija cuántas son, para
 * que no crezcan en silencio. */
const LISTAS_TODAS = ["MENUDEO", "MAYOREO", "DISTRIBUIDOR", "APROMOCION"] as const;
const sinNingunPrecio = sinPrecio.filter((x) => {
  const i = x.lastIndexOf("-");
  return !LISTAS_TODAS.some((l) => (precioPrenda(x.slice(0, i), x.slice(i + 1), l) ?? 0) > 0);
});
comprobar(
  "cada talla enseñada tiene precio real en alguna lista",
  sinNingunPrecio.length === 0,
  sinNingunPrecio.slice(0, 3).join(" "),
);
comprobar(
  "y sin MENUDEO sólo las 12 que el ERP no cotiza en esa lista",
  sinPrecio.length === 12,
  `${sinPrecio.length}: ${sinPrecio.slice(0, 5).join(" ")}`,
);

console.log(
  `\n${cotizables.filter((p) => p.corridaSinConfirmar).length} de ${cotizables.length} cotizables con corrida sin confirmar.`,
);
console.log(fallas === 0 ? "Todo en orden." : `${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
