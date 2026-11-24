/* Límite de medida que detiene (Diego, 2026-11-24) y «Texto» sobre un
 * logotipo que ya no lo borra (bug del pedido copiado). */
import { bloqueoPorMedida } from "@/lib/limite-de-medida";
import { cambioATexto } from "@/lib/texto-sobre-logo";

let fallas = 0;
const comprobar = (nombre: string, cond: boolean) => {
  if (cond) console.log(`  ok  ${nombre}`);
  else {
    fallas++;
    console.log(`  FALLA  ${nombre}`);
  }
};

const largo = bloqueoPorMedida({ cm: 28, maximosCm: [13, 13], donde: "pecho izquierdo" });
comprobar("28 cm en pecho izquierdo (13) bloquea", largo.bloquea);
comprobar(
  "la razón en una línea",
  largo.motivo === "Mide 28 cm; en pecho izquierdo caben hasta 13 cm.",
);
comprobar(
  "cabe: no bloquea ni dice nada",
  (() => {
    const r = bloqueoPorMedida({ cm: 8.4, maximosCm: [13], donde: "pecho izquierdo" });
    return !r.bloquea && r.motivo === null;
  })(),
);
comprobar(
  "el máximo es el de la talla más chica del pedido",
  bloqueoPorMedida({ cm: 11, maximosCm: [13, 10], donde: "x" }).bloquea,
);
comprobar(
  "holgura de redondeo (13.04 en 13) no bloquea",
  !bloqueoPorMedida({ cm: 13.04, maximosCm: [13], donde: "x" }).bloquea,
);
const sin = bloqueoPorMedida({ cm: 28, maximosCm: [null, 0], donde: "manga" });
comprobar("sin máximo del ERP no bloquea", !sin.bloquea && sin.sinMaximo);
comprobar("sin máximo se declara", sin.motivo === "Sin medida máxima del ERP para manga.");
comprobar(
  "sin medir no bloquea",
  !bloqueoPorMedida({ cm: null, maximosCm: [13], donde: "x" }).bloquea,
);

comprobar(
  "logotipo copiado + texto libre → agregar junto",
  cambioATexto({ llevaLogotipo: true, hayTextoLibre: true }) === "agregar-junto",
);
comprobar(
  "logotipo sin texto libre → confirmar siempre",
  cambioATexto({ llevaLogotipo: true, hayTextoLibre: false }) === "confirmar-reemplazo",
);
comprobar(
  "sin logotipo → cambiar",
  cambioATexto({ llevaLogotipo: false, hayTextoLibre: true }) === "cambiar",
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
