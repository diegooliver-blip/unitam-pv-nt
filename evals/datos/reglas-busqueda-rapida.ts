import { avisoMultiplicador, leerConsulta, MAX_MULTIPLICADOR } from "@/lib/busqueda-rapida";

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

console.log(fallas === 0 ? "\nBusqueda rapida: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
