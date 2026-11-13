import {
  avisoMultiplicador,
  leerConsulta,
  MAX_MULTIPLICADOR,
  paraComparar,
  partirSkuConTalla,
} from "@/lib/busqueda-rapida";

/* El multiplicador del ERP (EditorVentaMostrador.cs:185), adaptado al buscador. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nCantidad por multiplicador");
comprobar(
  "3*polo da 3 y busca polo",
  (() => {
    const c = leerConsulta("3*polo");
    return c.cantidad === 3 && c.texto === "polo";
  })(),
);
comprobar(
  "admite espacios alrededor",
  (() => {
    const c = leerConsulta(" 12 * polo blanca ");
    return c.cantidad === 12 && c.texto === "polo blanca";
  })(),
);
comprobar("sin multiplicador, cantidad nula", leerConsulta("polo blanca").cantidad === null);
comprobar("y el texto queda intacto", leerConsulta("polo blanca").texto === "polo blanca");

console.log("\nFormatos que el ERP rechaza, y aquí también");
comprobar("tres partes se rechaza", leerConsulta("3*polo*blanca").cantidad === null);
comprobar("sin numero al inicio se rechaza", leerConsulta("polo*3").cantidad === null);
comprobar("cero se rechaza", leerConsulta("0*polo").cantidad === null);
comprobar("negativo se rechaza", leerConsulta("-4*polo").cantidad === null);
comprobar("decimal se rechaza", leerConsulta("2.5*polo").cantidad === null);
comprobar("sin nada despues del asterisco se rechaza", leerConsulta("5*").cantidad === null);
comprobar(`mas de ${MAX_MULTIPLICADOR} se rechaza`, leerConsulta("500*polo").cantidad === null);
comprobar(
  "el tope exacto si pasa",
  leerConsulta(`${MAX_MULTIPLICADOR}*polo`).cantidad === MAX_MULTIPLICADOR,
);

console.log("\nY cuando se rechaza, la busqueda no se rompe");
comprobar("el texto completo se usa tal cual", leerConsulta("polo*3").texto === "polo*3");

console.log("\nEl aviso dice que sigue");
comprobar("plural", avisoMultiplicador(12).includes("12 piezas listas"));
comprobar("singular", avisoMultiplicador(1).includes("1 pieza lista"));
comprobar("y dice que hay que tocar la talla", avisoMultiplicador(3).includes("toca la talla"));
comprobar("sin cantidad no dice nada", avisoMultiplicador(null) === "");

console.log("\nSin acentos: se teclea como se teclea en mostrador");
comprobar(
  "bambu encuentra BAMBÚ",
  paraComparar("BLUSA ML BAMBÚ STRETCH").includes(paraComparar("bambu")),
);
comprobar("puno encuentra PUÑO", paraComparar("C/PUÑO INT").includes(paraComparar("puno")));
comprobar("con acento tambien", paraComparar("BAMBÚ").includes(paraComparar("bambú")));
comprobar("minusculas", paraComparar("POLO") === "polo");

console.log("\nSKU de 15 (modelo + talla), como en el ERP");
const modelos = new Set(["PLCSCTPD0310C"]);
const esModelo = (m: string) => modelos.has(m);
comprobar(
  "PLCSCTPD0310C0M busca el modelo y trae la talla",
  (() => {
    const r = partirSkuConTalla("PLCSCTPD0310C0M", esModelo);
    return r?.modelo === "PLCSCTPD0310C" && r.talla === "0M";
  })(),
);
comprobar("en minusculas tambien", partirSkuConTalla("plcsctpd0310cch", esModelo)?.talla === "CH");
comprobar(
  "con multiplicador: 3*PLCSCTPD0310C0M",
  (() => {
    const c = leerConsulta("3*PLCSCTPD0310C0M");
    return c.cantidad === 3 && partirSkuConTalla(c.texto, esModelo)?.modelo === "PLCSCTPD0310C";
  })(),
);
comprobar("el modelo de 13 no se parte", partirSkuConTalla("PLCSCTPD0310C", esModelo) === null);
comprobar(
  "15 que no es modelo no se parte",
  partirSkuConTalla("XXXXXXXXXXXXX0M", esModelo) === null,
);
comprobar(
  "texto de 15 con espacios no se parte",
  partirSkuConTalla("polo blanca cab", esModelo) === null,
);

console.log(fallas === 0 ? "\nBusqueda rapida: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
