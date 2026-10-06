import {
  cargosDeRecodificacion,
  MOTIVO_CARGO_RECODIFICACION,
  requiereRecodificacion,
  solicitudDeRecodificacion,
  SUCURSAL_DEL_INDICE,
} from "@/lib/erp/recodificacion";
import { SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";

/* Recodificación de un logotipo de otra sucursal (Diego, 2026-10-06).
 * Citas en src/lib/erp/recodificacion.ts: LogosRepository.cs:355-363 ·
 * AccionesLogotipos.cs:2474-2490 · Spu_SolLogGeneraRecodificacionv2.sql:105-172 ·
 * Spu_SolLogInsertaNvoLogv2.sql:77-80. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

// R1 · otra sucursal = cve_sucursal distinta de la que pide
const otra = requiereRecodificacion({ cveLogo: "LN25336", cveSucursal: "norte" }, "PRUEBAS");
comprobar("NORTE pedido desde PRUEBAS requiere recodificar", otra.requiere === true);
comprobar(
  "trae sucursal de origen y clave",
  otra.requiere === true && otra.deSucursal === "NORTE" && otra.cveLogo === "LN25336",
);
comprobar(
  "misma sucursal no requiere (sin importar mayúsculas)",
  requiereRecodificacion({ cveLogo: "X1", cveSucursal: " pruebas " }, "PRUEBAS").requiere === false,
);
comprobar(
  "sucursal desconocida no se supone",
  requiereRecodificacion({ cveLogo: "X1", cveSucursal: "" }, "PRUEBAS").requiere === false,
);
comprobar(
  "por omisión la sucursal del pedido es SUCURSAL_DEL_ENVIO",
  requiereRecodificacion({ cveLogo: "X1", cveSucursal: SUCURSAL_DEL_ENVIO }).requiere === false &&
    requiereRecodificacion({ cveLogo: "X1", cveSucursal: SUCURSAL_DEL_INDICE }).requiere === true,
);
// R2 · cancelado y solicitado de otra sucursal no se recodifican
comprobar(
  "Cancelado no se recodifica",
  requiereRecodificacion({ cveLogo: "X", cveSucursal: "NORTE", estatus: "Cancelado" }, "PRUEBAS")
    .requiere === "no-se-puede",
);
comprobar(
  "Solicitado de otra sucursal no se recodifica",
  requiereRecodificacion({ cveLogo: "X", cveSucursal: "NORTE", estatus: "Solicitado" }, "PRUEBAS")
    .requiere === "no-se-puede",
);

// Cargo: uno por clave, SKU y monto PENDIENTES (nunca inventados)
const cargos = cargosDeRecodificacion([
  { recodificar: { deSucursal: "NORTE", cveLogo: "LN1" } },
  { recodificar: { deSucursal: "NORTE", cveLogo: "ln1" } },
  { recodificar: { deSucursal: "NORTE", cveLogo: "LN2" } },
  { recodificar: null },
  {},
]);
comprobar("un cargo por logotipo recodificado", cargos.length === 2, String(cargos.length));
comprobar(
  "el cargo no inventa SKU ni monto",
  cargos.every(
    (c) => c.sku === null && c.monto === null && c.motivo === MOTIVO_CARGO_RECODIFICACION,
  ),
);

// Cómo viaja: Spu_SolLogGeneraRecodificacion con MismaTienda=0 y la sucursal del envío
const sol = solicitudDeRecodificacion({ deSucursal: "NORTE", cveLogo: "LN1" });
const v = (k: string) => (sol[k] && sol[k].pendiente !== true ? sol[k].valor : undefined);
comprobar("MismaTienda = 0 para otra sucursal", v("MismaTienda") === 0);
comprobar("@Sucursal = SUCURSAL_DEL_ENVIO", v("Sucursal") === SUCURSAL_DEL_ENVIO);
comprobar("entra la clave original", v("cve_logo") === "LN1");
comprobar(
  "observación obligatoria queda PENDIENTE sin captura",
  sol["observacion"]?.pendiente === true,
);
comprobar("el cargo viaja PENDIENTE", sol["cargo"]?.pendiente === true);

if (fallas) {
  console.log(`\n${fallas} falla(s)`);
  process.exit(1);
}
console.log("\nrecodificación: todo ok");
