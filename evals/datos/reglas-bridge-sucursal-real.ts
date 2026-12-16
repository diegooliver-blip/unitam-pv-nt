/* El arnés de esta regla manda logotipos nuevos SIN la partida de digitalización
 * (prueba la subida de imágenes, no el cobro): se apaga esa compuerta aquí.
 * La compuerta se prueba en reglas-bridge-con-sesion.ts. */
process.env["ERP_PEDIDO_EXIGIR_DIGITALIZACION"] = "0";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LLAVE_COLA, leerRegistro, llaveDeEnvio, nuevoRegistro } from "@/lib/erp/pedido-pv/buzon";
import { accesoDeEnsayo, procesarUno } from "../../bridge/buzon";
import { EjecutorSimulado } from "../../bridge/simulado";
import { crearServicio } from "../../bridge/servicio";
import { firmarSesion, spConSucursalReal } from "../../bridge/sesion";
import {
  crearEnvioPedidoPv,
  llaveDeLogotipo,
  llavePrecio,
  logotiposFueraDeSucursal,
  logotiposQueHayQueLeer,
  pedidoAlAlmacen,
  ESPERA_PARA_LIBERAR_DUDOSO_MS,
  type AccesoPedidoPv,
  type IdentidadEnElErp,
  type JsonPedidoPv,
  type PedidoEncontrado,
} from "../../bridge/pedido-pv";

/* EL BRIDGE CON LA SUCURSAL REAL (auditoría del 2026-12-09, `Usp_InsPedidoPv`
 * v4.8 ya instalado: el pedido queda en la sucursal de quien inició sesión).
 * Una regla por hallazgo. Ninguna prueba toca el ERP: accesos falsos. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const SECRETO = "secreto-de-prueba";
const SESION = firmarSesion("VENDEDORA1", SECRETO);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]).toString("base64");

/** Un pedido de NORTE con un logotipo que ya existe (LN123), sin logotipo nuevo. */
const base = (): JsonPedidoPv => ({
  general: {
    cve_sucursal: "NORTE",
    cve_cte: "CLIENTE1",
    agente: "VENDEDORA1",
    qgenera: "VENDEDORA1",
  },
  logotipos: [],
  pedidoEnc: {
    mc: "N",
    plazo: "CONTADO",
    subtotal: 2337.9,
    iva: 374.064,
    total: 2711.96,
    id_direccion: "BO",
    cve_lp: "MENUDEO",
    cve_iva: "16",
    monto_apartado: 1355.98,
    fechaent: "20261214",
    cve_entrega: "01",
  },
  PedidoPartidas: [
    {
      clave: "CACSML0A2238C",
      talla: "34",
      cantidad: 6,
      preciou: 335.34,
      iva: 321.9264,
      total: 2012.04,
      cve_lp: "MENUDEO",
      cant_tienda: 0,
      cant_almpt: 6,
      num_part: "001",
    },
  ],
  Pedlogos: [
    {
      clave: "CACSML0A2238C",
      cantidad: 6,
      cve_lp: "MENUDEO",
      preciou: 54.31,
      total: 325.86,
      iva: 52.1376,
      ref_logo: null,
      logo: "LN123",
      cve_posic: "A0",
      cve_linea: "08",
      cve_sublinea: "03",
      cve_logotipo: "LG001C",
      cve_gpo_gp: "PT_CAMISA",
      num_part: "001",
    },
  ],
});
/** El mismo pedido con un logotipo NUEVO (N1) en vez del existente. */
const conLogoNuevo = (): JsonPedidoPv => {
  const j = base();
  j.logotipos = [{ ref_logo: "N1", descripcion: "LOGO DE EJEMPLO", hilos: [] }];
  j.Pedlogos[0]!.ref_logo = "N1";
  j.Pedlogos[0]!.logo = null;
  return j;
};

const PRECIOS = new Map([
  [llavePrecio("CACSML0A2238C34", "MENUDEO"), 335.34],
  [llavePrecio("LG001C", "MENUDEO"), 54.31],
]);
const TODO_BIEN: IdentidadEnElErp = {
  usuarioActivo: true,
  sucursalConSerie: true,
  usuarioEnSucursal: true,
  agenteActivo: true,
  agenteEnSucursal: true,
  spConSucursalReal: true,
  sucursalConSerieDeLogotipos: true,
};
const img = () => ({ url: "http://no-se-usa", simular: true });

/** Un envío con sesiones y un acceso falso; cuenta los EXEC. */
function armar(extra: Partial<AccesoPedidoPv> = {}, identidad: IdentidadEnElErp = TODO_BIEN) {
  const cuenta = { execs: 0 };
  const acceso: AccesoPedidoPv = {
    precios: async () => PRECIOS,
    identidad: async () => identidad,
    ejecutar: async () => {
      cuenta.execs++;
      return { serie: "LN", folio: 500 + cuenta.execs, mapa: new Map([["N1", "LN900"]]) };
    },
    ...extra,
  };
  return { cuenta, acceso };
}
const envioCon = (acceso: AccesoPedidoPv, registro: string | null = null) =>
  crearEnvioPedidoPv({ acceso, imagen: img, registro, sesiones: { secreto: SECRETO } });

/* ── 1 · El logotipo que ya existe es de la sucursal del pedido ───────────── */
{
  const j = base();
  comprobar(
    "1 · se pregunta por (LN123, NORTE), la sucursal del pedido",
    JSON.stringify(logotiposQueHayQueLeer(j)) ===
      JSON.stringify([{ logo: "LN123", sucursal: "NORTE" }]),
    JSON.stringify(logotiposQueHayQueLeer(j)),
  );
  comprobar(
    "1 · existe en NORTE → pasa",
    logotiposFueraDeSucursal(j, new Set([llaveDeLogotipo("LN123", "NORTE")])).length === 0,
  );
  const ajeno = logotiposFueraDeSucursal(j, new Set([llaveDeLogotipo("LN123", "ACAPULCO")]));
  comprobar(
    "1 · sólo existe en otra sucursal y viaja sin recodificar → rechazo que nombra el logotipo, la sucursal y qué hacer",
    ajeno.length === 1 &&
      ajeno[0]!.includes("LN123") &&
      ajeno[0]!.includes("NORTE") &&
      ajeno[0]!.includes("vuelve a elegirlo"),
    ajeno.join(" | "),
  );

  const recod = base();
  recod.Pedlogos[0]!.recodificar = 1;
  recod.Pedlogos[0]!.logo = "AC152";
  recod.Pedlogos[0]!.sucursal_logo = "ACAPULCO";
  comprobar(
    "1 · recodificar: se pregunta por el original en SU sucursal y, si existe, pasa",
    JSON.stringify(logotiposQueHayQueLeer(recod)) ===
      JSON.stringify([{ logo: "AC152", sucursal: "ACAPULCO" }]) &&
      logotiposFueraDeSucursal(recod, new Set([llaveDeLogotipo("AC152", "ACAPULCO")])).length === 0,
  );
  comprobar(
    "1 · recodificar un original que no existe en esa sucursal → rechazo",
    logotiposFueraDeSucursal(recod, new Set()).some((m) =>
      m.includes("no existe en la sucursal ACAPULCO"),
    ),
  );
  const mismaTienda = base();
  mismaTienda.Pedlogos[0]!.recodificar = 1;
  mismaTienda.Pedlogos[0]!.sucursal_logo = "norte";
  comprobar(
    "1 · recodificar desde la MISMA sucursal (por cambio de tamaño o hilos) → pasa si el original existe ahí",
    logotiposFueraDeSucursal(mismaTienda, new Set([llaveDeLogotipo("LN123", "NORTE")])).length ===
      0,
  );
  comprobar(
    "1 · …y se rechaza si el original no existe en esa sucursal",
    logotiposFueraDeSucursal(mismaTienda, new Set()).some((m) =>
      m.includes("no existe en la sucursal NORTE"),
    ),
  );
  const sinOrigen = base();
  sinOrigen.Pedlogos[0]!.recodificar = 1;
  sinOrigen.Pedlogos[0]!.sucursal_logo = "";
  comprobar(
    "1 · recodificar sin sucursal de origen → rechazo",
    logotiposFueraDeSucursal(sinOrigen, new Set()).length === 1 &&
      logotiposQueHayQueLeer(sinOrigen).length === 0,
  );
  comprobar(
    "1 · un logotipo NUEVO (ref_logo) no se busca en el catálogo",
    logotiposQueHayQueLeer(conLogoNuevo()).length === 0 &&
      logotiposFueraDeSucursal(conLogoNuevo(), new Set()).length === 0,
  );
  const texto = base();
  texto.Pedlogos[0]!.logo = "LG006A";
  texto.Pedlogos[0]!.cve_logotipo = "LG006A";
  texto.Pedlogos[0]!.ruta = "1";
  comprobar(
    "1 · un texto bordado (logo = su cve_logotipo) no se busca en el catálogo",
    logotiposQueHayQueLeer(texto).length === 0 &&
      logotiposFueraDeSucursal(texto, new Set()).length === 0,
  );

  /* En el envío y en la revisión: 422 antes del EXEC. */
  const { cuenta, acceso } = armar({ logotiposDelCatalogo: async () => new Set() });
  const e = envioCon(acceso);
  const rev = await e.revisar({ json: base(), sesion: SESION });
  const env = await e.manejar({ idempotencia: "suc-real-logo-1", json: base(), sesion: SESION });
  comprobar(
    "1 · revisar y enviar: 422 «logotipo» con el mismo mensaje, sin EXEC",
    rev.status === 422 &&
      !rev.cuerpo.ok &&
      rev.cuerpo.error.tipo === "logotipo" &&
      (rev.cuerpo.error.detalles ?? []).some((d) => d.includes("LN123")) &&
      JSON.stringify(rev.cuerpo) === JSON.stringify(env.cuerpo) &&
      cuenta.execs === 0,
    JSON.stringify(rev.cuerpo),
  );
  const bueno = armar({
    logotiposDelCatalogo: async (items) =>
      new Set(items.map((x) => llaveDeLogotipo(x.logo, x.sucursal))),
  });
  const okEnv = await envioCon(bueno.acceso).manejar({
    idempotencia: "suc-real-logo-2",
    json: base(),
    sesion: SESION,
  });
  comprobar(
    "1 · el logotipo de la sucursal pasa y llega al EXEC",
    okEnv.status === 200 && bueno.cuenta.execs === 1,
    JSON.stringify(okEnv.cuerpo),
  );
}

/* ── 2 · La imagen que falló después del COMMIT se reintenta en el reenvío ── */
{
  const dir = mkdtempSync(join(tmpdir(), "pv-imagen-"));
  const registro = join(dir, "pedidos-pv.jsonl");
  const { cuenta, acceso } = armar();
  let phpVivo = false;
  const subidas: string[] = [];
  const php = (async (_u: unknown, init?: RequestInit) => {
    if (!phpVivo) return new Response("", { status: 500 });
    const f = init?.body as FormData;
    subidas.push([...f.values()].filter((v) => typeof v === "string").join("|"));
    return new Response("", { status: 200 });
  }) as typeof fetch;
  const nuevo = () =>
    crearEnvioPedidoPv({
      acceso,
      imagen: () => ({ url: "http://php-falso", simular: false }),
      fetch: php,
      registro,
      sesiones: { secreto: SECRETO },
    });
  const cuerpo = {
    idempotencia: "suc-real-imagen-1",
    json: conLogoNuevo(),
    imagenes: [{ ref_logo: "N1", jpg: JPG }],
    sesion: SESION,
  };
  const e1 = nuevo();
  const a = await e1.manejar(cuerpo);
  comprobar(
    "2 · el PHP falla: pedido 200 con la imagen en «error»",
    a.status === 200 && a.cuerpo.ok && a.cuerpo.logos[0]?.imagen === "error" && cuenta.execs === 1,
    JSON.stringify(a.cuerpo),
  );
  const b = await e1.manejar(cuerpo);
  comprobar(
    "2 · reenvío con el PHP todavía caído: repetido, sigue en «error», sin otro EXEC",
    b.cuerpo.ok && b.cuerpo.repetido && b.cuerpo.logos[0]?.imagen === "error" && cuenta.execs === 1,
  );
  const sinSesion = await e1.manejar({ ...cuerpo, sesion: undefined });
  phpVivo = true;
  const ajeno = await e1.manejar({ ...cuerpo, sesion: "no-es-una-sesion" });
  comprobar(
    "2 · un reenvío sin sesión válida no sube nada ni ve el pedido (401, sesión antes que idempotencia)",
    ajeno.status === 401 &&
      !ajeno.cuerpo.ok &&
      !/serie|folio/.test(JSON.stringify(ajeno.cuerpo)) &&
      subidas.length === 0 &&
      sinSesion.status === 401,
  );
  /* Tras reiniciar el bridge: lo guardado alcanza para reintentar. */
  const e2 = nuevo();
  const [c1, c2] = await Promise.all([e2.manejar(cuerpo), e2.manejar(cuerpo)]);
  comprobar(
    "2 · reenvío con el PHP de vuelta (y tras reiniciar): sube SÓLO esa imagen, una vez, con la clave guardada y en la sucursal del pedido",
    c1.cuerpo.ok &&
      c1.cuerpo.repetido &&
      c1.cuerpo.logos[0]?.imagen === "subida" &&
      c1.cuerpo.logos[0]?.cve_logo === "LN900" &&
      c1.cuerpo.folio === (a.cuerpo.ok ? a.cuerpo.folio : -1) &&
      c2.cuerpo.ok &&
      subidas.length === 1 &&
      subidas[0]!.includes("LN900") &&
      subidas[0]!.includes("NORTE"),
    `${JSON.stringify(c1.cuerpo)} · ${subidas.join(" ; ")}`,
  );
  comprobar("2 · el SP nunca se vuelve a ejecutar", cuenta.execs === 1, String(cuenta.execs));
  const d = await nuevo().manejar(cuerpo);
  comprobar(
    "2 · el estado nuevo queda guardado: el siguiente reenvío ya no sube nada",
    d.cuerpo.ok && d.cuerpo.logos[0]?.imagen === "subida" && subidas.length === 1,
  );
  rmSync(dir, { recursive: true, force: true });
}

/* ── 3 · «No se pudo preguntar» no es «el ERP todavía fija PRUEBAS» ───────── */
{
  const tope = async () => {
    throw new Error("Timeout: Request failed to complete in 8000ms");
  };
  let lanzo = false;
  try {
    await spConSucursalReal(tope);
  } catch {
    lanzo = true;
  }
  comprobar("3 · un tope de tiempo del SQL LANZA (antes contestaba false)", lanzo);
  lanzo = false;
  try {
    await spConSucursalReal(async () => [{ sucursal_real: null }]);
  } catch {
    lanzo = true;
  }
  comprobar("3 · una definición que no se dejó leer (NULL) también lanza", lanzo);
  comprobar(
    "3 · con respuesta: 1 = sí, 0 = no",
    (await spConSucursalReal(async () => [{ sucursal_real: 1 }])) === true &&
      (await spConSucursalReal(async () => [{ sucursal_real: 0 }])) === false,
  );
  const dirSnapshot = mkdtempSync(join(tmpdir(), "bridge-cap-"));
  const servicio = (consultor: Parameters<typeof spConSucursalReal>[0]) =>
    crearServicio({ ejecutor: new EjecutorSimulado(), simulado: false, dirSnapshot, consultor });
  const caido = await servicio(tope).capacidades();
  comprobar(
    "3 · /erp/capacidades sin respuesta del ERP → 503 y NINGÚN envioReal",
    caido.status === 503 && !("envioReal" in (caido.cuerpo as object)),
    JSON.stringify(caido),
  );
  const vivo = await servicio(async () => [{ sucursal_real: 1 }]).capacidades();
  comprobar(
    "3 · /erp/capacidades con respuesta → 200 envioReal true",
    vivo.status === 200 && (vivo.cuerpo as { envioReal?: boolean }).envioReal === true,
  );
  rmSync(dirSnapshot, { recursive: true, force: true });
  /* En el pedido: si la identidad no se pudo leer, no se decide nada (ni PRUEBAS). */
  const { cuenta, acceso } = armar({
    identidad: async () => {
      throw new Error("Timeout");
    },
  });
  let fallo = false;
  try {
    await envioCon(acceso).manejar({
      idempotencia: "suc-real-ident-1",
      json: base(),
      sesion: SESION,
    });
  } catch {
    fallo = true;
  }
  comprobar("3 · pedido con la identidad sin leer: error, sin EXEC", fallo && cuenta.execs === 0);
}

/* ── 4 · Lo que el SP rechazaría después de cobrar y firmar ───────────────── */
{
  /* Sucursal sin serie 'L' (SP :155-163). */
  const sinSerieL = { ...TODO_BIEN, sucursalConSerieDeLogotipos: false };
  const a = armar({}, sinSerieL);
  const nuevoLogo = await envioCon(a.acceso).revisar({ json: conLogoNuevo(), sesion: SESION });
  comprobar(
    "4 · sucursal sin serie de logotipos + logotipo nuevo → 403 «sucursal» que lo explica",
    nuevoLogo.status === 403 &&
      !nuevoLogo.cuerpo.ok &&
      nuevoLogo.cuerpo.error.tipo === "sucursal" &&
      nuevoLogo.cuerpo.error.mensaje.includes("serie de logotipos"),
    JSON.stringify(nuevoLogo.cuerpo),
  );
  const recod = base();
  recod.Pedlogos[0]!.recodificar = 1;
  recod.Pedlogos[0]!.sucursal_logo = "ACAPULCO";
  const rRecod = await envioCon(a.acceso).revisar({ json: recod, sesion: SESION });
  comprobar("4 · sin serie de logotipos + recodificación → 403", rRecod.status === 403);
  const rExistente = await envioCon(a.acceso).revisar({ json: base(), sesion: SESION });
  comprobar(
    "4 · sin serie de logotipos pero con un logotipo que ya es de la sucursal → pasa",
    rExistente.status === 200,
    JSON.stringify(rExistente.cuerpo),
  );

  /* JBARRIOS y DISTPEDIDOS sólo son vendedores en MATRIZ y PRUEBAS (SP :200-209). */
  const conAgente = (agente: string, sucursal: string) => {
    const j = base();
    j.general.agente = agente;
    j.general.cve_sucursal = sucursal;
    return j;
  };
  const b = armar({}, TODO_BIEN);
  const eB = envioCon(b.acceso);
  const jb = await eB.revisar({ json: conAgente("JBARRIOS", "NORTE"), sesion: SESION });
  const dp = await eB.revisar({ json: conAgente("distpedidos", "NORTE"), sesion: SESION });
  comprobar(
    "4 · JBARRIOS o DISTPEDIDOS como vendedor en NORTE → 403 «sesion» que manda a «Atiende»",
    jb.status === 403 &&
      !jb.cuerpo.ok &&
      jb.cuerpo.error.tipo === "sesion" &&
      jb.cuerpo.error.mensaje.includes("Atiende") &&
      dp.status === 403,
    JSON.stringify(jb.cuerpo),
  );
  const enMatriz = await eB.revisar({ json: conAgente("JBARRIOS", "MATRIZ"), sesion: SESION });
  comprobar(
    "4 · JBARRIOS en MATRIZ → pasa",
    enMatriz.status === 200,
    JSON.stringify(enMatriz.cuerpo),
  );

  /* Descontinuado sin existencia en ALM PT (SP :320-326). */
  const dos = base();
  dos.PedidoPartidas.push({
    ...dos.PedidoPartidas[0]!,
    cant_tienda: 2,
    cant_almpt: 4,
    num_part: "002",
  });
  comprobar(
    "4 · lo solicitado a ALM PT se suma por SKU (clave + talla) con cant_almpt",
    JSON.stringify(pedidoAlAlmacen(dos)) ===
      JSON.stringify([{ sku: "CACSML0A2238C34", solicitado: 10 }]),
    JSON.stringify(pedidoAlAlmacen(dos)),
  );
  let preguntado: unknown = null;
  const c = armar({
    descontinuadosSinExistencia: async (items) => {
      preguntado = items;
      return [{ sku: "CACSML0A2238C34", solicitado: 6, disponible: 2 }];
    },
  });
  const eC = envioCon(c.acceso);
  const rev = await eC.revisar({ json: base(), sesion: SESION });
  const env = await eC.manejar({ idempotencia: "suc-real-desc-1", json: base(), sesion: SESION });
  comprobar(
    "4 · descontinuado sin existencia: revisar y enviar dan el MISMO 422 «existencia» con el SKU, sin EXEC",
    rev.status === 422 &&
      !rev.cuerpo.ok &&
      rev.cuerpo.error.tipo === "existencia" &&
      (rev.cuerpo.error.detalles ?? []).some(
        (d) => d.includes("CACSML0A2238C34") && d.includes("hay 2"),
      ) &&
      JSON.stringify(rev.cuerpo) === JSON.stringify(env.cuerpo) &&
      c.cuenta.execs === 0 &&
      JSON.stringify(preguntado) === JSON.stringify([{ sku: "CACSML0A2238C34", solicitado: 6 }]),
    JSON.stringify(rev.cuerpo),
  );
}

/* ── 5 · El pedido dudoso se resuelve leyendo pvpedidos ───────────────────── */
{
  const dir = mkdtempSync(join(tmpdir(), "pv-dudoso-"));
  const corte = () =>
    Object.assign(new Error("Connection lost"), { name: "RequestError", code: "ECONNRESET" });
  let enElErp: PedidoEncontrado[] = [];
  let leer: "bien" | "falla" = "bien";
  let execs = 0;
  let cortar = true;
  let buscado: unknown = null;
  const acceso: AccesoPedidoPv = {
    precios: async () => PRECIOS,
    identidad: async () => TODO_BIEN,
    pedidosRecientes: async (b) => {
      buscado = b;
      if (leer === "falla") throw new Error("Timeout");
      return enElErp;
    },
    ejecutar: async () => {
      execs++;
      if (cortar) throw corte();
      return { serie: "LN", folio: 777, mapa: new Map() };
    },
  };
  const hace = (ms: number) => new Date(Date.now() - ms).toISOString();
  const enCurso = (llave: string, ms: number) =>
    JSON.stringify({
      al: hace(ms),
      idempotencia: llave,
      enCurso: true,
      sucursal: "NORTE",
      qgenera: "VENDEDORA1",
      cve_cte: "CLIENTE1",
      total: 2711.96,
    }) + "\n";
  const cuerpo = (llave: string) => ({ idempotencia: llave, json: base(), sesion: SESION });

  /* a) Recién cortado y sin rastro: todavía no se libera. */
  const regA = join(dir, "a.jsonl");
  const eA = envioCon(acceso, regA);
  const a1 = await eA.manejar(cuerpo("suc-real-dudoso-a"));
  comprobar("5 · corte a media ejecución → 502 «dudoso»", a1.status === 502 && execs === 1);
  const a2 = await eA.manejar(cuerpo("suc-real-dudoso-a"));
  comprobar(
    "5 · reenvío inmediato sin rastro en pvpedidos: sigue dudoso (409), sin otro EXEC",
    a2.status === 409 && execs === 1,
    `${a2.status} ${execs}`,
  );
  comprobar(
    "5 · se busca por sucursal, quien captura y cliente del EXEC anotado",
    JSON.stringify({ ...(buscado as object), segundos: 0 }) ===
      JSON.stringify({
        sucursal: "NORTE",
        qgenera: "VENDEDORA1",
        cve_cte: "CLIENTE1",
        segundos: 0,
      }),
    JSON.stringify(buscado),
  );

  /* b) Aparece exactamente uno con su total: la llave se cierra con ese folio. */
  enElErp = [{ serie: "LN", folio: 4321, total: 2711.96 }];
  const b1 = await eA.manejar(cuerpo("suc-real-dudoso-a"));
  comprobar(
    "5 · exactamente un pedido con ese total → 200 con su serie y folio, marcado «resueltoPorLectura», sin EXEC",
    b1.status === 200 &&
      b1.cuerpo.ok &&
      b1.cuerpo.serie === "LN" &&
      b1.cuerpo.folio === 4321 &&
      b1.cuerpo.resueltoPorLectura === true &&
      execs === 1,
    JSON.stringify(b1.cuerpo),
  );
  const b2 = await envioCon(acceso, regA).manejar(cuerpo("suc-real-dudoso-a"));
  comprobar(
    "5 · queda guardado: tras reiniciar es un repetido con ese folio",
    b2.cuerpo.ok && b2.cuerpo.repetido && b2.cuerpo.folio === 4321 && execs === 1,
  );

  /* c) Lo que NO resuelve: varios, total distinto, lectura caída, o el pedido
   *    que este bridge ya tiene por hecho con otra llave. */
  const viejo = ESPERA_PARA_LIBERAR_DUDOSO_MS + 60_000;
  const sigueDudoso = async (
    nombre: string,
    que: PedidoEncontrado[],
    modo: "bien" | "falla" = "bien",
  ) => {
    const reg = join(dir, `${nombre}.jsonl`);
    writeFileSync(reg, enCurso(`suc-real-dudoso-${nombre}`, viejo));
    enElErp = que;
    leer = modo;
    const antes = execs;
    const r = await envioCon(acceso, reg).manejar(cuerpo(`suc-real-dudoso-${nombre}`));
    leer = "bien";
    return r.status === 409 && execs === antes;
  };
  comprobar(
    "5 · dos pedidos posibles → sigue dudoso",
    await sigueDudoso("dos", [
      { serie: "LN", folio: 1, total: 2711.96 },
      { serie: "LN", folio: 2, total: 2711.96 },
    ]),
  );
  comprobar(
    "5 · uno solo pero con otro total → sigue dudoso (ni se cierra ni se libera)",
    await sigueDudoso("total", [{ serie: "LN", folio: 3, total: 999 }]),
  );
  comprobar("5 · no se pudo leer → sigue dudoso", await sigueDudoso("caida", [], "falla"));
  {
    const reg = join(dir, "sin-datos.jsonl");
    writeFileSync(
      reg,
      JSON.stringify({ al: hace(viejo), idempotencia: "suc-real-dudoso-viejo", enCurso: true }) +
        "\n",
    );
    enElErp = [];
    const antes = execs;
    const r = await envioCon(acceso, reg).manejar(cuerpo("suc-real-dudoso-viejo"));
    comprobar(
      "5 · un «en curso» de antes (sin datos para buscarlo) sigue dudoso",
      r.status === 409 && execs === antes,
    );
  }
  {
    /* El 4321 ya es de la llave «a»: no puede cerrar otra llave dudosa. */
    const reg = regA;
    writeFileSync(reg, readFileSync(reg, "utf8") + enCurso("suc-real-dudoso-otra", 5_000));
    enElErp = [{ serie: "LN", folio: 4321, total: 2711.96 }];
    const antes = execs;
    const r = await envioCon(acceso, reg).manejar(cuerpo("suc-real-dudoso-otra"));
    comprobar(
      "5 · el pedido que ya es de otra llave no cierra ésta (y aún no pasa el margen: dudoso)",
      r.status === 409 && execs === antes,
      JSON.stringify(r.cuerpo),
    );
  }

  /* d) Sin rastro y pasado el margen: se libera y ESTE reenvío se manda. */
  {
    const reg = join(dir, "libre.jsonl");
    writeFileSync(reg, enCurso("suc-real-dudoso-libre", viejo));
    enElErp = [];
    cortar = false;
    const antes = execs;
    const e = envioCon(acceso, reg);
    const r = await e.manejar(cuerpo("suc-real-dudoso-libre"));
    comprobar(
      "5 · ninguno y ya pasó el margen → se libera y se manda (un EXEC), sin marca de lectura",
      r.status === 200 &&
        r.cuerpo.ok &&
        r.cuerpo.folio === 777 &&
        !r.cuerpo.resueltoPorLectura &&
        execs === antes + 1,
      JSON.stringify(r.cuerpo),
    );
    const otra = await envioCon(acceso, reg).manejar(cuerpo("suc-real-dudoso-libre"));
    comprobar(
      "5 · y tras reiniciar es un repetido, sin otro EXEC",
      otra.cuerpo.ok && otra.cuerpo.repetido && execs === antes + 1,
    );
  }
  rmSync(dir, { recursive: true, force: true });
}

/* ── 6 · Sin poder anotar «en curso» no se ejecuta ────────────────────────── */
{
  const dir = mkdtempSync(join(tmpdir(), "pv-bitacora-"));
  /* La carpeta del registro es un ARCHIVO: no se puede crear ni escribir. */
  writeFileSync(join(dir, "estorbo"), "x");
  const { cuenta, acceso } = armar();
  const r = await envioCon(acceso, join(dir, "estorbo", "pedidos-pv.jsonl")).manejar({
    idempotencia: "suc-real-bitacora-1",
    json: base(),
    sesion: SESION,
  });
  comprobar(
    "6 · pedidos-pv.jsonl no se puede escribir → 503 con mensaje claro y NINGÚN EXEC",
    r.status === 503 &&
      !r.cuerpo.ok &&
      r.cuerpo.error.mensaje.includes("bitácora") &&
      r.cuerpo.error.mensaje.includes("No se guardó nada") &&
      cuenta.execs === 0,
    JSON.stringify(r.cuerpo),
  );
  rmSync(dir, { recursive: true, force: true });
}

/* ── 7 · El ensayo del buzón autoriza como el envío real ──────────────────── */
{
  const { acceso } = armar({
    clasificacion: async () => ({ prioridad: 0, distribuidorAutorizado: false }),
    logotiposDelCatalogo: async (items) =>
      new Set(items.map((x) => llaveDeLogotipo(x.logo, x.sucursal))),
    descontinuadosSinExistencia: async () => [],
    pedidosRecientes: async () => [],
  });
  const ens = accesoDeEnsayo(acceso);
  comprobar(
    "7 · el acceso de ensayo trae las LECTURAS del real (identidad, listas, logotipos, descontinuados) y no la del dudoso",
    !!ens.identidad &&
      !!ens.clasificacion &&
      !!ens.logotiposDelCatalogo &&
      !!ens.descontinuadosSinExistencia &&
      !ens.pedidosRecientes,
  );
  const resultadoDe = async (cuerpo: unknown, real: AccesoPedidoPv | null, sesiones: boolean) => {
    const datos = new Map<string, string>();
    const listas = new Map<string, string[]>([[LLAVE_COLA, ["ensayo-suc-real-1"]]]);
    datos.set(
      llaveDeEnvio("ensayo-suc-real-1"),
      JSON.stringify(nuevoRegistro("ensayo-suc-real-1", cuerpo, new Date())),
    );
    const redis = {
      async lmove(o: string, d: string) {
        const v = listas.get(o)?.pop();
        if (v === undefined) return null;
        listas.set(d, [v, ...(listas.get(d) ?? [])]);
        return v;
      },
      async lrange(k: string) {
        return [...(listas.get(k) ?? [])];
      },
      async lrem() {
        return 1;
      },
      async rpush() {
        return 1;
      },
      async get(k: string) {
        return datos.get(k) ?? null;
      },
      async set(k: string, v: string) {
        datos.set(k, v);
        return "OK";
      },
    };
    await procesarUno({
      redis: redis as never,
      envio: null,
      accesoReal: real,
      ensayo: true,
      bridgeSimulado: !real,
      ...(sesiones ? { sesiones: { secreto: SECRETO } } : {}),
      log: () => {},
    });
    return leerRegistro(datos.get(llaveDeEnvio("ensayo-suc-real-1")) ?? null);
  };
  const cuerpo = { idempotencia: "ensayo-suc-real-1", json: base(), imagenes: [], sesion: SESION };
  const conSql = await resultadoDe(cuerpo, acceso, true);
  comprobar(
    "7 · ensayo con SQL: un pedido de NORTE con sesión queda «ensayo» (antes: sólo PRUEBAS)",
    conSql?.estado === "ensayo",
    JSON.stringify(conSql?.resultado),
  );
  const sinSql = await resultadoDe(cuerpo, null, true);
  comprobar(
    "7 · ensayo sin SQL: la sucursal real también pasa (no escribe nada)",
    sinSql?.estado === "ensayo",
    JSON.stringify(sinSql?.resultado),
  );
  const sinSesion = await resultadoDe({ ...cuerpo, sesion: undefined }, acceso, true);
  comprobar(
    "7 · ensayo: sin sesión firmada sigue sin pasar",
    sinSesion?.estado === "error",
    JSON.stringify(sinSesion?.resultado),
  );
  const { cuenta: real, acceso: accesoReal } = armar();
  const sinIdentidad: AccesoPedidoPv = {
    precios: accesoReal.precios,
    ejecutar: accesoReal.ejecutar,
  };
  const rReal = await envioCon(sinIdentidad).manejar({
    idempotencia: "suc-real-sin-identidad",
    json: base(),
    sesion: SESION,
  });
  comprobar(
    "7 · fuera del ensayo, sin a quién preguntarle la identidad sigue valiendo sólo PRUEBAS",
    rReal.status === 403 && real.execs === 0,
  );
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
if (fallas) process.exit(1);
