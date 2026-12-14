import { mkdtempSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

/* API v1 del bridge (docs/erp/api-v1-contrato.md) · auth, scope, sucursal,
 * límite por llave, ETag/304, paginación y bitácora sin PII. Modo simulado
 * (bridge/simulado.ts) y llaves reales emitidas en un almacén temporal. */

// realpath: con una ruta 8.3 (SISTEM~1) el fs.watch de llaves.ts tumba libuv en Windows.
const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "bridge-v1-")));
process.env["ERP_BRIDGE_LLAVES"] = join(dir, "llaves.json");
process.env["ERP_BRIDGE_PEPPER"] = "pepper-de-prueba-0123456789";
process.env["ERP_BRIDGE_ENTORNO"] = "test";
const bitacora = join(dir, "bitacora-api.jsonl");

const { emitirLlave } = await import("../../bridge/llaves");
const { crearServicio } = await import("../../bridge/servicio");
const { crearServidor } = await import("../../bridge/servidor");
const { crearApiV1 } = await import("../../bridge/api-v1");
const { emparejar } = await import("../../bridge/rutas");
const { EjecutorSimulado } = await import("../../bridge/simulado");
type Ruta = import("../../bridge/rutas").Ruta;

type J = {
  error?: { codigo?: string };
  datos?: unknown;
  origen?: unknown;
  total?: unknown;
  mas?: unknown;
  al?: unknown;
};
type E = { status?: unknown; keyId?: unknown; plantilla?: unknown; filas?: unknown };

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── emparejar ── */
comprobar(
  "emparejar: :clave captura y decodifica",
  JSON.stringify(emparejar("/clientes/:clave", "/clientes/AB%20C")) === '{"clave":"AB C"}',
);
comprobar(
  "emparejar: distinto número de segmentos no casa",
  emparejar("/clientes/:clave", "/clientes/a/listas") === null,
);

/* ── Rutas de prueba: una página y una de clientes ── */
const CLIENTES = [...Array(25).keys()].map((i) => ({ clave: `CLI${i}`, nombre: `Nombre ${i}` }));
let llamadasCatalogo = 0;
const rutasPrueba: Ruta[] = [
  {
    plantilla: "/clientes",
    scope: "clientes:buscar",
    ttlMs: 0,
    manejar: async (c) => {
      const q = c.query.get("q") ?? "";
      const hits = CLIENTES.filter((x) => x.nombre.includes(q));
      return { datos: hits.slice(0, 20), total: hits.length, mas: hits.length > 20 };
    },
  },
  {
    plantilla: "/catalogo/familias",
    scope: "catalogo:leer",
    ttlMs: 60_000,
    manejar: async (c) => {
      llamadasCatalogo += 1;
      return [{ familia: "CAMISA", sucursal: c.sucursal }];
    },
  },
];

const servicio = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-v1-snap-")),
});
const api = crearApiV1({ servicio, simulado: true, rutas: rutasPrueba, bitacora });
const servidor = crearServidor(
  servicio,
  { origenes: ["http://localhost:8080"], sql: null },
  undefined,
  { api },
);
await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;

const completa = emitirLlave({
  nombre: "prueba completa",
  scopes: ["salud:leer", "clientes:buscar", "catalogo:leer", "posiciones:leer", "flete:autorizar"],
  sucursales: ["NORTE", "PRUEBAS"],
  rpm: 100,
}).secreto;
const soloCatalogo = emitirLlave({
  nombre: "solo catálogo",
  scopes: ["catalogo:leer"],
  sucursales: ["NORTE"],
  rpm: 3,
}).secreto;

async function get(ruta: string, llave?: string, extra: Record<string, string> = {}) {
  const r = await fetch(base + ruta, {
    headers: { ...(llave ? { Authorization: `Bearer ${llave}` } : {}), ...extra },
  });
  const texto = await r.text();
  return {
    status: r.status,
    h: r.headers,
    json: (texto ? JSON.parse(texto) : null) as J | null,
  };
}
const codigo = (j: J | null) => j?.error?.codigo;

try {
  const sin = await get("/api/v1/salud");
  const mala = await get("/api/v1/salud", "unt_test_aaaaaaaaaaaa_0000000000000000000000");
  comprobar("sin llave → 401", sin.status === 401 && codigo(sin.json) === "no_autorizado");
  comprobar(
    "llave inválida → 401 con el MISMO cuerpo (salvo ref)",
    mala.status === 401 &&
      JSON.stringify({ ...(mala.json?.error as object), ref: 0 }) ===
        JSON.stringify({ ...(sin.json?.error as object), ref: 0 }),
  );
  const xk = await get("/api/v1/salud", undefined, { "X-Api-Key": completa });
  comprobar(
    "X-Api-Key también autentica; salud en envoltura",
    xk.status === 200 && xk.json?.origen === "simulado" && !!xk.json?.datos,
  );

  const sc = await get("/api/v1/salud", soloCatalogo);
  comprobar(
    "scope faltante → 403 sin_permiso",
    sc.status === 403 && codigo(sc.json) === "sin_permiso",
  );

  const aj = await get("/api/v1/catalogo/familias?sucursal=SUR", completa);
  comprobar("sucursal ajena → 403", aj.status === 403 && codigo(aj.json) === "sucursal_ajena");
  const pr = await get("/api/v1/catalogo/familias?sucursal=pruebas", completa);
  const def = await get("/api/v1/catalogo/familias", completa);
  comprobar(
    "sucursal: ?sucursal= permitida se usa; sin ella, la primera de la llave",
    (pr.json?.datos as { sucursal: string }[])[0]?.sucursal === "PRUEBAS" &&
      (def.json?.datos as { sucursal: string }[])[0]?.sucursal === "NORTE",
  );

  const e1 = await get("/api/v1/catalogo/familias", completa);
  const etag = e1.h.get("etag") ?? "";
  const e2 = await get("/api/v1/catalogo/familias", completa, { "If-None-Match": etag });
  comprobar('ETag débil W/"sha1"', /^W\/"[0-9a-f]{40}"$/.test(etag), etag);
  comprobar("If-None-Match igual → 304 sin cuerpo", e2.status === 304 && e2.json === null);
  comprobar(
    "caché por ruta: el manejador corrió una vez por sucursal",
    llamadasCatalogo === 2,
    `llamadas ${llamadasCatalogo}`,
  );
  comprobar(
    "catálogo: Cache-Control privado con max-age del ttl",
    e1.h.get("cache-control") === "private, max-age=60",
  );

  const pg = await get("/api/v1/clientes?q=Nombre", completa);
  comprobar(
    "paginación {datos,total,mas} con origen y al",
    pg.status === 200 &&
      (pg.json?.datos as unknown[]).length === 20 &&
      pg.json?.total === 25 &&
      pg.json?.mas === true &&
      pg.json?.origen === "simulado" &&
      typeof pg.json?.al === "string",
  );
  comprobar("clientes: Cache-Control no-store", pg.h.get("cache-control") === "no-store");

  const pos = await get("/api/v1/posiciones?vista=1&clase=CAMISA&idTipoPrenda=13", completa);
  comprobar(
    "alias /posiciones reusa servicio.posiciones (envoltura o error del contrato)",
    (pos.status === 200 && pos.json?.origen === "simulado") ||
      (pos.status === 400 && codigo(pos.json) === "validacion"),
    String(pos.status),
  );

  const nf = await get("/api/v1/nada", completa);
  comprobar("ruta desconocida → 404 en forma de error", nf.status === 404 && !!codigo(nf.json));

  const fl = await fetch(`${base}/api/v1/flete/autorizar`, {
    method: "POST",
    headers: { Authorization: `Bearer ${completa}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sucursal: "SUR", contrasena: "x" }),
  });
  /* Flete FUERA de la API v1 (Diego 2026-10-07): sigue en /erp/autorizar-flete. */
  comprobar("flete: POST /api/v1/flete/autorizar ya no existe → 405", fl.status === 405);

  const ls = [1, 2, 3, 4].map(() => 0);
  for (let i = 0; i < 4; i++) ls[i] = (await get("/api/v1/catalogo/familias", soloCatalogo)).status;
  const ultimo = await get("/api/v1/catalogo/familias", soloCatalogo);
  comprobar(
    "límite por llave (rpm=3) → 429 con Retry-After",
    ls.slice(0, 3).every((s) => s === 200) && ls[3] === 429 && ultimo.h.get("retry-after") === "60",
    ls.join(),
  );
  const otra = await get("/api/v1/catalogo/familias", completa);
  comprobar("el límite de una llave no frena a otra", otra.status === 200);

  // Legado /erp/* exige llave.
  /* /erp/health es pública desde el 2026-12-14 (sin versión del SQL); la
   * regla se prueba con una ruta de datos. */
  const leg = await get("/erp/sucursales");
  const legOk = await get("/erp/sucursales", completa);
  comprobar("/erp/* sin llave → 401", leg.status === 401 && codigo(leg.json) === "no_autorizado");
  comprobar("/erp/* con llave → 200", legOk.status === 200);
  const pre = await fetch(`${base}/api/v1/salud`, {
    method: "OPTIONS",
    headers: { Origin: "http://localhost:8080" },
  });
  comprobar(
    "CORS permite Authorization y X-Api-Key",
    /Authorization/.test(pre.headers.get("access-control-allow-headers") ?? "") &&
      /X-Api-Key/.test(pre.headers.get("access-control-allow-headers") ?? ""),
  );

  const lineas = readFileSync(bitacora, "utf8").trim().split("\n");
  const entradas = lineas.map((l) => JSON.parse(l) as E);
  const crudo = lineas.join("\n");
  comprobar(
    "bitácora: campos {al,keyId,plantilla,status,filas,ms}",
    entradas.every((e) =>
      ["al", "keyId", "plantilla", "status", "filas", "ms"].every((k) => k in e),
    ),
    `${entradas.length} líneas`,
  );
  comprobar(
    "bitácora sin PII: ni query, ni clave de cliente, ni sucursal pedida, ni IP, ni secreto",
    !/Nombre|q=|PRUEBAS|SUR|127\.0\.0\.1|unt_|vista=|CAMISA/.test(crudo),
  );
  comprobar(
    "bitácora: 401 con keyId null; 429 anotado",
    entradas.some((e) => e.status === 401 && e.keyId === null) &&
      entradas.some((e) => e.status === 429),
  );
  comprobar(
    "bitácora: filas de la página = 20",
    entradas.some((e) => e.plantilla === "/clientes" && e.filas === 20),
  );
  /* ── Sucursal por sesión: la llave de Vercel va con `sucursales: []` ── */
  {
    const todas = emitirLlave({
      nombre: "vercel-prod (prueba)",
      scopes: ["catalogo:leer"],
      sucursales: [],
      rpm: 100,
    }).secreto;
    const fija = emitirLlave({
      nombre: "sucursal fija (prueba)",
      scopes: ["catalogo:leer"],
      sucursales: ["NORTE"],
      rpm: 100,
    }).secreto;
    const sur = await get("/api/v1/catalogo/familias?sucursal=sur", todas);
    comprobar(
      "llave con sucursales [] (= todas): ?sucursal= de la sesión se usa",
      sur.status === 200 && (sur.json?.datos as { sucursal: string }[])[0]?.sucursal === "SUR",
    );
    const sinSuc = await get("/api/v1/catalogo/familias", todas);
    comprobar(
      "llave con sucursales []: sin ?sucursal= no inventa una (cadena vacía)",
      sinSuc.status === 200 && (sinSuc.json?.datos as { sucursal: string }[])[0]?.sucursal === "",
    );
    const ajena = await get("/api/v1/catalogo/familias?sucursal=SUR", fija);
    comprobar(
      "llave con sucursal fija: otra sucursal → 403 sucursal_ajena",
      ajena.status === 403 && codigo(ajena.json) === "sucursal_ajena",
    );
    const propia = await get("/api/v1/catalogo/familias", fija);
    comprobar(
      "llave con sucursal fija: sin ?sucursal= usa la suya",
      (propia.json?.datos as { sucursal: string }[])[0]?.sucursal === "NORTE",
    );
    const art = await get("/api/v1/articulo/CACSPMLB55", todas);
    const prod = await get("/api/v1/productos", todas);
    comprobar(
      "alias /articulo/:sku y /productos montados (no 404 de ruta)",
      codigo(art.json) !== "no_encontrado" && prod.status === 200,
      `articulo ${art.status}, productos ${prod.status}`,
    );
  }
} finally {
  await new Promise((r) => servidor.close(r));
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nAPI v1 del bridge: todas pasan.");
process.exit(fallas ? 1 : 0);
