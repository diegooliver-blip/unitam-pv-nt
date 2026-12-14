/* Espejo del puente remoto al ERP (docs/erp/puente-remoto.md): lógica pura,
 * la puerta de Vercel con Redis y túnel de mentira, y la ruta del navegador
 * con fetch de mentira. Sin red. */
import {
  caminoDelPuentePermitido,
  diagnosticoDeRed,
  leerRegistroDelPuente,
  registroTrasLatido,
  registroVigente,
  TTL_DEL_PUENTE_S,
  urlDelTunelEnTexto,
  urlDeTunelValida,
} from "@/lib/erp/puente-remoto";
import {
  basePuenteDelEntorno,
  crearRutaAlBridge,
  ErrorDeRuta,
  esBaseDelMismoSitio,
} from "@/lib/erp/ruta-al-bridge";
import { olvidarRegistroDelPuente, puertaDelPuente } from "@/server/erp/puente";

let fallas = 0;
const ok = (cond: unknown, que: string) => {
  if (!cond) {
    fallas++;
    console.error(`  FALLA ${que}`);
  } else console.log(`  ok  ${que}`);
};

/* ── URL del túnel ── */
const linea = "2026-10-28T10:00:00Z INF |  https://rojo-azul-casa-12.trycloudflare.com  |";
ok(
  urlDelTunelEnTexto(linea) === "https://rojo-azul-casa-12.trycloudflare.com",
  "lee la URL del recuadro",
);
ok(
  urlDelTunelEnTexto("POST https://api.trycloudflare.com/tunnel") === null,
  "api.trycloudflare no es un túnel",
);
ok(!urlDeTunelValida("https://evil.com"), "otro host no vale");
ok(!urlDeTunelValida("https://x.trycloudflare.com.evil.com"), "sufijo falso no vale");
ok(!urlDeTunelValida("http://x.trycloudflare.com"), "sin https no vale");

/* ── Caminos ── */
ok(caminoDelPuentePermitido("GET", "/erp/clientes"), "GET /erp/clientes pasa");
ok(caminoDelPuentePermitido("GET", "/erp/v1/precios"), "alias v1 pasa");
ok(caminoDelPuentePermitido("POST", "/erp/autorizar-flete"), "POST flete pasa");
ok(!caminoDelPuentePermitido("POST", "/erp/pedido-pv"), "el pedido NO va por el puente");
ok(!caminoDelPuentePermitido("GET", "/api/v1/precios"), "la v1 con llave no se reenvía");
ok(!caminoDelPuentePermitido("GET", "/erp/../x"), "sin ..");
ok(!caminoDelPuentePermitido("GET", "/erp/puente/red"), "las rutas internas del puente no");
ok(!caminoDelPuentePermitido("DELETE", "/erp/clientes"), "otros métodos no");
ok(!caminoDelPuentePermitido("GET", "/erp/ventas-resumen"), "las ventas no van por el puente");
ok(!caminoDelPuentePermitido("GET", "/erp/ventas-por-modelo/"), "ventas por modelo tampoco");
ok(!caminoDelPuentePermitido("GET", "/erp/VENTAS-resumen"), "ni en mayúsculas");

/* ── Registro ── */
const t0 = Date.parse("2026-10-28T10:00:00Z");
const r1 = registroTrasLatido(null, "https://a-b.trycloudflare.com", t0);
const r2 = registroTrasLatido(r1, "https://a-b.trycloudflare.com", t0 + 60_000);
ok(r2.desde === r1.desde && r2.latido !== r1.latido, "misma URL conserva `desde`");
const r3 = registroTrasLatido(r2, "https://c-d.trycloudflare.com", t0 + 120_000);
ok(r3.desde === r3.latido, "URL nueva empieza de nuevo");
ok(leerRegistroDelPuente(JSON.stringify(r1))?.url === r1.url, "se lee de texto");
ok(
  leerRegistroDelPuente({ ...r1, url: "https://evil.com" }) === null,
  "registro con otro host se tira",
);
ok(
  registroVigente(r1, t0 + 1000) && !registroVigente(r1, t0 + (TTL_DEL_PUENTE_S + 5) * 1000),
  "caduca con el TTL",
);

/* ── Diagnóstico de red (caso real del 28-oct) ── */
const vpnIf = {
  nombre: "OpenVPN TAP-Windows6",
  ip: "172.17.23.134",
  mascara: "255.255.255.252",
  interna: false,
};
const wifiOficina = { nombre: "Wi-Fi", ip: "172.16.7.95", mascara: "255.255.0.0", interna: false };
const wifiCasa = { nombre: "Wi-Fi", ip: "192.168.1.20", mascara: "255.255.255.0", interna: false };
ok(
  diagnosticoDeRed([vpnIf, wifiOficina], "172.16.0.12", false).veredicto === "conflicto-de-rutas",
  "Wi-Fi oficina + VPN + SQL mudo = conflicto de rutas",
);
ok(
  diagnosticoDeRed([vpnIf, wifiCasa], "172.16.0.12", false).veredicto === "sql-inalcanzable",
  "VPN arriba sin choque = SQL inalcanzable",
);
ok(
  diagnosticoDeRed([wifiCasa], "172.16.0.12", false).veredicto === "vpn-caida",
  "sin VPN = VPN caída",
);
ok(
  diagnosticoDeRed([vpnIf, wifiOficina], "172.16.0.12", true).veredicto === "ok",
  "SQL contesta = ok aunque haya choque",
);
ok(!!diagnosticoDeRed([vpnIf, wifiOficina], "172.16.0.12", false).remedio, "trae remedio");

/* ── La puerta de Vercel ── */
const LLAVE = "llave-de-prueba-0123456789";
const env = { BUZON_PV_LLAVE: LLAVE };
const mem = new Map<string, string>();
const redis = {
  get: async <T>(k: string) => (mem.get(k) ?? null) as T | null,
  set: async (k: string, v: string) => void mem.set(k, v),
};
const vistos: Array<{ url: string; llave: string | null }> = [];
const tunel: typeof fetch = async (entrada, init) => {
  const url = String(entrada);
  const h = new Headers(init?.headers);
  vistos.push({ url, llave: h.get("x-puente-llave") });
  if (h.get("x-puente-llave") !== LLAVE) return new Response("{}", { status: 401 });
  if (url.endsWith("/erp/puente/ping")) return Response.json({ ok: true });
  if (url.includes("/erp/health")) return Response.json({ sql: true, latenciaMs: 12 });
  if (url.includes("/erp/puente/red")) return Response.json({ veredicto: "ok" });
  return Response.json({ datos: [], origen: "vivo", al: "x" }, { headers: { "x-erp-al": "x" } });
};
const P = "https://unitam-pv-nt.vercel.app";
const op = { env, redis, fetch: tunel };
/* Desde el 2026-12-14 la puerta exige sesión en lo protegido (su espejo:
 * `reglas-puerta-del-puente-con-sesion.ts`); aquí va una con forma buena. */
const SESION = {
  "x-unitam-sesion": `${Buffer.from(JSON.stringify({ u: "JBARRIOS", e: Date.now() + 3_600_000 })).toString("base64url")}.${Buffer.alloc(32, 1).toString("base64url")}`,
};
await (async () => {
  olvidarRegistroDelPuente();
  let r = await puertaDelPuente(
    new Request(`${P}/api/puente/erp/clientes?q=abc`, { headers: SESION }),
    op,
  );
  ok(
    r?.status === 503 && r.headers.get("x-puente") === "sin-tunel",
    "sin registro = 503 sin-tunel",
  );
  r = await puertaDelPuente(
    new Request(`${P}/api/puente/registro`, {
      method: "POST",
      body: JSON.stringify({ url: "https://a-b.trycloudflare.com" }),
    }),
    op,
  );
  ok(r?.status === 401, "registro sin llave = 401");
  r = await puertaDelPuente(
    new Request(`${P}/api/puente/registro`, {
      method: "POST",
      headers: { authorization: `Bearer ${LLAVE}` },
      body: JSON.stringify({ url: "https://evil.com" }),
    }),
    op,
  );
  ok(r?.status === 400, "registro a otro host = 400");
  r = await puertaDelPuente(
    new Request(`${P}/api/puente/registro`, {
      method: "POST",
      headers: { authorization: `Bearer ${LLAVE}` },
      body: JSON.stringify({ url: "https://a-b.trycloudflare.com" }),
    }),
    op,
  );
  ok(r?.status === 200, "registro con llave y ping bueno = 200");
  r = await puertaDelPuente(
    new Request(`${P}/api/puente/erp/clientes?q=abc`, { headers: SESION }),
    op,
  );
  const ultimo = vistos.at(-1);
  ok(
    r?.status === 200 && ultimo?.url === "https://a-b.trycloudflare.com/erp/clientes?q=abc",
    "reenvía al túnel con la query",
  );
  ok(ultimo?.llave === LLAVE, "agrega la llave al reenviar");
  ok(!(await r!.text()).includes("trycloudflare"), "la URL del túnel no llega al navegador");
  r = await puertaDelPuente(
    new Request(`${P}/api/puente/erp/pedido-pv`, { method: "POST", body: "{}" }),
    op,
  );
  ok(r?.status === 404, "el pedido por el puente = 404");
  r = await puertaDelPuente(new Request(`${P}/api/puente/salud`), op);
  const s = (await r!.json()) as {
    tunel: boolean;
    sql: boolean;
    latidoHaceS: number;
    red: unknown;
  };
  ok(
    s.tunel && s.sql && typeof s.latidoHaceS === "number" && !!s.red,
    "salud: túnel, SQL, latido y red",
  );
  ok(!JSON.stringify(s).includes("trycloudflare"), "la salud no enseña la URL");
  ok((await puertaDelPuente(new Request(`${P}/otra`), op)) === null, "otras rutas siguen a la app");
})();

/* ── La ruta del navegador ── */
await (async () => {
  const almacen = new Map<string, string>();
  const st = {
    getItem: (k: string) => almacen.get(k) ?? null,
    setItem: (k: string, v: string) => void almacen.set(k, v),
  };
  const pedidas: string[] = [];
  const sinLocal: typeof fetch = async (u) => {
    pedidas.push(String(u));
    if (String(u).startsWith("http://127.0.0.1")) throw new TypeError("Failed to fetch");
    return Response.json({ ok: true });
  };
  const ruta = crearRutaAlBridge({
    local: "http://127.0.0.1:8787",
    puente: "/api/puente",
    fetch: sinLocal,
    almacen: st,
  });
  const r = await ruta.pedir("/erp/clientes?q=x");
  ok(
    r.ok && ruta.vigente() === "puente" && pedidas.at(-1) === "/api/puente/erp/clientes?q=x",
    "otra laptop: cae al puente",
  );
  const ruta2 = crearRutaAlBridge({
    local: "http://127.0.0.1:8787",
    puente: "/api/puente",
    fetch: sinLocal,
    almacen: st,
  });
  const antes = pedidas.length;
  await ruta2.pedir("/erp/health");
  ok(
    pedidas.length === antes + 1 && ruta2.vigente() === "puente",
    "recuerda el puente: no vuelve a tocar 127.0.0.1",
  );

  const conLocal: typeof fetch = async () => Response.json({ ok: true });
  const ruta3 = crearRutaAlBridge({
    local: "http://127.0.0.1:8787",
    puente: "/api/puente",
    fetch: conLocal,
    almacen: null,
  });
  await ruta3.pedir("/erp/health");
  ok(ruta3.vigente() === "local", "en la PC del bridge: local");

  const sinTunel: typeof fetch = async (u) => {
    if (String(u).startsWith("http")) throw new TypeError("x");
    return new Response("{}", { status: 503, headers: { "x-puente": "sin-tunel" } });
  };
  const ruta4 = crearRutaAlBridge({
    local: "http://127.0.0.1:8787",
    puente: "/api/puente",
    fetch: sinTunel,
    almacen: null,
  });
  let motivo = "";
  try {
    await ruta4.pedir("/erp/clientes");
  } catch (e) {
    motivo = e instanceof ErrorDeRuta ? e.motivo : "otro";
  }
  ok(motivo === "sin-tunel", "sin túnel: el error dice por qué");

  const ruta5 = crearRutaAlBridge({
    local: "http://127.0.0.1:8787",
    puente: null,
    fetch: conLocal,
    almacen: null,
  });
  await ruta5.pedir("/erp/health");
  ok(ruta5.vigente() === "local", "sin puente: igual que antes");

  /* V8 (2026-12-03) · EN EL SERVIDOR DE UNITAM NO HAY PUENTE. Con el bridge por
   * el mismo sitio (`/.`, IIS lo reenvía) un ping lento fijaba la tablet 12 h
   * al puente, que ahí contesta 503: todo el ERP caído y el estudio sin puntos
   * verdes aunque se recargara. Una base relativa nunca lleva puente. */
  ok(
    esBaseDelMismoSitio("/.") && esBaseDelMismoSitio("/") && esBaseDelMismoSitio("./"),
    "base relativa = mismo sitio",
  );
  ok(
    !esBaseDelMismoSitio("http://127.0.0.1:8787") && !esBaseDelMismoSitio(""),
    "URL completa o vacía no lo es",
  );
  ok(
    basePuenteDelEntorno({ VITE_ERP_BRIDGE_URL: "/." }, true) === null,
    "bridge por el mismo sitio: sin puente",
  );
  ok(
    basePuenteDelEntorno({ VITE_ERP_BRIDGE_URL: "http://127.0.0.1:8787" }, true) !== null,
    "bridge en 127.0.0.1: con puente (como antes)",
  );
  /* Una tablet que YA quedó fijada al puente (V7) se cura sola con el paquete nuevo. */
  const fijada = {
    getItem: () => JSON.stringify({ ruta: "puente", al: Date.now() }),
    setItem: () => {},
  };
  const pedidasV8: string[] = [];
  const ruta6 = crearRutaAlBridge({
    local: "/.",
    puente: basePuenteDelEntorno({ VITE_ERP_BRIDGE_URL: "/." }, true),
    fetch: (async (u: RequestInfo | URL) => {
      pedidasV8.push(String(u));
      return new Response("{}", { status: 200 });
    }) as typeof fetch,
    almacen: fijada,
  });
  await ruta6.pedir("/erp/posiciones");
  ok(
    ruta6.vigente() === "local" && pedidasV8.every((u) => !u.includes("/api/puente")),
    "tablet fijada al puente: vuelve al bridge del sitio",
  );
  ok(ruta6.baseParaImagen() === "/.", "y sus imágenes también");
})();

if (fallas) {
  console.error(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
