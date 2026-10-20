import { claveDeOtraPrenda, posicionCompletaDe } from "@/lib/erp/pedido-pv/partidas";

/* UNA CLAVE DE POSICIÓN DE OTRA PRENDA NO VIAJA AL NT (Diego, 2026-10-20).
 *
 * El ingeniero de conexiones reportó posiciones mal mandadas. Evidencia en
 * pvPedKitLog (sucursal PRUEBAS, sólo SELECT, 2026-10-20):
 *  - PB 10572 (14-oct): claves de CAMISA (08012C, 08017F, 0803O2, 0803Q9) en
 *    una bata, una playera, una gorra, un overol y una filipina.
 *  - PB 10559 / 10566 (13-oct): claves de la POLO (080195, 0803A0, 0803B5) en
 *    camisas y blusas.
 * El NT sólo ofrece las posiciones de la clase y tipo de la prenda
 * (`Spu_RegionesPrendaPosic_Sel`); `Usp_InsPedidoPv` inserta lo que llega.
 * `posicionCompletaDe` ahora frena la clave de 6 que la copia del catálogo
 * sabe que es de otra prenda, y deja pasar la de la prenda. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const frena = (pos: string, modelo: string) => {
  const r = posicionCompletaDe(pos, modelo, "Bordado dry action");
  return "motivo" in r && r.tipo === "captura";
};
const pasa = (pos: string, modelo: string) => {
  const r = posicionCompletaDe(pos, modelo, "Bordado dry action");
  return "linea" in r && `${r.linea}${r.sublinea}${r.clave}` === pos;
};

/* Los casos reales de PB 10572 y PB 10559. */
comprobar(
  "PB 10572 · clave de camisa 08012C en la bata BAISMC0C4240U se frena",
  frena("08012C", "BAISMC0C4240U"),
);
comprobar(
  "PB 10572 · clave de camisa 08017F en la gorra GOCSTP0A2801U se frena",
  frena("08017F", "GOCSTP0A2801U"),
);
comprobar(
  "PB 10572 · clave de camisa 08012C en la playera PLCSTPCJ6352C se frena",
  frena("08012C", "PLCSTPCJ6352C"),
);
comprobar(
  "PB 10572 · clave de camisa 0803O2 en el overol OVISMLCA3840C se frena",
  frena("0803O2", "OVISMLCA3840C"),
);
comprobar(
  "PB 10559 · clave de polo 080195 en la camisa CACSML0A2238C se frena",
  frena("080195", "CACSML0A2238C"),
);

/* Las buenas siguen pasando tal cual. */
comprobar("08012C en una camisa (su prenda) pasa", pasa("08012C", "CACSML0A2414C"));
comprobar("080195 en la polo PLCSTPCJ6316C pasa", pasa("080195", "PLCSTPCJ6316C"));

/* Lo que la copia no conoce no se juzga aquí (lo revisa el bridge en vivo). */
comprobar(
  "una prenda que la copia no conoce no se frena aquí",
  claveDeOtraPrenda("08012C", "ZZZZZZZZZZ999") === null,
);
comprobar(
  "una clave que no existe en ninguna prenda no se juzga como «de otra prenda»",
  claveDeOtraPrenda("08ZZZZ", "CACSML0A2414C") === null,
);
const m = posicionCompletaDe("08012C", "BAISMC0C4240U", "Bordado dry action");
comprobar(
  "el motivo dice la clave, el modelo y qué hacer",
  "motivo" in m &&
    /08012C/.test(m.motivo) &&
    /BAISMC0C4240U/.test(m.motivo) &&
    /estudio de bordado/.test(m.motivo),
  "motivo" in m ? m.motivo : "",
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
