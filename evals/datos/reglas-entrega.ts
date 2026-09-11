import {
  estadoEntrega,
  fechaDesdePlazo,
  formatoFecha,
  HAY_CATALOGO_DE_PLAZOS,
  motivoEntrega,
  plazosDeSucursal,
} from "@/lib/entrega-plazo";

/* R9 · Plazo y fecha de entrega.
 *
 * Fuente doble: las colaboradoras (proceso-02) para el mecanismo, y el ERP
 * (PlazoEntregaRepository.cs) para la forma del dato.
 *
 *   npm run datos:probar:entrega
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nR9 · la fecha no está acordada hasta que el cliente dice que sí");

comprobar(
  "sin fecha: no hay acuerdo que registrar",
  estadoEntrega({ fechaEntrega: "", fechaAceptada: false }) === "sin-fecha",
);
comprobar(
  "con fecha y sin conformidad: el pedido tiene un problema",
  estadoEntrega({ fechaEntrega: "2026-09-25", fechaAceptada: false }) === "sin-conformidad",
);
comprobar(
  "con fecha y conformidad: acordada",
  estadoEntrega({ fechaEntrega: "2026-09-25", fechaAceptada: true }) === "acordada",
);
comprobar(
  "el motivo dice por qué importa, no solo que falta",
  motivoEntrega({ fechaEntrega: "2026-09-25", fechaAceptada: false }).includes(
    "si después reclama",
  ),
);
comprobar(
  "sin fecha no se acusa de nada",
  motivoEntrega({ fechaEntrega: "", fechaAceptada: false }) === "",
);
comprobar(
  "una fecha acordada no genera aviso",
  motivoEntrega({ fechaEntrega: "2026-09-25", fechaAceptada: true }) === "",
);

console.log("\nLa fecha se lee en palabras, no en números");
comprobar(
  "la fecha se muestra con día de la semana",
  formatoFecha("2026-09-25").includes("septiembre"),
  formatoFecha("2026-09-25"),
);
comprobar("sin fecha, cadena vacía", formatoFecha("") === "");

console.log("\nEl catálogo de plazos del ERP todavía no está");
comprobar("no hay plazos cargados", plazosDeSucursal("EJERCITO").length === 0);
comprobar("y la plataforma lo sabe", HAY_CATALOGO_DE_PLAZOS === false);
comprobar(
  "el cálculo de fecha por plazo existe para cuando los haya",
  fechaDesdePlazo(new Date("2026-09-11T12:00:00"), 5).getDate() === 16,
);

console.log(fallas === 0 ? "\nEntrega: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
