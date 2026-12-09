import {
  CAIDA_LARGA_MS,
  crearVigiaDeRegreso,
  ErrorHttpDelBridge,
  consultarConCache,
  crearClienteDelBridge,
  EDAD_MAXIMA_VOLATIL_MS,
  esVolatil,
  haceCuanto,
  modeloAgotado,
  textoDelAviso,
  tonoDelAviso,
  vaciarCacheDelBridge,
} from "@/lib/erp/bridge-cliente";
import { estadoDeTalla } from "@/lib/erp/contrato-bridge";
import { catalogoVivo } from "@/lib/erp/catalogo-vivo";
import { listaInicialDelCliente, listasHabilitadas } from "@/lib/erp/listas-del-cliente";
import { revalidarExistencias } from "@/lib/erp/revalidar-existencias";

/* v41 · El cliente del bridge, SIN RED: un fetch falso y un almacén en memoria.
 * Cubre validación con el contrato, copia de respaldo, modo «sin ERP», listas
 * habilitadas del cliente, estado de talla, descontinuados y revalidación. */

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

/* Desde el 2026-12-07 («Todo real: la cuenta manda», DEFINIDO-POR-DIEGO.md) cada
 * consulta lleva `?sucursal=` de la cuenta: la ruta se reconoce por su camino,
 * no por cómo termina la URL. */
const esSalud = (url: string) => new URL(url).pathname === "/erp/health";

type Ruta = (url: string) => { status: number; cuerpo: unknown } | "colgado" | "error";
function fetchFalso(ruta: Ruta): typeof fetch {
  return ((url: string, init?: RequestInit) => {
    const r = ruta(url);
    if (r === "error") return Promise.reject(new TypeError("Failed to fetch"));
    if (r === "colgado") {
      return new Promise((_, rechazar) => {
        init?.signal?.addEventListener("abort", () => rechazar(new Error("abortado")));
      });
    }
    return Promise.resolve(
      new Response(JSON.stringify(r.cuerpo), {
        status: r.status,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;
}

const AL = "2026-10-04T15:42:00.000Z";
const envolver = (datos: unknown, origen = "vivo") => ({ datos, origen, al: AL });

const CLIENTES = [
  {
    clave: "C0001",
    nombre: "ESCUELA DEMO",
    rfc: null,
    prioridad: 20,
    listaPreferida: "DISTRIBUIDOR",
    tipo: "Distribuidor",
  },
  {
    clave: "C0002",
    nombre: "TALLER DEMO",
    rfc: null,
    prioridad: null,
    listaPreferida: "DISTRIBUIDOR",
    tipo: "Menudeo",
  },
];

const ARTICULO = {
  sku: "PLCSCCHD1002C",
  sucursal: "NORTE",
  consultado: AL,
  tallas: [
    {
      sku: "PLCSCCHD1002CCH",
      talla: "CH",
      tienda: 3,
      almacen: 0,
      precios: { MENUDEO: 100 },
      descontinuada: false,
    },
    {
      sku: "PLCSCCHD1002CMD",
      talla: "MD",
      tienda: 0,
      almacen: 5,
      precios: { MENUDEO: 100 },
      descontinuada: false,
    },
    {
      sku: "PLCSCCHD1002CGD",
      talla: "GD",
      tienda: 0,
      almacen: 0,
      precios: { MENUDEO: 110 },
      descontinuada: false,
    },
  ],
};

async function main() {
  /* ── Modo «sin ERP» ── */
  const sinErp = crearClienteDelBridge({ base: "", almacen: almacenEnMemoria() });
  comprobar("sin URL: el cliente queda inactivo", !sinErp.activo);
  comprobar("sin URL: clientes devuelve null", (await sinErp.clientes("esc")) === null);
  comprobar("sin URL: estado «sin-erp»", sinErp.estado().modo === "sin-erp");

  /* ── Validación con el contrato ── */
  const alm = almacenEnMemoria();
  let caido = false;
  let torcido = false;
  const vivo = crearClienteDelBridge({
    base: "http://bridge.local/",
    almacen: alm,
    timeoutMs: 50,
    fetch: fetchFalso((url) => {
      if (caido) return "colgado";
      if (url.includes("/erp/clientes")) {
        return torcido
          ? { status: 200, cuerpo: envolver([{ clave: 1, nombre: null }]) }
          : { status: 200, cuerpo: envolver(CLIENTES) };
      }
      if (url.includes("/erp/articulo/"))
        return torcido
          ? { status: 200, cuerpo: envolver({ sku: 1 }) }
          : { status: 200, cuerpo: envolver(ARTICULO) };
      if (esSalud(url)) return { status: 500, cuerpo: {} };
      return "error";
    }),
  });
  const r1 = await vivo.clientes("demo");
  comprobar("respuesta válida pasa el contrato", r1?.datos.length === 2 && !r1.copiaLocal);
  comprobar("estado «vivo» tras una respuesta buena", vivo.estado().modo === "vivo");
  /* Los clientes son datos personales: nunca se copian a la tablet
   * (bridge-cliente.ts, `esDeClientes`). La copia se prueba con el artículo. */
  comprobar(
    "las búsquedas de clientes NO se guardan como copia",
    ![...alm.m.keys()].some((k) => k.includes("/erp/cliente")),
  );
  const sku = "EJEMPLO0001A";
  const a1 = await vivo.articulo(sku);
  comprobar(
    "la respuesta buena se guarda como copia",
    !!a1 && [...alm.m.keys()].some((k) => k.startsWith("unitam:erp:/erp/articulo")),
  );

  /* Forma torcida: no llega a la UI; se sirve la copia buena. */
  torcido = true;
  const a2 = await vivo.articulo(sku);
  comprobar(
    "forma fuera de contrato se rechaza y se sirve la copia",
    a2?.copiaLocal === true && a2.origen === "snapshot",
  );
  torcido = false;

  /* ── Timeout → copia ── */
  caido = true;
  const a3 = await vivo.articulo(sku);
  comprobar(
    "bridge colgado: timeout y copia marcada como snapshot",
    a3?.copiaLocal === true && a3.origen === "snapshot" && a3.al === AL,
  );
  comprobar("estado «copia» con su hora", vivo.estado().modo === "copia");
  const r4 = await vivo.clientes("otra búsqueda");
  comprobar("clientes con el bridge caído: null (sin copia)", r4 === null);
  comprobar("estado «caido» sin copia", vivo.estado().modo === "caido");
  caido = false;

  const salud = await vivo.salud();
  comprobar("HTTP 500 sin copia: null", salud === null);

  /* ── Se recupera solo (2026-11-13): la VPN vuelve y la barra deja de decir
   *    «ERP sin conexión» sin que quien atiende haga nada. ── */
  let vpn = false;
  let sql = false;
  let preguntas = 0;
  const solo = crearClienteDelBridge({
    base: "http://bridge.local",
    almacen: almacenEnMemoria(),
    timeoutMs: 50,
    revisarCaidoMs: 20,
    fetch: fetchFalso((url) => {
      if (esSalud(url)) preguntas += 1;
      if (!vpn) return "error";
      return esSalud(url)
        ? {
            status: 200,
            cuerpo: envolver({
              ok: true,
              sql,
              version: "SQL",
              latenciaMs: 100,
              desdeSnapshot: false,
              revisado: AL,
              aviso: null,
            }),
          }
        : "error";
    }),
  });
  await solo.clientes("demo");
  comprobar("VPN caída: estado «caido»", solo.estado().modo === "caido");
  await new Promise((r) => setTimeout(r, 70));
  comprobar("caído: vuelve a preguntar la salud solo", preguntas >= 2, `${preguntas} preguntas`);
  vpn = true;
  await new Promise((r) => setTimeout(r, 70));
  comprobar("bridge sin SQL: sigue «caido», no «en vivo»", solo.estado().modo === "caido");
  sql = true;
  await new Promise((r) => setTimeout(r, 70));
  comprobar("la VPN vuelve: estado «vivo» sin otra consulta", solo.estado().modo === "vivo");
  const despues = preguntas;
  await new Promise((r) => setTimeout(r, 70));
  comprobar("en vivo deja de preguntar", preguntas === despues);

  /* ── Listas habilitadas aplicadas al cliente del ERP ── */
  const [distr, menudeo] = CLIENTES;
  const hDistr = listasHabilitadas({ prioridad: distr!.prioridad, sucursal: "NORTE" });
  comprobar(
    "distribuidor: su preferida se aplica",
    listaInicialDelCliente(distr!.listaPreferida, hDistr) === "DISTRIBUIDOR",
  );
  const hMen = listasHabilitadas({ prioridad: menudeo!.prioridad, sucursal: "NORTE" });
  comprobar(
    "sin prioridad: DISTRIBUIDOR preferida no se permite, cae a MENUDEO",
    !hMen.includes("DISTRIBUIDOR") &&
      listaInicialDelCliente(menudeo!.listaPreferida, hMen) === "MENUDEO",
  );

  /* ── estadoDeTalla ── */
  const [ch, md, gd] = ARTICULO.tallas;
  comprobar("tienda > 0 → disponible", estadoDeTalla(ch!) === "disponible");
  comprobar("solo almacén → solo-almacen", estadoDeTalla(md!) === "solo-almacen");
  comprobar("ni tienda ni almacén → agotada", estadoDeTalla(gd!) === "agotada");
  comprobar("sin dato → sin-verificar", estadoDeTalla(null) === "sin-verificar");
  comprobar("modelo con alguna talla viva no está agotado", !modeloAgotado(ARTICULO));
  comprobar(
    "modelo con todas agotadas sí",
    modeloAgotado({ tallas: [gd!, { ...gd!, talla: "XG" }] }),
  );
  comprobar("modelo sin tallas: no se sabe, no agotado", !modeloAgotado({ tallas: [] }));

  /* ── Descontinuados ── */
  const prendas = [{ sku: "AAA" }, { sku: "BBB" }, { sku: "CCC" }];
  const productos = [
    {
      sku: "BBB",
      descripcion: "",
      clase: "PT_PLAYERA",
      genero: null,
      color: null,
      descontinuado: true,
      permiteMC: null,
      precioMaximo: null,
    },
    {
      sku: "CCC",
      descripcion: "",
      clase: "PT_PLAYERA",
      genero: null,
      color: null,
      descontinuado: false,
      permiteMC: null,
      precioMaximo: null,
    },
  ];
  comprobar(
    "descontinuado sale del catálogo",
    catalogoVivo(prendas, productos)
      .map((p) => p.sku)
      .join() === "AAA,CCC",
  );
  comprobar("sin ERP no se filtra nada", catalogoVivo(prendas, null).length === 3);
  comprobar(
    "bandera apagada: catálogo completo",
    catalogoVivo(prendas, productos, false).length === 3,
  );

  /* ── revalidarExistencias ── */
  const partidas = [
    {
      id: "p1",
      modelo: "PLCSCCHD1002C",
      renglones: [
        { talla: "CH", cantidad: 2 },
        { talla: "MD", cantidad: 1 },
        { talla: "GD", cantidad: 1 },
      ],
    },
    { id: "p2", modelo: "PLCSCCHD1002C", renglones: [{ talla: "CH", cantidad: 9 }] },
  ];
  let consultas = 0;
  const contado = {
    activo: true,
    articulo: (s: string) => {
      consultas += 1;
      return vivo.articulo(s);
    },
  };
  const afectadas = await revalidarExistencias(partidas, contado);
  comprobar("una consulta por modelo, no por partida", consultas === 1, String(consultas));
  const motivos = (afectadas ?? []).map((a) => `${a.partidaId}:${a.talla}:${a.motivo}`).join();
  comprobar(
    "afectadas: MD solo almacén, GD agotada, CH×9 no alcanza; CH×2 no",
    motivos === "p1:MD:solo-almacen,p1:GD:agotada,p2:CH:no-alcanza",
    motivos,
  );
  comprobar(
    "sin ERP la revalidación devuelve null (no verificado)",
    (await revalidarExistencias(partidas, sinErp)) === null,
  );

  /* v44 · frescura: el texto de la pastilla y la política de revalidación. */
  const t0 = Date.parse("2026-10-05T10:42:00Z");
  comprobar(
    "pastilla: «ERP en vivo · hace 12 s»",
    textoDelAviso({ modo: "vivo", al: "2026-10-05T10:42:00Z" }, t0 + 12_000) ===
      "ERP en vivo · hace 12 s",
  );
  comprobar(
    "pastilla: pasados 2 min ya no dice «en vivo» (auditoría 2026-11-14)",
    textoDelAviso({ modo: "vivo", al: "2026-10-05T10:42:00Z" }, t0 + 11 * 60_000) ===
      "ERP conectado · último dato hace 11 min",
  );
  comprobar(
    "pastilla: reciente no va en tono de advertencia; viejo, copia o caído sí",
    tonoDelAviso({ modo: "vivo", al: "2026-10-05T10:42:00Z" }, t0) === "ok" &&
      tonoDelAviso({ modo: "vivo", al: "2026-10-05T10:42:00Z" }, t0 + 5 * 60_000) === "ok" &&
      tonoDelAviso({ modo: "vivo", al: "2026-10-05T10:42:00Z" }, t0 + 11 * 60_000) === "aviso" &&
      tonoDelAviso({ modo: "copia", al: "2026-10-05T10:42:00Z" }) === "aviso" &&
      tonoDelAviso({ modo: "caido" }) === "aviso" &&
      tonoDelAviso({ modo: "sin-erp" }) === null,
  );
  comprobar(
    "pastilla: edad en minutos",
    haceCuanto("2026-10-05T10:42:00Z", t0 + 185_000) === "hace 3 min",
  );
  comprobar(
    "pastilla: copia con su hora",
    (textoDelAviso({ modo: "copia", al: "2026-10-05T10:42:00Z" }) ?? "").startsWith(
      "ERP sin conexión · copia de las",
    ),
  );
  comprobar(
    "pastilla: sin ERP no se pinta",
    textoDelAviso({ modo: "sin-erp" }) === null &&
      textoDelAviso({ modo: "sin-consultar" }) === null,
  );
  comprobar(
    "volátiles: existencias y productos sí; posiciones no",
    esVolatil("articulo:ABC") && esVolatil("productos") && !esVolatil("posiciones:x"),
  );
  vaciarCacheDelBridge();
  let pedidas = 0;
  let reloj = 0;
  const pedir = () => {
    pedidas += 1;
    return Promise.resolve({ datos: 1, origen: "vivo" as const, al: "x", copiaLocal: false });
  };
  await consultarConCache("articulo:X", pedir, EDAD_MAXIMA_VOLATIL_MS, () => reloj);
  reloj = EDAD_MAXIMA_VOLATIL_MS - 1;
  await consultarConCache("articulo:X", pedir, EDAD_MAXIMA_VOLATIL_MS, () => reloj);
  comprobar("revalidación: dentro de la edad máxima no se vuelve a pedir", pedidas === 1);
  reloj = EDAD_MAXIMA_VOLATIL_MS + 1;
  await consultarConCache("articulo:X", pedir, EDAD_MAXIMA_VOLATIL_MS, () => reloj);
  comprobar("revalidación: al abrir la prenda con copia vieja, se vuelve a pedir", pedidas === 2);
  let frescos = 0;
  await revalidarExistencias(partidas, {
    activo: true,
    articulo: (_s: string, fresco?: boolean) => {
      if (fresco) frescos += 1;
      return Promise.resolve(null);
    },
  });
  comprobar("cierre: revalidarExistencias pide ?fresco=1", frescos > 0);

  /* V8 (2026-12-03) · EL ERP VOLVIÓ: tras una caída larga se rearman las
   * consultas fallidas; un tropiezo de segundos (un recurso que falla solo y la
   * salud lo regresa a «vivo») no rearma nada, para no entrar en ciclo. */
  {
    let t = 0;
    let regresos = 0;
    const vigia = crearVigiaDeRegreso(
      () => (regresos += 1),
      () => t,
    );
    vigia("vivo");
    vigia("caido");
    t += 5_000;
    vigia("vivo");
    comprobar("regreso: un tropiezo de 5 s no rearma", regresos === 0);
    vigia("caido");
    t += 10_000;
    vigia("copia");
    t += CAIDA_LARGA_MS;
    vigia("vivo");
    comprobar("regreso: tras una caída larga se rearma una vez", regresos === 1);
    vigia("vivo");
    comprobar("regreso: seguir vivo no rearma otra vez", regresos === 1);
    comprobar(
      "un 404/400 del bridge es de la petición; 429/502/503 no",
      new ErrorHttpDelBridge(404).esDeLaPeticion &&
        new ErrorHttpDelBridge(400).esDeLaPeticion &&
        !new ErrorHttpDelBridge(429).esDeLaPeticion &&
        !new ErrorHttpDelBridge(502).esDeLaPeticion &&
        !new ErrorHttpDelBridge(503).esDeLaPeticion,
    );
  }

  console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
  process.exit(fallas === 0 ? 0 : 1);
}

void main();
