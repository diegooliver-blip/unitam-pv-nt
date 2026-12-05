/**
 * Regla del NT por talla (src/lib/erp/estado-de-talla.ts) sobre un recorte del
 * artículo real CACSMC0A2203C (spu_ConsultaArticulo @Sucursal='NORTE', leído
 * en vivo el 2026-10-05; sin datos personales). Precios SIN IVA de ejemplo
 * derivados de RS1 (367.0008 / 1.16 = 316.38; 388.9944 / 1.16 = 335.34).
 */
import { ArticuloDelErp } from "@/lib/erp/contrato-bridge";
import { estadoDeCapturaDeTalla } from "@/lib/erp/estado-de-talla";
import { adaptarArticulo, fechaDelErp } from "../../bridge/adaptadores";

let fallas = 0;
function ok(cond: unknown, msg: string) {
  if (!cond) fallas++;
  console.log(`${cond ? "ok  " : "FALLA"} ${msg}`);
}

const D = (s: string) => new Date(`${s}T00:00:00.000Z`);
const rs0 = [
  {
    SKU: "CACSMC0A2203C28   ",
    Talla: "28",
    ExiTienda: 0,
    ExiAlmacen: 0,
    Tipo: 2,
    Fecha: D("1900-01-01"),
    Programada: 0,
    Maximo: 0,
    Transito: 0,
    Muestras: 0,
  },
  {
    SKU: "CACSMC0A2203C32   ",
    Talla: "32",
    ExiTienda: 1,
    ExiAlmacen: 22,
    Tipo: 1,
    Fecha: D("2026-10-19"),
    Programada: 18,
    Maximo: 1,
    Transito: 0,
    Muestras: 0,
  },
  {
    SKU: "CACSMC0A2203C34   ",
    Talla: "34",
    ExiTienda: 1,
    ExiAlmacen: 59,
    Tipo: 1,
    Fecha: D("1900-01-01"),
    Programada: 0,
    Maximo: 1,
    Transito: 0,
    Muestras: 0,
  },
  {
    SKU: "CACSMC0A2203C52   ",
    Talla: "52",
    ExiTienda: 0,
    ExiAlmacen: 0,
    Tipo: 2,
    Fecha: D("1900-01-01"),
    Programada: 0,
    Maximo: 0,
    Transito: 0,
    Muestras: 0,
  },
];
const precios = [
  { lpSKU: "CACSMC0A2203C28", lpListaDePrecio: "MENUDEO", lpPrecio: 316.38 },
  { lpSKU: "CACSMC0A2203C32", lpListaDePrecio: "MENUDEO", lpPrecio: 335.34 },
  { lpSKU: "CACSMC0A2203C32", lpListaDePrecio: "MAYOREO", lpPrecio: 284.48 },
  { lpSKU: "CACSMC0A2203C34", lpListaDePrecio: "MENUDEO", lpPrecio: 335.34 },
];
const rs3 = [
  { ITEMNMBR: "CACSMC0A2203C32     ", OP: "OP0108657 ", Fecha: D("2026-10-19"), Cantidad: 18 },
];

ok(fechaDelErp(D("1900-01-01")) === null, "fecha centinela 1900-01-01 → null");
ok(fechaDelErp("1900-01-01T00:00:00.000Z") === null, "centinela en texto → null");
ok(fechaDelErp(D("2026-10-19")) === "2026-10-19", "fecha real se conserva");

const art = adaptarArticulo("CACSMC0A2203C", "NORTE", rs0, precios, "2026-10-05T00:00:00Z", rs3);
ok(ArticuloDelErp.safeParse(art).success, "el artículo adaptado cumple el contrato");
const t = (talla: string) => art.tallas.find((x) => x.talla === talla)!;
ok(t("28").fechaProgramada === null, "talla 28: Fecha 1900 llega como null");
ok(
  t("32").tipo === 1 && t("32").maximo === 1 && t("32").muestras === 0,
  "Tipo, Maximo y Muestras expuestos",
);
ok(
  t("32").ops?.[0]?.op === "OP0108657" && t("32").ops?.[0]?.cantidad === 18,
  "OP de la talla 32 (RS3)",
);

const e28 = estadoDeCapturaDeTalla("28", t("28"), "MENUDEO");
ok(
  !e28.habilitada && e28.motivo === "descontinuada-sin-existencia",
  "28: descontinuada sin existencia → deshabilitada (ProductosPedido.cs:177)",
);
const e32 = estadoDeCapturaDeTalla("32", t("32"), "MENUDEO");
ok(
  e32.habilitada &&
    e32.precio === 335.34 &&
    e32.programada?.cantidad === 18 &&
    e32.programada.fecha === "2026-10-19",
  "32: habilitada, precio de la lista y programada 18 al 19-oct",
);
const e34 = estadoDeCapturaDeTalla("34", t("34"), "MAYOREO");
ok(
  !e34.habilitada &&
    e34.motivo === "sin-precio" &&
    e34.leyenda.includes("MAYOREO") &&
    e34.leyenda.includes("actualizar precios"),
  "34 en MAYOREO: sin precio → deshabilitada con leyenda",
);
ok(e34.precio === null, "sin precio no se rellena con 0");
const e52 = estadoDeCapturaDeTalla("52", t("52"), "MENUDEO");
ok(!e52.habilitada, "52: descontinuada sin existencia ni precio → deshabilitada");
const desc = estadoDeCapturaDeTalla("40", { ...t("32"), talla: "40", tipo: 2 }, "MENUDEO");
ok(
  desc.habilitada && desc.tope === 23,
  "descontinuada con existencia: se captura topada a tienda+almacén (UscSelectorProducto.cs:379-392)",
);
const agot = estadoDeCapturaDeTalla("42", { ...t("32"), tienda: 0, almacen: 0 }, "MENUDEO");
ok(
  agot.habilitada && !agot.soloCotizacion && agot.motivo === "sobre-pedido" && agot.tope === null,
  "vigente sin existencia: se elige y se levanta, se surte de producción (R13, bitácora 4-dic-2026 REV-2)",
);
const agotValida = estadoDeCapturaDeTalla(
  "42",
  { ...t("32"), tienda: 0, almacen: 0, validaExistencia: true },
  "MENUDEO",
);
ok(
  agotValida.habilitada && agotValida.soloCotizacion && agotValida.motivo === "solo-cotizacion",
  "vigente sin existencia de clase en pvValidaExiClase (chamarra, gorra, calzado): sólo cotización (R12)",
);
ok(
  estadoDeCapturaDeTalla("44", null, "MENUDEO").motivo === "sin-verificar",
  "sin ERP: sin verificar (no se bloquea)",
);

console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
