import { readFileSync } from "node:fs";
import { adaptarFamilia, adaptarProducto } from "../../bridge/adaptadores";
import { CLASE_PENDIENTE, clasesConPrendas, NOMBRE_CLASE, PRENDAS } from "@/lib/catalogo-oficial";
import type { ProductoDelErp } from "@/lib/erp/contrato-bridge";
import { catalogoVivo, descontinuadosDe, prendaDelErp } from "@/lib/erp/catalogo-vivo";
import {
  NOMBRE_OFICIAL_ERP,
  nombreDeFamilia,
  nombresVivos,
  SIN_NOMBRE_EN_ERP,
} from "@/lib/erp/familias-del-erp";

/* LAS FAMILIAS DEL ERP Y LOS DESCONTINUADOS.
 *  - Nombre en pantalla = ITMCLSDC del ERP (spu_FamiliasDisponibles_Grd); sin
 *    nombre en el ERP, el código con marca honesta.
 *  - Curadas y modelos del ERP caen en la MISMA familia (ITMCLSCD con trim).
 *  - Descontinuados (spu_Productos_Pedidos_Grd @Modulo=0, MIN(ITEMTYPE)=2) no
 *    se muestran, ni curados (13 exacto o tarjeta de 10 sin colores vigentes)
 *    ni del ERP; un SKU repetido con una fila vigente sigue vivo.
 * Fixture SIN datos personales: SKUs de ejemplo y tomados de PRENDAS. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const producto = (p: Partial<ProductoDelErp> & { sku: string }): ProductoDelErp => ({
  descripcion: "",
  clase: "",
  genero: null,
  color: null,
  descontinuado: false,
  permiteMC: null,
  precioMaximo: null,
  tipo: null,
  nombreClase: null,
  ...p,
});

/* ── 1. Nombres ── */
comprobar("13 clases con nombre oficial", Object.keys(NOMBRE_OFICIAL_ERP).length === 13);
comprobar(
  "PT_CAMISA con relleno CHAR → «Camisas» (texto del ERP, solo la caja)",
  nombreDeFamilia("pt_camisa  ").nombre === "Camisas" && nombreDeFamilia("PT_CAMISA").oficial,
);
comprobar(
  "PT_PANTALN → «Pantalon» (sin acento añadido: así lo escribe el ERP)",
  nombreDeFamilia("PT_PANTALN").nombre === "Pantalon",
);
for (const c of ["PT_PIN", "PT_BOLSAS", "PT_CONCEPT"]) {
  const f = nombreDeFamilia(c);
  comprobar(
    `${c}: el ERP no le da nombre → código con marca honesta`,
    !f.oficial && f.nombre === `${c} · ${SIN_NOMBRE_EN_ERP}`,
  );
}
comprobar(
  "el nombre vivo del bridge gana a la copia",
  nombreDeFamilia("PT_GORRA", new Map([["PT_GORRA", "GORRAS Y VISERAS"]])).nombre ===
    "Gorras y viseras",
);
comprobar(
  "nombresVivos lee nombreClase de /erp/productos (trim)",
  nombresVivos([producto({ sku: "X", clase: "PT_BATA ", nombreClase: "BATAS " })]).get(
    "PT_BATA",
  ) === "BATAS",
);
comprobar(
  "NOMBRE_CLASE = nombres oficiales del ERP (+ el hueco declarado)",
  Object.entries(NOMBRE_OFICIAL_ERP).every(
    ([c, n]) => NOMBRE_CLASE[c]?.toUpperCase() === n.toUpperCase(),
  ) && NOMBRE_CLASE[CLASE_PENDIENTE] === "Sin clasificar",
);

/* ── 2. Curadas y del ERP en la misma familia ── */
const clasesCuradas = [...new Set(PRENDAS.map((p) => p.clase))];
const sinNombre = clasesCuradas.filter((c) => c !== CLASE_PENDIENTE && !NOMBRE_OFICIAL_ERP[c]);
comprobar(
  "toda clase de las 512 curadas tiene nombre oficial del ERP",
  sinNombre.length === 0,
  sinNombre.join(", "),
);
const camisaCurada = PRENDAS.find((p) => p.clase === "PT_CAMISA")!;
const camisaErp = prendaDelErp(
  producto({ sku: "EJEMPLO000AZC", clase: "PT_CAMISA  ", descripcion: "CAMISA DE EJEMPLO" }),
);
comprobar(
  "una camisa del ERP (clase con relleno) cae en la familia de las curadas",
  camisaErp.clase === camisaCurada.clase,
);
const chips = clasesConPrendas([...PRENDAS, camisaErp]);
comprobar(
  "un solo chip por familia (sin duplicados por espacios)",
  new Set(chips.map((c) => c.clase)).size === chips.length &&
    chips.filter((c) => c.nombre === "Camisas").length === 1,
);
comprobar(
  "ningún chip enseña un código PT_* desnudo",
  clasesConPrendas([...PRENDAS, prendaDelErp(producto({ sku: "PINEJEMPLO0AZ", clase: "PT_PIN" }))])
    .filter((c) => /^PT_/.test(c.nombre))
    .every((c) => c.nombre.includes(SIN_NOMBRE_EN_ERP) && !c.oficial),
);

/* ── 3. Descontinuados ── */
const repetido = [
  producto({ sku: "EJEMPLO100AZC", descontinuado: true }),
  producto({ sku: "EJEMPLO100AZC", descontinuado: false }),
  producto({ sku: "EJEMPLO200AZC", descontinuado: true }),
  producto({ sku: "EJEMPLO200AZC", descontinuado: true }),
];
const fuera = descontinuadosDe(repetido);
comprobar(
  "SKU repetido con una fila vigente: NO es descontinuado (el NT lo ofrece)",
  !fuera.has("EJEMPLO100AZC") && fuera.has("EJEMPLO200AZC"),
);
const vivoRep = catalogoVivo([], repetido);
comprobar(
  "del ERP: entra el vigente, no el descontinuado",
  vivoRep.some((p) => p.sku === "EJEMPLO100AZC") && !vivoRep.some((p) => p.sku === "EJEMPLO200AZC"),
);
const curada10 = PRENDAS.find((p) => p.sku.length === 10);
if (curada10) {
  const todosFuera = [
    producto({ sku: `${curada10.sku}01C`, descontinuado: true, clase: curada10.clase }),
    producto({ sku: `${curada10.sku}02C`, descontinuado: true, clase: curada10.clase }),
  ];
  comprobar(
    "tarjeta curada de 10 con TODOS sus colores descontinuados: no se muestra",
    !catalogoVivo(PRENDAS, todosFuera).some((p) => p.sku === curada10.sku),
  );
  comprobar(
    "tarjeta curada de 10 con un color vigente: se queda",
    catalogoVivo(PRENDAS, [
      ...todosFuera,
      producto({ sku: `${curada10.sku}03C`, clase: curada10.clase }),
    ]).some((p) => p.sku === curada10.sku),
  );
}
const curada13 = PRENDAS.find((p) => p.sku.length === 13)!;
comprobar(
  "curada de 13 descontinuada en el ERP: no se muestra",
  !catalogoVivo(PRENDAS, [producto({ sku: curada13.sku, descontinuado: true })]).some(
    (p) => p.sku === curada13.sku,
  ),
);
comprobar(
  "curada que el ERP no trae: se queda (no hay dato para sacarla)",
  catalogoVivo(PRENDAS, [producto({ sku: "NOESTA000AZC" })]).length >= PRENDAS.length,
);

/* ── 4. Bridge: adaptadores y fixture ── */
const fam = adaptarFamilia({ ITMCLSCD: "pt_camisa  ", ITMCLSDC: "CAMISAS      " });
comprobar(
  "adaptarFamilia: trim y mayúsculas",
  fam.clase === "PT_CAMISA" && fam.nombre === "CAMISAS",
);
const nombres = new Map([["PT_CAMISA", "CAMISAS"]]);
const fila = {
  SKUaux: "EJEMPLO000AZC",
  DescripcionAux: "CAMISA",
  Clasificacion: "PT_CAMISA  ",
  Tipo: 2,
  Precio: 1,
  Descontinuado: true,
  Genero: "Caballero",
  Color: "AZUL",
  PermiteMC: 1,
};
const ad = adaptarProducto(fila, nombres);
comprobar(
  "adaptarProducto: clase con trim, nombreClase del ERP, tipo",
  ad.clase === "PT_CAMISA" && ad.nombreClase === "CAMISAS" && ad.tipo === 2 && ad.descontinuado,
);
comprobar(
  "adaptarProducto: clase sin nombre en el ERP → nombreClase null",
  adaptarProducto({ ...fila, Clasificacion: "PT_PIN" }, nombres).nombreClase === null,
);
const fx = JSON.parse(
  readFileSync(
    new URL("../../bridge/fixtures/spu_FamiliasDisponibles_Grd.json", import.meta.url),
    "utf8",
  ),
) as { recordsets: Record<string, unknown>[][] };
const fxMap = new Map(
  fx.recordsets[0].map((f) => adaptarFamilia(f)).map((f) => [f.clase, f.nombre]),
);
comprobar(
  "fixture del bridge = copia NOMBRE_OFICIAL_ERP",
  fxMap.size === 13 && Object.entries(NOMBRE_OFICIAL_ERP).every(([c, n]) => fxMap.get(c) === n),
);

console.log(fallas === 0 ? "\nreglas-familias-del-erp: todo en orden" : `\n${fallas} fallas`);
process.exit(fallas === 0 ? 0 : 1);
