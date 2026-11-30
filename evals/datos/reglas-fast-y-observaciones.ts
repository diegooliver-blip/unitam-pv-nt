import { readFileSync, writeFileSync } from "node:fs";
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
import type { EntradaDelAlta } from "@/lib/alta-nt/armar";
import { superFastDelPedido } from "@/lib/erp/marca-super-fast";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { aLlavesDelSp } from "@/lib/erp/pedido-pv/llaves-del-sp";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";
import {
  articuloDePartida,
  crearEnvioPedidoPv,
  llavePrecio,
  type JsonPedidoPv as JsonDelBridge,
} from "../../bridge/pedido-pv";

/* PEDIDO FAST Y «¿ALGO MÁS ESPECÍFICO?» HASTA SUS STORES (Diego, 2026-11-13).
 *
 * «Verifica que la casilla de PEDIDO FAST y la caja de texto de ¿ALGO MÁS
 * ESPECÍFICO? lleguen correctamente ambos a sus stores del punto de venta.»
 *
 * Camino completo que esta eval fija, de la tablet al EXEC:
 *   Partida.express (casilla «Pedido Fast» del estudio, MenuDeTamano.tsx)
 *     → armarSolicitud → SolicitudLevantarPedido (contrato del servidor)
 *     → armarPedidoPv: pedidoEnc.super_fast = superFastDelPedido(partidas)
 *     → bridge (CuerpoPedidoPvZ no la quita) → aLlavesDelSp: pedidoEnc.superFast
 *     → Usp_InsPedidoPv v4.5: pvpedidos.paquete = 'S'.
 *   Eleccion.nota (caja «¿Algo más específico?», MenuDeTamano.tsx)
 *     → armarSolicitud (trim, 240) → contrato (texto 240)
 *     → logotipo NUEVO: logotipos[].observacion → SP: pvlogoobserv.observaciones
 *       ('--#-- ' + observacion + ' CAPTURADO: PVIA ', columna `text`).
 *     → logotipo EXISTENTE o texto: el SP no escribe pvlogoobserv de un logo que
 *       ya existe (sólo de @mapLogos, los nuevos), así que va a pvpedobserv como
 *       «Taller <modelo> <posición> (<logo>): <nota>» (columna varchar(max)).
 * Comprobado en la base viva (INFORMATION_SCHEMA, 2026-11-13): pvlogoobserv.
 * observaciones `text`, pvpedobserv.observaciones varchar(max), pvpedidos.
 * paquete varchar(1), collation Modern_Spanish_CI_AS (acentos y ñ caben). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const MODELO = "BAISTCBA6830U";
const POS = "0803Y1";
/** La nota que escribe la colaboradora: acentos, ñ, signos, salto de línea. */
const NOTA_NUEVO =
  "Que quede 2 cm arriba de la bolsa, alineado con el del otro lado.\nHilos: café oscuro y piñón; ¿el «ñandú» en dorado? Sí, ÚNICO así.";
/** Como la guarda el NT: pvlogoobserv real (13-nov) tiene 307 812 renglones con
 *  CRLF y 915 con LF solo; el TextBox del NT no corta renglón con LF solo. */
const NOTA_NUEVO_NT = NOTA_NUEVO.replace(/\n/g, "\r\n");
const NOTA_EXISTENTE = "Centrado en la espalda,\nsin tapar la costura.";
const OBS_PEDIDO = "Entregar en bolsa con el nombre.\nLlamar antes: atención Martínez.";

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
  fechaEntrega: "",
  fechaAceptada: true,
};

function renglon(talla: string, cantidad: number, logo: "nuevo" | "existente"): RenglonTalla {
  return {
    sku: `${MODELO}-${talla}`,
    talla,
    cantidad,
    precio: precioOficialDe(MODELO, talla, "MENUDEO"),
    manga: "Original",
    recorte: false,
    elecciones: {
      [POS]:
        logo === "nuevo"
          ? {
              ...ELECCION_INICIAL,
              logo: "ARTE-CLIENTE",
              logoNombre: "data:image/png;base64,iVBORw0KGgo=",
              arteDelCliente: true,
              tamano: "chico",
              tipo: "Bordado dry action",
              texto: { ...TEXTO_INICIAL },
              generado: true,
              nota: `  ${NOTA_NUEVO}  `,
            }
          : {
              ...ELECCION_INICIAL,
              logo: "LG-PRUEBA",
              logoNombre: "LOGO DE PRUEBA",
              tamano: "chico",
              tipo: "Bordado dry action",
              texto: { ...TEXTO_INICIAL },
              generado: true,
              nota: NOTA_EXISTENTE,
            },
    },
  };
}

function partida(id: string, express: boolean, logo: "nuevo" | "existente"): Partida {
  return {
    id,
    grupo: id,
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
    renglones: [renglon("40", 2, logo)],
  };
}

async function registroCon(partidas: Partida[], clienteClave: string) {
  const enc = {
    cliente: "CLIENTE PRUEBA PLATAFORMA 01",
    clienteClave,
    rfc: "",
    correo: "",
    telefono: "8331234567",
    ordenCompra: "",
    agente: "JBARRIOS",
    sucursal: "PRUEBAS",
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
  const tablet = calcularTotales(partidas, OPCIONES, enc.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const crudo = await armarSolicitud(
    {
      encabezado: enc,
      opciones: OPCIONES,
      partidas,
      entrega: ENTREGA,
      observaciones: OBS_PEDIDO,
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
        timestampCliente: "2026-11-13T12:00:00.000Z",
        hashCortoPosicion: "aaaaaaaa",
        hashCortoParams: "bbbbbbbb",
        avisos: [],
      },
      consentimiento: {
        texto: "Acepto el diseño.",
        version: "v1",
        aceptadoEn: "2026-11-13T11:59:00.000Z",
      },
      totalMostrado: tablet.total,
    },
    crypto.randomUUID(),
  );
  const sol = SolicitudLevantarPedido.parse(crudo);
  const repos = repositoriosEnMemoria();
  const res = await levantarCon(sol, repos, {
    requestId: "req",
    usuarioId: null,
    ahora: new Date("2026-11-13T12:00:00Z"),
  });
  if (!res.ok)
    throw new Error(`el servidor no levantó el pedido: ${JSON.stringify(res).slice(0, 300)}`);
  return { sol, reg: (await repos.pedidos.porLlave(sol.llaveIdempotencia))! };
}

function altaPara(
  reg: Awaited<ReturnType<typeof registroCon>>["reg"],
  clave: string,
): EntradaDelAlta {
  const b = reg.solicitud.partidas[0]!.renglones[0]!.bordados.find((x) => x.posicion === POS)!;
  return {
    descripcion: "PRUEBA FAST Y OBSERVACION",
    cliente: { clave, esMostrador: false },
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
    observacion: "",
    imagen: null,
    motivoSinImagen: "eval",
    tela: { cve_tipotela: "TEALG100BORUARE", art: "BLCSML0A2238D" },
    llaveDeLogo: llaveDeLogo(b),
  } as EntradaDelAlta;
}

/* Lo que el bridge le manda al SP, capturado en el `ejecutar` (sin SQL). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- el JSON del SP se lee por llave
async function porElBridge(json: JsonDelBridge): Promise<Record<string, any>> {
  let enviado = "";
  const precios = new Map<string, number>();
  for (const p of json.PedidoPartidas)
    precios.set(llavePrecio(articuloDePartida(p), p.cve_lp), p.preciou);
  for (const k of json.Pedlogos) precios.set(llavePrecio(k.cve_logotipo, k.cve_lp), k.preciou);
  const envio = crearEnvioPedidoPv({
    acceso: {
      precios: async () => precios,
      ejecutar: async (s) => {
        enviado = s;
        return { serie: "PB", folio: 1, mapa: new Map() };
      },
    },
    imagen: () => ({ simular: true }) as never,
    registro: null,
  });
  const r = await envio.manejar({
    idempotencia: `eval-${crypto.randomUUID()}`,
    json,
    imagenes: [],
  });
  if (!enviado) throw new Error(`el bridge no ejecutó: ${JSON.stringify(r.cuerpo).slice(0, 400)}`);
  return JSON.parse(enviado);
}

console.log("— 1. La casilla Fast: una partida marcada basta; ninguna, 'N' —");
comprobar("superFastDelPedido([]) = 'N'", superFastDelPedido([]) === "N");
comprobar(
  "superFastDelPedido(una de dos marcada) = 'S'",
  superFastDelPedido([{ express: false }, { express: true }]) === "S",
);

console.log("\n— 2. Fast + notas, de la tablet al EXEC del SP —");
{
  const { sol, reg } = await registroCon(
    [partida("p1", false, "nuevo"), partida("p2", true, "existente")],
    "CLIENPRUEBPLATA",
  );
  const b = sol.partidas[0]!.renglones[0]!.bordados;
  comprobar(
    "la solicitud conserva la nota del logo nuevo completa (acentos, ñ, salto de línea)",
    b.find((x) => x.posicion === POS)?.nota?.trim() === NOTA_NUEVO,
    JSON.stringify(b.find((x) => x.posicion === POS)?.nota),
  );
  comprobar(
    "la solicitud conserva express por partida",
    sol.partidas.map((p) => p.express).join(",") === "false,true",
  );
  const r = armarPedidoPv(
    { registro: reg, altas: [altaPara(reg, "CLIENPRUEBPLATA")] },
    { existencias: null, hoy: new Date("2026-11-13T18:00:00Z") },
  );
  comprobar("armar: pedidoEnc.super_fast = 'S'", r.json.pedidoEnc.super_fast === "S");
  comprobar(
    "armar: logotipos[0].observacion = la nota del logo nuevo, con acentos y el salto en CRLF",
    r.json.logotipos[0]?.observacion === NOTA_NUEVO_NT,
    JSON.stringify(r.json.logotipos[0]?.observacion),
  );
  const sp = await porElBridge(r.json as unknown as JsonDelBridge);
  comprobar(
    "EXEC: pedidoEnc.superFast = 'S' (→ pvpedidos.paquete)",
    sp.pedidoEnc?.superFast === "S",
  );
  comprobar(
    "EXEC: logotipos[0].observacion intacta (→ pvlogoobserv.observaciones)",
    sp.logotipos?.[0]?.observacion === NOTA_NUEVO_NT,
    JSON.stringify(sp.logotipos?.[0]?.observacion),
  );
  const obs: string = sp.pedidoObserv?.observaciones ?? "";
  comprobar(
    "EXEC: pedidoObserv.observaciones abre con lo capturado (CRLF, acentos)",
    obs.startsWith(OBS_PEDIDO.replace(/\n/g, "\r\n")),
    JSON.stringify(obs.slice(0, 80)),
  );
  comprobar(
    "EXEC: la nota del logo EXISTENTE va a pvpedobserv con modelo, posición y logo",
    obs.includes(
      `Taller ${MODELO} ${POS} (LG-PRUEBA): Centrado en la espalda,\r\n    sin tapar la costura.`,
    ),
    JSON.stringify(obs),
  );
  comprobar("EXEC: la nota del logo NUEVO no se duplica en pvpedobserv", !obs.includes("piñón"));
}

console.log("\n— 2b. Nota de varios renglones en pvpedobserv: sangría, nada suelto —");
{
  const { reg } = await registroCon(
    [partida("p1", false, "existente"), partida("p2", false, "existente")],
    "CLIENPRUEBPLATA",
  );
  /* Tres renglones, el de en medio con espacios a la orilla. */
  reg.solicitud.partidas[1]!.renglones[0]!.bordados[0]!.nota =
    "Arriba de la bolsa\n  hilo dorado  \nsin brillo";
  const r = armarPedidoPv(
    { registro: reg, altas: [] },
    { existencias: null, hoy: new Date("2026-11-13T18:00:00Z") },
  );
  const obs = r.json.PedidoObserv?.observaciones ?? "";
  const renglones = obs.split("\r\n");
  const i = renglones.indexOf(`Taller ${MODELO} ${POS} (LG-PRUEBA): Arriba de la bolsa`);
  comprobar(
    "el primer renglón lleva el encabezado «Taller <modelo> <posición> (<logo>): »",
    i >= 0,
    JSON.stringify(obs),
  );
  comprobar(
    "los renglones siguientes van con sangría de 4 espacios, recortados",
    renglones[i + 1] === "    hilo dorado" && renglones[i + 2] === "    sin brillo",
    JSON.stringify(renglones.slice(i, i + 3)),
  );
  comprobar(
    "ningún renglón de nota de taller queda pegado al margen sin encabezado",
    renglones
      .slice(renglones.findIndex((x) => x.startsWith("Taller ")))
      .every((x) => x.startsWith("Taller ") || x.startsWith("    ")),
    JSON.stringify(renglones),
  );
}

console.log("\n— 2c. El mismo logo NUEVO en dos posiciones con notas distintas —");
{
  const POS2 = "0803Y0";
  const p = partida("p1", false, "nuevo");
  const r0 = p.renglones[0]!;
  const e0 = r0.elecciones[POS]!;
  r0.elecciones = {
    [POS]: { ...e0, nota: "Pecho: 2 cm arriba de la bolsa" },
    [POS2]: { ...e0, nota: "Manga: centrado\nhilo en dorado" },
  };
  const { reg } = await registroCon([p], "CLIENPRUEBPLATA");
  const posiciones = reg.solicitud.partidas[0]!.renglones[0]!.bordados.map((b) => b.posicion);
  comprobar(
    "la solicitud lleva las dos posiciones",
    posiciones.includes(POS) && posiciones.includes(POS2),
    posiciones.join(),
  );
  const r = armarPedidoPv(
    { registro: reg, altas: [altaPara(reg, "CLIENPRUEBPLATA")] },
    { existencias: null, hoy: new Date("2026-11-13T18:00:00Z") },
  );
  const o = r.json.logotipos[0]?.observacion ?? "";
  const lineas = o.split("\r\n");
  comprobar(
    "cada nota abre con «<modelo> <posición>: », en su propio renglón, sin « · »",
    lineas.includes(`${MODELO} ${POS}: Pecho: 2 cm arriba de la bolsa`) &&
      lineas.includes(`${MODELO} ${POS2}: Manga: centrado`) &&
      !o.includes(" · "),
    JSON.stringify(o),
  );
  comprobar(
    "el segundo renglón de la nota de manga va con sangría bajo su encabezado",
    o.includes(`${MODELO} ${POS2}: Manga: centrado\r\n    hilo en dorado`),
    JSON.stringify(o),
  );
  const sp = await porElBridge(r.json as unknown as JsonDelBridge);
  comprobar(
    "EXEC: logotipos[0].observacion llega igual al SP (→ pvlogoobserv)",
    sp.logotipos?.[0]?.observacion === o,
  );
  comprobar(
    "las notas del logo nuevo no se duplican en pvpedobserv",
    !String(sp.pedidoObserv?.observaciones ?? "").includes("Pecho:"),
  );
}

console.log("\n— 2d. v44 P7 · avisos confirmados al cliente → pvpedobserv —");
{
  const { sol, reg } = await registroCon([partida("p1", false, "existente")], "CLIENPRUEBPLATA");
  const confirmados = [
    {
      aviso: {
        id: "prenda:doblez-1",
        donde: `${MODELO} ${POS}`,
        lineaCliente: "El bordado queda sobre el doblez de la espalda.",
        mensaje: "Hay un doblez en la espalda.",
      },
      confirmacion: {
        avisoId: "prenda:doblez-1",
        quien: "JBARRIOS · PRUEBAS",
        cuando: "2026-11-30T16:05:41.000Z",
      },
    },
  ];
  comprobar(
    "el contrato acepta avisosConfirmados en la solicitud",
    SolicitudLevantarPedido.safeParse({ ...sol, avisosConfirmados: confirmados }).success,
  );
  reg.solicitud.avisosConfirmados = confirmados;
  const r = armarPedidoPv(
    { registro: reg, altas: [] },
    { existencias: null, hoy: new Date("2026-11-13T18:00:00Z") },
  );
  const obs = r.json.PedidoObserv?.observaciones ?? "";
  comprobar(
    "armar: la línea del aviso entra a pvpedobserv.observaciones",
    obs.includes(
      `Aviso al cliente ${MODELO} ${POS}: El bordado queda sobre el doblez de la espalda. Informó JBARRIOS · PRUEBAS, 2026-11-30 16:05.`,
    ),
    JSON.stringify(obs),
  );
  comprobar(
    "armar: el aviso va después de la nota de taller (receta de registro.ts)",
    obs.indexOf("Taller ") >= 0 && obs.indexOf("Aviso al cliente") > obs.indexOf("Taller "),
  );
  const sp = await porElBridge(r.json as unknown as JsonDelBridge);
  comprobar(
    "EXEC: el aviso llega al SP (→ pvpedobserv)",
    String(sp.pedidoObserv?.observaciones ?? "").includes("Aviso al cliente"),
  );
}

console.log("\n— 3. Sin la casilla, el pedido viaja 'N' —");
{
  const { reg } = await registroCon([partida("p1", false, "nuevo")], "CLIENPRUEBPLATA");
  const r = armarPedidoPv(
    { registro: reg, altas: [altaPara(reg, "CLIENPRUEBPLATA")] },
    { existencias: null, hoy: new Date("2026-11-13T18:00:00Z") },
  );
  const sp = await porElBridge(r.json as unknown as JsonDelBridge);
  comprobar("EXEC: pedidoEnc.superFast = 'N'", sp.pedidoEnc?.superFast === "N");
}

console.log("\n— 4. El SP vivo (v4.5) lee esas llaves y las guarda en sus tablas —");
{
  const sql = readFileSync(
    new URL("../../docs/erp/Usp_InsPedidoPv.v4.5.sql", import.meta.url),
    "utf8",
  );
  comprobar(
    "paquete = CASE … JSON_VALUE(@json,'$.pedidoEnc.superFast') = 'S'",
    /JSON_VALUE\(@json,'\$\.pedidoEnc\.superFast'\)\)\)\) = 'S' THEN 'S' ELSE 'N'/.test(sql),
  );
  comprobar(
    "INSERT pvlogoobserv con '$.observacion' NVARCHAR(MAX) de logotipos[]",
    /INSERT INTO dbo\.pvlogoobserv/.test(sql) &&
      /observacion NVARCHAR\(MAX\) '\$\.observacion'/.test(sql),
  );
  comprobar(
    "INSERT pvpedobserv con '$.pedidoObserv' observaciones NVARCHAR(MAX)",
    /INSERT INTO dbo\.pvpedobserv/.test(sql) &&
      /observaciones\s+NVARCHAR\(MAX\) '\$\.observaciones'/.test(sql),
  );
}

/* Prueba real (opcional): `--salida=<ruta>` escribe el cuerpo de un pedido
 * Fast con nota de logotipo nuevo, listo para `npm run pedido:enviar`. */
const salida = process.argv.find((a) => a.startsWith("--salida="))?.slice("--salida=".length);
if (salida) {
  const { reg } = await registroCon([partida("p1", true, "nuevo")], "CLIENPRUEBPLATA");
  const r = armarPedidoPv(
    { registro: reg, altas: [altaPara(reg, "CLIENPRUEBPLATA")] },
    { existencias: null },
  );
  writeFileSync(
    salida,
    JSON.stringify({ envio: { json: aLlavesDelSp(r.json), imagenes: [] } }, null, 1),
  );
  console.log(`\ncuerpo de prueba real en ${salida} (pendientes: ${r.pendientes.length})`);
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nreglas-fast-y-observaciones: todo ok");
process.exit(fallas ? 1 : 0);
