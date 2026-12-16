import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { crearServidor, ipDelCliente, listaConRfcEnmascarado } from "../../bridge/servidor";
import { crearServicio } from "../../bridge/servicio";
import { EjecutorSimulado } from "../../bridge/simulado";
import { ErrorOcupado, FallosDeSesion, Semaforo } from "../../bridge/resiliencia";
import {
  firmarSesion,
  leerSesionFirmada,
  revocarSesion,
  usarArchivoDeRevocadas,
  usuarioDeSesionFirmada,
} from "../../bridge/sesion";
import {
  crearEnvioPedidoPv,
  CuerpoPedidoPvZ,
  digitalizacionesFaltantes,
  mensajeDelErp,
  type AccesoPedidoPv,
  type JsonPedidoPv,
} from "../../bridge/pedido-pv";

/* EL BRIDGE CON SESIÓN (auditoría de seguridad, 2026-12-14).
 *
 *  · Por el puerto del puente (el que sale a internet) TODO lo que entrega
 *    datos del negocio pide sesión firmada, aunque el bridge esté en legado.
 *  · Por el puerto local pide sesión o llave, salvo legado (sitio V10 viejo).
 *  · Lo público sigue público: salud (sin versión del SQL), capacidades,
 *    inicio de sesión, imágenes.
 *  · La lista de clientes nunca lleva el RFC completo.
 *  · La IP del límite no la escribe quien llama.
 *  · Cerrar sesión revoca esa firma. La idempotencia no contesta sin sesión.
 *  · Los errores salen saneados, con referencia. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const SECRETO = "secreto-de-sesiones-de-prueba-0123456789abcdef";
const LLAVE_PUENTE = "llave-del-puente-de-prueba-123456";
const carpeta = mkdtempSync(join(tmpdir(), "bridge-sesion-"));
usarArchivoDeRevocadas(join(carpeta, "sesiones-revocadas.json"));

const servicio = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-sesion-snap-")),
});
const abrir = async (op: Parameters<typeof crearServidor>[3]) => {
  const s = crearServidor(servicio, { origenes: ["https://app.ejemplo"], sql: null }, undefined, {
    bitacora: null,
    simulado: true,
    secretoDeSesion: SECRETO,
    esperar: async () => {},
    ...op,
  });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return { s, url: `http://127.0.0.1:${(s.address() as AddressInfo).port}` };
};
const puente = await abrir({ legadoSinLlave: true, llaveDelPuente: LLAVE_PUENTE });
const local = await abrir({ legadoSinLlave: false });
const legado = await abrir({ legadoSinLlave: true });

const sesion = firmarSesion("ANA", SECRETO, Date.now(), { origen: "p", sucursal: "NORTE" });
type R = { status: number; json: Record<string, unknown> | null; texto: string };
const pedir = async (
  base: string,
  ruta: string,
  cabeceras: Record<string, string> = {},
  metodo = "GET",
  cuerpo?: unknown,
): Promise<R> => {
  const r = await fetch(base + ruta, {
    method: metodo,
    headers: {
      ...(cuerpo === undefined ? {} : { "content-type": "application/json" }),
      ...cabeceras,
    },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
  });
  const texto = await r.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(texto) as Record<string, unknown>;
  } catch {
    /* binario o vacío */
  }
  return { status: r.status, json, texto };
};
const P = { "x-puente-llave": LLAVE_PUENTE, "x-puente-cliente": "203.0.113.7" };
const S = { "x-unitam-sesion": sesion };

try {
  console.log("\npuerto del puente (internet)");
  const PROTEGIDAS = [
    "/erp/clientes?q=ana",
    "/erp/cliente/PRUEBA0001",
    "/erp/cliente/PRUEBA0001/pedidos",
    "/erp/cliente/PRUEBA0001/ventas-acumuladas",
    "/erp/pedido/A/1",
    "/erp/pedido/A/1/hoja",
    "/erp/sucursales",
    "/erp/productos",
    "/erp/articulo/ABC",
    "/erp/logotipos/buscar?q=x",
    "/erp/cliente-logotipos?cliente=X",
    "/erp/v1/precios?skus=ABC",
  ];
  const sin = await Promise.all(PROTEGIDAS.map((r) => pedir(puente.url, r, P)));
  comprobar(
    "toda ruta de datos sin sesión → 401, aunque el bridge esté en legado",
    sin.every((r) => r.status === 401),
    sin.map((r) => r.status).join(),
  );
  comprobar(
    "el 401 no trae datos",
    sin.every((r) => !r.texto.includes("datos") && r.json?.["ok"] === false),
  );
  const con = await Promise.all(PROTEGIDAS.map((r) => pedir(puente.url, r, { ...P, ...S })));
  comprobar(
    "con sesión en X-Unitam-Sesion ninguna contesta 401",
    con.every((r) => r.status !== 401),
    con.map((r) => r.status).join(),
  );
  comprobar("con sesión, la lista de clientes pasa (200)", con[0]?.status === 200);
  comprobar(
    "sin la llave del puente nada pasa, ni con sesión",
    (await pedir(puente.url, "/erp/health", S)).status === 401,
  );
  const falsa = `${sesion.split(".")[0]}.AAAA`;
  comprobar(
    "firma alterada → 401",
    (await pedir(puente.url, "/erp/clientes?q=a", { ...P, "x-unitam-sesion": falsa })).status ===
      401,
  );
  comprobar(
    "sesión vencida → 401",
    (
      await pedir(puente.url, "/erp/clientes?q=a", {
        ...P,
        "x-unitam-sesion": firmarSesion("ANA", SECRETO, Date.now() - 13 * 3_600_000),
      })
    ).status === 401,
  );
  comprobar(
    "flete por el puente sin sesión → 401 (no sirve de oráculo de contraseñas)",
    (await pedir(puente.url, "/erp/autorizar-flete", P, "POST", { sucursal: "X", contrasena: "y" }))
      .status === 401,
  );

  console.log("\nlo público");
  const salud = await pedir(puente.url, "/erp/health", P);
  const datosSalud = (salud.json?.["datos"] ?? {}) as Record<string, unknown>;
  comprobar("health sin sesión → 200", salud.status === 200);
  comprobar("health sin sesión NO dice la versión del SQL", datosSalud["version"] === null);
  const saludCon = await pedir(puente.url, "/erp/health", { ...P, ...S });
  comprobar(
    "health con sesión sí la dice",
    typeof ((saludCon.json?.["datos"] ?? {}) as Record<string, unknown>)["version"] === "string",
  );
  const cap = await pedir(puente.url, "/erp/capacidades", P);
  comprobar(
    "capacidades sin sesión → 200 y anuncia sesionEnCabecera",
    cap.status === 200 && cap.json?.["sesionEnCabecera"] === true,
    cap.texto.slice(0, 120),
  );
  comprobar(
    "iniciar-sesion es pública (contesta, no 401)",
    (await pedir(puente.url, "/erp/iniciar-sesion", P, "POST", { usuario: "", contrasena: "" }))
      .status !== 401,
  );
  comprobar(
    "imagen de un logotipo: pública (404 del simulado, no 401)",
    (await pedir(puente.url, "/erp/logotipos/LN1/imagen", P)).status !== 401,
  );
  comprobar(
    "imagen con clave de forma inválida → 404 sin consultar",
    (await pedir(puente.url, "/erp/logotipos/" + encodeURIComponent("a';DROP--") + "/imagen", P))
      .status === 404 &&
      (await pedir(puente.url, "/erp/posiciones/" + "X".repeat(30) + "/imagen", P)).status === 404,
  );
  comprobar(
    "contorno con clave de forma inválida → 400",
    (
      await pedir(puente.url, "/erp/logotipos/" + encodeURIComponent("../x") + "/contorno", {
        ...P,
        ...S,
      })
    ).status === 400,
  );
  comprobar(
    "contorno sin sesión → 401 (no es una imagen: lo pide la app con su sesión)",
    (await pedir(puente.url, "/erp/logotipos/LN1/contorno", P)).status === 401,
  );
  const pre = await fetch(puente.url + "/erp/clientes", {
    method: "OPTIONS",
    headers: {
      ...P,
      origin: "https://app.ejemplo",
      "access-control-request-headers": "x-unitam-sesion",
    },
  });
  comprobar(
    "CORS deja pasar la cabecera X-Unitam-Sesion",
    /x-unitam-sesion/i.test(pre.headers.get("access-control-allow-headers") ?? ""),
  );

  console.log("\n/erp/sesion/vigente");
  const vig = await pedir(puente.url, "/erp/sesion/vigente", { ...P, ...S });
  comprobar(
    "con sesión → 200 { ok, usuario, sucursal, vence }",
    vig.status === 200 &&
      vig.json?.["ok"] === true &&
      vig.json?.["usuario"] === "ANA" &&
      vig.json?.["sucursal"] === "NORTE" &&
      typeof vig.json?.["vence"] === "string",
    vig.texto,
  );
  const novig = await pedir(puente.url, "/erp/sesion/vigente", P);
  comprobar("sin sesión → 401 { ok:false }", novig.status === 401 && novig.json?.["ok"] === false);

  console.log("\npuerto local");
  comprobar(
    "sin legado: ruta de datos sin sesión ni llave → 401",
    (await pedir(local.url, "/erp/clientes?q=a")).status === 401,
  );
  comprobar(
    "sin legado: con sesión pasa (sitio nuevo, sin llave de API)",
    (await pedir(local.url, "/erp/clientes?q=ana", S)).status === 200,
  );
  comprobar(
    "sin legado: el alias /erp/v1 pasa con sesión y no sin ella",
    (await pedir(local.url, "/erp/v1/sucursales", S)).status === 200 &&
      (await pedir(local.url, "/erp/v1/sucursales")).status === 401,
  );
  comprobar(
    "sin legado: salud y capacidades siguen públicas",
    (await pedir(local.url, "/erp/health")).status === 200 &&
      (await pedir(local.url, "/erp/capacidades")).status === 200,
  );
  const viejo = await pedir(legado.url, "/erp/clientes?q=ana");
  comprobar(
    "legado (sitio V10 viejo, sin cabecera): la lista sigue contestando",
    viejo.status === 200,
  );

  console.log("\nRFC de la lista");
  const lista = listaConRfcEnmascarado({
    datos: [
      { clave: "A", rfc: "GOMA800101AB1" },
      { clave: "B", rfc: "XAXX010101000" },
      { clave: "C", rfc: null },
    ],
  }) as { datos: { rfc: string | null }[] };
  comprobar(
    "el RFC de una persona sale enmascarado (GOM…AB1)",
    lista.datos[0]?.rfc === "GOM…AB1",
    String(lista.datos[0]?.rfc),
  );
  comprobar(
    "el RFC genérico del SAT (público en general) no se toca: no es de nadie",
    lista.datos[1]?.rfc === "XAXX010101000" && lista.datos[2]?.rfc === null,
  );
  const rfcsHttp = [
    ...(((con[0]?.json?.["datos"] as { rfc?: unknown }[] | undefined) ?? []) as {
      rfc?: unknown;
    }[]),
    ...(((viejo.json?.["datos"] as { rfc?: unknown }[] | undefined) ?? []) as { rfc?: unknown }[]),
  ].map((c) => c.rfc);
  comprobar(
    "por HTTP (con sesión y en legado) ningún RFC completo de persona en la lista",
    rfcsHttp.every((r) => r == null || /…/.test(String(r)) || /^X[AE]XX010101000$/.test(String(r))),
    rfcsHttp.join(),
  );

  console.log("\nIP no falseable");
  comprobar(
    "detrás del proxy propio cuenta la ÚLTIMA IP de X-Forwarded-For",
    ipDelCliente("127.0.0.1", "6.6.6.6, 10.0.0.9") === "10.0.0.9",
  );
  comprobar(
    "lo que escribe quien llama (la primera) no cambia el cubo",
    ipDelCliente("127.0.0.1", "1.1.1.1, 10.0.0.9") ===
      ipDelCliente("127.0.0.1", "2.2.2.2, 10.0.0.9"),
  );
  comprobar(
    "de una IP que no es el proxy la cabecera se ignora",
    ipDelCliente("172.16.0.40", "1.2.3.4") === "172.16.0.40",
  );

  console.log("\nintentos del inicio de sesión");
  {
    let t = 0;
    const f = new FallosDeSesion({ reloj: () => t });
    for (let i = 0; i < 60; i++) f.anotar(`puente:ip${i}`, "ANA", "puente", false);
    comprobar(
      "60 fallos desde internet NO bloquean a la persona en el mostrador",
      f.permitir("10.0.0.5", "ANA", "interno"),
    );
    comprobar(
      "ni por el puente desde su propio equipo (la cuenta no se bloquea)",
      f.permitir("puente:casa", "ANA", "puente"),
    );
    comprobar(
      "pero cada intento sobre esa cuenta por el puente va más lento",
      f.retardoMs("puente:casa", "ANA", "puente") >= 2_000,
      String(f.retardoMs("puente:casa", "ANA", "puente")),
    );
    for (let i = 0; i < 5; i++) f.anotar("puente:malo", "BETO", "puente", false);
    comprobar("tope por IP del puente (5)", !f.permitir("puente:malo", "CARLA", "puente"));
    for (let i = 60; i < 200; i++) f.anotar(`puente:ip${i}`, `U${i}`, "puente", false);
    comprobar(
      "tope GLOBAL del puente: se cierra la entrada remota…",
      !f.permitir("puente:nueva", "ANA", "puente"),
    );
    comprobar("…y el mostrador sigue entrando", f.permitir("10.0.0.5", "ANA", "interno"));
    for (let i = 0; i < 20; i++) f.anotar(`10.0.1.${i}`, "DANI", "interno", false);
    comprobar(
      "20 fallos de la red interna sí bloquean a ese usuario",
      !f.permitir("10.0.2.1", "DANI", "interno"),
    );
    t = 16 * 60_000;
    comprobar("vencida la ventana se vuelve a poder", f.permitir("puente:malo", "BETO", "puente"));
  }

  console.log("\nsesión revocada");
  const otra = firmarSesion("BETO", SECRETO);
  comprobar("antes de cerrar vale", usuarioDeSesionFirmada(otra, SECRETO) === "BETO");
  const cierre = await pedir(
    puente.url,
    "/erp/cerrar-sesion",
    { ...P, "x-unitam-sesion": otra },
    "POST",
    {},
  );
  comprobar("cerrar sesión → 200", cierre.status === 200 && cierre.json?.["ok"] === true);
  comprobar(
    "la firma cerrada → 401 en una ruta de datos",
    (await pedir(puente.url, "/erp/clientes?q=a", { ...P, "x-unitam-sesion": otra })).status ===
      401,
  );
  comprobar(
    "y en /erp/sesion/vigente",
    (await pedir(puente.url, "/erp/sesion/vigente", { ...P, "x-unitam-sesion": otra })).status ===
      401,
  );
  comprobar(
    "la de otra persona sigue valiendo",
    leerSesionFirmada(sesion, SECRETO)?.usuario === "ANA",
  );
  usarArchivoDeRevocadas(join(carpeta, "sesiones-revocadas.json"));
  comprobar("sobrevive a un reinicio (archivo)", usuarioDeSesionFirmada(otra, SECRETO) === null);
  comprobar("una firma falsa no se revoca", revocarSesion("x.y", SECRETO) === false);
  /* Una variante de la firma que decodifica a los mismos bytes no es otra
   * sesión: ni vale ni esquiva la revocación (2026-12-15). */
  {
    const [c, f] = sesion.split(".") as [string, string];
    const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const variantes = [...ABC]
      .map((x) => `${c}.${f.slice(0, -1)}${x}`)
      .filter((v) => v !== sesion)
      .concat(`${c}.${f}=`);
    comprobar(
      "ninguna variante de la firma vale (sólo la canónica)",
      variantes.every((v) => leerSesionFirmada(v, SECRETO) === null) &&
        leerSesionFirmada(sesion, SECRETO)?.usuario === "ANA",
    );
  }

  console.log("\nel pedido");
  const json: JsonPedidoPv = {
    general: { cve_sucursal: "PRUEBAS", cve_cte: "C1", agente: "ANA", qgenera: "ANA" },
    logotipos: [],
    pedidoEnc: {
      mc: "N",
      plazo: "CONTADO",
      subtotal: 100,
      iva: 16,
      total: 116,
      id_direccion: null,
      cve_lp: "MENUDEO",
      cve_iva: "IVA16",
      monto_apartado: 0,
      fechaent: "20261231",
      cve_entrega: "01",
    },
    PedidoPartidas: [
      {
        clave: "ABC",
        talla: "M",
        cantidad: 1,
        preciou: 100,
        iva: 16,
        total: 100,
        cve_lp: "MENUDEO",
        cant_tienda: 1,
        cant_almpt: 0,
        num_part: "001",
      },
    ],
    Pedlogos: [],
  } as unknown as JsonPedidoPv;
  const gigante = structuredClone(json) as unknown as {
    PedidoPartidas: { cantidad: number; cant_tienda: number }[];
  };
  gigante.PedidoPartidas[0]!.cantidad = 100_000;
  gigante.PedidoPartidas[0]!.cant_tienda = 100_000;
  comprobar(
    "cantidad 100000 → rechazado de forma",
    !CuerpoPedidoPvZ.safeParse({ idempotencia: "llave-0001", json: gigante }).success,
  );
  comprobar(
    "cantidad 999 pasa la forma",
    (() => {
      const g = structuredClone(gigante);
      g.PedidoPartidas[0]!.cantidad = 999;
      g.PedidoPartidas[0]!.cant_tienda = 999;
      const p = CuerpoPedidoPvZ.safeParse({ idempotencia: "llave-0001", json: g });
      return p.success;
    })(),
  );
  comprobar(
    "miles de renglones → rechazado de forma",
    !CuerpoPedidoPvZ.safeParse({
      idempotencia: "llave-0001",
      json: { ...json, PedidoPartidas: Array.from({ length: 5000 }, () => json.PedidoPartidas[0]) },
    }).success,
  );
  const conLogo = {
    ...json,
    logotipos: [{ ref_logo: "R1" }, { ref_logo: "R2" }],
  } as unknown as JsonPedidoPv;
  comprobar(
    "logotipo nuevo sin digitalización cobrada → falta (UscLogos.cs:130-148)",
    digitalizacionesFaltantes(conLogo).length === 1 && digitalizacionesFaltantes(json).length === 0,
  );
  comprobar(
    "con DIGITALIZACIO × 2 ya no falta",
    digitalizacionesFaltantes({
      ...conLogo,
      PedidoPartidas: [
        ...json.PedidoPartidas,
        { ...json.PedidoPartidas[0]!, clave: "DIGITALIZACIO", talla: "N", cantidad: 2 },
      ],
    } as JsonPedidoPv).length === 0,
  );

  let ejecuciones = 0;
  const acceso = {
    precios: async () => new Map<string, number>(),
    ejecutar: async () => {
      ejecuciones++;
      throw new Error("no debe ejecutarse");
    },
  } as unknown as AccesoPedidoPv;
  const envio = crearEnvioPedidoPv({
    acceso,
    registro: null,
    sesiones: { secreto: SECRETO },
    imagen: () => ({ simular: true }) as never,
  } as unknown as Parameters<typeof crearEnvioPedidoPv>[0]);
  const sinSesion = await envio.manejar({ idempotencia: "llave-de-otro-pedido", json });
  const cuerpoSin = sinSesion.cuerpo as { ok: boolean; error?: { tipo?: string } };
  comprobar(
    "idempotencia sin sesión → 401 (antes de mirar lo ya hecho)",
    sinSesion.status === 401 && cuerpoSin.ok === false && cuerpoSin.error?.tipo === "sesion",
    JSON.stringify(sinSesion).slice(0, 600),
  );
  comprobar(
    "el 401 no trae serie, folio ni cliente",
    !/serie|folio|cliente/i.test(JSON.stringify(sinSesion.cuerpo).replace(/Cierra sesi[^"]*/g, "")),
  );
  comprobar("y nada se ejecutó en el ERP", ejecuciones === 0);

  console.log("\nerrores saneados");
  const crudo = Object.assign(
    new Error("Invalid object name 'dbo.pvpedidos' at SERVERDB\\UNITAM"),
    {
      name: "RequestError",
      code: "EREQUEST",
      number: 208,
    },
  );
  const consola = console.error;
  const dicho: string[] = [];
  console.error = (...x: unknown[]) => void dicho.push(x.join(" "));
  const publico = mensajeDelErp("El ERP no aceptó el pedido", crudo, crudo.message);
  const delSp = mensajeDelErp(
    "El ERP no aceptó el pedido",
    Object.assign(new Error("El cliente no existe"), {
      name: "RequestError",
      code: "EREQUEST",
      number: 50000,
    }),
    "El cliente no existe",
  );
  console.error = consola;
  comprobar(
    "un error del SQL sale como referencia, sin tabla ni servidor",
    /\(ref [0-9a-f]{8}\)/.test(publico) && !/pvpedidos|SERVERDB|Invalid/.test(publico),
    publico,
  );
  comprobar(
    "el detalle queda en la bitácora local",
    dicho.some((l) => l.includes("pvpedidos")),
  );
  comprobar(
    "el mensaje que el SP levanta a propósito sí llega",
    delSp.includes("El cliente no existe"),
  );
  const nf = await pedir(puente.url, "/erp/nada", { ...P, ...S });
  comprobar("404 genérico", nf.status === 404 && nf.texto.length < 80);

  console.log("\nconcurrencia");
  const sem = new Semaforo(1, 1, 50);
  let soltar: () => void = () => {};
  const a = sem.correr(() => new Promise<string>((r) => (soltar = () => r("a"))));
  const b = sem.correr(async () => "b");
  const c = await sem.correr(async () => "c").catch((e: unknown) => e);
  comprobar("cola llena → ErrorOcupado (503 «ocupado, reintenta»)", c instanceof ErrorOcupado);
  soltar();
  comprobar("la fila avanza en orden", (await a) === "a" && (await b) === "b" && sem.enUso === 0);
  const lento = new Semaforo(1, 5, 20);
  const d = lento.correr(() => new Promise<void>((r) => setTimeout(r, 120)));
  const e = await lento.correr(async () => "e").catch((x: unknown) => x);
  await d;
  comprobar("quien espera demasiado sale con ErrorOcupado, no colgado", e instanceof ErrorOcupado);
  comprobar("y el semáforo queda libre", lento.enUso === 0 && lento.enCola === 0);
} finally {
  for (const x of [puente, local, legado]) {
    x.s.closeAllConnections();
    x.s.close();
  }
  usarArchivoDeRevocadas(null);
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nBridge con sesión: todas pasan.");
process.exit(fallas ? 1 : 0);
