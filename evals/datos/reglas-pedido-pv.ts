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
import { precioDeLogotipoEnErp } from "@/lib/erp/precios-de-logotipo";
import type { EntradaDelAlta } from "@/lib/alta-nt/armar";
import {
  armarPedidoPv,
  cortesDelSp,
  equipoGenDelPedido,
  fechaDiasHabiles,
  observacionesComoElNt,
} from "@/lib/erp/pedido-pv/armar";
import { aLlavesDelSp, deLlavesDelSp } from "@/lib/erp/pedido-pv/llaves-del-sp";
import { camposDelErp } from "../../bridge/logotipos-imagen";
import { diferenciasDeMontos, JsonPedidoPvZ as JsonDelBridgeZ } from "../../bridge/pedido-pv";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { cargosDe, OBSERVACIONES_DEFAULT, SIN_COSTO_POR_AHORA } from "@/lib/calculo";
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
  return registroCon({ partidas: [partida(arteNuevo, express)] });
}

async function registroCon(o: {
  partidas: Partida[];
  entrega?: Entrega;
  observaciones?: string;
  clienteClave?: string;
  sucursal?: string;
}) {
  const enc = {
    cliente: "CLIENTE DE PRUEBA",
    clienteClave: o.clienteClave ?? "C000123",
    rfc: "",
    correo: "",
    telefono: "8331234567",
    ordenCompra: "OC-77",
    agente: "AGENTE PRUEBA",
    sucursal: o.sucursal ?? "EJERCITO",
    lista: "MENUDEO" as const,
    condicionPago: "CONTADO",
    tipoDocumento: "BO",
    montoApartado: 0,
    registrado: true,
    factura: false,
    regimenFiscal: "",
    usoCfdi: "",
    tipoPersona: "",
  };
  const partidas = o.partidas;
  const tablet = calcularTotales(partidas, OPCIONES, enc.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const sol = SolicitudLevantarPedido.parse(
    await armarSolicitud(
      {
        encabezado: enc,
        opciones: OPCIONES,
        partidas,
        entrega: o.entrega ?? ENTREGA,
        observaciones: o.observaciones ?? "",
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
    Object.keys(r.json).join(",") ===
      "general,logotipos,pedidoEnc,PedidoPartidas,Pedlogos,PedidoObserv,PedidoNombres,PedidoNombresPartidas,PedidoDigit",
  );
  comprobar(
    "pedidoEnc con las llaves del ejemplo, en su orden",
    Object.keys(r.json.pedidoEnc).join(",") ===
      "mc,plazo,subtotal,iva,total,id_direccion,cve_lp,cve_iva,monto_apartado,fechaent,cve_entrega,super_fast,id_origen,id_prospecto,equipo_gen",
  );
  comprobar(
    "pedidoEnc.id_prospecto = 0, como el escritorio (spu_Pedidos_Ins_Upd :985), nunca null",
    r.json.pedidoEnc.id_prospecto === 0,
  );
  comprobar(
    "pedidoEnc.equipo_gen: sin equipo viaja vacío, no inventado",
    r.json.pedidoEnc.equipo_gen === "",
  );
  {
    const conEquipo = armarPedidoPv(
      { registro: reg, claves: { [llave]: "LN0042" } },
      { existencias, equipoGen: "  servidor-de-mostrador-con-nombre-largo.unitam.local " },
    );
    comprobar(
      "pedidoEnc.equipo_gen: el equipo que da quien llama, recortado a los 25 de pvpedidos.EquipoGen",
      conEquipo.json.pedidoEnc.equipo_gen === "servidor-de-mostrador-con" &&
        equipoGenDelPedido(null) === "" &&
        JsonPedidoPvZ.safeParse(conEquipo.json).success,
    );
    const sp = aLlavesDelSp(conEquipo.json)["pedidoEnc"] as Record<string, unknown>;
    comprobar(
      "al SP viajan como idProspecto y equipoGen (v4.7); la v4.6 los ignora",
      sp["idProspecto"] === 0 && sp["equipoGen"] === "servidor-de-mostrador-con",
    );
  }
  comprobar(
    "pedidoEnc.id_origen = 6 («PvIA» en pv_cat_origenes): el ERP sabe que vino de la plataforma",
    r.json.pedidoEnc.id_origen === 6,
  );
  comprobar(
    "PedidoPartidas y Pedlogos con las llaves del ejemplo",
    Object.keys(r.json.PedidoPartidas[0]!).join(",") ===
      "clave,talla,cantidad,preciou,iva,total,cve_lp,cant_tienda,cant_almpt,num_part" &&
      Object.keys(r.json.Pedlogos[0]!).join(",") ===
        "clave,cantidad,cve_lp,preciou,total,iva,ref_logo,logo,cve_posic,cve_linea,cve_sublinea,cve_logotipo,cve_gpo_gp,num_part,recodificar,sucursal_logo,ruta",
  );
  comprobar("PRUEBAS en general", r.json.general.cve_sucursal === "PRUEBAS");
  comprobar("cve_iva «16»: la tasa de la sucursal del pedido", r.json.pedidoEnc.cve_iva === "16");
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
      "ref_logo,descripcion,ancho,alto,tamano,cve_tamano,codigo_digit,cve_tipotela,num_hilos,tipo_logo,ITEMNMBR,contorno,autorizacion,hilos,observacion,tieneImagen" &&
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
  /* PB454 (entrenamiento, 2026-10-27): el kit cobraba Mediano (LG001C) y el
   * alta decía «Grande» con LG001A. El alta dice el escalón COBRADO. */
  const med = armarPedidoPv(
    { registro: reg, altas: [{ ...alta, anchoCm: 20.2, altoCm: 23, tamanoCobrado: "mediano" }] },
    { existencias },
  ).json.logotipos[0]!;
  comprobar(
    "el alta dice el escalón cobrado: Mediano · LG001C, aunque la medida diga otro",
    med.tamano === "Mediano" && med.cve_tamano === "LG001C",
    `${med.tamano} · ${med.cve_tamano}`,
  );
  const sin = armarPedidoPv({ registro: reg }, { existencias });
  comprobar(
    "sin el alta, el ref_logo huérfano es pendiente",
    sin.pendientes.some(
      (p) => p.campo === "Pedlogos.ref_logo" && /no está en pvcatlogotipos/.test(p.motivo),
    ),
  );
}

console.log("\n— 3b. Listas mezcladas: el encabezado lleva la del pedido (NT vivo) —");
{
  const reg = await registroDe(false);
  const r0 = reg.calculado.renglones[0]!;
  const mezcla = {
    ...reg,
    calculado: {
      ...reg.calculado,
      renglones: [...reg.calculado.renglones, { ...r0, lista: "DISTRIBUIDOR" as typeof r0.lista }],
    },
  };
  const r = armarPedidoPv({ registro: mezcla }, { existencias });
  comprobar(
    "prendas en MENUDEO y DISTRIBUIDOR: pedidoEnc.cve_lp = la lista del pedido, sin pendiente",
    r.json.pedidoEnc.cve_lp === "MENUDEO" &&
      !r.pendientes.some((p) => p.campo === "pvpedidos.cve_lp"),
    String(r.json.pedidoEnc.cve_lp),
  );
}

{
  const reg = await registroDe(false);
  const todas = {
    ...reg,
    calculado: {
      ...reg.calculado,
      renglones: reg.calculado.renglones.map((r) => ({
        ...r,
        lista: "DISTRIBUIDOR" as typeof r.lista,
      })),
    },
  };
  const r = armarPedidoPv({ registro: todas }, { existencias });
  comprobar(
    "todas las prendas en DISTRIBUIDOR: el encabezado sigue en la lista del pedido (NT: 2,459 de 2,494)",
    r.json.pedidoEnc.cve_lp === "MENUDEO",
    String(r.json.pedidoEnc.cve_lp),
  );
}

console.log("\n— 4. Express: sin SKU real en el ERP, pendiente; la suma cuadra —");
{
  const reg = await registroDe(false, true);
  const r = armarPedidoPv({ registro: reg }, { existencias });
  const cargo = r.pendientes.find((p) => p.campo === "PedidoPartidas.cargo");
  /* Diego 2026-10-08: express y recorte sin cobro hasta que exista artículo en el ERP. */
  comprobar("el express sin costo no genera pendiente de cargo", !cargo, cargo?.motivo);
  /* 2026-11-24 · El Fast ya no es cargo de la partida: lo cobra el PEDIDO
   * (`cargoFastDelPedido`, eval reglas-cobro-fast-y-lista). */
  comprobar(
    "el express ya no es cargo de la partida (lo cobra el pedido)",
    !cargosDe(partida(false, true)).some((c) => /Super Fast/.test(c.concepto)),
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

console.log(
  "\n— 5. SP v4: un pedido como el de Diego (recodificado + nuevo por QR + SuperFast + observaciones + texto + digit) —",
);
{
  /* CACSMLPK1679C 42/44 (5+5), como el JSON de Diego del 21-oct: LY24569A de
   * REYNOSA recodificado en 0803O2, logo nuevo subido por QR en 0803OO y un
   * texto en 0803Q9. SuperFast marcado, observaciones y sin fecha capturada. */
  const M = "CACSMLPK1679C";
  const REC = {
    deSucursal: "REYNOSA",
    cveLogo: "LY24569A",
    observacion: "Recodificación de LY24569A de sucursal REYNOSA",
  };
  const ren = (talla: string): RenglonTalla => ({
    sku: `${M}-${talla}`,
    talla,
    cantidad: 5,
    precio: precioOficialDe(M, talla, "MENUDEO"),
    manga: "Original",
    recorte: false,
    elecciones: {
      "0803O2": {
        ...ELECCION_INICIAL,
        logo: "LY24569A",
        logoNombre: "LOGO DE REYNOSA",
        tamano: "chico",
        texto: { ...TEXTO_INICIAL },
        generado: true,
        recodificar: REC,
        nota: "Centrado con el del otro lado",
      },
      "0803OO": {
        ...ELECCION_INICIAL,
        logo: "ARTE-CLIENTE",
        logoNombre: "data:image/png;base64,iVBORw0KGgo=",
        arteDelCliente: true,
        tamano: "chico",
        texto: { ...TEXTO_INICIAL },
        generado: true,
        nota: "Un dedo arriba de la bolsa",
      },
      "0803Q9": {
        ...ELECCION_INICIAL,
        modo: "texto",
        texto: { ...TEXTO_INICIAL, texto: "DIEGO RUIZ", hiloClave: "1018", tipoLetra: "14" },
        generado: true,
      },
    },
  });
  const par: Partida = {
    ...partida(false, true),
    id: "parD",
    grupo: "parD",
    modelo: M,
    renglones: [ren("42"), ren("44")],
  };
  const OBS = "Entregar en bolsa con el nombre del cliente";
  const reg = await registroCon({
    partidas: [par],
    entrega: { ...ENTREGA, fechaEntrega: "" },
    observaciones: OBS,
    clienteClave: "CLIENTEPRUEBA",
  });
  const bNuevo = reg.solicitud.partidas[0]!.renglones[0]!.bordados.find(
    (b) => b.posicion === "0803OO",
  )!;
  const alta: EntradaDelAlta = {
    descripcion: "LOGOTIPO DE PRUEBA",
    cliente: { clave: "CLIENTEPRUEBA", esMostrador: false },
    sucursal: "PRUEBAS",
    usuario: "JBARRIOS",
    tecnica: "Bordado dry action",
    tipo: 1,
    anchoCm: 8.2,
    altoCm: 6.0,
    aro: 1,
    vertices: [],
    segmentos: [],
    hilos: [
      { clave: "1018", nombre: "", rgb: [0, 0, 0] },
      { clave: "1160", nombre: "", rgb: [255, 255, 255] },
    ] as EntradaDelAlta["hilos"],
    hilosDeCatalogoDemo: false,
    claveTamano: "LG001A",
    celular: "8330000000",
    correo: "",
    observacion: "Logo subido por QR",
    imagen: {
      mime: "image/jpeg",
      base64: "/9j/2wBDAP//2Q==",
      anchoPx: 350,
      altoPx: 256,
      origen: { anchoPx: 1200, altoPx: 878 },
    },
    tela: { cve_tipotela: "TEALG100BORUARE", art: "BLCSML0A2238D" },
    llaveDeLogo: llaveDeLogo(bNuevo),
  };
  const HOY = new Date("2026-10-21T18:00:00Z"); // miércoles 21-oct, 12:00 en Tampico
  const r = armarPedidoPv({ registro: reg, altas: [alta] }, { existencias: null, hoy: HOY });
  const j = r.json;
  type Fila = Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- el JSON del SP se lee por llave
  const sp = aLlavesDelSp(j) as Record<string, any>;
  comprobar(
    "cumple el Zod de salida",
    JsonPedidoPvZ.safeParse(j).success,
    JsonPedidoPvZ.safeParse(j)
      .error?.issues.slice(0, 3)
      .map((i) => i.path.join(".") + " " + i.message)
      .join("; "),
  );
  comprobar(
    "pasa la forma del bridge (no le quita los nodos v4)",
    (() => {
      const b = JsonDelBridgeZ.safeParse(j);
      return (
        b.success &&
        !!b.data.PedidoObserv &&
        /* La recodificación es gratis (Diego 24-nov): sólo el logo nuevo. */
        b.data.PedidoDigit?.length === 1 &&
        b.data.PedidoNombres?.length === 1 &&
        b.data.PedidoNombresPartidas?.length === 2 &&
        b.data.Pedlogos.some((k) => k.recodificar === 1)
      );
    })(),
    JSON.stringify(
      JsonDelBridgeZ.safeParse(j)
        .error?.issues.slice(0, 3)
        .map((i) => [i.path.join("."), i.message]),
    ),
  );

  /* §1 SuperFast */
  comprobar("pedidoEnc.superFast = 'S' (partida marcada)", sp["pedidoEnc"].superFast === "S");
  /* fechaEnt */
  comprobar(
    "fechaEnt sin captura = plazo real de Diego: Super Fast con bordado, mié 21-oct + 3 hábiles = lun 26-oct",
    sp["pedidoEnc"].fechaEnt === "20261026" && sp["pedidoEnc"].cveEntrega === "01",
    sp["pedidoEnc"].fechaEnt,
  );
  comprobar(
    "días hábiles: un viernes con 2 días da el lunes",
    fechaDiasHabiles(new Date("2026-10-23T18:00:00Z"), 2) === "20261026",
  );
  comprobar(
    "días hábiles: un sábado con 1 día da el lunes",
    fechaDiasHabiles(new Date("2026-10-24T18:00:00Z"), 1) === "20261026",
  );
  comprobar(
    "ya no hay pendiente de fechaent",
    !r.pendientes.some((p) => p.campo === "pedidoEnc.fechaent"),
  );
  /* §2 pedidoObserv */
  const ob = sp["pedidoObserv"];
  comprobar(
    "pedidoObserv con las llaves del contrato v4",
    Object.keys(ob).join(",") ===
      "observaciones,dirEntrega,codigoPostal,dDireccion1,dDireccion2,dNumExterior,dNumInterior,dCiudad,dColonia,dEstado,telefono,celular,atencionA,idPaqueteria,sucursal,recogerEnSucursal,fletesCalculados",
    Object.keys(ob).join(","),
  );
  comprobar(
    "pedidoObserv.observaciones = las de 5.x + la nota del taller del logo existente",
    ob.observaciones.startsWith(OBS) &&
      /Taller CACSMLPK1679C 0803O2 \(LY24569A\): Centrado con el del otro lado/.test(
        ob.observaciones,
      ),
    ob.observaciones,
  );
  /* COMO EL NT (pvpedobserv real, 23-oct): un renglón, primero lo capturado
   * (la leyenda), luego una línea en blanco y las notas; renglones CRLF. */
  comprobar(
    "pedidoObserv.observaciones: lo capturado, línea en blanco (CRLF) y la nota del estudio, como el NT",
    ob.observaciones ===
      `${OBS}\r\n\r\nTaller CACSMLPK1679C 0803O2 (LY24569A): Centrado con el del otro lado`,
    JSON.stringify(ob.observaciones),
  );
  const leyenda = OBSERVACIONES_DEFAULT.replace(/\n/g, "\r\n");
  comprobar(
    "si la vendedora borró la leyenda pero hay nota del estudio, la leyenda va primero (el SP sólo la pone si llega vacío)",
    observacionesComoElNt("  ", ["Taller X 0803O2 (LN1): nota"]) ===
      `${leyenda}\r\n\r\nTaller X 0803O2 (LN1): nota`,
  );
  comprobar(
    "sin observaciones ni notas: null (el SP pone la leyenda)",
    observacionesComoElNt("", []) === null,
  );
  comprobar(
    "la leyenda de la tablet (LF) llega con CRLF, como en 1 660 de 1 680 pedidos reales de MO",
    observacionesComoElNt(OBSERVACIONES_DEFAULT, []) === leyenda,
  );
  /* Riesgos de corte del SP, validados en el armado (Sistemas, 23-oct). */
  const cortes = cortesDelSp({
    general: { agente: "AGENTE-DE-MAS-DE-15" },
    logotipos: [{ ref_logo: "REF-DE-11-C" }],
    pedidoEnc: { cve_iva: "160", cve_entrega: "ABC" },
  });
  comprobar(
    "agente > 15, refLogo > 10, cveIva > 2 y cveEntrega > 2 quedan como pendiente que bloquea",
    cortes.map((c) => c.campo).join(",") ===
      "general.agente,logotipos.ref_logo,pedidoEnc.cve_iva,pedidoEnc.cve_entrega" &&
      cortes.every((c) => bloqueaElEnvio(c)),
    JSON.stringify(cortes),
  );
  comprobar("el pedido de 5.x no rebasa ningún ancho del SP", cortesDelSp(r.json).length === 0);
  comprobar(
    "en tienda: idPaqueteria 3, recogerEnSucursal 'S', sin domicilio",
    ob.idPaqueteria === 3 &&
      ob.recogerEnSucursal === "S" &&
      ob.dirEntrega === null &&
      ob.dDireccion1 === null,
  );
  /* §3 pedidoNombres */
  const n0 = sp["pedidoNombres"][0];
  /* Un renglón de pvpednombre por NOMBRE DISTINTO, como el NT (N- 110606 y
   * N- 110656 NORTE): «DIEGO RUIZ» en dos tallas es UN nombre, «0001». */
  comprobar(
    "pedidoNombres: un renglón por nombre distinto, color y letra del ERP, num_part de 4 como el NT",
    sp["pedidoNombres"].length === 1 &&
      n0.num_part === "0001" &&
      n0.nombre === "DIEGO RUIZ" &&
      n0.cveColorn === "17" &&
      n0.cveLetran === "14" &&
      n0.depto === "" &&
      n0.cveColord === "",
    JSON.stringify(sp["pedidoNombres"]),
  );
  /* v4.3 pedidoNombresPartidas → pvpednommod (spu_Pedidos_Ins_Upd :1264-1305) */
  const nm = sp["pedidoNombresPartidas"] as Fila[];
  const modsConTexto = sp["pedidoPartidas"].filter(
    (x: Fila) => x.clave === "CACSMLPK1679C",
  ) as Fila[];
  comprobar(
    "pedidoNombresPartidas: el nombre 0001 ligado a cada talla de su partida, cantidad = piezas",
    nm.length === modsConTexto.length &&
      nm.every(
        (x) =>
          x.num_part === "0001" &&
          x.mc === "N" &&
          modsConTexto.some(
            (m) =>
              m.num_part === x.kit &&
              m.clave === x.clave &&
              m.talla === x.talla &&
              m.cantidad === x.cantidad,
          ),
      ) &&
      Object.keys(nm[0] ?? {}).join(",") === "num_part,kit,clave,talla,cantidad,mc",
    JSON.stringify(nm),
  );
  comprobar(
    "Σ cantidad de pedidoNombresPartidas = piezas del pedidoLogos del texto",
    nm.reduce((a, x) => a + Number(x.cantidad), 0) ===
      sp["pedidoLogos"]
        .filter((k: Fila) => k.cveLogotipo === "LG006A")
        .reduce((a: number, k: Fila) => a + Number(k.cantidad), 0),
  );
  /* §4 pedidoDigit */
  const dg = sp["pedidoDigit"];
  const pDigit = sp["pedidoPartidas"].find((x: Fila) => x.clave === "DIGITALIZACIO");
  const digits = sp["pedidoPartidas"].filter((x: Fila) => x.clave === "DIGITALIZACIO");
  comprobar(
    "pedidoDigit liga la partida DIGITALIZACIO con el refLogo del logo nuevo",
    pDigit &&
      dg[0].num_part === pDigit.num_part &&
      dg[0].refLogo === sp["logotipos"][0].refLogo &&
      dg[0].logo === null,
    JSON.stringify(dg),
  );
  /* RECODIFICACIÓN GRATIS SIEMPRE (Diego, 2026-11-24; sustituye el cobro como
   * digitalización del 16-oct): ni partida DIGITALIZACIO ni pedidoDigit para
   * el logo recodificado; el kit la sigue pidiendo con recodificar 1. */
  comprobar(
    "la recodificación es gratis: la partida DIGITALIZACIO sólo cuenta el logo nuevo y pedidoDigit no lleva el recodificado",
    digits.length === 1 &&
      Number(digits[0].cantidad) === 1 &&
      Number(digits[0].cantTienda) === 1 &&
      dg.length === 1 &&
      !dg.some((x: Fila) => x.logo === "LY24569A") &&
      sp["pedidoLogos"].some((k: Fila) => k.recodificar === 1),
    JSON.stringify(dg),
  );
  /* SUPER FAST (Diego 24-nov) dentro del precio unitario, como el NT. */
  comprobar(
    "Fast: la digitalización viaja a 137.93 + 43.10 = 181.03 (pvPrecioSF IdTamano 9)",
    Number(digits[0].precioU ?? digits[0].preciou) === 181.03,
    JSON.stringify(digits[0]),
  );
  comprobar(
    "Fast: cada bordado de logotipo viaja a su IV00108 + 34.48; el texto LG006A, a precio de lista",
    sp["pedidoLogos"]
      .filter((k: Fila) => !/^LG00[67]A$/.test(String(k.cveLogotipo)))
      .every(
        (k: Fila) =>
          Math.abs(
            Number(k.precioU ?? k.preciou) -
              (precioDeLogotipoEnErp(k.cveLogotipo, k.cveLp) ?? NaN) -
              34.48,
          ) < 0.005,
      ) &&
      sp["pedidoLogos"]
        .filter((k: Fila) => k.cveLogotipo === "LG006A")
        .every(
          (k: Fila) =>
            Math.abs(
              Number(k.precioU ?? k.preciou) - (precioDeLogotipoEnErp("LG006A", k.cveLp) ?? NaN),
            ) < 0.005,
        ),
    JSON.stringify(
      sp["pedidoLogos"].map((k: Fila) => [k.cveLogotipo, k.cveLp, k.precioU ?? k.preciou]),
    ),
  );
  comprobar(
    "Σ partidas + Σ logos = subtotal (Fast dentro de los precios, recodificación $0)",
    !r.pendientes.some((p) => p.campo === "pedidoEnc.subtotal" || p.campo === "pvPedKitLog.total"),
    JSON.stringify(r.pendientes.filter((p) => /subtotal|total/.test(p.campo))),
  );
  /* §5 observación del logo */
  comprobar(
    "logotipos[].observacion = la del alta + la nota para el taller de su bordado",
    sp["logotipos"][0].observacion === "Logo subido por QR\r\nUn dedo arriba de la bolsa",
    sp["logotipos"][0].observacion,
  );
  comprobar("logo nuevo por QR: tieneImagen 1", sp["logotipos"][0].tieneImagen === 1);
  /* §6 recodificación */
  const rec = sp["pedidoLogos"].filter((k: Fila) => k.logo === "LY24569A");
  const nuevo = sp["pedidoLogos"].filter((k: Fila) => k.refLogo);
  comprobar(
    "pedidoLogos: el de REYNOSA va con recodificar 1 y sucursalLogo REYNOSA",
    rec.length === 1 &&
      rec[0].recodificar === 1 &&
      rec[0].sucursalLogo === "REYNOSA" &&
      rec[0].cvePosic === "O2",
    JSON.stringify(rec),
  );
  /* El texto bordado viaja con su cobro como en el NT (pvpedkitlog de N- 110656
   * NORTE, 2026-10-21): logo = cve_logotipo = LG006A, ruta = renglones. */
  const txt = sp["pedidoLogos"].filter((k: Fila) => k.cveLogotipo === "LG006A");
  comprobar(
    "pedidoLogos: el texto «DIEGO RUIZ» es LG006A en 0803Q9, ruta 1, 10 × 31.90",
    txt.length === 1 &&
      txt[0].logo === "LG006A" &&
      txt[0].refLogo === null &&
      txt[0].ruta === "1" &&
      `${txt[0].cveLinea}${txt[0].cveSublinea}${txt[0].cvePosic}` === "0803Q9" &&
      txt[0].cantidad === 10 &&
      txt[0].precioU === 31.9 &&
      txt[0].total === 319 &&
      Math.abs(txt[0].iva - 51.04) < 1e-9,
    JSON.stringify(txt),
  );
  comprobar(
    "el texto ya no queda fuera de los renglones (sin pendiente pvpednombre.precio)",
    !r.pendientes.some((p) => /pvpednombre\.precio|no lleva precio/.test(p.campo + p.motivo)),
  );
  {
    const suma =
      sp["pedidoPartidas"].reduce((a: number, x: Fila) => a + (x.total as number), 0) +
      sp["pedidoLogos"].reduce((a: number, x: Fila) => a + (x.total as number), 0);
    comprobar(
      "con el texto, Σ pedidoPartidas + Σ pedidoLogos = pedidoEnc.subtotal",
      Math.abs(suma - sp["pedidoEnc"].subtotal) < 0.02,
      `${suma.toFixed(2)} vs ${sp["pedidoEnc"].subtotal}`,
    );
  }
  /* Para la prueba contra PRUEBAS: PEDIDO_PV_SALIDA=<ruta> guarda este JSON. */
  if (process.env.PEDIDO_PV_SALIDA)
    writeFileSync(process.env.PEDIDO_PV_SALIDA, JSON.stringify(sp, null, 1));
  comprobar(
    "pedidoLogos: el nuevo y el texto no se recodifican",
    nuevo.length === 1 && nuevo[0].recodificar === 0 && nuevo[0].sucursalLogo === "",
  );
  comprobar(
    "ya no hay avisos de «sin sección en la estructura de salida»",
    !r.pendientes.some((p) => /sin sección|no lleva el domicilio|no tiene sección/.test(p.motivo)),
  );
  comprobar(
    "ida y vuelta de llaves: deLlavesDelSp(aLlavesDelSp(x)) = x",
    JSON.stringify(deLlavesDelSp(sp)) === JSON.stringify(j),
  );
  comprobar(
    "imagen del recodificado: sucursalLogo y logosOriginal en el formulario",
    JSON.stringify(
      camposDelErp({
        cve_sucursal: "PRUEBAS",
        cve_logo: "PB500",
        sucursal_logo: "reynosa",
        logo_original: "LY24569A",
      }),
    ) ===
      JSON.stringify({
        Sucursal: "PRUEBAS",
        sucursalLogo: "REYNOSA",
        NombreLogo: "PB500",
        logosOriginal: "LY24569A",
      }),
  );

  const destino = process.env["PEDIDO_V4_SALIDA"];
  if (destino) {
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, JSON.stringify(sp, null, 2) + "\n", "utf8");
    console.log(
      `  (JSON del SP v4 guardado en ${destino}; pendientes: ${r.pendientes.length}, listo: ${r.listoParaEnviar})`,
    );
    for (const p of r.pendientes)
      console.log(`     · [${p.tipo}] ${p.campo} — ${p.motivo.slice(0, 160)}`);
  }
}

console.log("\n— IVA de la sucursal del pedido (Diego, 2026-12-07): 8 % en TIJUANA —");
{
  /* Navegador, servidor y JSON al ERP: la MISMA tasa y el MISMO total. */
  const partidas = [partida(false)];
  const navegador = calcularTotales(partidas, OPCIONES, "TIJUANA");
  const reg = await registroCon({ partidas, sucursal: "TIJUANA" });
  const servidor = reg.calculado.montos;
  const llave = llaveDeLogo(reg.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
  const r = armarPedidoPv({ registro: reg, claves: { [llave]: "LN0042" } }, { existencias });
  const e = r.json.pedidoEnc;
  comprobar(
    "navegador y servidor cobran 8 % en TIJUANA",
    navegador.tasaIva === 0.08 && servidor.tasaIva === 0.08,
    `${navegador.tasaIva} / ${servidor.tasaIva}`,
  );
  comprobar(
    "el MISMO total en navegador, servidor y JSON al ERP",
    navegador.total === servidor.total && servidor.total === e.total,
    `${navegador.total} / ${servidor.total} / ${e.total}`,
  );
  comprobar(
    "pedidoEnc: cve_iva «8» e iva = subtotal × 0.08 a 4 decimales",
    e.cve_iva === "8" && e.iva === Math.round(e.subtotal * 0.08 * 1e4) / 1e4,
    `${e.cve_iva} · ${e.iva}`,
  );
  comprobar(
    "y menos que el mismo pedido al 16 %",
    e.total < calcularTotales(partidas, OPCIONES, "PRUEBAS").total &&
      calcularTotales(partidas, OPCIONES, "PRUEBAS").tasaIva === 0.16 &&
      calcularTotales(partidas, OPCIONES, "NORTE").tasaIva === 0.16,
  );
  comprobar(
    "cada renglón (partidas y logos) lleva su IVA al 8 %",
    [...r.json.PedidoPartidas, ...r.json.Pedlogos].every(
      (x) => x.total != null && x.iva === Math.round(x.total * 0.08 * 1e4) / 1e4,
    ),
  );
  comprobar(
    "el encabezado no deja pendientes de IVA ni de total",
    !r.pendientes.some((p) => /pvpedidos\.(iva|total)|pedidoEnc\.(iva|total)/.test(p.campo)),
    r.pendientes.map((p) => p.campo).join(","),
  );
  /* El bridge juzga con la sucursal que VIAJA (general.cve_sucursal). */
  const delBridge = JsonDelBridgeZ.safeParse(r.json);
  const soloIva = (j: Parameters<typeof diferenciasDeMontos>[0]) =>
    diferenciasDeMontos(j, new Map()).filter((d) => /IVA|iva/.test(d));
  if (delBridge.success) {
    const enTijuana = {
      ...delBridge.data,
      general: { ...delBridge.data.general, cve_sucursal: "TIJUANA" },
    };
    comprobar(
      "bridge: viajando como TIJUANA, el IVA al 8 % cuadra",
      soloIva(enTijuana).length === 0,
      soloIva(enTijuana).join(" | "),
    );
    comprobar(
      "bridge: el mismo JSON viajando como PRUEBAS (16 %) NO cuadra: la sucursal del envío tiene que ser la del pedido",
      soloIva({
        ...delBridge.data,
        general: { ...delBridge.data.general, cve_sucursal: "PRUEBAS" },
      }).length > 0,
    );
  } else
    comprobar(
      "el JSON al 8 % pasa la forma del bridge",
      false,
      delBridge.error.message.slice(0, 300),
    );
}

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
