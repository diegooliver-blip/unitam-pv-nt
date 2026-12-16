import { readFileSync } from "node:fs";
/* LA SESIÓN OBLIGATORIA EN EL SERVIDOR (auditoría de seguridad, 2026-12-14).
 * Lo puro de `lib/erp/sesion-firmada.ts`, la firma real de `bridge/sesion.ts`
 * (sólo se lee) y el cableado, leído del código. Sin red, sin ERP. */
import {
  CABECERA_DE_SESION,
  decidirAcceso,
  esFuncionPublica,
  FIRMA_DE_PRUEBA,
  FUNCIONES_PUBLICAS,
  hayPrecioSinConfirmar,
  leerSesionFirmada,
  MAX_FALLOS_DEL_PANEL,
  MAX_PUBLICACIONES_POR_QR,
  modoDeAuth,
  panelAdmiteIntento,
  prioridadQueJuzga,
  qrAceptaPublicacion,
  respaldoCierra,
  sucursalDelPedidoPermitida,
  usuarioDelCuerpoCoincide,
  validarSesion,
} from "@/lib/erp/sesion-firmada";
import { listasFueraDelPedido } from "@/lib/erp/listas-del-cliente";
import { prioridadParaLevantar } from "@/server/clientes/prioridad-del-cliente.server";
import {
  sesionDeLaPeticion,
  veredictoDelBridge,
} from "@/server/plataforma/sesion-del-bridge.server";
import { EntradaDeEncolar } from "@/server/pedidos/buzon-pv";
import { DURACION_DE_SESION_MS, firmarSesion } from "../../bridge/sesion";

let fallas = 0;
const ok = (cond: unknown, que: string) => {
  if (!cond) {
    fallas++;
    console.error(`  ✗ ${que}`);
  } else console.log(`  ✓ ${que}`);
};

const AHORA = Date.UTC(2026, 11, 14, 18);
const SECRETO = "s".repeat(40);
const firma = firmarSesion("mlopez", SECRETO, AHORA);
const vencida = firmarSesion("mlopez", SECRETO, AHORA - DURACION_DE_SESION_MS - 1);

console.log("\n── AUTH_MODO: el valor por omisión ya no deja pasar ──");
ok(modoDeAuth({}) === "obligatorio", "sin definir = obligatorio");
ok(
  modoDeAuth({ AUTH_MODO: "registrar" }) === "obligatorio",
  "«registrar» ya no existe: obligatorio",
);
ok(modoDeAuth({ AUTH_MODO: "lo-que-sea" }) === "obligatorio", "mal escrito = obligatorio");
ok(modoDeAuth({ AUTH_MODO: "pruebas" }) === "pruebas", "«pruebas» sólo si se declara");
ok(
  modoDeAuth({ AUTH_MODO: "pruebas", VERCEL_ENV: "production" }) === "obligatorio",
  "«pruebas» NUNCA vale en producción de Vercel",
);

console.log("\n── La tabla público / protegido ──");
const PUBLICAS = [
  "publicarLogo",
  "estadoDelRelevo",
  "salud",
  "erpConfigurado",
  "entrarAlPanelDeCaracteristicas",
  "publicarCaracteristica",
  "importarCaracteristicas",
  "historialDeCaracteristicas",
  "listarTiemposDePedidos",
];
ok(
  JSON.stringify(Object.keys(FUNCIONES_PUBLICAS).sort()) === JSON.stringify([...PUBLICAS].sort()),
  "las públicas son exactamente las declaradas (agregar una exige tocar esta regla)",
);
for (const fn of [
  "buscarClientes",
  "clienteDetalle",
  "pedidosDelCliente",
  "historialDelCliente",
  "pedido",
  "hojaDelPedido",
  "ventasAcumuladasDelCliente",
  "levantarPedido",
  "encolarPedidoPv",
  "estadoPedidoPv",
  "consultarLogo",
  "enviarPedidoAlNT",
  "enviarAltaAlNT",
  "una-funcion-que-todavia-no-existe",
])
  ok(!esFuncionPublica(fn), `${fn} es protegida`);
ok(!esFuncionPublica("constructor") && !esFuncionPublica("toString"), "sin trampas de prototipo");

console.log("\n── Leer la firma del bridge ──");
const l = leerSesionFirmada(firma, AHORA);
ok(
  l.ok && l.sesion.usuario === "MLOPEZ",
  "una firma real del bridge se lee (usuario en mayúsculas)",
);
ok(l.ok && l.sesion.vence === AHORA + DURACION_DE_SESION_MS, "con su vencimiento");
const lv = leerSesionFirmada(vencida, AHORA);
ok(!lv.ok && lv.motivo === "vencida", "vencida → rechazada");
for (const mala of [
  "",
  "abc",
  "a.b.c",
  firma + "x",
  firma.split(".")[0] + ".",
  FIRMA_DE_PRUEBA,
  "x".repeat(700),
])
  ok(!leerSesionFirmada(mala, AHORA).ok, `forma mala rechazada (${mala.slice(0, 12) || "vacía"})`);

console.log("\n── Anónimo, vencida, revocada ──");
const base = { ahora: AHORA, modo: "obligatorio" as const, bridge: null };
for (const fn of ["buscarClientes", "levantarPedido", "encolarPedidoPv", "consultarLogo"]) {
  ok(!decidirAcceso({ ...base, fn, firma: "" }).permitido, `${fn} anónimo → rechazado`);
  ok(
    !decidirAcceso({ ...base, fn, firma: vencida }).permitido,
    `${fn} con sesión vencida → rechazado`,
  );
}
ok(decidirAcceso({ ...base, fn: "buscarClientes", firma }).permitido, "con sesión vigente pasa");
ok(
  !decidirAcceso({ ...base, fn: "buscarClientes", firma: FIRMA_DE_PRUEBA }).permitido,
  "la sesión de las e2e NO vale en modo obligatorio",
);
ok(
  decidirAcceso({ ...base, modo: "pruebas", fn: "buscarClientes", firma: FIRMA_DE_PRUEBA })
    .permitido,
  "la sesión de las e2e vale sólo en modo pruebas",
);
ok(
  !decidirAcceso({ ...base, modo: "pruebas", fn: "buscarClientes", firma: "" }).permitido,
  "en modo pruebas el anónimo tampoco pasa",
);
ok(
  !decidirAcceso({ ...base, fn: "buscarClientes", firma, bridge: { vigente: false } }).permitido,
  "el bridge dice 401 → rechazada aunque la forma sea buena",
);
ok(
  !decidirAcceso({
    ...base,
    fn: "buscarClientes",
    firma,
    bridge: { vigente: true, usuario: "OTRO", sucursales: [] },
  }).permitido,
  "el bridge dice otro usuario → rechazada",
);
ok(
  !decidirAcceso({ ...base, fn: "buscarClientes", firma, estricta: true }).permitido,
  "AUTH_SESION_ESTRICTA: sin confirmación del bridge no pasa",
);
const pub = decidirAcceso({ ...base, fn: "publicarLogo", firma: "" });
ok(pub.permitido && pub.sesion === null, "una pública pasa sin sesión, y sin sesión inventada");

console.log("\n── La sucursal y el usuario del cuerpo contra la sesión ──");
const v = validarSesion({
  ...base,
  firma,
  bridge: { vigente: true, usuario: "mlopez", sucursales: ["norte", "MATRIZ"] },
});
ok(v.ok && v.sesion.confirmada && v.sesion.usuario === "MLOPEZ", "confirmada por el bridge");
if (v.ok) {
  ok(sucursalDelPedidoPermitida(v.sesion, "NORTE"), "su sucursal → pasa");
  ok(!sucursalDelPedidoPermitida(v.sesion, "CENTRO"), "sucursal del cuerpo ≠ sesión → rechazada");
  ok(
    sucursalDelPedidoPermitida(v.sesion, "PRUEBAS"),
    "PRUEBAS vale (mientras el ERP no guarda en la real)",
  );
  ok(!sucursalDelPedidoPermitida(v.sesion, ""), "sin sucursal → rechazada");
  ok(usuarioDelCuerpoCoincide(v.sesion, "mlopez"), "el usuario del cuerpo es el de la sesión");
  ok(!usuarioDelCuerpoCoincide(v.sesion, "JBARRIOS"), "usuario del cuerpo ≠ sesión → rechazado");
}
/* El bridge que sólo dice la sucursal con que se ENTRÓ no dio la lista: quien
 * cambió de sucursal sin salir no se rechaza aquí; juzga el bridge (2026-12-15). */
const sinLista = validarSesion({
  ...base,
  firma,
  bridge: { vigente: true, usuario: "mlopez", sucursales: null },
});
ok(
  sinLista.ok &&
    sinLista.sesion.confirmada &&
    sucursalDelPedidoPermitida(sinLista.sesion, "CENTRO"),
  "bridge sin lista de sucursales → no se juzga aquí (decide el bridge al escribir)",
);
{
  const { veredictoDelBridge } = await import("@/server/plataforma/sesion-del-bridge.server");
  const responder = (cuerpo: unknown) =>
    (async (u: unknown) =>
      new Response(
        JSON.stringify(String(u).endsWith("/capacidades") ? { sesionEnCabecera: true } : cuerpo),
        { status: 200 },
      )) as unknown as typeof fetch;
  const env = { ERP_BRIDGE_URL_INTERNA: "http://bridge.prueba" };
  const uno = await veredictoDelBridge("firma-una-sucursal", {
    env,
    fetch: responder({ ok: true, usuario: "MLOPEZ", sucursal: "NORTE" }),
  });
  ok(
    uno?.vigente === true && uno.sucursales === null,
    "`vigente` con sólo `sucursal` → lista desconocida (null), no «sólo NORTE»",
  );
  const varias = await veredictoDelBridge("firma-con-lista", {
    env,
    fetch: responder({ ok: true, usuario: "MLOPEZ", sucursal: "NORTE", sucursales: ["CENTRO"] }),
  });
  ok(
    varias?.vigente === true && varias.sucursales?.join() === "NORTE,CENTRO",
    "`vigente` con `sucursales` → esa lista",
  );
}

console.log("\n── El servidor le pregunta al bridge (fetch falso) ──");
{
  const env = { ERP_BRIDGE_URL_INTERNA: "http://127.0.0.1:8787" };
  const llamadas: string[] = [];
  const f = (async (url: string, op?: { headers?: Record<string, string> }) => {
    llamadas.push(`${url}|${op?.headers?.[CABECERA_DE_SESION] ?? ""}`);
    if (url.endsWith("/erp/capacidades"))
      return new Response(JSON.stringify({ sesionEnCabecera: true }), { status: 200 });
    const buena = op?.headers?.[CABECERA_DE_SESION] === firma;
    return buena
      ? new Response(JSON.stringify({ ok: true, usuario: "MLOPEZ", sucursal: "NORTE", vence: 1 }))
      : new Response("{}", { status: 401 });
  }) as unknown as typeof fetch;
  const dep = { env, fetch: f, ahora: () => AHORA };
  const r = await sesionDeLaPeticion(new Headers({ [CABECERA_DE_SESION]: firma }), dep);
  ok(
    r.ok && r.sesion.confirmada && r.sesion.sucursales === null,
    "200 → sesión confirmada; sin lista de sucursales no se juzga aquí",
  );
  ok(
    llamadas.some((x) => x.includes("/erp/sesion/vigente|" + firma)),
    "pregunta con la misma cabecera",
  );
  const n = llamadas.length;
  await sesionDeLaPeticion(new Headers({ [CABECERA_DE_SESION]: firma }), dep);
  ok(llamadas.length === n, "memoria corta por firma: no vuelve a preguntar");
  const falsa = firmarSesion("mlopez", "otro-secreto-que-no-es-el-del-bridge-0000", AHORA);
  const rf = await sesionDeLaPeticion(new Headers({ [CABECERA_DE_SESION]: falsa }), dep);
  ok(!rf.ok, "firma con forma buena y HMAC falso → el bridge dice 401 → rechazada");
  const ra = await sesionDeLaPeticion(new Headers(), dep);
  ok(!ra.ok && ra.motivo === "ausente", "sin cabecera → rechazada sin molestar al bridge");
  ok(
    (await veredictoDelBridge("x.y", { env: {}, fetch: f, ahora: () => AHORA })) === null,
    "sin camino al bridge: no se pudo preguntar",
  );
}

console.log("\n── El respaldo cierra (ERP sin contestar) ──");
ok(respaldoCierra({ ERP_API_URL: "https://x", ERP_API_KEY: "k" }), "con camino al ERP, cierra");
ok(!respaldoCierra({}), "sin camino al ERP en este servidor: copia declarada (juzga el bridge)");
ok(respaldoCierra({ RESPALDO_ERP: "cerrado" }), "RESPALDO_ERP=cerrado cierra siempre");
{
  /* Cliente que la copia no conoce, el ERP caído. */
  const caido = await prioridadParaLevantar("NO-EXISTE-EN-LA-COPIA", async () => {
    throw new Error("sin ERP");
  });
  ok(caido.origen === "copia", "el ERP no contestó → origen copia");
  const conPrivilegio = { prioridad: 20, distribuidorAutorizado: true, origen: "copia" as const };
  const j = prioridadQueJuzga(conPrivilegio, true);
  ok(
    j.degradada && j.prioridad === null && !j.distribuidorAutorizado,
    "copia + cierra → sin privilegios",
  );
  ok(
    listasFueraDelPedido(
      { prenda: ["DISTRIBUIDOR"], bordado: [] },
      j.prioridad,
      j.distribuidorAutorizado,
      "NORTE",
    ).length > 0,
    "copia → NO levanta con lista privilegiada",
  );
  ok(
    listasFueraDelPedido(
      { prenda: ["MENUDEO"], bordado: [] },
      j.prioridad,
      j.distribuidorAutorizado,
      "NORTE",
    ).length === 0,
    "copia → la lista para todos sí levanta (mostrador no se para)",
  );
  const vivo = prioridadQueJuzga({ ...conPrivilegio, origen: "erp" as const }, true);
  ok(!vivo.degradada && vivo.prioridad === 20, "con el ERP vivo no se degrada");
  ok(hayPrecioSinConfirmar(new Map([["A|B", null]])), "un precio sin respuesta del ERP se detecta");
  ok(!hayPrecioSinConfirmar(new Map([["A|B", { porTalla: new Map() }]])), "con respuesta, no");
  let sucursalVista: string | null | undefined;
  await prioridadParaLevantar(
    "X",
    async (_c, s) => {
      sucursalVista = s;
      return 5;
    },
    "CENTRO",
  );
  ok(sucursalVista === "CENTRO", "la prioridad viva se pregunta con la sucursal del PEDIDO");
}

console.log("\n── El buzón: sesión y forma estricta ──");
{
  const cuerpo = { idempotencia: "0123456789abcdef", json: { a: 1 }, imagenes: [] };
  ok(EntradaDeEncolar.safeParse({ cuerpo }).success, "el cuerpo del contrato pasa");
  ok(
    !EntradaDeEncolar.safeParse({ cuerpo: { ...cuerpo, relleno: "x".repeat(10) } }).success,
    "una llave de más → rechazado",
  );
  ok(
    !EntradaDeEncolar.safeParse({ cuerpo: { ...cuerpo, json: "texto" } }).success,
    "json que no es objeto → rechazado",
  );
  ok(
    !EntradaDeEncolar.safeParse({
      cuerpo: { ...cuerpo, imagenes: [{ ref_logo: "1", jpg: "x", otra: 1 }] },
    }).success,
    "imagen con llaves de más → rechazada",
  );
  const src = readFileSync("src/server/pedidos/buzon-pv.ts", "utf8");
  ok(!/\.passthrough\(\)|\.loose\(\)/.test(src), "sin passthrough en el buzón");
  ok(
    src.includes('if (!sesion) throw new ErrorDePlataforma("NO_AUTENTICADO")') &&
      src.includes("idDeEnvioValido(id)") &&
      src.includes("MAX_ENVIOS_POR_HORA"),
    "encolar exige sesión, valida la llave y tiene tope por cuenta",
  );
  ok(
    !decidirAcceso({ ...base, fn: "encolarPedidoPv", firma: "" }).permitido,
    "buzón sin sesión → rechazado",
  );
}

console.log("\n── El QR registrado ──");
ok(!qrAceptaPublicacion(false, 0), "QR no registrado → rechazado");
ok(qrAceptaPublicacion(true, 0), "QR registrado y vigente → acepta");
ok(!qrAceptaPublicacion(true, MAX_PUBLICACIONES_POR_QR), "tope de publicaciones por QR");
{
  const relevo = readFileSync("src/lib/relay-logo.ts", "utf8");
  ok(
    relevo.includes("B.qrRegistrado(data.sesion)") && relevo.includes("B.contarPublicacionDelQr"),
    "publicarLogo pregunta por el registro y cuenta la subida",
  );
  ok(
    (relevo.match(/B\.registrarQr\(/g) ?? []).length === 2,
    "registran el QR la tablet (consultarLogo) y /api/relevo-logo",
  );
  ok(
    relevo.includes("relevoPorApi|ip:") && relevo.includes('json(401, { error: "Sin sesión." })'),
    "/api/relevo-logo tiene límite de frecuencia y exige sesión",
  );
}

console.log("\n── El panel: un solo contador de fallos ──");
{
  const fallos = Array.from({ length: MAX_FALLOS_DEL_PANEL }, (_, i) => AHORA - i * 1000);
  ok(!panelAdmiteIntento(fallos, AHORA), "8 fallos en la ventana → bloqueado");
  ok(panelAdmiteIntento(fallos.slice(1), AHORA), "7 fallos → todavía puede");
  ok(panelAdmiteIntento(fallos, AHORA + 16 * 60_000), "pasada la ventana, puede");
  const a = readFileSync("src/server/caracteristicas/panel.ts", "utf8");
  const b = readFileSync("src/server/pedidos/panel-tiempos.ts", "utf8");
  ok(
    a.includes("claveDelPanel(") &&
      b.includes("claveDelPanel(") &&
      !a.includes("createHash") &&
      !b.includes("createHash"),
    "los dos paneles comparan la clave por el mismo lugar",
  );
}

console.log("\n── El cableado ──");
{
  const start = readFileSync("src/start.ts", "utf8");
  ok(
    /functionMiddleware: \[[^\]]*adjuntarSesion[^\]]*contextoDePlataforma\]/.test(start),
    "la sesión viaja en TODA función de servidor (middleware global)",
  );
  const ctx = readFileSync("src/server/plataforma/contexto.ts", "utf8");
  ok(
    ctx.includes("sesionDeLaPeticion(cabeceras)") && !ctx.includes('modo === "obligatorio"'),
    "el middleware exige la sesión del bridge sin depender de un modo permisivo",
  );
  const lev = readFileSync("src/server/pedidos/levantar.ts", "utf8");
  ok(
    lev.includes("sucursalDelPedidoPermitida(sesion, data.sucursal)") &&
      lev.includes("usuarioId: sesion.usuario") &&
      lev.includes("hayPrecioSinConfirmar(precios)"),
    "levantar: sucursal contra la sesión, usuario de la sesión, precio confirmado",
  );
  const pw = readFileSync("playwright.config.ts", "utf8");
  ok(pw.includes('AUTH_MODO: "pruebas"'), "las e2e declaran su modo de pruebas en el servidor");
  const ej = readFileSync(".env.example", "utf8");
  ok(!/^AUTH_MODO=pruebas/m.test(ej), "el ejemplo de entorno no trae el modo de pruebas activo");
}

console.log("\n── El relevo del QR entre servidores (IIS → sitio público) ──");
{
  const S = await import("@/lib/erp/sesion-firmada");
  const LL = "k".repeat(40);
  const env = { RELEVO_LLAVE_SERVIDOR: LL };
  ok(S.llaveDelRelevoValida(LL, env), "la llave del servidor de IIS pasa");
  ok(!S.llaveDelRelevoValida(LL.slice(0, -1) + "x", env), "una llave distinta no pasa");
  ok(!S.llaveDelRelevoValida("", env) && !S.llaveDelRelevoValida(null, env), "sin llave no pasa");
  ok(
    !S.llaveDelRelevoValida("", {}) &&
      !S.llaveDelRelevoValida("corta", { RELEVO_LLAVE_SERVIDOR: "corta" }),
    "sin llave puesta en el servidor (o corta) nadie pasa por ahí",
  );
  const relevo = readFileSync("src/lib/relay-logo.ts", "utf8");
  ok(
    relevo.includes("if (!deServidor && !(await B.sesionDeLaPeticion(request.headers)).ok)") &&
      relevo.includes("[CABECERA_LLAVE_DEL_RELEVO]: llave"),
    "relevoPorApi: sesión comprobable aquí O la llave del servidor; IIS manda la suya",
  );
}

if (fallas) {
  console.error(`\n${fallas} falla(s) en la sesión obligatoria`);
  process.exit(1);
}
console.log("\nsesión obligatoria: todo en orden");
