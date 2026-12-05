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
import {
  AVISO_SE_SURTE_DE_PRODUCCION,
  AVISO_SOLO_COTIZACION,
  avisosDeTalla,
  estadoDeCapturaDeTalla,
  topar,
  topeDelNt,
} from "@/lib/erp/estado-de-talla";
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
  e0m.habilitada && !e0m.soloCotizacion && e0m.motivo === "sobre-pedido" && e0m.tope === null,
  "playera sin pieza: habilitada, se LEVANTA y se surte de producción, sin tope (R13, bitácora 4-dic-2026 REV-2)",
);
ok(
  avisosDeTalla(e0m, 2).excede === AVISO_SE_SURTE_DE_PRODUCCION &&
    avisosDeTalla(e0m, 2).cotizacion === null &&
    avisosDeTalla(e0m, 0).excede === null,
  "playera sin pieza elegida: avisa «se surte de producción», no «sólo cotización»",
);
const sinDato = estadoDeCapturaDeTalla("0M", { ...om2, validaExistencia: null }, "MENUDEO");
ok(
  !sinDato.soloCotizacion && sinDato.motivo === "sobre-pedido",
  "sin el dato de la clase (bridge sin RS2): no se frena",
);
ok(e0m.leyenda === "", "sin leyenda por talla (pantalla limpia)");
ok(
  estadoDeCapturaDeTalla("CH", ch, "MENUDEO").tope === null,
  "playera con pieza: sin tope de almacén",
);

/* 3 · Vigente de familia que SÍ valida (chamarra, sintético). R12 (Diego
 * 2026-10-06): la pantalla ya no topa la vigente; avisa (avisosDeTalla). La
 * re-validación al cierre (topeDelNt) conserva el tope del NT. */
const cham: TallaDelErp = { ...ch, tienda: 1, almacen: 4, validaExistencia: true };
const eCham = estadoDeCapturaDeTalla("CH", cham, "MENUDEO");
ok(eCham.tope === null && eCham.existencia === 5, "chamarra: sin tope en pantalla, existencia 5");
ok(topeDelNt(cham).tope === 5, "chamarra: topeDelNt (cierre) sigue en tienda+almacén = 5");
const chamCero = estadoDeCapturaDeTalla("CH", { ...cham, tienda: 0, almacen: 0 }, "MENUDEO");
ok(
  chamCero.habilitada && chamCero.soloCotizacion && chamCero.motivo === "solo-cotizacion",
  "chamarra sin pieza (pvValidaExiClase): se elige, sólo cotización",
);
ok(
  avisosDeTalla(chamCero, 1).cotizacion === AVISO_SOLO_COTIZACION,
  "chamarra sin pieza elegida: aviso de sólo cotización",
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
  topar(12, 5) === 5 && topar(152, null) === 152 && topar(5000, null) === 999,
  "topar: 12→5, sin tope 152, máx del campo 999",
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
