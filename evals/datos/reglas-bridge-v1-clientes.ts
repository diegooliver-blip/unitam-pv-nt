import { readFileSync } from "node:fs";
import {
  buscarClientes,
  catalogoListas,
  configurarConsultorClientes,
  decidirListas,
  detalleCliente,
  enmascararRfc,
  escaparLike,
  listasDeCliente,
  preciosDeModelo,
  rutas,
  type EntradaDecision,
} from "../../bridge/consultas-clientes";
import { crearConsultorSimulado, type FilaSql } from "../../bridge/consultar-catalogo";

/* API v1 · clientes, listas y precios con ejecutor SIMULADO (fixtures sintéticos). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
async function falla(f: () => Promise<unknown>): Promise<boolean> {
  try {
    await f();
    return false;
  } catch {
    return true;
  }
}

const fx = JSON.parse(
  readFileSync(new URL("../../bridge/fixtures/api-v1-clientes.json", import.meta.url), "utf8"),
) as { consultas: Record<string, FilaSql[]> };
configurarConsultorClientes(crearConsultorSimulado(fx.consultas));

// Búsqueda
comprobar("q de 2 caracteres se rechaza", await falla(() => buscarClientes("ab", "TAMPICO")));
const p = await buscarClientes("cli", "TAMPICO");
comprobar("prefijo + respaldo «contiene» sin duplicados", p.datos.length === 4 && !p.mas);
const campos = Object.keys(p.datos[0] ?? {})
  .sort()
  .join(",");
comprobar(
  "sólo campos mínimos (sin RFC/teléfono/correo)",
  campos === "clave,listaPreferida,nombre,tipo",
  campos,
);
comprobar(
  "tipo por prioridad 0/19/20",
  p.datos
    .slice(0, 3)
    .map((d) => d.tipo)
    .join(",") === "Menudeo,Mayoreo,Distribuidor",
);
const muchos: FilaSql[] = Array.from({ length: 21 }, (_, i) => ({
  clave: `SIN${String(i).padStart(7, "0")}`,
  nombre: `SINTETICO ${i}`,
  prioridad: 0,
  listaPreferida: null,
}));
let contieneCorrio = false;
configurarConsultorClientes(async (c) => {
  if (c.nombre === "clientes_buscar_contiene") contieneCorrio = true;
  return c.nombre === "clientes_buscar_prefijo" ? muchos : [];
});
const tope = await buscarClientes("sintetico", "TAMPICO");
comprobar(
  "tope 20 y mas=true con 21 filas",
  tope.datos.length === 20 && tope.mas && tope.total === 20,
);
comprobar("con 21 de prefijo no corre «contiene»", !contieneCorrio);
comprobar("LIKE escapado", escaparLike("50%_A[") === "50[%][_]A[[]");
configurarConsultorClientes(crearConsultorSimulado(fx.consultas));

// Detalle
const d = await detalleCliente("SIN0000001");
comprobar(
  "RFC enmascarado en el detalle",
  d.rfcEnmascarado === "SIN…AAA" && !JSON.stringify(d).includes("SIN010101AAA"),
);
comprobar("enmascarar RFC corto no lo revela", enmascararRfc("ABC") === "…");
comprobar("detalle inexistente → 404", await falla(() => detalleCliente("NOEXISTE")));

// Listas del cliente
const listas0 = await listasDeCliente("SIN0000001", "TAMPICO");
comprobar(
  "prioridad 0: sin MAYOREO ni DISTRIBUID",
  !listas0.habilitadas.includes("MAYOREO") && !listas0.habilitadas.includes("DISTRIBUID"),
);
comprobar(
  "prioridad 0: motivo de MAYOREO cita :439",
  (listas0.motivos.MAYOREO ?? "").includes(":439"),
);
comprobar(
  "MTO y MAYOREO PL sin precio no se ofrecen",
  !listas0.habilitadas.includes("MTO") && !listas0.habilitadas.includes("MAYOREO PL"),
);
const listas19 = await listasDeCliente("SIN0000002", "TAMPICO");
comprobar(
  "prioridad 19: MAYOREO sí, DISTRIBUID no",
  listas19.habilitadas.includes("MAYOREO") &&
    !listas19.habilitadas.includes("DISTRIBUID") &&
    listas19.preferida === "MAYOREO",
);
const listas20 = await listasDeCliente("SIN0000003", "TAMPICO");
comprobar(
  "prioridad 20: DISTRIBUID y MAYOREO",
  listas20.habilitadas.includes("DISTRIBUID") && listas20.habilitadas.includes("MAYOREO"),
);
comprobar(
  "PLATINO/FLDISTRIBU fuera de pvListaPrecioPla",
  !!listas20.motivos.PLATINO && !!listas20.motivos.FLDISTRIBU,
);
const outlet = await listasDeCliente("SIN0000003", "OUTLET");
comprobar(
  "OUTLET: sólo 2 listas",
  outlet.habilitadas.join(",") === "MENUDEO,APROMOCION",
  outlet.habilitadas.join(","),
);
const base: EntradaDecision = {
  sucursal: "TORREON",
  listasConPrecio: ["MENUDEO", "MAYOREO", "DISTRIBUID", "PLATINO", "FLDISTRIBU"],
  sucursalPla: false,
  prioridadGp: 20,
  prioridadClasif: 20,
  rfcAutorizados: 0,
  listaPreferida: "DISTRIBUID",
};
const torreon = decidirListas(base);
comprobar(
  "Torreón: 20 sin RFC autorizado vale 19",
  torreon.prioridad === 19 &&
    !torreon.habilitadas.includes("DISTRIBUID") &&
    torreon.preferida === "MENUDEO",
);
comprobar(
  "Torreón con RFC autorizado conserva 20",
  decidirListas({ ...base, rfcAutorizados: 1 }).habilitadas.includes("DISTRIBUID"),
);
comprobar(
  "fncClasifCli sube 0 → 19",
  decidirListas({
    ...base,
    sucursal: "TAMPICO",
    prioridadGp: 0,
    prioridadClasif: 19,
  }).habilitadas.includes("MAYOREO"),
);
const nl = decidirListas({ ...base, sucursal: "NLGUADALUPE", sucursalPla: true });
comprobar(
  "NLGUADALUPE: FLDISTRIBU sí, PLATINO no (:366)",
  nl.habilitadas.includes("FLDISTRIBU") && (nl.motivos.PLATINO ?? "").includes(":366"),
);
comprobar(
  "FORTLAUDER: PLATINO sí",
  decidirListas({ ...base, sucursal: "FORTLAUDER", sucursalPla: true }).habilitadas.includes(
    "PLATINO",
  ),
);

// Catálogo de listas
const cat = await catalogoListas();
comprobar(
  "13 listas en orden de pvOrdenLista",
  cat.datos.length === 13 && cat.datos[0]?.clave === "MENUDEO",
);
comprobar(
  "MTO y MAYOREO PL marcadas sin precio",
  cat.datos
    .filter((l) => !l.conPrecio)
    .map((l) => l.clave)
    .sort()
    .join(",") === "MAYOREO PL,MTO",
);

// Precios
const pr = await preciosDeModelo("SINTSKU001", "menudeo");
comprobar(
  "precios por talla (vigentes)",
  pr.precios.map((x) => `${x.talla}:${x.precio}`).join(",") === "CH:100,0M:100,3X:120",
);
comprobar(
  "descontinuadas aparte",
  pr.descontinuadas.length === 1 && pr.descontinuadas[0]?.colorNombre === "ROJO",
);
comprobar("lista normalizada a mayúsculas", pr.lista === "MENUDEO");
comprobar(
  "modelo de 11 caracteres se rechaza",
  await falla(() => preciosDeModelo("SINTSKU0011", "MENUDEO")),
);

// Rutas
comprobar(
  "5 rutas con su scope del contrato",
  rutas.map((r) => `${r.plantilla}=${r.scope}`).join(" ") ===
    "/clientes=clientes:buscar /clientes/:clave=clientes:leer /clientes/:clave/listas=listas:leer /listas=listas:leer /precios=precios:leer",
);
comprobar(
  "clientes sin caché (ttl 0)",
  rutas.filter((r) => r.plantilla.startsWith("/clientes")).every((r) => r.ttlMs === 0),
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en verde");
process.exit(fallas ? 1 : 0);
