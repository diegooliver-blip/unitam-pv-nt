import { IVA_FRONTERA, IVA_NACIONAL, SUCURSALES_FRONTERA, ivaDeSucursal } from "@/lib/datos-reales";
import {
  FRONTERA_DUDOSA,
  FRONTERA_QUE_NO_EXISTE,
  FUENTE_DEL_REPARTO,
  avisoDeTasa,
  resumenDelReparto,
  tasaEsInferida,
} from "@/lib/iva-frontera";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";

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
/* Diego, 2026-10-06: 16 % FIJO para todas. El ERP sigue diciendo 8 % en
 * TIJUANA y TAPACHULA (tasaIvaDelErp), pero ya no decide el cobro. */
comprobar("TIJUANA cobra 16 % fijo (Diego)", tasaIvaDeSucursal("TIJUANA").tasa === IVA_NACIONAL);
comprobar(
  "TAPACHULA cobra 16 % fijo (Diego)",
  tasaIvaDeSucursal("TAPACHULA").tasa === IVA_NACIONAL,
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
  "COATZA2 (sin esquema en el ERP) ya no avisa: 16 % es orden, no inferencia",
  !sinEsquema.inferida && sinEsquema.aviso === null,
);
comprobar("y cobra 16 % mientras se confirma", sinEsquema.tasa === IVA_NACIONAL);

console.log("\nUna sucursal desconocida cae en 16 %, que es el caso general");
comprobar("clave inventada cobra 16 %", tasaIvaDeSucursal("NO-EXISTE-ESTA").tasa === IVA_NACIONAL);
comprobar("y no se avisa: 16 % fijo", avisoDeTasa("NO-EXISTE-ESTA").aviso === null);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
