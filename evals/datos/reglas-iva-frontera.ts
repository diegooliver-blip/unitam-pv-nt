import { IVA_FRONTERA, IVA_NACIONAL, SUCURSALES_FRONTERA, ivaDeSucursal } from "@/lib/datos-reales";
import {
  FRONTERA_DUDOSA,
  FRONTERA_QUE_NO_EXISTE,
  FUENTE_DEL_REPARTO,
  avisoDeTasa,
  resumenDelReparto,
  tasaEsInferida,
} from "@/lib/iva-frontera";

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

console.log("\nMARCAR NO ES CAMBIAR: las tasas salen exactamente igual que antes");
/* Este modulo no corrige el reparto a proposito. Si algun dia estas dos
 * aserciones fallan, es que alguien decidio cambiar dinero: que sea a sabiendas. */
comprobar("CABOS sigue cobrando 8 %", ivaDeSucursal("CABOS") === IVA_FRONTERA);
comprobar("FORTLAUDER sigue cobrando 8 %", ivaDeSucursal("FORTLAUDER") === IVA_FRONTERA);
comprobar("TIJUANA cobra 8 %", ivaDeSucursal("TIJUANA") === IVA_FRONTERA);
comprobar("EJERCITO cobra 16 %", ivaDeSucursal("EJERCITO") === IVA_NACIONAL);
comprobar(
  "y el aviso devuelve la MISMA tasa que ivaDeSucursal, sin excepcion",
  SUCURSALES_FRONTERA.every((s) => avisoDeTasa(s).tasa === ivaDeSucursal(s)) &&
    avisoDeTasa("EJERCITO").tasa === ivaDeSucursal("EJERCITO"),
);

console.log("\nUna tasa inferida se avisa; una respaldada no molesta");
const cabos = avisoDeTasa("CABOS");
comprobar("CABOS avisa", cabos.inferida && cabos.aviso !== null);
comprobar("y se marca dudosa", cabos.dudosa);
comprobar(
  "el aviso manda a confirmar con contabilidad",
  cabos.aviso!.includes("contabilidad"),
  String(cabos.aviso),
);

const tijuana = avisoDeTasa("TIJUANA");
comprobar("TIJUANA tambien avisa: toda la lista esta inferida", tijuana.inferida);
comprobar("pero no se marca dudosa: geograficamente si es frontera", !tijuana.dudosa);
comprobar(
  "y su aviso explica que el mapa oficial no llega",
  tijuana.aviso!.includes("mapa oficial"),
);

const nacional = avisoDeTasa("EJERCITO");
comprobar("una sucursal nacional no arrastra aviso", nacional.aviso === null);
comprobar("ni se marca inferida", !nacional.inferida && !nacional.dudosa);

console.log("\nUna sucursal desconocida cae en 16 %, que es el caso general");
comprobar("clave inventada cobra 16 %", ivaDeSucursal("NO-EXISTE-ESTA") === IVA_NACIONAL);
comprobar("y no se marca inferida", !tasaEsInferida("NO-EXISTE-ESTA"));

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
