import { createHash } from "node:crypto";

import { listasDelEncabezado, listasFueraDelPedido } from "@/lib/erp/listas-del-cliente";
import { fichaSinPisarListas, parcheDeListasVivas, type ListasVivas } from "@/lib/erp/listas-vivas";
import {
  consultorDePrioridadViva,
  prioridadParaLevantar,
} from "@/server/clientes/prioridad-del-cliente.server";
import { juzgarListasAlLevantar } from "@/server/pedidos/listas-al-levantar";
import { CASOS, importesDeLaMatriz, LISTAS_DE_LA_MATRIZ, solicitudDelCaso } from "./importes-de-listas";

/* LISTAS SIN RESTRICCIÓN (comentario 13 de sucursal, 2026-12-21).
 * La única restricción: lista habilitada para el cliente + existe el precio. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── i · La copia ya no bloquea ─────────────────────────────────────────── */
const lanza = async () => {
  throw new Error("SERVICIO_NO_CONFIGURADO");
};
const copia = await prioridadParaLevantar("NO-EXISTE-EN-LA-COPIA", lanza, "NORTE");
const pedidoDist = {
  lista: "DISTRIBUIDOR",
  sucursal: "NORTE",
  partidas: [{ lista: "DISTRIBUIDOR", listaBordado: "DISTRIBUIDOR", renglones: [{ bordados: [1] }] }],
};
const vCopia = juzgarListasAlLevantar(pedidoDist, copia, false);
comprobar(
  "i · sin respuesta viva (copia sin privilegios): DISTRIBUIDOR NO se bloquea y queda marcado copia",
  copia.origen === "copia" && vCopia.motivos.length === 0 && vCopia.conCopia,
  JSON.stringify(vCopia),
);
comprobar(
  "i · la regla vieja sí bloqueaba ese mismo pedido con la copia",
  listasFueraDelPedido(
    { prenda: ["DISTRIBUIDOR"], bordado: ["DISTRIBUIDOR"] },
    copia.prioridad,
    copia.distribuidorAutorizado,
    "NORTE",
  ).length > 0,
);
comprobar(
  "i · con copia siguen los candados que no dependen del cliente (FL DISTRIBUIDOR en NORTE)",
  juzgarListasAlLevantar(
    { lista: "MENUDEO", sucursal: "NORTE", partidas: [{ lista: "FL DISTRIBUIDOR", renglones: [] }] },
    copia,
    false,
  ).motivos.length === 1,
);
comprobar(
  "i · respaldo CERRADO (2026-12-14) intacto: copia + cierra sólo deja las listas para todos",
  juzgarListasAlLevantar(pedidoDist, copia, true).motivos.length > 0,
);

/* El servidor sin API con llave pregunta al bridge local con la sesión. */
const pedidas: { url: string; sesion: string | null }[] = [];
const bridgeFalso = (prioridad: number): typeof fetch =>
  (async (url: string | URL | Request, init?: RequestInit) => {
    pedidas.push({
      url: String(url),
      sesion: new Headers(init?.headers).get("X-Unitam-Sesion"),
    });
    return new Response(
      JSON.stringify({
        datos: { sucursal: "NORTE", prioridad, habilitadas: [], preferida: "MENUDEO", motivos: {} },
        origen: "vivo",
        al: "2026-12-21T00:00:00Z",
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
const env = { ERP_BRIDGE_URL_INTERNA: "http://127.0.0.1:8787" };
const porBridge = await prioridadParaLevantar(
  "NO-EXISTE-EN-LA-COPIA",
  consultorDePrioridadViva("firma.de.la.tablet", { env, fetch: bridgeFalso(20) }),
  "NORTE",
);
comprobar(
  "i · sin ERP_API_URL el servidor pregunta al bridge local (/erp/v1/clientes/:clave/listas) con la sesión",
  porBridge.origen === "erp" &&
    porBridge.prioridad === 20 &&
    pedidas[0]?.url.startsWith("http://127.0.0.1:8787/erp/v1/clientes/NO-EXISTE-EN-LA-COPIA/listas?sucursal=NORTE") === true &&
    pedidas[0]?.sesion === "firma.de.la.tablet",
  JSON.stringify({ porBridge, pedidas }),
);
const sinBridge = await prioridadParaLevantar(
  "NO-EXISTE-EN-LA-COPIA",
  consultorDePrioridadViva("firma", { env: {}, fetch: bridgeFalso(20) }),
  "NORTE",
);
comprobar("i · sin bridge alcanzable el origen queda en copia", sinBridge.origen === "copia");
const sinSesion = await prioridadParaLevantar(
  "NO-EXISTE-EN-LA-COPIA",
  consultorDePrioridadViva(null, { env, fetch: bridgeFalso(20) }),
  "NORTE",
);
comprobar("i · sin sesión que reenviar no se pregunta: copia", sinSesion.origen === "copia");

/* ── ii · La matriz: cliente distribuidor, cualquier combinación ────────── */
const distribuidor = { prioridad: 20, distribuidorAutorizado: true, origen: "erp" as const };
let bloqueos = 0;
const tabla: Record<string, Record<string, number>> = {};
for (const c of CASOS) {
  const sol = await solicitudDelCaso(c);
  const n = juzgarListasAlLevantar(sol, distribuidor, false).motivos.length;
  bloqueos += n;
  (tabla[c.prenda] ??= {})[c.bordado] = ((tabla[c.prenda] ?? {})[c.bordado] ?? 0) + n;
}
console.log("        bloqueos por lista de prenda (fila) × lista de bordado (columna), 4 variantes c/u:");
for (const p of LISTAS_DE_LA_MATRIZ)
  console.log(`        ${p.padEnd(14)} ${LISTAS_DE_LA_MATRIZ.map((b) => tabla[p]![b]).join("  ")}`);
comprobar(`ii · matriz ${CASOS.length} casos (4 × 4 × bordado × express): 0 bloqueos`, bloqueos === 0);
comprobar(
  "ii · el cierre de la tablet ofrece las 4 al distribuidor",
  LISTAS_DE_LA_MATRIZ.every((l) =>
    listasDelEncabezado({ listasHabilitadas: [...LISTAS_DE_LA_MATRIZ] }).includes(l),
  ),
);

/* ── iii · Sin distribuidor, con respuesta viva ─────────────────────────── */
const menudeo = await prioridadParaLevantar("NO-EXISTE-EN-LA-COPIA", async () => 0, "NORTE");
const vViva = juzgarListasAlLevantar(pedidoDist, menudeo, false);
comprobar(
  "iii · respuesta viva prioridad 0: el servidor RECHAZA DISTRIBUIDOR (prenda y bordado)",
  menudeo.origen === "erp" && vViva.motivos.length === 2 && !vViva.conCopia,
  JSON.stringify(vViva),
);
comprobar(
  "iii · y la pantalla no la ofrece",
  !listasDelEncabezado({ listasHabilitadas: ["MENUDEO", "MEDIO MAYOREO", "APROMOCION"] }).includes(
    "DISTRIBUIDOR",
  ) && !listasDelEncabezado({ prioridad: 0 }).includes("DISTRIBUIDOR"),
);
const v20 = await prioridadParaLevantar("NO-EXISTE-EN-LA-COPIA", async () => 20, "TORREON");
comprobar(
  "iii · Torreón: el 20 VIVO ya trae el candado de RFC del bridge; el servidor no lo degrada con la copia",
  juzgarListasAlLevantar({ ...pedidoDist, sucursal: "TORREON" }, v20, false).motivos.length === 0,
);

/* ── iv · La carrera ficha / listas vivas ───────────────────────────────── */
const vivas = parcheDeListasVivas(
  { habilitadas: ["MENUDEO", "MED MAYORE", "MAYOREO", "DISTRIBUID"], prioridad: 20, preferida: "DISTRIBUID" },
  null,
)!;
const ficha = { listasHabilitadas: ["MENUDEO", "MEDIO MAYOREO", "APROMOCION"], prioridad: 0, lista: "MENUDEO", rfc: "XAXX010101000" };
const fusion = (a: object, b: object) => ({ ...a, ...b });
/* Orden A: ficha y luego listas. */
let ref: ListasVivas | null = null;
let A: object = fusion({}, fichaSinPisarListas(ficha, ref, "C1"));
ref = { clave: "C1", parche: vivas };
A = fusion(A, vivas);
/* Orden B: listas y luego ficha. */
let B: object = fusion({}, vivas);
B = fusion(B, fichaSinPisarListas(ficha, ref, "C1"));
comprobar(
  "iv · ficha→listas y listas→ficha dejan las MISMAS listas (las vivas) y conservan el RFC de la ficha",
  JSON.stringify(A) === JSON.stringify(B) &&
    (B as { listasHabilitadas: string[] }).listasHabilitadas.includes("DISTRIBUIDOR") &&
    (B as { rfc: string }).rfc === "XAXX010101000",
  JSON.stringify(B),
);
comprobar(
  "iv · las listas vivas de OTRO cliente no se aplican",
  fichaSinPisarListas(ficha, ref, "C2") === ficha,
);

/* ── Regresión de importes: congelados en la línea base del 21-dic ──────── */
const HUELLA_EN_LA_LINEA_BASE = "164843f893f5a9e2e7bf900040c2408b5f9d92160b2b07f3b1c07f2fc7581f47";
const importes = await importesDeLaMatriz();
const huella = createHash("sha256")
  .update(JSON.stringify(importes, null, 1) + "\n")
  .digest("hex");
comprobar(
  `importes: los ${CASOS.length} casos dan los MISMOS montos que en linea-base-servidor-21dic`,
  huella === HUELLA_EN_LA_LINEA_BASE,
  huella,
);
comprobar(
  "importes: dos anclas legibles (MENUDEO+bordado MENUDEO 4179.94; DISTRIBUIDOR+bordado DISTRIBUIDOR express 3929.96)",
  JSON.parse(importes["MENUDEO|MENUDEO|bordado|normal"]!).total === 4179.94 &&
    JSON.parse(importes["DISTRIBUIDOR|DISTRIBUIDOR|bordado|express"]!).total === 3929.96,
);

console.log(fallas === 0 ? "\nlistas sin restricción: todo ok" : `\n${fallas} falla(s)`);
process.exit(fallas === 0 ? 0 : 1);
