/* Solicitud de logotipo cerrada antes de levantar (Diego, 2026-10-23).
 * Regla: src/lib/solicitud-de-logotipo.ts. */
import {
  estadoDeSolicitud,
  huellaDeSolicitud,
  resumenDeSolicitud,
  solicitudesSinCerrar,
} from "../../src/lib/solicitud-de-logotipo";
import { llaveDelLogoNuevo } from "../../src/lib/erp/plan-json";
import type { Eleccion, Partida } from "../../src/lib/calculo";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

const logo = {
  modo: "imagen",
  logo: "ARTE-CLIENTE",
  logoNombre: "data:image/png;base64,AAAA",
  arteDelCliente: true,
  tamano: "mediano",
  tipo: "Bordado",
  texto: { texto: "" },
  generado: true,
  descripcion: "ESCUELA X",
  arte: { anchoCm: 8, altoCm: 6 },
} as unknown as Eleccion;
const pedido = (e: Eleccion): Partida[] =>
  [
    {
      id: "p1",
      modelo: "PB409",
      renglones: [{ sku: "PB409-M", talla: "M", cantidad: 2, elecciones: { "1101": e } }],
    },
  ] as unknown as Partida[];
const llave = llaveDelLogoNuevo(logo);

comprobar("sin cerrar: abierta", estadoDeSolicitud(pedido(logo), llave) === "abierta");
comprobar("bloquea levantar", solicitudesSinCerrar(pedido(logo), [llave]).length === 1);
const r = resumenDeSolicitud(pedido(logo), llave)!;
comprobar("resumen con medida", r.medida.startsWith("8.0 × 6"));
comprobar("resumen con imagen", r.imagen.startsWith("data:"));
const cerrada = { ...logo, solicitudCerrada: huellaDeSolicitud(r) };
comprobar("cerrada", estadoDeSolicitud(pedido(cerrada), llave) === "cerrada");
comprobar("ya no bloquea", solicitudesSinCerrar(pedido(cerrada), [llave]).length === 0);
const editada = { ...cerrada, nota: "un dedo más arriba" };
comprobar("cambió después: reabierta", estadoDeSolicitud(pedido(editada), llave) === "reabierta");
comprobar(
  "reabierta bloquea y lo dice",
  /reabrió/.test(solicitudesSinCerrar(pedido(editada), [llave])[0] ?? ""),
);

if (fallas) {
  console.log(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
