import { articuloErp, PRENDAS, precioPrenda } from "@/lib/catalogo-oficial";

/* LA CORRIDA DE TALLAS · lo que la prenda enseña para capturar.
 *
 * El defecto, reportado desde mostrador: «¿por qué solo muestran tallas 44 y
 * 52?». Sin SKUs del ERP, la prenda enseñaba los TOPES de tramo del Excel de
 * precios como si fueran las únicas tallas. Ahora: la corrida hasta el último
 * tope, con el precio real de cada tramo, y marcada `corridaSinConfirmar`.
 *
 * 2026-12-04 · bitácora de ingenieros, PRE-01: la corrida de cada artículo (13)
 * sale ya de UNITA..IV00101 (`articulos-iv00101.json`), confirmada. La corrida
 * armada «pares desde 28» queda sólo para lo que el ERP no trae. Lo que este
 * espejo decía del catálogo viejo se ajustó al dato del ERP, verificado con
 * SELECT a IV00101 ese día:
 *   · CACSML0B55 no tiene 28 ni 30 en ningún color: empieza en 32.
 *   · FICSAIRB55M2U no tiene 3L (sí 4L, descontinuada como todo ese color).
 *   · El calzado trae su corrida real (23…30), no topes. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const cotizables = PRENDAS.filter((p) => p.cotizable);

/* El caso del modal Productos del ERP (MASTER-DATOS-REALES §2.3). */
/* El azul marino (…10C) es el color vigente; `find` por prefijo tomaba el
 * primero por descripción, hoy un color descontinuado con otro precio ($252.59). */
const camisa = PRENDAS.find((p) => p.sku === "CACSML0B5510C");
comprobar("existe la camisa CACSML0B55 del modal Productos", Boolean(camisa));
if (camisa) {
  comprobar(
    "su corrida es la del ERP, 32 a 52 más 54 y 56 descontinuadas, no solo 44 y 52",
    camisa.tallas.join(",") === "32,34,36,38,40,42,44,46,48,50,52,54,56",
    camisa.tallas.join(","),
  );
  comprobar(
    "28 y 30 no existen en IV00101: ya no se arman",
    !camisa.tallas.includes("28") && !camisa.tallas.includes("30"),
  );
  comprobar(
    "viene del ERP: confirmada, con 54 y 56 como descontinuadas",
    !camisa.corridaSinConfirmar &&
      articuloErp(camisa.sku)?.vigentes.length === 11 &&
      articuloErp(camisa.sku)?.descontinuadas.join(",") === "54,56",
  );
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

/* Con un solo tramo, todas las tallas pagan ese precio: corrida entera. La
 * filipina ya trae la suya del ERP: sin 3L, que IV00101 no tiene. */
const filipina = cotizables.find((p) => p.sku === "FICSAIRB55M2U");
comprobar(
  "la filipina enseña la corrida del ERP (XS…2L y 4L, sin 3L), no solo XS",
  filipina?.tallas.join(",") === "XS,CH,0M,0L,XL,2L,4L" && !filipina.corridaSinConfirmar,
  filipina?.tallas.join(","),
);
/* La corrida armada sigue viva donde el ERP no trae el artículo: se enseña
 * hasta el tope y MARCADA. Son tres modelos con foto que IV00101 no tiene. */
const armadas = cotizables.filter((p) => p.corridaSinConfirmar);
comprobar(
  "sin artículo en el ERP, la corrida se arma hasta el tope y va marcada (3 modelos)",
  armadas.length === 3 &&
    armadas.every((p) => articuloErp(p.sku) === null) &&
    armadas.find((p) => p.sku === "BLCSMLPB55H5D")?.tallas.join(",") ===
      "XS,CH,0M,0L,XL,2L,3L,4L" &&
    armadas.find((p) => p.sku === "OVISMLSB17R4C")?.tallas[0] === "28",
  armadas.map((p) => `${p.sku}:${p.tallas.join(",")}`).join(" "),
);
/* Y ninguna corrida del ERP queda marcada, ni ninguna armada sin marcar. */
comprobar(
  "marcada sin confirmar si y sólo si el ERP no trae el artículo",
  cotizables.every((p) => p.corridaSinConfirmar === (articuloErp(p.sku) === null)),
);
/* Las numéricas llegaban en el orden del SELECT, con las descontinuadas al
 * final («…50,52,30,54»): 52 corridas desordenadas el 2026-12-04. */
const desordenadas = PRENDAS.filter((p) => {
  const ns = p.tallas.filter((t) => /^\d+$/.test(t)).map(Number);
  return ns.some((n, i) => i > 0 && ns[i - 1]! > n);
});
comprobar(
  "toda corrida numérica va de menor a mayor",
  desordenadas.length === 0,
  desordenadas
    .slice(0, 3)
    .map((p) => `${p.sku}:${p.tallas.join(",")}`)
    .join(" "),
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
/* El calzado nunca recibe la corrida de ropa. Con artículo en el ERP enseña
 * SU corrida (nones incluidos: 23, 25, 27…), confirmada; sin él se
 * queda con sus topes (otra escala), marcado. Son 7 artículos: el calzado se
 * cotiza en listas propias (`MENUD CALZ`…) que el exportador ya renombra. */
const calzado = cotizables.filter((p) => p.clase === "PT_CALZADO");
const corridaDelErp = (sku: string) => {
  const a = articuloErp(sku);
  return a ? [...a.vigentes, ...a.descontinuadas].sort((x, y) => Number(x) - Number(y)) : null;
};
comprobar(
  "el calzado no recibe la corrida de ropa: la del ERP tal cual, o sus topes marcados",
  calzado.length === 7 &&
    calzado.every((p) => {
      const erp = corridaDelErp(p.sku);
      return erp
        ? !p.corridaSinConfirmar && p.tallas.join(",") === erp.join(",")
        : p.corridaSinConfirmar && !p.tallas.includes("30");
    }),
  calzado.map((p) => `${p.sku}:${p.tallas.join(",")}`).join(" "),
);
comprobar(
  "el borceguí ZAFIR00CRUN7U va de 22 a 32, nones incluidos y en orden",
  calzado.find((p) => p.sku === "ZAFIR00CRUN7U")?.tallas.join(",") ===
    "22,23,24,25,26,27,28,29,30,31,32",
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
