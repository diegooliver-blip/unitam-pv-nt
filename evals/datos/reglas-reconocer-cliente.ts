import { readFileSync } from "node:fs";
import { adaptarCliente, adaptarDomicilio, adaptarFichaCliente } from "../../bridge/adaptadores";
import {
  SQL_CLIENTE_LKP_POR_CLAVE,
  SQL_CLIENTES_CONTIENE,
  SQL_CLIENTES_PREFIJO,
  SQL_DOMICILIOS_DEL_CLIENTE,
} from "../../bridge/clientes-rapido";
import { ClienteDelErp, FichaClienteDelErp } from "@/lib/erp/contrato-bridge";
import {
  SIN_DATO,
  fechaCorta,
  reconocerCliente,
  textoDeRegimen,
  textoDeSucursal,
} from "@/lib/erp/reconocer-cliente";

/* RECONOCER AL CLIENTE (Diego, 2026-12-28): la búsqueda dice dónde se registró
 * el cliente y su ficha trae RFC, C.P. fiscal, régimen y direcciones. Todo con
 * datos de ejemplo OBVIAMENTE ficticios: ningún cliente real en el repo. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

// ── SQL: de dónde sale (y que sigue siendo sólo lectura con TOP) ─────────────
for (const [nombre, sql] of [
  ["prefijo", SQL_CLIENTES_PREFIJO],
  ["contiene", SQL_CLIENTES_CONTIENE],
  ["ficha", SQL_CLIENTE_LKP_POR_CLAVE],
] as const) {
  comprobar(
    `búsqueda/${nombre}: sucursal del alta = RM00101.SALSTERR + nombre de pvcatsucursal`,
    /r1\.SALSTERR AS SucursalAlta/.test(sql) &&
      /sa\.sucursal AS SucursalAltaNombre/.test(sql) &&
      /pvcatsucursal sa ON sa\.cve_sucursal = r1\.SALSTERR/.test(sql),
  );
  comprobar(`búsqueda/${nombre}: SELECT TOP`, /^SELECT TOP \d+/.test(sql.trim()));
}
comprobar("ficha: trae fecha del alta (CREATDDT)", /CREATDDT/.test(SQL_CLIENTE_LKP_POR_CLAVE));
comprobar(
  "direcciones: RM00102 por clave, PRINCIPAL primero, TOP 21",
  /^SELECT TOP 21/.test(SQL_DOMICILIOS_DEL_CLIENTE.trim()) &&
    /RM00102 a/.test(SQL_DOMICILIOS_DEL_CLIENTE) &&
    /WHERE a\.CUSTNMBR = @clave/.test(SQL_DOMICILIOS_DEL_CLIENTE) &&
    /ADRSCODE = 'PRINCIPAL' THEN 0/.test(SQL_DOMICILIOS_DEL_CLIENTE),
);
comprobar(
  "el RFC NO se indexa en la búsqueda (ni prefijo ni contiene filtran por RFC)",
  !/txrgnnum\s+LIKE|TXRGNNUM\s*=/i.test(SQL_CLIENTES_PREFIJO + SQL_CLIENTES_CONTIENE),
);

// ── Adaptadores ──────────────────────────────────────────────────────────────
const filaBusqueda = {
  CUSTNMBR: "FICTICIO01",
  CUSTNAME: "CLIENTE DE EJEMPLO SA",
  txrgnnum: "XAXX010101000",
  ListaPrecio: "MENUDEO",
  Distribuidor: false,
  Mayoreo: false,
  SucursalAlta: "SUCEJEMPLO ",
  SucursalAltaNombre: "SUCURSAL DE EJEMPLO",
};
const c = ClienteDelErp.parse(adaptarCliente(filaBusqueda));
comprobar(
  "búsqueda: la fila trae la sucursal del alta con su nombre",
  c.sucursalAlta?.clave === "SUCEJEMPLO" && c.sucursalAlta?.nombre === "SUCURSAL DE EJEMPLO",
);
comprobar(
  "búsqueda: sin SALSTERR → null (hueco declarado), no se adivina",
  adaptarCliente({ ...filaBusqueda, SucursalAlta: "  ", SucursalAltaNombre: null }).sucursalAlta ===
    null,
);
comprobar(
  "búsqueda por el SP (simulado): Sucursal enmascarada '' → null",
  adaptarCliente({ CUSTNMBR: "X", CUSTNAME: "Y", Sucursal: "" }).sucursalAlta === null,
);
comprobar(
  "contrato: una respuesta vieja sin sucursalAlta sigue siendo válida",
  ClienteDelErp.safeParse({
    clave: "A",
    nombre: "B",
    rfc: null,
    prioridad: null,
    listaPreferida: null,
    tipo: "Menudeo",
  }).success,
);

const sel = {
  CUSTNMBR: "FICTICIO01",
  CUSTNAME: "CLIENTE DE EJEMPLO SA",
  txrgnnum: "XAXX010101000",
  regimen: 601,
  Distribuidor: false,
  Mayoreo: false,
  hold: 0,
};
const lkp = {
  CUSTNMBR: "FICTICIO01",
  ADDRESS1: "CALLE FICTICIA 123",
  ADDRESS2: "CENTRO",
  ADDRESS3: "",
  CITY: "CIUDAD DE EJEMPLO",
  STATE: "ESTADO DE EJEMPLO",
  ZIP: "00000 ",
  SucursalAlta: "SUCEJEMPLO",
  SucursalAltaNombre: "SUCURSAL DE EJEMPLO",
  FechaAlta: "2019-03-07",
};
const ficha = FichaClienteDelErp.parse({
  ...adaptarFichaCliente(sel, lkp),
  domicilios: [
    adaptarDomicilio({
      ADRSCODE: "PRINCIPAL",
      ADDRESS1: "CALLE FICTICIA 123",
      ADDRESS2: "COL. CENTRO",
      ADDRESS3: "MUNICIPIO DE EJEMPLO",
      CITY: "",
      STATE: "ESTADO DE EJEMPLO",
      ZIP: "1000",
      SALSTERR: "SUCEJEMPLO",
      SucursalNombre: "SUCURSAL DE EJEMPLO",
    }),
    adaptarDomicilio({
      ADRSCODE: "BODEGA",
      ADDRESS1: "",
      ADDRESS2: "",
      ADDRESS3: "",
      CITY: "",
      STATE: "",
      ZIP: "",
      SALSTERR: "",
      SucursalNombre: null,
    }),
  ],
});
const r = reconocerCliente(ficha);
comprobar("ficha: sucursal legible", r.sucursal === "Sucursal de Ejemplo", r.sucursal);
comprobar("ficha: fecha del alta", r.desde === "7 mar 2019", String(r.desde));
comprobar("ficha: RFC completo del cliente elegido", r.rfc === "XAXX010101000");
comprobar("ficha: C.P. fiscal de RM00101.ZIP", r.codigoPostal === "00000", r.codigoPostal);
comprobar(
  "ficha: régimen con su nombre del catálogo SAT",
  r.regimen === "601 · General de Ley Personas Morales",
  r.regimen,
);
comprobar("ficha: PRINCIPAL primero y marcada", r.domicilios?.[0]?.principal === true);
comprobar(
  "dirección: colonia sin «COL COL», municipio si falta ciudad, C.P. de 4 que perdió el cero vuelve a 5",
  r.domicilios?.[0]?.renglon1 === "CALLE FICTICIA 123, Col. CENTRO" &&
    r.domicilios?.[0]?.renglon2 === "MUNICIPIO DE EJEMPLO, ESTADO DE EJEMPLO · C.P. 01000",
  JSON.stringify(r.domicilios?.[0]),
);
comprobar(
  "dirección vacía: se dice, no se rellena",
  r.domicilios?.[1]?.renglon1 === "Sin calle registrada" &&
    r.domicilios?.[1]?.renglon2 === SIN_DATO &&
    r.domicilios?.[1]?.sucursal === null,
);

// ── Huecos: nada se inventa ──────────────────────────────────────────────────
const vacia = reconocerCliente(
  FichaClienteDelErp.parse({ ...adaptarFichaCliente({ ...sel, txrgnnum: "", regimen: 0 }, null) }),
);
comprobar(
  "sin lkp: sucursal, RFC, C.P. y régimen dicen «Sin dato en el ERP»",
  vacia.sucursal === SIN_DATO &&
    vacia.rfc === SIN_DATO &&
    vacia.codigoPostal === SIN_DATO &&
    vacia.regimen === SIN_DATO,
  JSON.stringify(vacia),
);
comprobar("sin direcciones consultadas → null (no «no tiene»)", vacia.domicilios === null);
comprobar(
  "régimen fuera de catálogo se marca",
  textoDeRegimen("999").includes("fuera del catálogo"),
);
comprobar("fecha 1900 de GP = sin fecha", fechaCorta("1900-01-01") === null);
comprobar("sucursal ausente (fuente vieja) no se pinta", textoDeSucursal(undefined) === null);
comprobar(
  "sucursal sin nombre en catálogo → la clave",
  textoDeSucursal({ clave: "suc9", nombre: null }) === "SUC9",
);

// ── Pantalla: lo pinta y con su hueco ────────────────────────────────────────
const pantalla = readFileSync("src/components/flujo/Paso1Cliente.tsx", "utf8");
comprobar(
  "resultados: chip de la sucursal del registro",
  /data-tipo="sucursal"/.test(pantalla) && /textoDeSucursal\(/.test(pantalla),
);
comprobar(
  "tarjeta: bloque «¿Es su cliente?» con sucursal, RFC, C.P., régimen y direcciones",
  /data-testid="reconocer-cliente"/.test(pantalla) &&
    /reconocerCliente\(/.test(pantalla) &&
    /data-testid="domicilios-del-cliente"/.test(pantalla),
);

if (fallas) {
  console.error(`\n${fallas} falla(s)`);
  process.exit(1);
}
console.log("\nreconocer al cliente: todo en orden");
