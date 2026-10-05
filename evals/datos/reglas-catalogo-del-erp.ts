import { clasesConPrendas, PRENDAS, type Prenda } from "@/lib/catalogo-oficial";
import type { ArticuloDelErp, ProductoDelErp } from "@/lib/erp/contrato-bridge";
import { ArticuloDelErp as EsquemaArticulo } from "@/lib/erp/contrato-bridge";
import {
  catalogoVivo,
  filasDeExistencia,
  mangaDeDescripcion,
  MOTIVO_SIN_PRECIO_ERP,
  precioDifiere,
  prendaDelErp,
} from "@/lib/erp/catalogo-vivo";

/* v42 · EL CATÁLOGO DEL ERP. Las 512 curadas + los modelos vivos del ERP que
 * no cubren, sin foto y sin cobrar; y la ficha con existencias y los dos
 * precios. Fixture pequeño, SIN datos personales: SKUs de ejemplo y uno real
 * tomado de las mismas PRENDAS para probar la cobertura. */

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

const curada13 = PRENDAS.find((p) => p.sku.length === 13)!;
const curada10 = PRENDAS.find((p) => p.sku.length === 10);

const PRODUCTOS: ProductoDelErp[] = [
  // Ya está en las 512 (SKU de 13 exacto): no se duplica.
  producto({ sku: curada13.sku, descripcion: curada13.descripcion, clase: curada13.clase }),
  // Nuevo del ERP, con todo.
  producto({
    sku: "EJEMPLO000AZC",
    descripcion: "CAMISA DE EJEMPLO ML",
    clase: "PT_CAMISA",
    genero: "Caballero",
    color: "AZUL",
    precioMaximo: 100,
  }),
  // Nuevo del ERP, descontinuado: no entra.
  producto({
    sku: "EJEMPLO001BLD",
    descripcion: "PLAYERA",
    clase: "PT_PLAYERA",
    descontinuado: true,
  }),
  // Nuevo del ERP, sin género ni color ni manga: vacíos, no adivinados.
  producto({ sku: " ovejemplo0azc ", descripcion: "OVEROL DE EJEMPLO", clase: "PT_OVEROL" }),
  // Repetido: entra una sola vez.
  producto({ sku: "EJEMPLO000AZC", descripcion: "CAMISA DE EJEMPLO ML", clase: "PT_CAMISA" }),
  // Clase que la plataforma no tenía.
  producto({ sku: "EJEMPLO002NGC", descripcion: "MANDIL MC", clase: "PT_MANDIL" }),
];
if (curada10) {
  // Color de una tarjeta de 10 (sin color): la tarjeta de 10 ya habla por él.
  PRODUCTOS.push(producto({ sku: `${curada10.sku}99X`, descripcion: "X", clase: curada10.clase }));
}

const vivo = catalogoVivo(PRENDAS, PRODUCTOS);
const delErp = vivo.filter((p) => p.delErp);

/* ── 1. El catálogo ── */
comprobar("sin ERP: PRENDAS tal cual", catalogoVivo(PRENDAS, null) === PRENDAS);
comprobar(
  "con ERP: las curadas se quedan y se suman 3 del ERP",
  vivo.length === PRENDAS.length + 3,
  `${vivo.length} = ${PRENDAS.length} + ${delErp.length}`,
);
comprobar(
  "solo entran no descontinuados, sin repetir, sin duplicar las curadas",
  delErp.map((p) => p.sku).join() === "EJEMPLO000AZC,EJEMPLO002NGC,OVEJEMPLO0AZC",
  delErp.map((p) => p.sku).join(),
);
comprobar(
  "un color de una tarjeta de 10 curada no se duplica",
  !curada10 || !vivo.some((p) => p.sku === `${curada10.sku}99X`),
);
comprobar(
  "descontinuado curado sale",
  !catalogoVivo(PRENDAS, [producto({ sku: curada13.sku, descontinuado: true })]).some(
    (p) => p.sku === curada13.sku,
  ),
);
comprobar(
  "bandera de suma apagada: no entra ninguno del ERP",
  !catalogoVivo(PRENDAS, PRODUCTOS, true, false).some((p) => p.delErp),
);

/* ── 2. La tarjeta del ERP: placeholder honesto ── */
const camisa = delErp.find((p) => p.sku === "EJEMPLO000AZC")!;
const overol = delErp.find((p) => p.sku === "OVEJEMPLO0AZC")!;
comprobar(
  "sin foto: campo vacío",
  delErp.every((p) => p.foto === "" && p.vistas === 0),
);
comprobar(
  "no cotizable y dice por qué",
  delErp.every((p) => !p.cotizable && p.motivoSinPrecio === MOTIVO_SIN_PRECIO_ERP),
);
comprobar(
  "sin precio de la Lista OFICIAL",
  delErp.every((p) => p.skuPrecio === "" && p.tallas.length === 0),
);
comprobar(
  "clase, género, color del ERP",
  camisa.clase === "PT_CAMISA" && camisa.genero === "Caballero" && camisa.color === "AZUL",
);
comprobar("manga derivada de la descripción", camisa.manga === "Larga");
comprobar(
  "lo que el ERP no manda queda vacío",
  overol.genero === "" && overol.color === "" && overol.manga === "" && overol.material === "",
);
comprobar(
  "manga: MC corta, ambigua o ausente vacía",
  mangaDeDescripcion("MANDIL MC") === "Corta" &&
    mangaDeDescripcion("POLO ML/MC") === "" &&
    mangaDeDescripcion("GORRA") === "",
);
comprobar("SKU normalizado", prendaDelErp(producto({ sku: " ab1 " })).sku === "AB1");
comprobar(
  "sin descripción: el SKU como nombre",
  prendaDelErp(producto({ sku: "AB1" })).descripcion === "AB1",
);

/* ── 3. Buscador y filtros de clase ── */
const busca = (t: string) =>
  vivo.filter((m) => m.sku.toLowerCase().includes(t) || m.descripcion.toLowerCase().includes(t));
comprobar("el buscador lo encuentra por descripción", busca("overol de ejemplo").length === 1);
comprobar("el buscador lo encuentra por SKU", busca("ejemplo002").length === 1);
const clases = clasesConPrendas(vivo);
const camisas = clases.find((c) => c.clase === "PT_CAMISA");
const camisasAntes = clasesConPrendas().find((c) => c.clase === "PT_CAMISA");
comprobar(
  "el chip de su clase lo cuenta",
  (camisas?.n ?? 0) === (camisasAntes?.n ?? 0) + 1,
  `${camisasAntes?.n} → ${camisas?.n}`,
);
comprobar(
  "una clase nueva del ERP tiene chip",
  clases.some((c) => c.clase === "PT_MANDIL"),
);

/* ── 4. La ficha: existencias y los dos precios ── */
const articulo: ArticuloDelErp = EsquemaArticulo.parse({
  sku: "EJEMPLO000AZC",
  sucursal: "NORTE",
  consultado: "2026-10-05T00:00:00Z",
  tallas: [
    {
      sku: "EJEMPLO000AZCCH",
      talla: "CH",
      tienda: 3,
      almacen: 10,
      precios: { MENUDEO: 200, MAYOREO: 150 },
      descontinuada: false,
      transito: 2,
      programada: 40,
      fechaProgramada: "2026-10-20",
    },
    // Bridge viejo: sin tránsito ni programada.
    {
      sku: "EJEMPLO000AZC0M",
      talla: "0M",
      tienda: 0,
      almacen: 0,
      precios: {},
      descontinuada: false,
    },
  ],
});
const filas = filasDeExistencia(articulo, "MENUDEO", (t) => (t === "CH" ? 210 : null));
comprobar("una fila por talla del ERP", filas.length === 2);
comprobar(
  "existencias tal cual",
  filas[0]!.tienda === 3 && filas[0]!.almacen === 10 && filas[0]!.transito === 2,
);
comprobar(
  "programada con fecha",
  filas[0]!.programada === 40 && filas[0]!.fechaProgramada === "2026-10-20",
);
comprobar(
  "lo que el bridge no manda es null, no 0",
  filas[1]!.transito === null && filas[1]!.programada === null && filas[1]!.precioErp === null,
);
comprobar("precio del ERP de la lista del pedido", filas[0]!.precioErp === 200);
comprobar("difieren 200 vs 210: se marca", filas[0]!.difiere);
comprobar(
  "iguales o sin uno de los dos: no se marca",
  !precioDifiere(200, 200.004) && !precioDifiere(null, 10) && !precioDifiere(10, null),
);
comprobar("sin artículo: sin filas", filasDeExistencia(null, "MENUDEO", () => 1).length === 0);

/* ── Conteo con el fixture del bridge simulado (si existe) ── */
console.log(
  `\n  catálogo: ${PRENDAS.length} curadas → ${vivo.length} con el fixture (${delErp.length} del ERP)`,
);

const _tipo: Prenda = camisa;
void _tipo;
console.log(fallas === 0 ? "\nreglas-catalogo-del-erp: todo en orden" : `\n${fallas} fallas`);
process.exit(fallas === 0 ? 0 : 1);
