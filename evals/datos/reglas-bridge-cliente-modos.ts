import { readFileSync } from "node:fs";
import {
  crearClienteDelBridge,
  esDeClientes,
  modoDeConexion,
  TIMEOUT_POR_RECURSO_MS,
} from "@/lib/erp/bridge-cliente";
import { NOMBRES_DE_SERVER_FN, type FuenteDelErp } from "@/lib/erp/fuente-del-erp";

/* api v1 · LOS MODOS DE CONEXIÓN DEL CLIENTE DEL ERP, sin red.
 * Cubre: el modo sale de las variables, el modo `servidor` no toca el bridge
 * (ni un solo fetch), los clientes nunca van a la copia local en ningún modo,
 * y cada recurso tiene su propio timeout (no el 4 s fijo de v41).
 * Correr: npx tsx evals/datos/reglas-bridge-cliente-modos.ts */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

function almacenEnMemoria() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
}

const AL = "2026-10-07T15:42:00.000Z";
const env = (datos: unknown) => ({ datos, origen: "vivo", al: AL });
const CLIENTES = [
  {
    clave: "C0001",
    nombre: "ESCUELA DEMO",
    rfc: null,
    prioridad: 20,
    listaPreferida: "DISTRIBUIDOR",
    tipo: "Distribuidor",
  },
];

async function main() {
  /* ── 1. El modo por variable ── */
  comprobar("sin variables → servidor", modoDeConexion({}) === "servidor");
  comprobar(
    "VITE_ERP_MODO=servidor gana aunque haya URL",
    modoDeConexion({ VITE_ERP_MODO: "servidor", VITE_ERP_BRIDGE_URL: "http://b:8787" }) ===
      "servidor",
  );
  comprobar(
    "URL sin modo → directo (respaldo de la migración)",
    modoDeConexion({ VITE_ERP_BRIDGE_URL: "http://b:8787" }) === "directo",
  );
  comprobar(
    "VITE_ERP_MODO=directo",
    modoDeConexion({ VITE_ERP_MODO: " Directo ", VITE_ERP_BRIDGE_URL: "http://b" }) === "directo",
  );
  comprobar("VITE_ERP_MODO=sin-erp", modoDeConexion({ VITE_ERP_MODO: "sin-erp" }) === "sin-erp");
  comprobar(
    "modo desconocido cae a la regla por URL",
    modoDeConexion({ VITE_ERP_MODO: "otro" }) === "servidor",
  );

  /* ── 2. Modo servidor: cero fetch al bridge ── */
  let fetches = 0;
  const fetchEspia = (() => {
    fetches += 1;
    return Promise.reject(new Error("no debió llamarse"));
  }) as typeof fetch;
  const llamadas: Array<{ recurso: string; entrada: Record<string, unknown> }> = [];
  let caido = false;
  const fuente: FuenteDelErp = (recurso, entrada) => {
    llamadas.push({ recurso, entrada });
    if (caido) return Promise.reject(new Error("caído"));
    if (recurso === "clientes") return Promise.resolve(env(CLIENTES));
    if (recurso === "existencias") return Promise.resolve(null);
    return Promise.resolve(env([{ clave: "X" }]));
  };
  const alm = almacenEnMemoria();
  const srv = crearClienteDelBridge({
    modo: "servidor",
    base: "http://bridge.local",
    fetch: fetchEspia,
    fuente,
    almacen: alm,
  });
  comprobar("servidor: el cliente está activo", srv.activo && srv.modo === "servidor");
  const rc = await srv.clientes("escuela");
  const rh = await srv.hilos();
  const rp = await srv.precios("PM05CA00ABC01", "MENUDEO");
  const rm = await srv.modelos("CAMISA");
  await srv.listasDelCliente("C0001");
  await srv.sucursales();
  const rx = await srv.existencias("PM05CA00ABC01");
  comprobar("servidor: ningún fetch al bridge", fetches === 0, `fetches=${fetches}`);
  comprobar(
    "servidor: clientes llega por buscarClientes con {q}",
    rc?.datos.length === 1 &&
      /* Antes de la primera consulta el cliente pregunta UNA vez si el
       * servidor tiene ERP (`revisarConfiguracion`): clientes ya no es la
       * llamada 0, es la primera después de «configurado». */
      llamadas[0]?.recurso === "configurado" &&
      llamadas[1]?.recurso === "clientes" &&
      llamadas[1].entrada["q"] === "escuela" &&
      llamadas.filter((l) => l.recurso === "configurado").length === 1,
  );
  comprobar("servidor: hilos/precios/modelos llegan validados", !!rh && !!rp && !!rm);
  comprobar(
    "servidor: precios manda {modelo, lista}",
    llamadas.some(
      (l) =>
        l.recurso === "precios" &&
        l.entrada["modelo"] === "PM05CA00ABC01" &&
        l.entrada["lista"] === "MENUDEO",
    ),
  );
  comprobar(
    "servidor: null de la server fn = «no existe», no caída",
    rx?.datos === null && srv.estado().modo === "vivo",
  );
  comprobar("servidor: estado «vivo» tras respuesta buena", srv.estado().modo === "vivo");

  /* ── 3. Clientes nunca a copia (en servidor) ── */
  const llaves = [...alm.m.keys()];
  comprobar(
    "servidor: ninguna llave de clientes en la copia local",
    !llaves.some((k) => k.includes("/clientes") || k.includes("/erp/cliente")),
    llaves.join(" "),
  );
  comprobar("servidor: hilos sí se copia", llaves.includes("unitam:erp:/api/v1/hilos"));
  caido = true;
  const rcCaido = await srv.clientes("escuela");
  const rhCaido = await srv.hilos();
  comprobar("servidor caído: clientes → null (sin copia)", rcCaido === null);
  comprobar(
    "servidor caído: hilos → copia local marcada",
    rhCaido?.copiaLocal === true && srv.estado().modo === "copia",
  );
  const rlCaido = await srv.listasDelCliente("C0001");
  comprobar("servidor caído: listas del cliente → null (sin copia)", rlCaido === null);
  comprobar(
    "esDeClientes cubre /erp/cliente*, /erp/pedido/ y /api/v1/clientes*",
    esDeClientes("/erp/clientes?q=x") &&
      esDeClientes("/erp/cliente-logotipos?cliente=C") &&
      esDeClientes("/erp/pedido/A/1") &&
      esDeClientes("/api/v1/clientes/C0001/listas") &&
      !esDeClientes("/api/v1/hilos"),
  );

  /* ── 4. Clientes nunca a copia (en directo) ── */
  const alm2 = almacenEnMemoria();
  const dir = crearClienteDelBridge({
    modo: "directo",
    base: "http://bridge.local",
    almacen: alm2,
    fetch: ((url: string) =>
      Promise.resolve(
        new Response(JSON.stringify(env(url.includes("clientes") ? CLIENTES : [])), {
          status: 200,
        }),
      )) as typeof fetch,
  });
  await dir.clientes("escuela");
  await dir.listasDelCliente("C0001");
  comprobar(
    "directo: clientes y listas del cliente no se copian",
    ![...alm2.m.keys()].some((k) => k.includes("cliente")),
    [...alm2.m.keys()].join(" "),
  );

  /* ── 5. Timeouts por recurso ── */
  const valores = Object.values(TIMEOUT_POR_RECURSO_MS);
  comprobar(
    "hay timeout para cada recurso de la fuente",
    Object.keys(NOMBRES_DE_SERVER_FN).every((r) => r in TIMEOUT_POR_RECURSO_MS),
  );
  comprobar("los timeouts no son todos 4 s", new Set(valores).size > 1);
  comprobar(
    "salud y búsqueda fallan antes que el artículo",
    TIMEOUT_POR_RECURSO_MS.salud < TIMEOUT_POR_RECURSO_MS.articulo &&
      TIMEOUT_POR_RECURSO_MS.clientes < TIMEOUT_POR_RECURSO_MS.modelo,
  );
  comprobar(
    "el artículo/modelo espera más que los 45 s del servidor",
    TIMEOUT_POR_RECURSO_MS.modelo > 45_000 && TIMEOUT_POR_RECURSO_MS.articulo > 45_000,
  );

  /* Un recurso colgado se corta a su timeout (forzado a 30 ms en la prueba). */
  const colgado = crearClienteDelBridge({
    modo: "servidor",
    fuente: () => new Promise(() => {}),
    almacen: almacenEnMemoria(),
    timeoutMs: 30,
  });
  const t0 = Date.now();
  const rCol = await colgado.familias();
  comprobar(
    "servidor: una server fn colgada se corta al timeout",
    rCol === null && colgado.estado().modo === "caido" && Date.now() - t0 < 1000,
  );

  /* ── 6. sin-erp no llama a nada ── */
  let tocado = false;
  const nada = crearClienteDelBridge({
    modo: "sin-erp",
    fuente: () => {
      tocado = true;
      return Promise.resolve(null);
    },
  });
  comprobar(
    "sin-erp: inactivo y no llama a la fuente",
    !nada.activo && (await nada.hilos()) === null && !tocado,
  );

  /* ── 7. Flete FUERA del modo servidor (Diego 2026-10-07) ── */
  let fleteTocoFuente = false;
  const flete = crearClienteDelBridge({
    modo: "servidor",
    fuente: () => {
      fleteTocoFuente = true;
      return Promise.resolve({ autorizado: true });
    },
    almacen: almacenEnMemoria(),
  });
  comprobar(
    "servidor sin URL del bridge: autorizarFlete NO pasa por server fn (null)",
    (await flete.autorizarFlete("T01", "x")) === null && !fleteTocoFuente,
  );
  const urls: string[] = [];
  const fleteDirecto = crearClienteDelBridge({
    modo: "servidor",
    base: "http://bridge.local",
    fuente: () => {
      fleteTocoFuente = true;
      return Promise.resolve(null);
    },
    fetch: (u) => {
      urls.push(String(u));
      return Promise.resolve(new Response(JSON.stringify({ autorizado: true }), { status: 200 }));
    },
    almacen: almacenEnMemoria(),
  });
  comprobar(
    "flete: como en 92ec65d, POST directo a /erp/autorizar-flete",
    (await fleteDirecto.autorizarFlete("T01", "x")) === true &&
      urls[0] === "http://bridge.local/erp/autorizar-flete" &&
      !fleteTocoFuente,
  );
  comprobar("flete no es recurso de server fn", !("autorizarFlete" in NOMBRES_DE_SERVER_FN));

  /* ── 8. Posiciones, logotipos del cliente e historial por server fn ── */
  const pedidos: string[] = [];
  const porServidor = crearClienteDelBridge({
    modo: "servidor",
    fuente: (r) => {
      pedidos.push(r);
      return Promise.resolve(null);
    },
    fetch: () => Promise.reject(new Error("el navegador no debe hablar con el bridge")),
    almacen: almacenEnMemoria(),
  });
  await porServidor.vistas({ clase: "CAMISA", idTipoPrenda: 13 } as never);
  await porServidor.tiposPrenda();
  await porServidor.tipoPrenda("CACSPML");
  await porServidor.posiciones({ vista: 1, clase: "CAMISA", idTipoPrenda: 13 } as never);
  await porServidor.posicionesAgregadas("CAMISA");
  await porServidor.tamanoLogo({ tamano: 4, bordado: "1" } as never);
  await porServidor.logotiposDelCliente("C001");
  await porServidor.pedidosDelCliente("C001");
  await porServidor.pedido("A", "1");
  const esperados = [
    "vistas",
    "tiposPrenda",
    "tipoPrenda",
    "posiciones",
    "posicionesAgregadas",
    "tamanoLogo",
    "logotiposDelCliente",
    "pedidosDelCliente",
    "pedido",
  ];
  comprobar(
    "servidor: posiciones, logotipos del cliente e historial van por server fn",
    esperados.every((r) => pedidos.includes(r)),
    pedidos.join(","),
  );
  comprobar(
    "cada uno tiene su server fn en alias.ts",
    esperados.every((r) => r in NOMBRES_DE_SERVER_FN),
  );
  const aliasSrc = readFileSync("src/server/erp/alias.ts", "utf8");
  comprobar(
    "alias.ts exporta esas server fns y no exporta autorizarFlete",
    esperados.every((r) => new RegExp(`export const ${r} = createServerFn`).test(aliasSrc)) &&
      !/autorizarFlete/.test(aliasSrc),
  );

  console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
  process.exit(fallas ? 1 : 0);
}

void main();
