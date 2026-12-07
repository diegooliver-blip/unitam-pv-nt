import { IVA_FRONTERA, IVA_NACIONAL, SUCURSALES_FRONTERA, ivaDeSucursal } from "@/lib/datos-reales";
import {
  FRONTERA_DUDOSA,
  FRONTERA_QUE_NO_EXISTE,
  FUENTE_DEL_REPARTO,
  avisoDeTasa,
  resumenDelReparto,
  tasaEsInferida,
} from "@/lib/iva-frontera";
import {
  SUCURSALES_IVA_16,
  SUCURSALES_IVA_8,
  cveIvaDeSucursal,
  tasaIvaDeSucursal,
} from "@/lib/erp/sucursales-del-erp";

/* Qué sucursal cobra 8 % de IVA · `iva-frontera.ts`.
 *
 * Esta batería no defiende el reparto: lo DENUNCIA. Las dos tasas son reales y
 * están medidas sobre 2 047 255 renglones del ERP; el reparto —qué sucursal va
 * en cuál— está inferido del nombre de la ciudad, y `MASTER §8 #3` declara que
 * el mapa oficial no existe.
 *
 * Lo que se fija aquí es que ese hueco NO SE PUEDA CERRAR POR DESCUIDO: si
 * alguien agrega o quita una sucursal de la lista, estas aserciones fallan y
 * lo obligan a decir de dónde salió. Un cambio de tasa sin fuente es una
 * factura mal emitida. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nLas TASAS si son reales: eso no esta en duda");
comprobar("16 % nacional", IVA_NACIONAL === 0.16);
comprobar("8 % en region fronteriza", IVA_FRONTERA === 0.08);

console.log("\nEl REPARTO no lo es, y este modulo lo dice");
comprobar(
  "la fuente declara que el mapa oficial no existe",
  FUENTE_DEL_REPARTO.includes("no existe") && FUENTE_DEL_REPARTO.includes("§8 #3"),
);

console.log("\nEl candado: la lista es de 13 y cambiarla tiene que doler");
/* SI ESTA ASERCION FALLA, alguien toco `SUCURSALES_FRONTERA`. No la "arregles"
 * subiendo el numero: di de donde salio la sucursal que agregaste, y si es del
 * mapa oficial, cierra el hueco §8 #3 de una vez en lugar de parcharlo. */
comprobar("son 13 claves", SUCURSALES_FRONTERA.length === 13, String(SUCURSALES_FRONTERA.length));

const r = resumenDelReparto();
comprobar("11 existen entre las 102 sucursales reales", r.queExisten === 11, String(r.queExisten));
comprobar("y 2 no existen", r.queNoExisten === 2, String(r.queNoExisten));
comprobar(
  "las que no existen son MATAMOROS y NOGALES",
  [...FRONTERA_QUE_NO_EXISTE].sort().join(",") === "MATAMOROS,NOGALES",
  FRONTERA_QUE_NO_EXISTE.join(","),
);

console.log("\nLas dos que no cuadran con la geografia estan nombradas");
comprobar("son 2 dudosas", r.dudosas === 2, String(r.dudosas));
comprobar("CABOS esta marcada", "CABOS" in FRONTERA_DUDOSA);
comprobar("y se dice por que", (FRONTERA_DUDOSA["CABOS"] ?? "").includes("Baja California Sur"));
comprobar("FORTLAUDER esta marcada", "FORTLAUDER" in FRONTERA_DUDOSA);
comprobar(
  "y se dice que no esta en Mexico",
  (FRONTERA_DUDOSA["FORTLAUDER"] ?? "").includes("EE. UU."),
);

console.log("\nLA TASA SALE DEL ERP (2026-10-05, a sabiendas)");
/* Antes este bloque congelaba la lista hecha a mano («marcar no es cambiar»).
 * El 2026-10-05 se cerró el hueco con el ERP: pvcatsucursal.TaxSchid →
 * UNITA..TX00201.TXDTLPCT (la misma lectura de spu_PedidoPartida_Sel). Cambia
 * dinero, y se cambió a sabiendas: CABOS y FORTLAUDER pasan de 8 a 16 %
 * (esquema IVA16VENTAS en el ERP), TJOTAY y TAPACHULA de 16 a 8 %. Matriz:
 * conocimiento/negocio/restricciones-sucursales.md. */
comprobar("CABOS cobra 16 % (ERP: IVA16VENTAS)", tasaIvaDeSucursal("CABOS").tasa === IVA_NACIONAL);
comprobar("FORTLAUDER cobra 16 % (ERP)", tasaIvaDeSucursal("FORTLAUDER").tasa === IVA_NACIONAL);
/* Diego, 2026-12-07: cada sucursal cobra la tasa que el ERP le tiene (sustituye
 * su orden del 2026-10-06 de 16 % fijo para todas). */
comprobar("TIJUANA cobra 8 % (ERP)", tasaIvaDeSucursal("TIJUANA").tasa === IVA_FRONTERA);
comprobar(
  "TAPACHULA cobra 8 % (ERP: IVA08VENTAS SUR)",
  tasaIvaDeSucursal("TAPACHULA").tasa === IVA_FRONTERA,
);
comprobar(
  "las 11 del ERP al 8 %, y sólo esas",
  Object.keys(SUCURSALES_IVA_8).length === 11 &&
    Object.keys(SUCURSALES_IVA_8).every((s) => tasaIvaDeSucursal(s).tasa === IVA_FRONTERA) &&
    SUCURSALES_IVA_16.every((s) => tasaIvaDeSucursal(s).tasa === IVA_NACIONAL),
);
comprobar(
  "PRUEBAS cobra 16 % (ERP)",
  tasaIvaDeSucursal("PRUEBAS").tasa === IVA_NACIONAL && !tasaIvaDeSucursal("PRUEBAS").inferida,
);
comprobar(
  "cve_iva sale de la sucursal: «8» en TIJUANA, «16» en PRUEBAS y NORTE",
  cveIvaDeSucursal("TIJUANA") === "8" &&
    cveIvaDeSucursal("PRUEBAS") === "16" &&
    cveIvaDeSucursal("NORTE") === "16",
);
comprobar("EJERCITO cobra 16 % (ERP)", tasaIvaDeSucursal("EJERCITO").tasa === IVA_NACIONAL);
comprobar("el piloto NORTE cobra 16 % (ERP)", tasaIvaDeSucursal("NORTE").tasa === IVA_NACIONAL);
comprobar(
  "el aviso devuelve la MISMA tasa que el cálculo del servidor, sin excepción",
  [...SUCURSALES_FRONTERA, "EJERCITO", "CABOS", "NORTE", "COATZA2"].every(
    (s) => avisoDeTasa(s).tasa === tasaIvaDeSucursal(s).tasa,
  ),
);

console.log("\nUna tasa respaldada por el ERP no molesta; sin esquema, se avisa");
for (const s of ["CABOS", "TIJUANA", "EJERCITO"]) {
  const a = avisoDeTasa(s);
  comprobar(`${s}: tasa del ERP, sin aviso`, !a.inferida && a.aviso === null && !a.dudosa);
}
const sinEsquema = avisoDeTasa("COATZA2");
comprobar(
  "COATZA2 (sin esquema en el ERP) se declara: inferida, dudosa y con aviso",
  sinEsquema.inferida && sinEsquema.dudosa && sinEsquema.aviso !== null,
);
comprobar("y cobra 16 % mientras se confirma", sinEsquema.tasa === IVA_NACIONAL);

console.log("\nUna sucursal desconocida cae en 16 %, que es el caso general");
comprobar("clave inventada cobra 16 %", tasaIvaDeSucursal("NO-EXISTE-ESTA").tasa === IVA_NACIONAL);
comprobar("y se avisa: no está en el ERP", avisoDeTasa("NO-EXISTE-ESTA").aviso !== null);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
