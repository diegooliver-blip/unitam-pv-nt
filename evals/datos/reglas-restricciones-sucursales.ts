/* Restricciones por sucursal (conocimiento/negocio/restricciones-sucursales.md). */
import {
  listasDeLaSucursal,
  SUCURSALES_IVA_16,
  SUCURSALES_IVA_8,
  tasaIvaDeSucursal,
  tasaIvaDelErp,
  validarPaqueteria,
  huellaRfc,
  HUELLAS_RFC_EXENTOS_DE_PARTIDA_FLETE,
} from "../../src/lib/erp/sucursales-del-erp";
import { calcularTotales } from "../../src/lib/calculo";
import { readFileSync } from "node:fs";

let fallas = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "ok  " : "FALLA"} ${m}`);
  if (!c) fallas++;
};

// IVA real del ERP (TaxSchid → TX00201)
ok(
  tasaIvaDelErp("NORTE") === 0.16 && tasaIvaDelErp("PRUEBAS") === 0.16,
  "piloto NORTE/PRUEBAS = 16 %",
);
ok(
  tasaIvaDelErp("TIJUANA") === 0.08 && tasaIvaDelErp("TAPACHULA") === 0.08,
  "8 % fronterizo y SUR",
);
ok(tasaIvaDelErp("TJOTAY") === 0.08, "TJOTAY 8 % (faltaba en la lista a mano)");
ok(
  tasaIvaDelErp("FORTLAUDER") === 0.16 && tasaIvaDelErp("CABOS") === 0.16,
  "FORTLAUDER y CABOS 16 % (la lista a mano decía 8)",
);
ok(
  tasaIvaDelErp("COATZA2") === null &&
    tasaIvaDeSucursal("RENO2").tasa === 0.16 &&
    tasaIvaDeSucursal("RENO2").inferida,
  "sin TaxSchid → hueco en el ERP; se conserva 16 % y se declara inferida",
);
ok(
  tasaIvaDeSucursal("TIJUANA").tasa === 0.08 &&
    tasaIvaDeSucursal("NORTE").tasa === 0.16 &&
    tasaIvaDeSucursal("PRUEBAS").tasa === 0.16,
  "el cobro sigue al ERP (Diego, 2026-12-07): TIJUANA 8 %, NORTE y PRUEBAS 16 %",
);
ok(
  calcularTotales([], {} as never, "TIJUANA").tasaIva === 0.08 &&
    calcularTotales([], {} as never, "PRUEBAS").tasaIva === 0.16,
  "calcularTotales toma la tasa de la sucursal que recibe",
);
ok(
  !/IVA_FIJO\s*=/.test(readFileSync("src/lib/erp/hardcodes.ts", "utf8")),
  "IVA_FIJO ya no existe en hardcodes.ts",
);
ok(
  Object.keys(SUCURSALES_IVA_8).length === 11 && SUCURSALES_IVA_16.length === 98,
  "reparto 11 + 98 (+2 sin esquema)",
);

// el cálculo del servidor usa la tasa del ERP
const fuenteCalc = readFileSync("src/lib/calculo.ts", "utf8");
ok(
  /tasaIvaDeSucursal\(sucursal\)/.test(fuenteCalc) &&
    !/ivaDeSucursal\(/.test(fuenteCalc.replace(/tasaIvaDeSucursal/g, "")),
  "calculo.ts usa tasaIvaDeSucursal",
);
ok(typeof calcularTotales === "function", "calcularTotales exportado");

// listas por sucursal (spu_ListaPrecio_Lkp)
const todas = ["APROMOCION", "DISTRIBUID", "FLDISTRIBU", "MAYOREO", "MENUDEO", "PLATINO"];
ok(
  listasDeLaSucursal("OUTLET", todas).join() === "APROMOCION,MENUDEO",
  "OUTLET solo APROMOCION y MENUDEO",
);
ok(listasDeLaSucursal("PRUEBAS", todas).includes("PLATINO"), "PRUEBAS en pvListaPrecioPla");
ok(
  !listasDeLaSucursal("NORTE", todas).includes("PLATINO") &&
    !listasDeLaSucursal("NORTE", todas).includes("FLDISTRIBU"),
  "NORTE sin PLATINO/FLDISTRIBU",
);

// paquetería (ValidarPaqueteria.cs)
const base = {
  idPaqueteria: 1,
  tienePartidaPaqueteria: false,
  fleteGratis: false,
  fleteSinCobro: false,
  autorizadoConContrasena: false,
  cliente: null,
};
ok(validarPaqueteria({ ...base, idPaqueteria: null }) !== null, "sin paquetería → bloquea");
ok(validarPaqueteria(base) !== null, "sin partida ni autorización → bloquea");
ok(
  validarPaqueteria({ ...base, autorizadoConContrasena: true }) === null,
  "autorizado con contraseña → pasa",
);
ok(validarPaqueteria({ ...base, tienePartidaPaqueteria: true }) === null, "con partida → pasa");
ok(
  validarPaqueteria({ ...base, fleteGratis: true, idPaqueteria: 2 }) !== null,
  "flete gratis + DHL → bloquea",
);
ok(HUELLAS_RFC_EXENTOS_DE_PARTIDA_FLETE.length === 4, "los 4 RFC exentos del NT, sólo como huella");
ok(
  validarPaqueteria({ ...base, cliente: "XAXX010101000" }, [huellaRfc("XAXX010101000")]) === null,
  "RFC exento (por huella) → pasa",
);
ok(
  validarPaqueteria({ ...base, cliente: "XAXX010101000" }) !== null,
  "RFC genérico no está exento",
);

// la contraseña jamás viaja al navegador
const srv = readFileSync("bridge/servicio.ts", "utf8");
ok(
  /timingSafeEqual/.test(srv) && /cuerpo: \{ autorizado \}/.test(srv),
  "bridge compara y sólo devuelve { autorizado }",
);
const front = readFileSync("src/lib/erp/sucursales-del-erp.ts", "utf8");
ok(!/PassOrig\s*[:=]/.test(front), "src/ no guarda PassOrig");

console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
