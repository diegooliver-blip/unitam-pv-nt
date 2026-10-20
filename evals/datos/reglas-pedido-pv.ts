import { anticipoDe } from "@/lib/anticipo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  ELECCION_INICIAL,
  type Entrega,
  type Opciones,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import type { EntradaDelAlta } from "@/lib/alta-nt/armar";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { cargosDe, SIN_COSTO_POR_AHORA } from "@/lib/calculo";
import { bloqueaElEnvio, JsonPedidoPvZ } from "@/lib/erp/pedido-pv/tipos";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";

/* INTEGRACIÓN · EL JSON COMPLETO DE `Usp_InsPedidoPv` (armar.ts): pedido
 * sintético levantado por el servidor → JSON válido contra el Zod, pendientes
 * esperados y sumas. Fixture de reglas-pedido-pv-partidas:
 * PARTIDAS DE `Usp_InsPedidoPv` (pvpedmod + pvPedKitLog + pvpeddigit), armadas
 * desde lo que guardó el servidor por el mismo camino que reglas-erp-pedido-nt:
 * BAISTCBA6830U en tallas 40 (16), 44 (3) y 46 (10), un logo en 0803Y1 (posición de bata; antes 0803ÑB, de chamarra). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const MODELO = "BAISTCBA6830U";
const POS = "0803Y1";
const OPCIONES: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const ENTREGA: Entrega = {
  tipo: "TIENDA",
  calle: "",
  numExt: "",
  numInt: "",
  colonia: "",
  codigoPostal: "",
  municipio: "",
  estado: "",
  atencionA: "",
  telefono: "",
  paqueteria: "TIENDA",
  fechaEntrega: "2026-12-24",
  fechaAceptada: true,
};

function renglon(talla: string, cantidad: number, arteNuevo: boolean): RenglonTalla {
  return {
    sku: `${MODELO}-${talla}`,
    talla,
    cantidad,
    precio: precioOficialDe(MODELO, talla, "MENUDEO"),
    manga: "Original",
    recorte: false,
    elecciones: {
      [POS]: {
        ...ELECCION_INICIAL,
        logo: arteNuevo ? "ARTE-CLIENTE" : "LG-PRUEBA",
        logoNombre: arteNuevo ? "data:image/png;base64,iVBORw0KGgo=" : "LOGO DE PRUEBA",
        arteDelCliente: arteNuevo,
        tamano: "chico",
        tipo: "Bordado dry action",
        texto: { ...TEXTO_INICIAL },
        generado: true,
      },
    },
  };
}

function partida(arteNuevo: boolean, express = false): Partida {
  return {
    id: "par1",
    grupo: "par1",
    modelo: MODELO,
    descripcion: "PRENDA REAL",
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: "MENUDEO",
    mc: false,
    express,
    costoCintas: 0,
    renglones: [
      renglon("40", 16, arteNuevo),
      renglon("44", 3, arteNuevo),
      renglon("46", 10, arteNuevo),
    ],
  };
}

async function registroDe(arteNuevo: boolean, express = false) {
  const enc = {
    cliente: "CLIENTE DE PRUEBA",
    clienteClave: "C000123",
    rfc: "",
    correo: "",
    telefono: "8331234567",
    ordenCompra: "OC-77",
    agente: "AGENTE PRUEBA",
    sucursal: "EJERCITO",
    lista: "MENUDEO" as const,
    condicionPago: "CONTADO",
    tipoDocumento: "BO",
    montoApartado: 0,
    registrado: true,
    regimenFiscal: "",
    usoCfdi: "",
    tipoPersona: "",
  };
  const partidas = [partida(arteNuevo, express)];
  const tablet = calcularTotales(partidas, OPCIONES, enc.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const sol = SolicitudLevantarPedido.parse(
    await armarSolicitud(
      {
        encabezado: enc,
        opciones: OPCIONES,
        partidas,
        entrega: ENTREGA,
        observaciones: "",
        pagos: [
          {
            id: "p0",
            clave: "EF",
            importe: anticipoDe(tablet.total).montoMinimo,
            referencia: "",
            autorizacion: "",
          },
        ],
        firma: "data:image/png;base64,iVBORw0KGgo=",
        evidencia: {
          folioProvisional: "EV000000000000001",
          sha256Preview: "SIN_SIMULADOR",
          sha256Posicion: HEX("a"),
          sha256Params: HEX("b"),
          params: "{}",
          payload: "{}",
          timestampCliente: "2026-09-27T12:00:00.000Z",
          hashCortoPosicion: "aaaaaaaa",
          hashCortoParams: "bbbbbbbb",
          avisos: [],
        },
        consentimiento: {
          texto: "Acepto el diseño.",
          version: "v1",
          aceptadoEn: "2026-09-27T11:59:00.000Z",
        },
        totalMostrado: tablet.total,
      },
      crypto.randomUUID(),
    ),
  );
  const repos = repositoriosEnMemoria();
  const res = await levantarCon(sol, repos, {
    requestId: "req",
    usuarioId: null,
    ahora: new Date("2026-09-27T12:00:00Z"),
  });
  comprobar(
    "el servidor levantó el pedido",
    res.ok === true,
    res.ok ? "" : JSON.stringify(res).slice(0, 400),
  );
  return (await repos.pedidos.porLlave(sol.llaveIdempotencia))!;
}

const ex = (tienda: number) => ({ tienda, almacen: 100 });
const existencias = { [`${MODELO}40`]: ex(5), [`${MODELO}44`]: ex(100), [`${MODELO}46`]: ex(100) };
const sumaDe = (j: ReturnType<typeof armarPedidoPv>["json"]) =>
  Math.round(
    (j.PedidoPartidas.reduce((a, x) => a + (x.total ?? 0), 0) +
      j.Pedlogos.reduce((a, k) => a + (k.total ?? 0), 0)) *
      100,
  ) / 100;

console.log("\n— 1. Logo existente, con existencias de ALM PT —");
{
  const reg = await registroDe(false);
  const llave = llaveDeLogo(reg.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
  const r = armarPedidoPv({ registro: reg, claves: { [llave]: "LN0042" } }, { existencias });
  comprobar("el JSON cumple la estructura de salida", JsonPedidoPvZ.safeParse(r.json).success);
  comprobar(
    "las 5 secciones del ejemplo de Diego, en su orden",
    Object.keys(r.json).join(",") === "general,logotipos,pedidoEnc,PedidoPartidas,Pedlogos",
  );
  comprobar(
    "pedidoEnc con las llaves del ejemplo, en su orden",
    Object.keys(r.json.pedidoEnc).join(",") ===
      "mc,plazo,subtotal,iva,total,id_direccion,cve_lp,cve_iva,monto_apartado,fechaent,cve_entrega",
  );
  comprobar(
    "PedidoPartidas y Pedlogos con las llaves del ejemplo",
    Object.keys(r.json.PedidoPartidas[0]!).join(",") ===
      "clave,talla,cantidad,preciou,iva,total,cve_lp,cant_tienda,cant_almpt,num_part" &&
      Object.keys(r.json.Pedlogos[0]!).join(",") ===
        "clave,cantidad,cve_lp,preciou,total,iva,ref_logo,logo,cve_posic,cve_linea,cve_sublinea,cve_logotipo,cve_gpo_gp,num_part",
  );
  comprobar("PRUEBAS en general", r.json.general.cve_sucursal === "PRUEBAS");
  comprobar("cve_iva «16» (IVA fijo)", r.json.pedidoEnc.cve_iva === "16");
  comprobar("id_direccion BO: hay logotipo, sin cinta", r.json.pedidoEnc.id_direccion === "BO");
  comprobar(
    "iva y total por renglón (total × 0.16 a 4 decimales, como el ejemplo 335.34 → 53.6544)",
    r.json.PedidoPartidas.every(
      (x) =>
        x.preciou != null &&
        x.total === Math.round(x.cantidad * x.preciou * 100) / 100 &&
        x.iva === Math.round(x.total * 0.16 * 1e4) / 1e4,
    ),
  );
  comprobar(
    "cve_gpo_gp = clase de la prenda",
    r.json.Pedlogos.every((k) => /^PT_/.test(k.cve_gpo_gp ?? "")),
  );
  comprobar(
    "fechaent yyyymmdd o pendiente de captura",
    r.json.pedidoEnc.fechaent === null
      ? r.pendientes.some((p) => p.campo === "pedidoEnc.fechaent" && p.tipo === "captura")
      : /^\d{8}$/.test(r.json.pedidoEnc.fechaent),
  );
  comprobar(
    "cve_entrega: en PRUEBAS sale «01» ENTREGA INMEDIATA por omisión (Diego, 2026-10-12)",
    r.json.pedidoEnc.cve_entrega === "01" &&
      !r.pendientes.some((p) => p.campo === "pedidoEnc.cve_entrega"),
  );
  comprobar(
    "Σ PedidoPartidas + Σ Pedlogos = subtotal",
    Math.abs(sumaDe(r.json) - r.json.pedidoEnc.subtotal) < 0.011,
    `${sumaDe(r.json)} vs ${r.json.pedidoEnc.subtotal}`,
  );
  comprobar(
    "sin pendiente de subtotal",
    !r.pendientes.some((p) => p.campo === "pedidoEnc.subtotal"),
  );
  comprobar(
    "ningún pendiente con nombre de tabla viejo",
    !r.pendientes.some((p) => /^(pvcatlogotipos|pvpedidos|pvpedmod|pvPedKitLog)/.test(p.campo)),
  );
  comprobar(
    "cant_tienda + cant_almpt = cantidad; con logotipo todo a ALM PT",
    r.json.PedidoPartidas.every((x) => x.cant_tienda === 0 && x.cant_almpt === x.cantidad),
    JSON.stringify(r.json.PedidoPartidas.map((x) => [x.cant_tienda, x.cant_almpt])),
  );
  comprobar(
    "logo existente: ya no es pendiente (el SP lo toma desde el 2026-10-12)",
    !r.pendientes.some((p) => p.campo === "Pedlogos.logo"),
  );
  comprobar(
    "logo existente: su clave del NT viaja en Pedlogos.logo y ref_logo va null",
    r.json.Pedlogos.some((k) => /^LN/.test(k.logo ?? "") && k.ref_logo === null),
    JSON.stringify(r.json.Pedlogos.map((k) => [k.ref_logo, k.logo])),
  );
  comprobar(
    "listo para enviar sólo depende de captura + plataforma (sistemas/erp son avisos)",
    r.listoParaEnviar === !r.pendientes.some(bloqueaElEnvio),
  );
  comprobar(
    "tipo: el logo existente ya no deja aviso de Sistemas",
    r.pendientes.find((p) => p.campo === "Pedlogos.logo") === undefined,
  );
  comprobar(
    "todo pendiente trae su tipo",
    r.pendientes.every((p) => ["captura", "sistemas", "erp", "plataforma"].includes(p.tipo)),
  );
}

console.log("\n— 2. El ERP no respondió la existencia —");
{
  const reg = await registroDe(false);
  const r = armarPedidoPv(
    { registro: reg },
    { existencias: null, motivoSinExistencias: "el ERP no respondió (prueba)" },
  );
  comprobar(
    "sin existencias: nunca null — todo a ALM PT (cant_tienda 0) y aviso del ERP",
    r.json.PedidoPartidas.filter((x) => x.clave !== "DIGITALIZACIO").every(
      (x) => x.cant_tienda === 0 && x.cant_almpt === x.cantidad,
    ) &&
      r.pendientes.some(
        (p) =>
          p.motivo === "el ERP no respondió (prueba)" && p.campo === "PedidoPartidas.cant_tienda",
      ),
  );
}

console.log("\n— 3. Arte nuevo: ref_logo del kit ligado a pvcatlogotipos —");
{
  const reg = await registroDe(true);
  const b = reg.solicitud.partidas[0]!.renglones[0]!.bordados[0]!;
  const alta: EntradaDelAlta = {
    descripcion: "Logo de prueba",
    cliente: { clave: "C000123", esMostrador: false },
    sucursal: "PRUEBAS",
    usuario: "JBARRIOS",
    tecnica: "Bordado",
    tipo: 1,
    anchoCm: 5.75,
    altoCm: 5.6,
    aro: 1,
    vertices: [],
    segmentos: [],
    hilos: [{ clave: "1160", nombre: "", rgb: [0, 0, 0] }] as EntradaDelAlta["hilos"],
    hilosDeCatalogoDemo: false,
    claveTamano: "LG001A",
    celular: "833 123 4567",
    correo: "compras@empresa-ejemplo.com",
    imagen: null,
    tela: { cve_tipotela: "TEALG100BORUARE", art: "BLCSML0A2238D" },
    llaveDeLogo: llaveDeLogo(b),
  };
  const con = armarPedidoPv({ registro: reg, altas: [alta] }, { existencias });
  /* Ver la salida completa: MOSTRAR_JSON=1 npx tsx evals/datos/reglas-pedido-pv.ts */
  if (process.env["MOSTRAR_JSON"]) console.log(JSON.stringify(con.json, null, 2));
  const refs = new Set(con.json.logotipos.map((l) => l.ref_logo));
  comprobar(
    "cada ref_logo de Pedlogos está en logotipos",
    con.json.Pedlogos.length > 0 &&
      con.json.Pedlogos.every((k) => k.ref_logo != null && refs.has(k.ref_logo)),
  );
  const l0 = con.json.logotipos[0]!;
  comprobar(
    "logotipo como el ejemplo: autorizacion objeto, hilos con num texto",
    Object.keys(l0).join(",") ===
      "ref_logo,descripcion,ancho,alto,tamano,cve_tamano,codigo_digit,cve_tipotela,num_hilos,tipo_logo,ITEMNMBR,autorizacion,hilos,tieneImagen" &&
      !Array.isArray(l0.autorizacion) &&
      l0.autorizacion.Celular === "8331234567" &&
      l0.hilos.every((h) => typeof h.num === "string"),
    JSON.stringify(l0),
  );
  comprobar(
    "sin pendiente de ref_logo huérfano",
    !con.pendientes.some((p) => /no está en pvcatlogotipos/.test(p.motivo)),
  );
  comprobar("el JSON con alta cumple el Zod", JsonPedidoPvZ.safeParse(con.json).success);
  const sin = armarPedidoPv({ registro: reg }, { existencias });
  comprobar(
    "sin el alta, el ref_logo huérfano es pendiente",
    sin.pendientes.some(
      (p) => p.campo === "Pedlogos.ref_logo" && /no está en pvcatlogotipos/.test(p.motivo),
    ),
  );
}

console.log("\n— 4. Express: sin SKU real en el ERP, pendiente; la suma cuadra —");
{
  const reg = await registroDe(false, true);
  const r = armarPedidoPv({ registro: reg }, { existencias });
  const cargo = r.pendientes.find((p) => p.campo === "PedidoPartidas.cargo");
  /* Diego 2026-10-08: express y recorte sin cobro hasta que exista artículo en el ERP. */
  comprobar("el express sin costo no genera pendiente de cargo", !cargo, cargo?.motivo);
  comprobar(
    "el express sigue siendo dato de la partida, con monto $0 y su leyenda",
    cargosDe(partida(false, true)).some(
      (c) =>
        /Pedido Fast/.test(c.concepto) && c.monto === 0 && c.concepto.includes(SIN_COSTO_POR_AHORA),
    ),
  );
  comprobar(
    "ningún renglón de PedidoPartidas inventa un SKU de express",
    r.json.PedidoPartidas.every((x) => !/EXPRES/i.test(x.clave)),
  );
  comprobar(
    "subtotal = Σ renglones + cargo sin SKU (la suma de armar.ts cuadra)",
    !r.pendientes.some((p) => p.campo === "pedidoEnc.subtotal" && p.motivo.startsWith("Σ")),
  );
  comprobar(
    "el subtotal ya no avisa de «cargos (express, recorte, digitalización)» en bloque",
    !r.pendientes.some(
      (p) => p.campo === "pedidoEnc.subtotal" && /digitalización\)/.test(p.motivo),
    ),
  );
}

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
