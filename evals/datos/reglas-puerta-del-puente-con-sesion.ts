/* LA PUERTA DEL PUENTE PIDE SESIÓN (seguridad, 2026-12-14).
 *
 * Hallazgo en producción: `GET /api/puente/erp/clientes?q=mar` SIN sesión
 * devolvía 50 clientes con RFC completo. Este espejo fija lo que lo cierra:
 *   · protegido sin `X-Unitam-Sesion` → 401 sin tocar Redis ni el túnel;
 *   · con sesión → se reenvía CON la cabecera; los públicos pasan sin ella;
 *   · bridge nuevo: la firma la comprueba el bridge; viejo: forma y vencimiento;
 *   · la LISTA de clientes sale con el RFC enmascarado (la ficha, completo);
 *   · el navegador manda la cabecera por el puente y NO a un bridge viejo;
 *   · un 401 por sesión cierra la sesión local una sola vez.
 * Sin red: Redis, túnel y fetch de mentira. */
import { enmascararRfc as enmascararRfcDelBridge } from "../../bridge/consultas-clientes";
import { firmarSesion } from "../../bridge/sesion";
import { crearClienteDelBridge } from "@/lib/erp/bridge-cliente";
import {
  alRechazarLaSesion,
  fijarIdentidad,
  firmaDeLaSesion,
  haySesion,
  sesionRechazada,
} from "@/lib/erp/identidad";
import {
  anunciaSesionEnCabecera,
  CABECERA_SESION,
  caminoDelPuentePermitido,
  caminoPublicoDelPuente,
  formaDeSesion,
} from "@/lib/erp/puente-remoto";
import {
  enmascararRfc,
  enmascararRfcDeLaLista,
  esListaDeClientes,
  esRfcEnmascarado,
  rfcUtilDeLaLista,
} from "@/lib/erp/rfc-enmascarado";
import { crearRutaAlBridge } from "@/lib/erp/ruta-al-bridge";
import {
  LIMITES_DE_LA_PUERTA,
  olvidarRegistroDelPuente,
  olvidarSesionesDelPuente,
  puertaDelPuente,
} from "@/server/erp/puente";

let fallas = 0;
const ok = (cond: unknown, que: string) => {
  if (!cond) {
    fallas++;
    console.error(`  FALLA ${que}`);
  } else console.log(`  ok  ${que}`);
};

const AHORA = Date.parse("2026-12-14T15:00:00Z");
const SECRETO = "secreto-de-prueba-0123456789-0123456789";
const BUENA = firmarSesion("JBARRIOS", SECRETO, AHORA);
const VENCIDA = firmarSesion("JBARRIOS", SECRETO, AHORA - 13 * 3_600_000);
/* Forma buena, firma inventada: lo que armaría quien conoce el formato. */
const FALSA = `${BUENA.split(".")[0]}.${Buffer.alloc(32, 7).toString("base64url")}`;

/* ── Qué es público y qué no ── */
for (const [m, c] of [
  ["POST", "/erp/iniciar-sesion"],
  ["GET", "/erp/capacidades"],
  ["GET", "/erp/health"],
  ["GET", "/erp/ping"],
  ["GET", "/erp/logotipos/ABC123/imagen?sucursal=NORTE"],
  ["GET", "/erp/posiciones/080604/imagen"],
  ["GET", "/erp/cintas/AF/imagen"],
] as const)
  ok(caminoPublicoDelPuente(m, c), `público: ${m} ${c}`);
for (const [m, c] of [
  ["GET", "/erp/clientes?q=mar"],
  ["GET", "/erp/cliente/C0001"],
  ["GET", "/erp/cliente/C0001/pedidos?todos=1"],
  ["GET", "/erp/cliente/C0001/ventas-acumuladas"],
  ["GET", "/erp/pedido/P/123"],
  ["GET", "/erp/pedido/P/123/hoja"],
  ["GET", "/erp/productos"],
  ["GET", "/erp/articulo/GOCSTP0A2801U"],
  ["GET", "/erp/v1/precios?modelo=X&lista=1"],
  ["GET", "/erp/v1/existencias/GOCSTP0A2801U"],
  ["GET", "/erp/v1/clientes/C0001/listas"],
  ["GET", "/erp/logotipos/buscar?q=x"],
  ["GET", "/erp/logotipos/ABC123/contorno"],
  ["GET", "/erp/cliente-logotipos?cliente=C0001"],
  ["GET", "/erp/sucursales"],
  ["GET", "/erp/sesion/vigente"],
  ["GET", "/erp/iniciar-sesion"],
  ["POST", "/erp/autorizar-flete"],
  ["POST", "/erp/vendedores"],
  ["POST", "/erp/pedido-pv/revisar"],
  ["POST", "/erp/cerrar-sesion"],
  ["POST", "/erp/capacidades"],
  ["GET", "/erp/lo-que-venga-mañana"],
] as const)
  ok(!caminoPublicoDelPuente(m, c), `protegido: ${m} ${c}`);
ok(caminoDelPuentePermitido("POST", "/erp/cerrar-sesion"), "cerrar sesión viaja por el puente");

/* ── La forma de la firma ── */
ok(formaDeSesion(BUENA, AHORA) === "ok", "firma del bridge: forma buena");
ok(formaDeSesion(VENCIDA, AHORA) === "vencida", "vencida: se lee sin el secreto");
ok(formaDeSesion(BUENA, AHORA + 13 * 3_600_000) === "vencida", "vence a las 12 h");
ok(formaDeSesion("", AHORA) === "ausente" && formaDeSesion(null, AHORA) === "ausente", "ausente");
for (const mala of [
  "hola",
  "a.b",
  `${BUENA}.x`,
  BUENA.split(".")[0],
  `${Buffer.from("no es json").toString("base64url")}.${BUENA.split(".")[1]}`,
  `${Buffer.from(JSON.stringify({ u: "X" })).toString("base64url")}.${BUENA.split(".")[1]}`,
  `${BUENA.split(".")[0]}.${Buffer.alloc(8).toString("base64url")}`,
  "x".repeat(700),
])
  ok(formaDeSesion(mala, AHORA) === "malformada", `malformada: ${String(mala).slice(0, 24)}…`);
ok(
  formaDeSesion(FALSA, AHORA) === "ok",
  "DEFENSA PARCIAL: una firma inventada con forma buena pasa la forma (la frena el bridge)",
);
ok(
  anunciaSesionEnCabecera({ envioReal: true, sesionEnCabecera: true }) &&
    !anunciaSesionEnCabecera({ envioReal: true }) &&
    !anunciaSesionEnCabecera({ sesionEnCabecera: "true" }) &&
    !anunciaSesionEnCabecera(null),
  "capacidades: sólo `sesionEnCabecera: true` cuenta",
);

/* ── El RFC de la lista ── */
for (const r of [
  "GOMM800101AB1",
  "ABC010203XY9",
  "abc",
  "",
  null,
  "XAXX010101000",
  " goMM800101ab1 ",
])
  ok(enmascararRfc(r) === enmascararRfcDelBridge(r), `misma máscara que el bridge: «${r}»`);
ok(enmascararRfc("GOMM800101AB1") === "GOM…AB1", "GOM…AB1");
ok(enmascararRfc(enmascararRfc("GOMM800101AB1")) === "GOM…AB1", "enmascarar dos veces da lo mismo");
ok(esRfcEnmascarado("GOM…AB1") && !esRfcEnmascarado("GOMM800101AB1"), "se reconoce la máscara");
ok(
  rfcUtilDeLaLista("GOM…AB1") === null && rfcUtilDeLaLista("GOMM800101AB1") === "GOMM800101AB1",
  "una máscara nunca pasa por RFC",
);
ok(
  esListaDeClientes("/erp/clientes?q=mar") &&
    esListaDeClientes("/erp/v1/clientes") &&
    !esListaDeClientes("/erp/cliente/C0001") &&
    !esListaDeClientes("/erp/v1/clientes/C0001/listas") &&
    !esListaDeClientes("/erp/cliente-logotipos"),
  "lista = la búsqueda y su alias; la ficha no",
);
const listaCruda = {
  datos: [
    { clave: "C1", nombre: "MARIA", rfc: "GOMM800101AB1" },
    { clave: "C2", nombre: "PUBLICO EN GENERAL", rfc: "XAXX010101000" },
    { clave: "C3", nombre: "SIN RFC", rfc: null },
  ],
  origen: "vivo",
  al: "x",
};
const listaLimpia = JSON.stringify(enmascararRfcDeLaLista(listaCruda));
ok(
  !listaLimpia.includes("GOMM800101AB1") && listaLimpia.includes("GOM…AB1"),
  "la lista se enmascara",
);
ok(listaLimpia.includes("XAXX010101000"), "el RFC genérico del SAT no es de nadie: va completo");
ok(
  !JSON.stringify(
    enmascararRfcDeLaLista({ datos: { clientes: [{ TXRGNNUM: "GOMM800101AB1" }] } }),
  ).includes("GOMM800101AB1"),
  "a cualquier profundidad y con el nombre del ERP",
);
ok(enmascararRfcDeLaLista("texto") === null, "un cuerpo que no es lista no pasa");

/* ── La puerta ── */
const LLAVE = "llave-de-prueba-0123456789";
const P = "https://unitam-pv-nt.vercel.app";
const TUNEL = "https://a-b.trycloudflare.com";
type Visto = { url: string; sesion: string | null; llave: string | null };

function montar(bridge: "viejo" | "nuevo") {
  olvidarRegistroDelPuente();
  olvidarSesionesDelPuente();
  const vistos: Visto[] = [];
  let lecturasDeRedis = 0;
  const mem = new Map<string, string>([
    [
      "pvpuente:vigente",
      JSON.stringify({
        url: TUNEL,
        desde: new Date(AHORA).toISOString(),
        latido: new Date(AHORA).toISOString(),
      }),
    ],
  ]);
  const cuentas = new Map<string, number>();
  const redis = {
    get: async <T>(k: string) => {
      lecturasDeRedis++;
      return (mem.get(k) ?? null) as T | null;
    },
    set: async (k: string, v: string) => void mem.set(k, v),
    incr: async (k: string) => {
      cuentas.set(k, (cuentas.get(k) ?? 0) + 1);
      return cuentas.get(k);
    },
    expire: async () => 1,
  };
  const tunel: typeof fetch = async (entrada, init) => {
    const url = String(entrada);
    const h = new Headers(init?.headers);
    const camino = url.slice(TUNEL.length).split("?")[0];
    vistos.push({ url, sesion: h.get(CABECERA_SESION), llave: h.get("x-puente-llave") });
    if (h.get("x-puente-llave") !== LLAVE) return new Response("{}", { status: 401 });
    if (camino === "/erp/capacidades")
      return Response.json(
        bridge === "nuevo" ? { envioReal: true, sesionEnCabecera: true } : { envioReal: true },
      );
    if (camino === "/erp/sesion/vigente")
      return bridge === "viejo"
        ? Response.json({ error: "Ruta desconocida" }, { status: 404 })
        : h.get(CABECERA_SESION) === BUENA
          ? Response.json({ ok: true, usuario: "JBARRIOS", sucursal: "NORTE", vence: "x" })
          : Response.json({ ok: false }, { status: 401 });
    if (camino === "/erp/clientes")
      return Response.json(listaCruda, { headers: { "x-erp-al": "x", etag: '"abc"' } });
    if (camino === "/erp/cliente/C1")
      return Response.json({
        datos: { clave: "C1", rfc: "GOMM800101AB1" },
        origen: "vivo",
        al: "x",
      });
    if (camino === "/erp/iniciar-sesion")
      return Response.json({ ok: false, motivo: "credenciales" });
    return Response.json({ datos: [], origen: "vivo", al: "x" }, { headers: { "x-erp-al": "x" } });
  };
  const op = { env: { BUZON_PV_LLAVE: LLAVE }, redis, fetch: tunel, ahora: () => AHORA };
  const pedir = (camino: string, d: { sesion?: string; ip?: string; init?: RequestInit } = {}) =>
    puertaDelPuente(
      new Request(`${P}/api/puente${camino}`, {
        ...d.init,
        headers: {
          ...(d.sesion ? { "X-Unitam-Sesion": d.sesion } : {}),
          "x-forwarded-for": d.ip ?? "10.0.0.1",
          ...(d.init?.body ? { "content-type": "application/json" } : {}),
        },
      }),
      op,
    ) as Promise<Response>;
  return { vistos, pedir, lecturas: () => lecturasDeRedis };
}

const avisos: string[] = [];
const warnOriginal = console.warn;
console.warn = (...a: unknown[]) => void avisos.push(a.map(String).join(" "));

await (async () => {
  /* Bridge VIEJO: el de hoy, que no anuncia `sesionEnCabecera`. */
  const v = montar("viejo");
  let r = await v.pedir("/erp/clientes?q=mar");
  ok(
    r.status === 401 && r.headers.get("x-puente") === "sin-sesion",
    "EL HALLAZGO: la lista de clientes sin sesión = 401",
  );
  ok(v.vistos.length === 0 && v.lecturas() === 0, "…sin tocar Redis ni el túnel");
  ok(!(await r.text()).includes("GOMM"), "…y sin un solo dato en el cuerpo");
  for (const c of [
    "/erp/cliente/C1",
    "/erp/cliente/C1/pedidos?todos=1",
    "/erp/pedido/P/1/hoja",
    "/erp/productos",
    "/erp/v1/precios?modelo=X&lista=1",
    "/erp/logotipos/buscar?q=x",
    "/erp/logotipos/ABC123/contorno",
    "/erp/sucursales",
  ]) {
    r = await v.pedir(c);
    ok(r.status === 401, `sin sesión = 401: ${c}`);
  }
  r = await v.pedir("/erp/autorizar-flete", { init: { method: "POST", body: "{}" } });
  ok(r.status === 401, "sin sesión = 401: POST flete");
  ok(v.vistos.length === 0, "ninguno de esos tocó el túnel");
  r = await v.pedir("/erp/clientes?q=mar", { sesion: VENCIDA });
  ok(
    r.status === 401 && v.vistos.length === 0,
    "sesión vencida = 401 (bridge viejo, por la forma)",
  );
  r = await v.pedir("/erp/clientes?q=mar", { sesion: "cualquier-cosa" });
  ok(r.status === 401 && v.vistos.length === 0, "sesión torcida = 401");

  r = await v.pedir("/erp/health");
  ok(r.status === 200, "público sin sesión pasa: salud");
  ok(v.vistos.at(-1)?.sesion === null, "…y a un público no se le reenvía sesión");
  r = await v.pedir("/erp/logotipos/ABC123/imagen", { sesion: BUENA });
  ok(r.status === 200 && v.vistos.at(-1)?.sesion === null, "imagen: pública, sin sesión reenviada");
  r = await v.pedir("/erp/capacidades");
  ok(r.status === 200, "público sin sesión pasa: capacidades");

  avisos.length = 0;
  r = await v.pedir("/erp/clientes?q=mar", { sesion: BUENA });
  const ultimo = v.vistos.at(-1);
  ok(r.status === 200 && ultimo?.url === `${TUNEL}/erp/clientes?q=mar`, "con sesión: se reenvía");
  ok(ultimo?.sesion === BUENA && ultimo.llave === LLAVE, "…con la cabecera de sesión y la llave");
  ok(
    avisos.some((a) => a.includes("sesionEnCabecera") && a.includes("defensa parcial")),
    "bridge viejo: queda la advertencia en la bitácora",
  );
  ok(
    !v.vistos.some((x) => x.url.includes("/erp/sesion/vigente")),
    "bridge viejo: no se le pregunta lo que no sabe contestar",
  );
  const cuerpo = await r.text();
  ok(
    !cuerpo.includes("GOMM800101AB1") && cuerpo.includes("GOM…AB1"),
    "LA LISTA SALE SIN EL RFC COMPLETO",
  );
  ok(cuerpo.includes("XAXX010101000"), "…con el genérico completo");
  ok(r.headers.get("etag") === null, "…y sin el ETag del cuerpo original");
  ok(
    /no-store|private/.test(r.headers.get("cache-control") ?? ""),
    "lo protegido no va a caché compartida",
  );
  r = await v.pedir("/erp/cliente/C1", { sesion: BUENA });
  ok((await r.text()).includes("GOMM800101AB1"), "la FICHA (con sesión) sí trae el RFC completo");
  r = await v.pedir("/erp/clientes?q=mar", { sesion: FALSA });
  ok(
    r.status === 200,
    "DEFENSA PARCIAL declarada: con bridge viejo una firma inventada con forma buena pasa",
  );

  /* Bridge NUEVO: la firma la comprueba él. */
  const n = montar("nuevo");
  r = await n.pedir("/erp/clientes?q=mar");
  ok(
    r.status === 401 && n.vistos.length === 0,
    "bridge nuevo: sin sesión = 401 sin tocar el túnel",
  );
  r = await n.pedir("/erp/clientes?q=mar", { sesion: FALSA });
  ok(
    r.status === 401 && r.headers.get("x-puente") === "sin-sesion",
    "bridge nuevo: la firma inventada = 401",
  );
  ok(
    !n.vistos.some((x) => x.url.includes("/erp/clientes")),
    "…y la consulta nunca llegó al bridge",
  );
  r = await n.pedir("/erp/clientes?q=mar", { sesion: BUENA });
  ok(
    r.status === 200 && n.vistos.at(-1)?.sesion === BUENA,
    "bridge nuevo: sesión buena pasa con cabecera",
  );
  const preguntas = () => n.vistos.filter((x) => x.url.includes("/erp/sesion/vigente")).length;
  const antes = preguntas();
  await n.pedir("/erp/productos", { sesion: BUENA });
  await n.pedir("/erp/cliente/C1", { sesion: BUENA });
  ok(preguntas() === antes, "la sesión ya comprobada no se vuelve a preguntar en cada consulta");
  ok(
    n.vistos.filter((x) => x.url.endsWith("/erp/capacidades")).length === 1,
    "las capacidades del bridge se recuerdan",
  );

  /* Límite de frecuencia del inicio de sesión (por usuario, venga de donde venga). */
  const l = montar("viejo");
  const entrar = (i: number) =>
    l.pedir("/erp/iniciar-sesion", {
      ip: `10.9.${i}.1`,
      init: {
        method: "POST",
        body: JSON.stringify({ usuario: "victima", contrasena: `x${i}`, sucursal: "" }),
      },
    });
  const tope = LIMITES_DE_LA_PUERTA.iniciarSesionPorUsuario.maximo;
  let pasaron = 0;
  for (let i = 0; i < tope; i++) if ((await entrar(i)).status === 200) pasaron++;
  ok(pasaron === tope, `iniciar sesión: público, pasan ${tope} por minuto`);
  r = await entrar(99);
  ok(
    r.status === 429 && Number(r.headers.get("retry-after")) > 0,
    "…y el siguiente intento contra el mismo usuario = 429, aunque cambie de IP",
  );
  const otra = await l.pedir("/erp/iniciar-sesion", {
    ip: "10.9.200.1",
    init: {
      method: "POST",
      body: JSON.stringify({ usuario: "otra", contrasena: "x", sucursal: "" }),
    },
  });
  ok(otra.status === 200, "otra persona sigue entrando");
  /* El usuario escrito como arreglo llega al bridge como el mismo texto
   * (`String()`): no se salta el tope (2026-12-15). */
  const disfrazado = await l.pedir("/erp/iniciar-sesion", {
    ip: "10.9.201.1",
    init: {
      method: "POST",
      body: JSON.stringify({ usuario: ["victima"], contrasena: "x", sucursal: "" }),
    },
  });
  ok(disfrazado.status === 429, "el usuario como arreglo cuenta igual (429)");
})();
console.warn = warnOriginal;

/* ── El navegador: UN solo lugar pone la cabecera ── */
await (async () => {
  type Pedida = { url: string; sesion: string | null };
  const hacer = (
    bridge: "viejo" | "nuevo",
    d: { local401?: boolean; puente401?: boolean; sinLocal?: boolean } = {},
  ) => {
    const pedidas: Pedida[] = [];
    const f: typeof fetch = async (u, init) => {
      const url = String(u);
      const sesion = new Headers(init?.headers).get(CABECERA_SESION);
      pedidas.push({ url, sesion });
      if (url.startsWith("http://127.0.0.1")) {
        if (d.sinLocal) throw new TypeError("Failed to fetch");
        if (url.endsWith("/erp/capacidades"))
          return Response.json(
            bridge === "nuevo" ? { envioReal: true, sesionEnCabecera: true } : { envioReal: true },
          );
        if (url.endsWith("/erp/sesion/vigente"))
          return bridge === "viejo" || !d.local401
            ? new Response("{}", { status: bridge === "viejo" ? 404 : 200 })
            : new Response("{}", { status: 401 });
        if (d.local401 && !url.endsWith("/erp/ping")) return new Response("{}", { status: 401 });
        return Response.json({ ok: true });
      }
      if (d.puente401)
        return new Response("{}", { status: 401, headers: { "x-puente": "sin-sesion" } });
      return Response.json({ ok: true });
    };
    return { pedidas, f };
  };
  let firma = BUENA;
  const rechazos: string[] = [];
  const base = {
    sesion: () => firma,
    alRechazar: (x: string) => void rechazos.push(x),
    almacen: null,
  };

  /* Por el puente (otra laptop). */
  let m = hacer("viejo");
  let ruta = crearRutaAlBridge({ ...base, local: null, puente: "/api/puente", fetch: m.f });
  await ruta.pedir("/erp/clientes?q=x");
  ok(m.pedidas.at(-1)?.sesion === BUENA, "por el puente: SIEMPRE con la cabecera");
  await ruta.pedir("/erp/vendedores", {
    method: "POST",
    body: "{}",
    headers: { accept: "application/json" },
  });
  ok(m.pedidas.at(-1)?.sesion === BUENA, "…también los POST, sin perder sus otras cabeceras");
  await ruta.pedir("/erp/health");
  await ruta.pedir("/erp/iniciar-sesion", { method: "POST", body: "{}" });
  ok(
    m.pedidas.slice(-2).every((p) => p.sesion === null),
    "los públicos no la llevan",
  );
  firma = "";
  const antes = m.pedidas.length;
  const sin = await ruta.pedir("/erp/clientes?q=x");
  ok(sin.status === 401 && m.pedidas.length === antes, "sin sesión: 401 sin salir a la red");
  ok((await ruta.pedir("/erp/health")).ok, "…y la salud sigue pasando (pantalla de acceso)");
  firma = BUENA;

  /* Directo a un bridge VIEJO de otro origen: su CORS no admite la cabecera. */
  m = hacer("viejo");
  ruta = crearRutaAlBridge({ ...base, local: "http://127.0.0.1:8787", puente: null, fetch: m.f });
  await ruta.pedir("/erp/clientes?q=x");
  await ruta.pedir("/erp/productos");
  ok(
    m.pedidas.filter((p) => !p.url.endsWith("/erp/capacidades")).every((p) => p.sesion === null),
    "directo con bridge VIEJO: NO se manda la cabecera (no truena el preflight)",
  );
  ok(
    m.pedidas.filter((p) => p.url.endsWith("/erp/capacidades")).length === 1,
    "…y las capacidades se preguntan una vez",
  );

  /* Directo a un bridge NUEVO. */
  m = hacer("nuevo");
  ruta = crearRutaAlBridge({ ...base, local: "http://127.0.0.1:8787", puente: null, fetch: m.f });
  await ruta.pedir("/erp/clientes?q=x");
  ok(m.pedidas.at(-1)?.sesion === BUENA, "directo con bridge NUEVO: con la cabecera");

  /* Por el mismo sitio (IIS): no hay CORS, siempre va. */
  m = hacer("viejo");
  ruta = crearRutaAlBridge({ ...base, local: "/.", puente: null, fetch: m.f });
  await ruta.pedir("/erp/clientes?q=x");
  ok(
    m.pedidas.length === 1 && m.pedidas[0]?.sesion === BUENA,
    "bridge por el mismo sitio: con la cabecera y sin preguntar capacidades",
  );

  /* 401 por sesión: se cierra una vez, sólo cuando de verdad es la sesión. */
  rechazos.length = 0;
  m = hacer("viejo", { puente401: true });
  ruta = crearRutaAlBridge({ ...base, local: null, puente: "/api/puente", fetch: m.f });
  const r401 = await ruta.pedir("/erp/clientes?q=x");
  ok(r401.status === 401 && rechazos.join() === BUENA, "puente: 401 sin-sesion avisa el rechazo");

  rechazos.length = 0;
  m = hacer("nuevo", { local401: true });
  ruta = crearRutaAlBridge({ ...base, local: "http://127.0.0.1:8787", puente: null, fetch: m.f });
  await ruta.pedir("/erp/clientes?q=x");
  ok(
    rechazos.join() === BUENA,
    "directo, bridge nuevo: 401 confirmado por /erp/sesion/vigente avisa",
  );

  rechazos.length = 0;
  m = hacer("viejo", { local401: true });
  ruta = crearRutaAlBridge({ ...base, local: "http://127.0.0.1:8787", puente: null, fetch: m.f });
  const viejo401 = await ruta.pedir("/erp/vendedores", { method: "POST", body: "{}" });
  ok(
    viejo401.status === 401 && rechazos.length === 0,
    "directo, bridge viejo: un 401 suyo NO cierra la sesión",
  );
  rechazos.length = 0;
  m = hacer("viejo", { local401: true });
  ruta = crearRutaAlBridge({ ...base, local: "/.", puente: null, fetch: m.f });
  await ruta.pedir("/erp/vendedores", { method: "POST", body: "{}" });
  ok(rechazos.length === 0, "mismo sitio, bridge viejo: 401 sin confirmar NO cierra la sesión");

  /* Sin la opción `sesion` la ruta se porta como antes (pruebas, servidor). */
  m = hacer("viejo");
  ruta = crearRutaAlBridge({ local: null, puente: "/api/puente", fetch: m.f, almacen: null });
  ok(
    (await ruta.pedir("/erp/clientes?q=x")).ok && m.pedidas[0]?.sesion === null,
    "sin opción de sesión: como antes",
  );
})();

/* ── La sesión rechazada se cierra UNA vez ── */
{
  let cierres = 0;
  alRechazarLaSesion(() => {
    cierres++;
    fijarIdentidad(null);
  });
  fijarIdentidad({ usuario: "JBARRIOS", sucursal: "NORTE", firma: BUENA });
  ok(!sesionRechazada(FALSA) && haySesion(), "el rechazo de OTRA firma no cierra nada");
  ok(!sesionRechazada("") && haySesion(), "ni el de una firma vacía");
  ok(sesionRechazada(BUENA) && cierres === 1 && !haySesion(), "el de la vigente cierra la sesión");
  ok(
    !sesionRechazada(BUENA) && cierres === 1 && firmaDeLaSesion() === "",
    "SIN BUCLES: las respuestas tardías con la misma firma ya no disparan nada",
  );
  alRechazarLaSesion(null);
}

/* ── La pantalla nunca recibe una máscara como RFC ── */
await (async () => {
  fijarIdentidad(null);
  const lista = (rfc: string | null) => ({
    datos: [
      { clave: "C1", nombre: "MARIA", rfc, prioridad: 19, listaPreferida: null, tipo: "Mayoreo" },
    ],
    origen: "vivo",
    al: new Date(AHORA).toISOString(),
  });
  const con = (rfc: string | null) =>
    crearClienteDelBridge({
      base: "http://bridge.prueba",
      fetch: (async () => Response.json(lista(rfc))) as typeof fetch,
      almacen: null,
      revisarCaidoMs: null,
    });
  const enmascarada = await con("GOM…AB1").clientes("mar");
  ok(
    enmascarada?.datos?.[0]?.clave === "C1" && enmascarada.datos[0].rfc === null,
    "lista enmascarada: el RFC llega `null` (la pantalla lo toma de la ficha)",
  );
  const completa = await con("GOMM800101AB1").clientes("mar");
  ok(
    completa?.datos?.[0]?.rfc === "GOMM800101AB1",
    "bridge de antes en directo: sigue llegando completo",
  );
  const mostrador = await con("XAXX010101000").clientes("pub");
  ok(mostrador?.datos?.[0]?.rfc === "XAXX010101000", "el genérico se reconoce desde la lista");

  /* Un 401 lo contestó un bridge vivo: no es «ERP sin conexión». */
  const sinSesion = crearClienteDelBridge({
    base: "http://bridge.prueba",
    fetch: (async () => new Response("{}", { status: 401 })) as typeof fetch,
    almacen: null,
    revisarCaidoMs: null,
  });
  const nada = await sinSesion.productos();
  ok(
    nada === null && sinSesion.estado().modo !== "caido",
    "401: sin dato y sin pintar «ERP sin conexión»",
  );
})();

if (fallas) {
  console.error(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
