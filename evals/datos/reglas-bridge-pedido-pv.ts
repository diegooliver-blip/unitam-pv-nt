import { errorDePhp } from "../../bridge/logotipos-imagen";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  crearEnvioPedidoPv,
  errorDelSpEsSeguro,
  diferenciasDeMontos,
  llavePrecio,
  preciosQueHacenFalta,
  validarSucursal,
  JsonPedidoPvZ,
  listasNoPermitidas,
  type AccesoPedidoPv,
  type JsonPedidoPv,
} from "../../bridge/pedido-pv";

/* POST /erp/pedido-pv · lo que se revisa ANTES de tocar el ERP: forma,
 * sucursal y montos contra IV00108; idempotencia e imágenes con un acceso
 * falso. Ninguna prueba ejecuta el SP real. Precios del 2026-10-12 (PB 10559). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const base = (): JsonPedidoPv => ({
  general: {
    cve_sucursal: "PRUEBAS",
    cve_cte: "CLIENTE1",
    agente: "JBARRIOS",
    qgenera: "JBARRIOS",
  },
  logotipos: [{ ref_logo: "N1", descripcion: "LOGO DE EJEMPLO", hilos: [] }],
  pedidoEnc: {
    mc: "N",
    plazo: "CONTADO",
    subtotal: 2475.83,
    iva: 396.1328,
    total: 2871.96,
    id_direccion: "BO",
    cve_lp: "MENUDEO",
    cve_iva: "16",
    monto_apartado: 1435.98,
    fechaent: "20261014",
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
    {
      clave: "DIGITALIZACIO",
      talla: "N",
      cantidad: 1,
      preciou: 137.93,
      iva: 22.0688,
      total: 137.93,
      cve_lp: "MENUDEO",
      cant_tienda: 1,
      cant_almpt: 0,
      num_part: "002",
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
      ref_logo: "N1",
      logo: null,
      cve_posic: "A0",
      cve_linea: "08",
      cve_sublinea: "03",
      cve_logotipo: "LG001C",
      cve_gpo_gp: "PT_CAMISA",
      num_part: "001",
    },
  ],
});

const PRECIOS = new Map([
  [llavePrecio("CACSML0A2238C34", "MENUDEO"), 335.34],
  [llavePrecio("DIGITALIZACION", "MENUDEO"), 137.93],
  [llavePrecio("LG001C", "MENUDEO"), 54.31],
]);

/* Sucursal */
comprobar("PRUEBAS pasa", validarSucursal(base()) === null);
const norte = base();
norte.general.cve_sucursal = "NORTE";
comprobar("NORTE → 403 sucursal", validarSucursal(norte)?.status === 403);

/* Precios que se leen: DIGITALIZACIO + N = DIGITALIZACION */
const faltan = preciosQueHacenFalta(base()).map((p) => p.articulo);
comprobar(
  "artículos a leer: modelo+talla y la clave del tamaño",
  ["CACSML0A2238C34", "DIGITALIZACION", "LG001C"].every((a) => faltan.includes(a)),
  faltan.join(","),
);

/* Montos */
comprobar(
  "el pedido bueno cuadra",
  diferenciasDeMontos(base(), PRECIOS).length === 0,
  diferenciasDeMontos(base(), PRECIOS).join(" | "),
);
/* IVA de la sucursal que viaja (Diego, 2026-12-07; antes 16 % fijo). */
const frontera = base();
frontera.general.cve_sucursal = "TIJUANA";
comprobar(
  "TIJUANA con IVA al 16 % → no cuadra (el ERP le tiene 8 %)",
  diferenciasDeMontos(frontera, PRECIOS).some((d) => d.startsWith("pedidoEnc.iva")) &&
    diferenciasDeMontos(frontera, PRECIOS).some((d) => d.startsWith("pedidoEnc.cve_iva")),
  diferenciasDeMontos(frontera, PRECIOS).join(" | "),
);
frontera.pedidoEnc.cve_iva = "8";
frontera.pedidoEnc.iva = 198.0664;
frontera.pedidoEnc.total = 2673.9;
frontera.pedidoEnc.monto_apartado = 1336.95;
frontera.PedidoPartidas[0]!.iva = 160.9632;
frontera.PedidoPartidas[1]!.iva = 11.0344;
frontera.Pedlogos[0]!.iva = 26.0688;
comprobar(
  "TIJUANA con IVA al 8 % y cve_iva «8» → cuadra",
  diferenciasDeMontos(frontera, PRECIOS).length === 0,
  diferenciasDeMontos(frontera, PRECIOS).join(" | "),
);
const tasaEquivocada = base();
tasaEquivocada.pedidoEnc.cve_iva = "8";
comprobar(
  "PRUEBAS con cve_iva «8» → no cuadra (le toca «16»)",
  diferenciasDeMontos(tasaEquivocada, PRECIOS).some((d) => d.startsWith("pedidoEnc.cve_iva")),
);
const caro = base();
caro.PedidoPartidas[0]!.preciou = 300;
caro.PedidoPartidas[0]!.total = 1800;
caro.PedidoPartidas[0]!.iva = 288;
comprobar(
  "precio distinto al de IV00108 → diferencia",
  diferenciasDeMontos(caro, PRECIOS).some((d) => d.includes("cuesta 335.34")),
);
const malTotal = base();
malTotal.Pedlogos[0]!.total = 300;
comprobar(
  "total ≠ cantidad × precio → diferencia",
  diferenciasDeMontos(malTotal, PRECIOS).some((d) => d.startsWith("Pedlogos[0]: total")),
);
const malIva = base();
malIva.pedidoEnc.iva = 100;
comprobar(
  "IVA del encabezado ≠ 16 % → diferencia",
  diferenciasDeMontos(malIva, PRECIOS).some((d) => d.startsWith("pedidoEnc.iva")),
);
const sinPrecio = base();
sinPrecio.PedidoPartidas[0]!.cve_lp = "MAYOREO";
comprobar(
  "sin precio en esa lista → diferencia",
  diferenciasDeMontos(sinPrecio, PRECIOS).some((d) => d.includes("no tiene precio")),
);

/* El envío completo con un acceso falso */
let ejecuciones = 0;
let jsonEjecutado = "";
const acceso: AccesoPedidoPv = {
  precios: async () => PRECIOS,
  ejecutar: async (json) => {
    ejecuciones++;
    jsonEjecutado = json;
    await new Promise((r) => setTimeout(r, 20));
    return { serie: "PB", folio: 10560, mapa: new Map([["N1", "PB409"]]) };
  },
};
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]).toString("base64");
const envio = crearEnvioPedidoPv({
  acceso,
  imagen: () => ({ url: "http://no-se-usa", simular: true }),
  registro: null,
});

const cuerpo = {
  idempotencia: "prueba-0001",
  json: base(),
  imagenes: [{ ref_logo: "N1", jpg: JPG }],
};
const [a, b] = await Promise.all([envio.manejar(cuerpo), envio.manejar(cuerpo)]);
comprobar("dos llamadas simultáneas: un solo EXEC", ejecuciones === 1, String(ejecuciones));
comprobar(
  "responde serie, folio largo y la clave del logotipo",
  a.cuerpo.ok &&
    a.cuerpo.folioLargo === "000000000010560" &&
    a.cuerpo.logos[0]?.cve_logo === "PB409",
  JSON.stringify(a.cuerpo),
);
comprobar(
  "con simulación la imagen se reporta «simulada»",
  a.cuerpo.ok && a.cuerpo.logos[0]?.imagen === "simulada",
);
comprobar(
  "tieneImagen = 1 viaja al SP cuando hay JPG",
  JSON.parse(jsonEjecutado).logotipos[0].tieneImagen === 1,
);
comprobar("la segunda trae el mismo folio", b.cuerpo.ok && b.cuerpo.folio === 10560);
const c = await envio.manejar(cuerpo);
comprobar(
  "reintento: repetido sin otro EXEC",
  c.cuerpo.ok && c.cuerpo.repetido && ejecuciones === 1,
);

/* LA REVISIÓN SIN ESCRITURA (bitácora 4-dic-2026, CIE-02): `revisar` corre lo
 * mismo que el envío revisa y NUNCA llega a `acceso.ejecutar`. */
{
  const antes = ejecuciones;
  const bien = await envio.revisar({ json: base() });
  comprobar(
    "revisar: pedido correcto → 200 revisado, sin folio y sin EXEC",
    bien.status === 200 &&
      bien.cuerpo.ok &&
      bien.cuerpo.revisado === true &&
      !("folio" in bien.cuerpo) &&
      ejecuciones === antes,
    JSON.stringify(bien.cuerpo),
  );
  const malo = base();
  malo.PedidoPartidas[0]!.cve_lp = "MAYOREO";
  const rechazo = await envio.revisar({ json: malo });
  const elEnvio = await envio.manejar({
    idempotencia: "prueba-revisar-1",
    json: malo,
    imagenes: [],
  });
  comprobar(
    "revisar: sin precio en la lista → el MISMO 422 «montos» y causas que el envío, sin EXEC",
    rechazo.status === 422 &&
      !rechazo.cuerpo.ok &&
      rechazo.cuerpo.error.tipo === "montos" &&
      (rechazo.cuerpo.error.detalles ?? []).some((d) => d.includes("no tiene precio")) &&
      JSON.stringify(rechazo.cuerpo) === JSON.stringify(elEnvio.cuerpo) &&
      ejecuciones === antes,
    JSON.stringify(rechazo.cuerpo),
  );
  const deForma = await envio.revisar({ json: { ...base(), PedidoPartidas: [] } });
  comprobar(
    "revisar: forma rota → 400 «validacion», sin EXEC",
    deForma.status === 400 &&
      !deForma.cuerpo.ok &&
      deForma.cuerpo.error.tipo === "validacion" &&
      ejecuciones === antes,
  );
  const otraSuc = base();
  otraSuc.general.cve_sucursal = "NORTE";
  const rSuc = await envio.revisar({ json: otraSuc });
  comprobar("revisar: otra sucursal → 403, sin EXEC", rSuc.status === 403 && ejecuciones === antes);
  /* Con un acceso cuyo `ejecutar` revienta: la revisión ni se entera. */
  let tocado = false;
  const soloLectura = crearEnvioPedidoPv({
    acceso: {
      precios: async () => PRECIOS,
      ejecutar: async () => {
        tocado = true;
        throw new Error("la revisión no debe ejecutar el SP");
      },
    },
    imagen: () => {
      tocado = true;
      throw new Error("la revisión no debe tocar imágenes");
    },
    registro: null,
  });
  const r = await soloLectura.revisar({
    json: base(),
    idempotencia: "prueba-revisar-2",
    imagenes: [{ ref_logo: "N1", jpg: JPG }],
    clienteNuevo: { cualquier: "cosa" },
  });
  comprobar(
    /* 2026-12-30: antes aprobaba (200) un alta imposible y se caía ya cobrado. */
    "revisar: ni SP ni imágenes aunque el cuerpo los traiga, y un alta que no se puede dar se rechaza ahí",
    r.status === 400 && !r.cuerpo.ok && r.cuerpo.error.tipo === "cliente" && !tocado,
  );
  const luego = await soloLectura.manejar({
    idempotencia: "prueba-revisar-2",
    json: base(),
    imagenes: [],
  });
  comprobar(
    "revisar no gasta la idempotencia: el envío posterior sí intenta el EXEC",
    tocado && !luego.cuerpo.ok,
    JSON.stringify(luego.cuerpo),
  );
}

const sinImg = await envio.manejar({ ...cuerpo, idempotencia: "prueba-0002", imagenes: [] });
comprobar(
  "sin JPG: tieneImagen 0 e imagen «sin-imagen»",
  sinImg.cuerpo.ok &&
    sinImg.cuerpo.logos[0]?.imagen === "sin-imagen" &&
    JSON.parse(jsonEjecutado).logotipos[0].tieneImagen === 0,
);

const r403 = await envio.manejar({ ...cuerpo, idempotencia: "prueba-0003", json: norte });
comprobar("NORTE no llega al EXEC", r403.status === 403 && ejecuciones === 2);
const r422 = await envio.manejar({ ...cuerpo, idempotencia: "prueba-0004", json: caro });
comprobar("montos malos: 422 sin EXEC", r422.status === 422 && ejecuciones === 2);
const r400 = await envio.manejar({ idempotencia: "x" });
comprobar("forma mala: 400", r400.status === 400);

/* Subida real (fetch falso) sólo con simular=false; un error no tumba el pedido. */
const conFetch = crearEnvioPedidoPv({
  acceso,
  imagen: () => ({ url: "http://php-falso", simular: false }),
  fetch: (async () => new Response("", { status: 500 })) as typeof fetch,
  registro: null,
});
const err = await conFetch.manejar({ ...cuerpo, idempotencia: "prueba-0005" });
comprobar(
  "PHP responde 500: pedido 200 con imagen «error»",
  err.status === 200 && err.cuerpo.ok && err.cuerpo.logos[0]?.imagen === "error",
  JSON.stringify(err.cuerpo),
);

/* cant_tienda / cant_almpt nunca null y suman la cantidad (Diego, 2026-10-13). */
{
  comprobar("el pedido base pasa la forma", JsonPedidoPvZ.safeParse(base()).success);
  const conNull = base();
  (conNull.PedidoPartidas[0] as { cant_tienda: number | null }).cant_tienda = null;
  comprobar("cant_tienda null: no pasa la forma", !JsonPedidoPvZ.safeParse(conNull).success);
  const noSuma = base();
  noSuma.PedidoPartidas[0]!.cant_almpt = 1;
  comprobar(
    "tienda + ALM PT distinto de la cantidad: no pasa",
    !JsonPedidoPvZ.safeParse(noSuma).success,
  );
}

/* El PHP contesta 200 con un Warning cuando no guarda el archivo (PB409, 2026-10-13). */
const avisoReal =
  "<br />\n<b>Warning</b>:  rename(): Cannot rename a file across wrapper types in <b>C:\\inetpub\\wwwroot\\ServiciosPHP\\SolicitudLogotipos.php</b> on line <b>53</b><br />";
comprobar(
  "imagen: un Warning de PHP con HTTP 200 es fallo",
  (errorDePhp(avisoReal) ?? "").startsWith("Warning: rename(): Cannot rename"),
  String(errorDePhp(avisoReal)),
);
comprobar("imagen: cuerpo vacío no es fallo", errorDePhp("") === null);

/* Error ambiguo del EXEC (corte tras el COMMIT del SP): no se reintenta solo. */
{
  comprobar(
    "SQL rechazó la petición (EREQUEST): seguro reintentar",
    errorDelSpEsSeguro({ name: "RequestError", code: "EREQUEST" }),
  );
  comprobar("sin conexión: seguro reintentar", errorDelSpEsSeguro({ name: "ConnectionError" }));
  comprobar(
    "corte o tope a media ejecución: dudoso",
    !errorDelSpEsSeguro({ name: "RequestError", code: "ECONNRESET" }) &&
      !errorDelSpEsSeguro({ name: "RequestError", code: "ETIMEOUT" }) &&
      !errorDelSpEsSeguro(new Error("Usp_InsPedidoPv no regresó serie y folio")),
  );
  const dir = mkdtempSync(join(tmpdir(), "pedidos-pv-"));
  const registro = join(dir, "pedidos-pv.jsonl");
  let execs = 0;
  let modo: "corte" | "rechazo" = "corte";
  const cortado: AccesoPedidoPv = {
    precios: async () => PRECIOS,
    ejecutar: async () => {
      execs++;
      if (modo === "corte")
        throw Object.assign(new Error("Connection lost"), {
          name: "RequestError",
          code: "ECONNRESET",
        });
      throw Object.assign(new Error("RAISERROR"), { name: "RequestError", code: "EREQUEST" });
    },
  };
  const img = () => ({ url: "http://no-se-usa", simular: true });
  const e1 = crearEnvioPedidoPv({ acceso: cortado, imagen: img, registro });
  const c1 = { ...cuerpo, idempotencia: "prueba-dudosa-01" };
  const x1 = await e1.manejar(c1);
  comprobar(
    "corte a media ejecución: 502 «dudoso»",
    x1.status === 502 && !x1.cuerpo.ok && x1.cuerpo.error.tipo === "dudoso",
    JSON.stringify(x1.cuerpo),
  );
  const x2 = await e1.manejar(c1);
  comprobar(
    "reintento de un dudoso: 409 sin otro EXEC",
    x2.status === 409 && execs === 1,
    `${x2.status} ${execs}`,
  );
  const e2 = crearEnvioPedidoPv({ acceso: cortado, imagen: img, registro });
  const x3 = await e2.manejar(c1);
  comprobar(
    "tras reiniciar el bridge sigue dudoso: sin otro EXEC",
    x3.status === 409 && execs === 1,
  );
  comprobar(
    "el registro anota «en curso» antes del EXEC",
    readFileSync(registro, "utf8").includes('"enCurso":true'),
  );
  modo = "rechazo";
  const c2 = { ...cuerpo, idempotencia: "prueba-rechazo-01" };
  await e2.manejar(c2);
  const x4 = await e2.manejar(c2);
  comprobar(
    "rechazo del SQL: se puede reintentar (dos EXEC)",
    x4.status === 502 && !x4.cuerpo.ok && x4.cuerpo.error.tipo === "sql" && execs === 3,
  );
  const e3 = crearEnvioPedidoPv({ acceso: cortado, imagen: img, registro });
  await e3.manejar(c2);
  comprobar("rechazo del SQL tras reiniciar: no queda bloqueado", execs === 4);
  rmSync(dir, { recursive: true, force: true });
}
/* Las listas del cliente también se revisan en el bridge (auditoría 2026-11-12):
 * el buzón no revisa nada y antes un cuerpo a mano cobraba DISTRIBUIDOR a un
 * cliente de mostrador con el precio correcto de esa lista. */
{
  const mostrador = { prioridad: 0, distribuidorAutorizado: false };
  const distribuidor = { prioridad: 20, distribuidorAutorizado: true };
  comprobar(
    "listas: MENUDEO a un cliente de mostrador pasa",
    listasNoPermitidas(base(), mostrador).length === 0,
  );
  const dist = base();
  dist.PedidoPartidas[0]!.cve_lp = "DISTRIBUID";
  comprobar(
    "listas: DISTRIBUIDOR en la prenda de un cliente de mostrador no pasa",
    listasNoPermitidas(dist, mostrador).some((m) => m.includes("DISTRIBUID")),
  );
  comprobar(
    "listas: DISTRIBUIDOR a un cliente de prioridad 20 pasa",
    listasNoPermitidas(dist, distribuidor).length === 0,
  );
  const may = base();
  may.Pedlogos[0]!.cve_lp = "MAYOREO";
  comprobar(
    "listas: MAYOREO en el bordado de un cliente de mostrador no pasa",
    listasNoPermitidas(may, mostrador).some((m) => m.includes("bordado")),
  );
  const rara = base();
  rara.pedidoEnc.cve_lp = "EMPLEADO";
  comprobar(
    "listas: una lista que la plataforma no conoce no pasa (no cae a MENUDEO)",
    listasNoPermitidas(rara, distribuidor).some((m) => m.includes("EMPLEADO")),
  );
  let exec = 0;
  const conListas = crearEnvioPedidoPv({
    acceso: {
      precios: async () =>
        new Map([...PRECIOS].map(([k, v]) => [k.replace("|MENUDEO", "|DISTRIBUID"), v])),
      clasificacion: async () => mostrador,
      ejecutar: async () => {
        exec++;
        return { serie: "PB", folio: 1, mapa: new Map() };
      },
    },
    imagen: () => ({ url: "http://no-se-usa", simular: true }),
    registro: null,
  });
  const todoDist = base();
  todoDist.pedidoEnc.cve_lp = "DISTRIBUID";
  todoDist.PedidoPartidas.forEach((x) => (x.cve_lp = "DISTRIBUID"));
  todoDist.Pedlogos.forEach((x) => (x.cve_lp = "DISTRIBUID"));
  const rL = await conListas.manejar({
    idempotencia: "prueba-listas",
    json: todoDist,
    imagenes: [],
  });
  comprobar(
    "envío: lista no permitida → 422 y ningún EXEC",
    rL.status === 422 && !rL.cuerpo.ok && rL.cuerpo.error.tipo === "montos" && exec === 0,
    JSON.stringify(rL.cuerpo),
  );
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
if (fallas) process.exit(1);
