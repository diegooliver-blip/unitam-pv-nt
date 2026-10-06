/* Reglas de la entrega a domicilio (pvpedobserv) · Diego 2026-10-06.
 *   npx tsx evals/datos/reglas-entrega-domicilio.ts
 * Valida además los catálogos bajados de la base viva. */
import { readFileSync } from "node:fs";
import type { Entrega } from "@/lib/calculo";
import {
  consultaDesdeCatalogo,
  cpConForma,
  direccionDelErp,
  estadoDelErp,
  ESTADOS_DEL_ERP,
  faltasDeEnvio,
  fletesCalculados,
  ID_PAQUETERIA_ENTREGA_LOCAL,
  idDireccionDelPedido,
  LARGOS,
  motivosDeEnvio,
  recogeEnSucursal,
  registrarCatalogoCp,
  SUCURSAL_DEL_ENVIO_LOCAL,
} from "@/lib/erp/entrega-domicilio";
import { bloqueosParaLevantar } from "@/lib/cierre";

let fallas = 0;
let ok = 0;
const caso = (nombre: string, cond: boolean, detalle = "") => {
  if (cond) ok++;
  else {
    fallas++;
    console.error(`FALLA · ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  }
};

/* ── Catálogos ─────────────────────────────────────────────────────────── */
const paq = JSON.parse(readFileSync("datos-reales/negocio/paqueterias-del-erp.json", "utf8"));
caso("paqueterías: 6 renglones de pvuPaqueterias", paq.catalogo.length === 6);
caso(
  "paquetería 3 es Entrega Local",
  paq.catalogo.find((p: { clave: number }) => p.clave === 3)?.nombre === "Entrega Local",
);
caso(
  "sin credenciales en el catálogo",
  !/contrasena|secret|apikey|usuario"/i.test(JSON.stringify(paq.catalogo)),
);
caso(
  "estados del JSON = estados del módulo",
  JSON.stringify(paq.estados) === JSON.stringify(ESTADOS_DEL_ERP),
);
caso("32 estados", ESTADOS_DEL_ERP.length === 32);

const cat = JSON.parse(readFileSync("datos-reales/derivados/codigos-postales-erp.json", "utf8"));
caso(
  "CP: fuente y fecha",
  /pvuCodigosPostales/.test(cat.fuente) && cat.fechaDeExtraccion === "2026-10-06",
);
const claves = Object.keys(cat.codigos);
caso("CP: 32,419 códigos", claves.length === 32419 && cat.totales.codigosPostales === 32419);
caso(
  "CP: todos de 5 dígitos",
  claves.every((k) => /^\d{5}$/.test(k)),
);
caso(
  "CP: índices válidos",
  Object.values(cat.codigos as Record<string, number[]>).every(
    (r) => r[0] < cat.estados.length && r[1] < cat.municipios.length && r[2] < cat.ciudades.length,
  ),
);
const consulta = consultaDesdeCatalogo(cat);
caso(
  "CP 89000 es de Tampico, Tamaulipas",
  consulta("89000")?.estado === "TAMAULIPAS" && /Tampico/.test(consulta("89000")?.municipio ?? ""),
);
caso("CP inexistente → null", consulta("00000") === null);
const estadosCat = new Set(cat.estados.filter(Boolean).map(estadoDelErp));
caso(
  "cada estado Sepomex mapea a uno del ERP",
  [...estadosCat].every((e) => ESTADOS_DEL_ERP.includes(e as string)),
  [...estadosCat].filter((e) => !ESTADOS_DEL_ERP.includes(e as string)).join(","),
);

/* ── Reglas ────────────────────────────────────────────────────────────── */
const base: Entrega = {
  tipo: "DOMICILIO",
  calle: "Av. Hidalgo",
  calle2: "",
  numExt: "1200",
  numInt: "",
  colonia: "Tampico Centro",
  codigoPostal: "89000",
  municipio: "Tampico",
  estado: "TAMAULIPAS",
  atencionA: "Recepción",
  telefono: "8331234567",
  celular: "8331234567",
  paqueteria: "Entrega Local",
  fechaEntrega: "",
  fechaAceptada: false,
};
registrarCatalogoCp(null);
caso(
  "completo sin catálogo: sin faltas",
  faltasDeEnvio(base).length === 0,
  JSON.stringify(faltasDeEnvio(base)),
);
registrarCatalogoCp(consulta);
caso(
  "completo con catálogo: sin faltas",
  faltasDeEnvio(base).length === 0,
  JSON.stringify(faltasDeEnvio(base)),
);
caso(
  "tienda: nada que revisar",
  faltasDeEnvio({ ...base, tipo: "TIENDA", calle: "" }).length === 0,
);

const obligatorios = [
  "atencionA",
  "calle",
  "codigoPostal",
  "colonia",
  "estado",
  "municipio",
  "numExt",
  "telefono",
  "celular",
] as const;
for (const k of obligatorios)
  caso(
    `obligatorio ${k} (UscComentariosEdit.cs:302-355)`,
    faltasDeEnvio({ ...base, [k]: "" }).some((f) => f.campo === k),
  );
caso(
  "numInt y calle2 no son obligatorios",
  faltasDeEnvio({ ...base, numInt: "", calle2: "" }).length === 0,
);

caso(
  "calle > 30 (@pCalle1 varchar(30))",
  faltasDeEnvio({ ...base, calle: "x".repeat(31) }).some((f) => f.campo === "calle"),
);
caso(
  "atencionA > 30",
  faltasDeEnvio({ ...base, atencionA: "x".repeat(31) }).some((f) => f.campo === "atencionA"),
);
caso(
  "numExt > 10",
  faltasDeEnvio({ ...base, numExt: "1".repeat(11) }).some((f) => f.campo === "numExt"),
);
caso(
  "largos del SP",
  LARGOS.calle === 30 &&
    LARGOS.calle2 === 50 &&
    LARGOS.numExt === 10 &&
    LARGOS.atencionA === 30 &&
    LARGOS.codigoPostal === 10 &&
    LARGOS.celular === 20,
);
caso(
  "calle+calle2+numExt > 45 (UscComentariosEdit.cs:385-390)",
  faltasDeEnvio({ ...base, calle: "x".repeat(30), calle2: "y".repeat(12), numExt: "12345" }).some(
    (f) => /45/.test(f.que),
  ),
);
caso(
  "estado fuera de la lista",
  faltasDeEnvio({ ...base, estado: "TEXAS" }).some((f) => f.campo === "estado"),
);
caso(
  "estado Sepomex se acepta (Coahuila de Zaragoza)",
  estadoDelErp("Coahuila de Zaragoza") === "COAHUILA" &&
    estadoDelErp("México") === "ESTADO DE MEXICO",
);
caso("CP de 4 dígitos fuera de CDMX: malo", !cpConForma("8900", "TAMAULIPAS"));
caso(
  "CP de 4 dígitos en CDMX: bueno (UscComentariosEdit.cs:380)",
  cpConForma("6600", "CIUDAD DE MEXICO"),
);
caso(
  "CP con letras: malo",
  faltasDeEnvio({ ...base, codigoPostal: "89A00" }).some((f) => f.campo === "codigoPostal"),
);
caso(
  "CP que no existe",
  faltasDeEnvio({ ...base, codigoPostal: "00000" }).some((f) => f.campo === "codigoPostal"),
);
caso(
  "CP de otro estado",
  faltasDeEnvio({ ...base, estado: "JALISCO" }).some((f) => f.campo === "estadoCp"),
);
caso(
  "teléfono con letras",
  faltasDeEnvio({ ...base, telefono: "833-ABC" }).some((f) => f.campo === "telefono"),
);

caso(
  "dir_entrega = PedidoDireccion.ToString()",
  direccionDelErp({ ...base, colonia: "COL. Tampico Centro", numInt: "B" }) ===
    "Av. Hidalgo 1200 B COL Tampico Centro C.P. 89000. Tampico, TAMAULIPAS.",
  direccionDelErp({ ...base, colonia: "COL. Tampico Centro", numInt: "B" }),
);
caso(
  "paquetería 3 y sucursal PRUEBAS",
  ID_PAQUETERIA_ENTREGA_LOCAL === 3 && SUCURSAL_DEL_ENVIO_LOCAL === "PRUEBAS",
);
caso(
  "RecogeEnSucursal S/N",
  recogeEnSucursal({ tipo: "TIENDA" }) === "S" && recogeEnSucursal({ tipo: "DOMICILIO" }) === "N",
);
caso(
  "flete 0 con Entrega Local; otra paquetería sin dato",
  fletesCalculados(3) === 0 && fletesCalculados(1) === null,
);
caso(
  "id_direccion BO/BC/DE/EC",
  idDireccionDelPedido(true, false) === "BO" &&
    idDireccionDelPedido(true, true) === "BC" &&
    idDireccionDelPedido(false, false) === "DE" &&
    idDireccionDelPedido(false, true) === "EC",
);

/* ── Botón final: cada falta con su nombre ─────────────────────────────── */
const ctx = (entrega: Entrega) =>
  ({
    encabezado: { agente: "JBARRIOS", sucursal: "PRUEBAS", rfc: "", cliente: "", clienteClave: "" },
    partidas: [],
    totales: { total: 0, subtotal: 0, iva: 0 },
    entrega,
    incluirLogo: false,
    firma: null,
    evidencia: null,
    pagos: [],
    aCobrar: 0,
  }) as unknown as Parameters<typeof bloqueosParaLevantar>[0];
const sinCel = bloqueosParaLevantar(ctx({ ...base, celular: "" }));
caso(
  "el botón lista «falta el celular»",
  sinCel.some((m) => /celular/.test(m)),
  sinCel.join(" | "),
);
caso(
  "en tienda no se lista domicilio",
  !bloqueosParaLevantar(ctx({ ...base, tipo: "TIENDA", celular: "" })).some((m) =>
    /domicilio:/i.test(m),
  ),
);
caso(
  "motivos con prefijo",
  motivosDeEnvio([{ campo: "celular", que: "el celular" }])[0] ===
    "Envío a domicilio: falta el celular.",
);

console.log(`reglas-entrega-domicilio: ${ok} bien, ${fallas} fallas`);
if (fallas > 0) process.exit(1);
