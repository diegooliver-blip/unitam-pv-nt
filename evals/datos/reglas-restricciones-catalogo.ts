import { PRENDAS, type Prenda } from "@/lib/catalogo-oficial";
import type { ProductoDelErp } from "@/lib/erp/contrato-bridge";
import { catalogoVivo } from "@/lib/erp/catalogo-vivo";
import {
  chipsDeRestriccion,
  generoDe,
  generoDeSku,
  motivoFueraDelCatalogo,
  MOTIVO_CONCEPTO,
  MOTIVO_PROPUESTA_CLIENTE,
  pasaGenero,
} from "@/lib/erp/restricciones-catalogo";

/* LAS RESTRICCIONES DEL CATÁLOGO (conocimiento/negocio/restricciones-catalogo.md).
 * Fixture SIN datos personales: SKUs de ejemplo y tomados de PRENDAS. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const producto = (p: Partial<ProductoDelErp> & { sku: string }): ProductoDelErp => ({
  descripcion: "MODELO DE PRUEBA",
  clase: "PT_CAMISA",
  genero: null,
  color: null,
  descontinuado: false,
  permiteMC: 1,
  precioMaximo: 100,
  tipo: 1,
  nombreClase: null,
  ...p,
});

// 1. Género: carácter 13 del SKU (spu_Productos_Pedidos_Grd).
comprobar("D → Dama", generoDeSku("XXXXXXXXXXXXD") === "Dama");
comprobar("C → Caballero", generoDeSku("XXXXXXXXXXXXC") === "Caballero");
comprobar("otra letra → Unisex", generoDeSku("XXXXXXXXXXXXU") === "Unisex");
comprobar("SKU de 10 → sin género del SKU", generoDeSku("XXXXXXXXXX") === null);
const de10 = { sku: "XXXXXXXXXX", genero: "dama" };
comprobar("SKU de 10 cae al campo género", generoDe(de10) === "Dama");
comprobar(
  "sin género leído no pasa un filtro",
  !pasaGenero({ sku: "XXXXXXXXXX", genero: "" }, "Dama"),
);
comprobar("«Todos» deja pasar todo", pasaGenero({ sku: "X", genero: "" }, "Todos"));
const conGenero = PRENDAS.filter((p) => generoDe(p) != null).length;
comprobar(
  "todas las curadas llevan género leído de su clave (PRE-01, 2026-12-04: ya no hay tarjetas de 10)",
  conGenero === PRENDAS.length && PRENDAS.every((p) => p.sku.length >= 13),
  `${conGenero}/${PRENDAS.length}`,
);

// 2. Fuera del catálogo: PROPCLI, PT_CONCEPT, sin precio en listas.
comprobar(
  "PROPCLI no es tarjeta",
  motivoFueraDelCatalogo(producto({ sku: "CAMISAPROPCLI", precioMaximo: 0 })) ===
    MOTIVO_PROPUESTA_CLIENTE,
);
comprobar(
  "FOTOBOPROPCLI (PT_CONCEPT) no es tarjeta",
  motivoFueraDelCatalogo(producto({ sku: "FOTOBOPROPCLI", clase: "PT_CONCEPT " })) != null,
);
comprobar(
  "PT_CONCEPT no es prenda",
  motivoFueraDelCatalogo(producto({ sku: "ARCAMISASVELCS", clase: "PT_CONCEPT" })) ===
    MOTIVO_CONCEPTO,
);
comprobar(
  "precioMaximo 0 no entra",
  motivoFueraDelCatalogo(producto({ sku: "ZZZZZZZZZZ01C", precioMaximo: 0 })) != null,
);
comprobar(
  "modelo con precio entra",
  motivoFueraDelCatalogo(producto({ sku: "ZZZZZZZZZZ01C" })) === null,
);

// 3. Catálogo vivo: descontinuados fuera por omisión; con la casilla, marcados.
const curada = PRENDAS.find((p) => p.sku.length === 13)!;
const erp: ProductoDelErp[] = [
  producto({ sku: curada.sku, descontinuado: true }),
  producto({ sku: "ZZZZZZZZZZ01C", descripcion: "VIGENTE" }),
  producto({ sku: "ZZZZZZZZZZ02D", descripcion: "VIEJO", descontinuado: true }),
  producto({ sku: "CAMISAPROPCLI", precioMaximo: 0 }),
  producto({ sku: "FOTOBOPROPCLI", clase: "PT_CONCEPT", precioMaximo: 0 }),
];
const sinCasilla = catalogoVivo(PRENDAS, erp);
const skus = new Set(sinCasilla.map((p) => p.sku));
comprobar("curada descontinuada sale", !skus.has(curada.sku));
comprobar("modelo del ERP vigente entra", skus.has("ZZZZZZZZZZ01C"));
comprobar("modelo del ERP descontinuado no entra", !skus.has("ZZZZZZZZZZ02D"));
comprobar("PROPCLI no entra", !skus.has("CAMISAPROPCLI") && !skus.has("FOTOBOPROPCLI"));
const conCasilla = catalogoVivo(PRENDAS, erp, undefined, undefined, true);
const porSku = new Map(conCasilla.map((p) => [p.sku, p] as const));
comprobar(
  "con la casilla, la curada se queda marcada",
  porSku.get(curada.sku)?.descontinuado === true,
);
comprobar(
  "con la casilla, el del ERP entra marcado",
  porSku.get("ZZZZZZZZZZ02D")?.descontinuado === true,
);
comprobar("con la casilla, PROPCLI sigue fuera", !porSku.has("CAMISAPROPCLI"));
comprobar("sin ERP, el catálogo curado intacto", catalogoVivo(PRENDAS, null) === PRENDAS);
comprobar(
  "sin duplicados de SKU",
  new Set(conCasilla.map((p) => p.sku)).size === conCasilla.length,
);

// 4. Chips de la tarjeta.
const base: Prenda = { ...curada, cotizable: true, descontinuado: false, manga: "" };
comprobar(
  "prenda vendible sin chips de aviso",
  chipsDeRestriccion(base).every((c) => c.tono !== "aviso"),
);
comprobar(
  "descontinuada → «solo existencia»",
  chipsDeRestriccion({ ...base, descontinuado: true }).some((c) => /solo existencia/.test(c.texto)),
);
comprobar(
  "sin precio → chip",
  chipsDeRestriccion({ ...base, cotizable: false }).some((c) => c.texto === "Sin precio"),
);
comprobar(
  "overol de manga larga → sin corte",
  chipsDeRestriccion({
    ...base,
    clase: "PT_OVEROL",
    sku: "OVXXXXXXXX01C",
    manga: "Larga",
  }).some((c) => c.texto === "Sin corte de manga"),
);
comprobar(
  "playera de manga larga → sin corte (CASE de PermiteMC)",
  chipsDeRestriccion({ ...base, clase: "PT_PLAYERA", manga: "Larga" }).some(
    (c) => c.texto === "Sin corte de manga",
  ),
);

console.log(
  fallas
    ? `\nreglas-restricciones-catalogo: ${fallas} FALLAS`
    : "\nreglas-restricciones-catalogo: todo en orden",
);
process.exit(fallas ? 1 : 0);
