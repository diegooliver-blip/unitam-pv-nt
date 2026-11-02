import {
  evaluarRecodificacion,
  eleccionDelOriginal,
  escalonDelOriginal,
  conPrecio,
  type FichaDelLogotipo,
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
  "el cargo es LG012A (bordado) sin monto hasta conPrecio",
  cargos.every(
    (c) => c.sku === "LG012A" && c.monto === null && c.motivo === MOTIVO_CARGO_RECODIFICACION,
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
comprobar(
  "el cargo viaja como digitalización LG012A (Diego 16-oct) y la escritura PENDIENTE",
  sol["cargo"]?.pendiente !== true && sol["escritura"]?.pendiente === true,
);

// ── evaluarRecodificacion (recodificacion.md §b) ─────────────────────────────
const precio = (impreso: boolean) => (impreso ? 120 : 137.93);
const base: FichaDelLogotipo = {
  cveLogo: "LN500",
  cveSucursal: "NORTE",
  estatus: "Autorizado",
  impreso: false,
  fechaOriginal: "2020-05-01",
  tieneImagen: true,
  enListaNegra: false,
  recodificadoAqui: null,
};
const ev = (f: Partial<FichaDelLogotipo>, pide = "PRUEBAS") =>
  evaluarRecodificacion({ ...base, ...f }, pide, precio);
const misma = ev({}, "NORTE");
comprobar("misma sucursal: sin cargo", misma.tipo === "misma-sucursal" && misma.cargo === null);
comprobar(
  "misma sucursal sin imagen: bloqueado (B4)",
  ev({ tieneImagen: false }, "NORTE").tipo === "bloqueado",
);
const r17 = ev({});
comprobar(
  "otra sucursal ≥2017: recodificación autorizada al instante, LG012A",
  r17.tipo === "recodificacion" &&
    r17.autorizaAlInstante === true &&
    r17.cargo?.articulo === "LG012A" &&
    r17.cargo.precio === 137.93,
);
comprobar(
  "otra sucursal <2017: pasa por Diseño",
  ev({ fechaOriginal: "2015-01-01" }).autorizaAlInstante === false,
);
comprobar(
  "otra sucursal sin fecha: no se supone",
  ev({ fechaOriginal: null }).autorizaAlInstante === null,
);
comprobar(
  "impreso → LG013A",
  ev({ impreso: true }).cargo?.articulo === "LG013A" && ev({ impreso: true }).cargo?.precio === 120,
);
const canc = ev({ estatus: "Cancelado" });
comprobar(
  "cancelado: bloqueado con motivo (B2)",
  canc.tipo === "bloqueado" && /Cancelado/.test(canc.motivo),
);
comprobar(
  "cancelado de la misma sucursal también",
  ev({ estatus: "Cancelado" }, "NORTE").tipo === "bloqueado",
);
comprobar(
  "solicitado de otra sucursal: bloqueado (B3)",
  ev({ estatus: "Solicitado" }).tipo === "bloqueado",
);
comprobar(
  "solicitado de la misma sucursal: se usa",
  ev({ estatus: "Solicitado" }, "NORTE").tipo === "misma-sucursal",
);
const negra = ev({ enListaNegra: true });
comprobar(
  "lista negra: bloqueado con mensaje, nunca clave vacía (B5/B6)",
  negra.tipo === "bloqueado" && /LogosNoRecod/.test(negra.motivo) && negra.claveAUsar === "LN500",
);
const ya = ev({ recodificadoAqui: "PR77" });
comprobar(
  "ya recodificado aquí: usa esa clave y no cobra",
  ya.tipo === "ya-recodificado-aqui" && ya.claveAUsar === "PR77" && ya.cargo === null,
);
comprobar(
  "ya recodificado aquí no genera cargo en el pedido",
  cargosDeRecodificacion([
    { recodificar: { deSucursal: "NORTE", cveLogo: "LN500", claveExistente: "PR77" } },
  ]).length === 0,
);
const cp = conPrecio(
  cargosDeRecodificacion([{ recodificar: { deSucursal: "NORTE", cveLogo: "LN9", impreso: true } }]),
  precio,
);
comprobar("conPrecio pone el precio de LG013A", cp[0]?.sku === "LG013A" && cp[0]?.monto === 120);
const sol9 = solicitudDeRecodificacion({ deSucursal: "NORTE", cveLogo: "LN9" });
comprobar(
  "solicitud trae la firma no-v2 (idTipoVinil, xmlPosiciones, xmlContorno)",
  "idTipoVinil" in sol9 && "xmlPosiciones" in sol9 && "xmlContorno" in sol9,
);

// PB 10609 (2026-10-27) · el recodificado de otra tienda nace con la técnica, el
// escalón y la medida del original, fijada (Usp_VerificaModRecos:33-35, B9).
const ln22722: FichaDelLogotipo = {
  cveLogo: "LN22722",
  cveSucursal: "NORTE",
  estatus: "Autorizado",
  impreso: false,
  fechaOriginal: "2020-01-01",
  tieneImagen: true,
  enListaNegra: false,
  recodificadoAqui: null,
  tipoLogo: "Bordado",
  anchoCm: 24.3,
  altoCm: 15,
  tamano: "Grande",
  cveTamano: "LG001B",
};
const delOriginal = eleccionDelOriginal(ln22722);
comprobar(
  "PB 10609 · LN22722 24.3×15 Grande LG001B → Grande, técnica del original",
  delOriginal.tamano === "grande" && delOriginal.tipo === "Bordado",
  `${delOriginal.tamano} · ${delOriginal.tipo}`,
);
comprobar(
  "PB 10609 · medida del original fijada (no la del escalón Chico de la posición)",
  delOriginal.arte?.anchoCm === 24.3 &&
    delOriginal.arte?.altoCm === 15 &&
    delOriginal.arte?.medidaFijada === true &&
    delOriginal.arte?.claveTamano === "LG001B",
);
comprobar(
  "escalón por cve_tamano si falta el texto (LG001A/LG001C/LG001B)",
  escalonDelOriginal({ tamano: "", cveTamano: "LG001A" }) === "chico" &&
    escalonDelOriginal({ tamano: "", cveTamano: "lg001c" }) === "mediano" &&
    escalonDelOriginal({ tamano: undefined, cveTamano: "LG001B" }) === "grande",
);
const sinDato = eleccionDelOriginal({
  ...ln22722,
  tipoLogo: undefined,
  anchoCm: null,
  altoCm: null,
  tamano: "",
  cveTamano: "",
});
comprobar(
  "sin dato del original no se supone nada",
  sinDato.tipo === undefined && sinDato.tamano === undefined && sinDato.arte === undefined,
);

if (fallas) {
  console.log(`\n${fallas} falla(s)`);
  process.exit(1);
}
console.log("\nrecodificación: todo ok");
