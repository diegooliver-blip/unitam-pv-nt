import { SUCURSALES } from "@/lib/datos-reales";
import {
  folioValido,
  normalizarFolio,
  partirFolio,
  sucursalDeFolio,
  LARGO_FOLIO,
} from "@/lib/folio";
import { folioSugerido } from "@/lib/pedido-erp";

/* El folio del pedido · ConsultaPedido del ERP: serie + folio, 17, mayusculas. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nSe captura en mayusculas y topado a 17");
comprobar("pasa a mayusculas", normalizarFolio("pb000123") === "PB000123");
comprobar("quita espacios", normalizarFolio("PB 000 123") === "PB000123");
comprobar("corta a 17", normalizarFolio("A".repeat(30)).length === LARGO_FOLIO);
comprobar("un folio de 2 no vale: no queda folio despues de la serie", !folioValido("A-"));
comprobar("uno de 3 si", folioValido("A-1"));

console.log("\nSerie + folio: los dos primeros caracteres son la serie");
const p = partirFolio("A-000000000012345")!;
comprobar("la serie son 2", p.serie === "A-", p.serie);
comprobar("el folio es el resto", p.folio === "000000000012345", p.folio);
comprobar("y suman 17", p.completo.length === LARGO_FOLIO);
comprobar("basura no se parte", partirFolio("") === null);

console.log("\nEl folio dice de que sucursal salio");
comprobar(
  "A- es EJERCITO",
  sucursalDeFolio("A-000000000012345", SUCURSALES) === "EJERCITO",
  String(sucursalDeFolio("A-000000000012345", SUCURSALES)),
);
comprobar("PR es POZARICA", sucursalDeFolio("PR000000000012345", SUCURSALES) === "POZARICA");
comprobar("N- es NORTE", sucursalDeFolio("N-000000000012345", SUCURSALES) === "NORTE");
comprobar(
  "una serie que no existe no inventa sucursal",
  sucursalDeFolio("ZZ000000000012345", SUCURSALES) === null,
);

console.log("\nEl folio que generamos respeta la estructura");
for (const clave of ["EJERCITO", "POZARICA", "NORTE"]) {
  const suc = SUCURSALES.find((s) => s.clave === clave)!;
  const f = folioSugerido(suc.serie);
  comprobar(
    `${clave} (${suc.serie}) -> ${f}`,
    f.length === LARGO_FOLIO && sucursalDeFolio(f, SUCURSALES) === clave,
  );
}

console.log("\nLas 102 sucursales reales tienen serie de 2");
const malas = SUCURSALES.filter((s) => s.serie.length !== 2);
comprobar(
  "ninguna se sale del largo",
  malas.length === 0,
  malas.map((s) => `${s.clave}=${s.serie}`).join(", "),
);

console.log(fallas === 0 ? "\nFolio: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
