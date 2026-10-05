/**
 * Restricciones de tallas e inventario (conocimiento/negocio/restricciones-tallas.md).
 *
 * Filas de spu_PedidoPartida_Sel RS2 del modelo real PLCSCCHD1002C
 * (@pCve_Sucursal='NORTE', leído en vivo el 2026-10-05; sin datos personales):
 * PT_PLAYERA → `Clase` 0 (no está en pvValidaExiClase). Los casos de chamarra
 * (Clase 1) y de descontinuada son sintéticos y lo dicen.
 */
import type { TallaDelErp } from "@/lib/erp/contrato-bridge";
import { modeloAgotado } from "@/lib/erp/bridge-cliente";
import { estadoDeCapturaDeTalla, topar, topeDelNt } from "@/lib/erp/estado-de-talla";
import { revalidarExistencias } from "@/lib/erp/revalidar-existencias";
import { adaptarArticulo } from "../../bridge/adaptadores";

let fallas = 0;
function ok(cond: unknown, msg: string) {
  if (!cond) fallas++;
  console.log(`${cond ? "ok  " : "FALLA"} ${msg}`);
}

/* 1 · El bridge trae `Clase` y `Traspasos` de la tabla que el NT usa para topar. */
const exi = [
  { SKU: "PLCSCCHD1002CCH", Talla: "CH", ExiTienda: 2, ExiAlmacen: 912, Tipo: 1 },
  { SKU: "PLCSCCHD1002C0M", Talla: "0M", ExiTienda: 0, ExiAlmacen: 0, Tipo: 1 },
];
const rs2 = [
  { SKU: "PLCSCCHD1002CCH", Almacen: 912, Tienda: 2, Clase: 0, Traspasos: 0 },
  { SKU: "PLCSCCHD1002C0M", Almacen: 0, Tienda: 0, Clase: 0, Traspasos: 0 },
];
const precios = [
  { lpListaDePrecio: "MENUDEO", lpSKU: "PLCSCCHD1002CCH", lpPrecio: 200 },
  { lpListaDePrecio: "MENUDEO", lpSKU: "PLCSCCHD1002C0M", lpPrecio: 200 },
];
const art = adaptarArticulo("PLCSCCHD1002C", "NORTE", exi, precios, "2026-10-05", [], rs2);
const ch = art.tallas[0]!;
const om = art.tallas[1]!;
ok(
  ch.validaExistencia === false && ch.traspasos === 0,
  "adaptador: Clase 0 → validaExistencia=false",
);
ok(
  adaptarArticulo("X", "NORTE", exi, precios, "").tallas[0]!.validaExistencia === null,
  "adaptador: sin RS2 (bridge viejo) → null, no false",
);

/* 2 · Vigente de familia que NO valida (playera): sin existencia se pide sobre producción. */
const om2 = { ...om, programada: 1080, fechaProgramada: "2026-11-06" };
const e0m = estadoDeCapturaDeTalla("0M", om2, "MENUDEO");
ok(
  e0m.habilitada && e0m.motivo === "sobre-pedido" && e0m.tope === null,
  "playera sin pieza: «Sobre pedido», habilitada, sin tope (UscSelectorProducto.cs:394, Clase=0)",
);
ok(e0m.leyenda.includes("2026-11-06"), "sobre pedido muestra la fecha programada");
ok(
  estadoDeCapturaDeTalla("CH", ch, "MENUDEO").tope === null,
  "playera con pieza: sin tope de almacén",
);

/* 3 · Vigente de familia que SÍ valida (chamarra, sintético): tope = tienda + almacén. */
const cham: TallaDelErp = { ...ch, tienda: 1, almacen: 4, validaExistencia: true };
ok(estadoDeCapturaDeTalla("CH", cham, "MENUDEO").tope === 5, "chamarra: tope tienda+almacén = 5");
const chamCero = estadoDeCapturaDeTalla("CH", { ...cham, tienda: 0, almacen: 0 }, "MENUDEO");
ok(
  !chamCero.habilitada && chamCero.motivo === "agotada",
  "chamarra sin pieza: Agotado, deshabilitada",
);

/* 4 · Descontinuada (sintético): tope suma traspasos; sin nada no se captura. */
const desc: TallaDelErp = {
  ...ch,
  tipo: 2,
  descontinuada: true,
  tienda: 1,
  almacen: 0,
  traspasos: 3,
};
ok(
  estadoDeCapturaDeTalla("CH", desc, "MENUDEO").tope === 4,
  "descontinuada: tope = tienda+almacén+traspasos",
);
ok(
  !topeDelNt({ ...desc, tienda: 0, traspasos: 0 }).capturable,
  "descontinuada en 0: no capturable (ProductosPedido.cs:177)",
);

/* 5 · topar: el tope muerde al escribir, también en «12*polo». */
ok(
  topar(12, 5) === 5 && topar(12, null) === 12 && topar(150, null) === 99,
  "topar: 12→5, sin tope 12, máx 99",
);

/* 6 · La tarjeta: un modelo de familia que no valida no se marca agotado. */
ok(!modeloAgotado({ tallas: [om] }), "tarjeta playera sin pieza: NO agotada");
ok(
  modeloAgotado({ tallas: [{ ...om, validaExistencia: true }] }),
  "tarjeta chamarra sin pieza: agotada",
);

/* 7 · Re-validación al cierre con la misma regla. */
const cliente = {
  activo: true,
  articulo: async () => ({
    datos: { ...art, tallas: [cham, { ...om, validaExistencia: false }] },
    copiaLocal: false,
    origen: "vivo",
  }),
} as unknown as Parameters<typeof revalidarExistencias>[1];
const afect = await revalidarExistencias(
  [
    {
      id: "p1",
      modelo: "PLCSCCHD1002C",
      renglones: [
        { talla: "CH", cantidad: 7 },
        { talla: "0M", cantidad: 50 },
      ],
    },
  ],
  cliente,
);
ok(
  afect?.find((a) => a.talla === "CH")?.motivo === "no-alcanza",
  "cierre: 7 chamarras con tope 5 → no alcanza",
);
ok(
  afect?.find((a) => a.talla === "0M")?.motivo !== "no-alcanza" &&
    afect?.find((a) => a.talla === "0M")?.motivo !== "agotada",
  "cierre: 50 playeras sobre pedido → ni agotada ni no-alcanza",
);

console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
