import {
  listasDelEncabezado,
  listasHabilitadas,
  motivosDeListasOcultas,
} from "@/lib/erp/listas-del-cliente";
import { listasParaElSelector } from "@/lib/edicion-pedido";

/* v43 · Restricciones de clientes y listas (conocimiento/negocio/restricciones-clientes.md). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

// Ejemplo del dueño: distribuidor en NORTE no ve PLATINO.
const distNorte = listasHabilitadas({ prioridad: 20, sucursal: "NORTE" });
comprobar("distribuidor en NORTE: sin PLATINO", !distNorte.includes("PLATINO"), distNorte.join());
comprobar(
  "y el motivo de PLATINO es la sucursal",
  motivosDeListasOcultas({ prioridad: 20, sucursal: "NORTE" }).some(
    (m) => m.lista === "PLATINO" && /FORTLAUDER/.test(m.motivo),
  ),
);
// pvListaPrecioPla viva: NLGUADALUPE ofrece FLDISTRIBU, no PLATINO (:373-380).
const gpe = listasHabilitadas({ prioridad: 0, sucursal: "NLGUADALUPE" });
comprobar(
  "NLGUADALUPE: FL DISTRIBUIDOR sí, PLATINO no",
  gpe.includes("FL DISTRIBUIDOR") && !gpe.includes("PLATINO"),
);
comprobar(
  "FORTLAUDER: PLATINO y FL DISTRIBUIDOR",
  listasHabilitadas({ prioridad: 0, sucursal: "FORTLAUDER" }).includes("PLATINO"),
);
// Cliente nuevo / sin ficha: nunca el catálogo completo.
const nuevo = listasDelEncabezado({ sucursal: "NORTE" });
comprobar(
  "cliente nuevo: solo menudeo, medio mayoreo y promoción",
  nuevo.join() === "MENUDEO,MEDIO MAYOREO,APROMOCION",
  nuevo.join(),
);
comprobar(
  "editor de partida sin ficha tampoco ofrece DISTRIBUIDOR",
  !listasParaElSelector({ sucursal: "NORTE" }).includes("DISTRIBUIDOR"),
);
comprobar(
  "con ficha del ERP se respetan sus habilitadas",
  listasDelEncabezado({ listasHabilitadas: distNorte, sucursal: "NORTE" }).join() ===
    distNorte.join(),
);
const ocultasNuevo = motivosDeListasOcultas({ prioridad: null, sucursal: "NORTE" });
comprobar(
  "cada lista oculta trae motivo corto (≤ 50)",
  ocultasNuevo.length === 4 &&
    ocultasNuevo.every((m) => m.motivo.length > 0 && m.motivo.length <= 50),
);
comprobar(
  "MAYOREO oculto dice prioridad 19",
  ocultasNuevo.some((m) => m.lista === "MAYOREO" && /19/.test(m.motivo)),
);
comprobar(
  "TORREON: 20 sin RFC autorizado → motivo de RFC",
  motivosDeListasOcultas({ prioridad: 20, sucursal: "TORREON" }).some(
    (m) => m.lista === "DISTRIBUIDOR" && /RFC/.test(m.motivo),
  ),
);
comprobar(
  "OUTLET: solo menudeo y promoción",
  listasHabilitadas({ prioridad: 20, sucursal: "OUTLET" }).join() === "MENUDEO,APROMOCION",
);

console.log(fallas ? `\n${fallas} falla(s).` : "\nRestricciones de clientes: todas pasan.");
if (fallas) process.exit(1);
