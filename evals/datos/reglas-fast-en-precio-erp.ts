import { HILOS_DISPONIBLES } from "@/lib/catalogo-hilos";
import { anticipoDe } from "@/lib/anticipo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  cargoFastDelPedido,
  ELECCION_INICIAL,
  recodificacionesConPrecio,
  type Eleccion,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { precioDeLogotipoEnErp } from "@/lib/erp/precios-de-logotipo";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";
import {
  articuloDePartida,
  articulosConRecargoPosible,
  diferenciasDeMontos,
  JsonPedidoPvZ as JsonDelBridgeZ,
  llavePrecio,
} from "../../bridge/pedido-pv";

/* PEDIDO FAST HACIA EL ERP (Diego, 2026-11-24) · el NT no tiene renglón de
 * Fast: el recargo SuperFast (pvPrecioSF sin IVA: 34.48 bordado IdTamano 2/3/4,
 * 43.10 digitalización IdTamano 9) va DENTRO del precio unitario, como lo
 * graba el NT (`spu_Pedidos_Precios_Logos_SuperFast`,
 * `spu_Pedidos_ObtenerListaPreciosSF`; pedidos 'S' reales: LG001A MENUDEO
 * 73.27 = 38.79 + 34.48, DIGITALIZACIO 181.03 = 137.93 + 43.10). Textos,
 * cintas, corte de manga y recodificaciones, sin Fast; la recodificación,
 * gratis siempre (Diego 2026-11-24). Subtotal = Σ renglones al centavo, y el
 * bridge acepta lista o lista + pvPrecioSF sólo con el pedido marcado 'S'. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const MODELO = "BAISTCBA6830U";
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

const logoExistente = (logo: string): Eleccion => ({
  ...ELECCION_INICIAL,
  logo,
  logoNombre: `LOGO ${logo}`,
  tamano: "chico",
  tipo: "Bordado dry action",
  texto: { ...TEXTO_INICIAL },
  generado: true,
});
const logoNuevo = (): Eleccion => ({
  ...ELECCION_INICIAL,
  logo: "ARTE-CLIENTE",
  logoNombre: "data:image/png;base64,iVBORw0KGgo=",
  arteDelCliente: true,
  tamano: "chico",
  tipo: "Bordado dry action",
  texto: { ...TEXTO_INICIAL },
  generado: true,
});
const soloTexto = (): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "texto",
  /* Con su hilo: desde el 2026-12-14 un texto sin hilo no se levanta
   * (`textos/texto-incompleto.ts`). */
  texto: { ...TEXTO_INICIAL, texto: "DRA. PRUEBA", hiloClave: HILOS_DISPONIBLES[0]!.clave },
  generado: true,
});

function partida(express: boolean, elecciones: Record<string, Eleccion>, piezas = 3): Partida {
  return {
    id: "p1",
    grupo: "p1",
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
      {
        sku: `${MODELO}-40`,
        talla: "40",
        cantidad: piezas,
        precio: precioOficialDe(MODELO, "40", "MENUDEO"),
        manga: "Original",
        recorte: false,
        elecciones,
      },
    ],
  };
}

async function armar(p: Partida) {
  const enc = {
    cliente: "CLIENTE DE PRUEBA",
    clienteClave: "C000123",
    rfc: "",
    correo: "",
    telefono: "8331234567",
    ordenCompra: "",
    agente: "AGENTE PRUEBA",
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
  const tablet = calcularTotales([p], OPCIONES, enc.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const sol = SolicitudLevantarPedido.parse(
    await armarSolicitud(
      {
        encabezado: enc,
        opciones: OPCIONES,
        partidas: [p],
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
          timestampCliente: "2026-11-24T12:00:00.000Z",
          hashCortoPosicion: "aaaaaaaa",
          hashCortoParams: "bbbbbbbb",
          avisos: [],
        },
        consentimiento: { texto: "Acepto.", version: "v1", aceptadoEn: "2026-11-24T11:59:00Z" },
        totalMostrado: tablet.total,
      },
      crypto.randomUUID(),
    ),
  );
  const repos = repositoriosEnMemoria();
  const res = await levantarCon(sol, repos, {
    requestId: "req",
    usuarioId: null,
    ahora: new Date("2026-11-24T12:00:00Z"),
  });
  if (!res.ok) throw new Error(`no levantó: ${JSON.stringify(res).slice(0, 300)}`);
  const reg = (await repos.pedidos.porLlave(sol.llaveIdempotencia))!;
  const claves: Record<string, string> = {};
  let n = 40;
  for (const b of reg.solicitud.partidas[0]!.renglones[0]!.bordados)
    if (b.modo === "imagen" && !b.arteDelCliente) claves[llaveDeLogo(b)] = `LN00${n++}`;
  const r = armarPedidoPv({ registro: reg, claves });
  return { r, tablet, reg };
}

/* Precios vivos de IV00108 para el bridge (sin SQL): prendas al que cobró el
 * servidor, bordados por `precioDeLogotipoEnErp`, DIGITALIZACION 137.93. */
const IV_DIGIT = 137.93;
function preciosDeLista(j: ReturnType<typeof JsonDelBridgeZ.parse>) {
  const m = new Map<string, number>();
  for (const p of j.PedidoPartidas) {
    const a = articuloDePartida(p);
    m.set(llavePrecio(a, p.cve_lp), a.startsWith("DIGITALIZ") ? IV_DIGIT : (p.preciou as number));
  }
  for (const k of j.Pedlogos)
    m.set(llavePrecio(k.cve_logotipo, k.cve_lp), precioDeLogotipoEnErp(k.cve_logotipo, k.cve_lp)!);
  return m;
}
const RECARGOS = new Map([
  ["LG001A", 34.48],
  ["LG001B", 34.48],
  ["LG001C", 34.48],
  ["DIGITALIZACION", 43.1],
]);
const r2 = (x: number) => Math.round(x * 100) / 100;
const sumaRenglones = (j: ReturnType<typeof JsonDelBridgeZ.parse>) =>
  r2(
    j.PedidoPartidas.reduce((a, p) => a + p.total, 0) + j.Pedlogos.reduce((a, k) => a + k.total, 0),
  );

console.log("— 1. Fast: 2 logotipos × 3 piezas —");
{
  const p = partida(true, {
    "0803Y1": logoExistente("LG-PRUEBA"),
    "0803C8": logoExistente("LG-OTRO"),
  });
  const fast = cargoFastDelPedido([p], true);
  comprobar(
    "cargoFastDelPedido: 6 bordados × 34.48 = 206.88",
    fast.logotipos === 6 && fast.monto === 206.88,
    JSON.stringify(fast),
  );
  const { r, tablet } = await armar(p);
  const j = JsonDelBridgeZ.parse(r.json);
  comprobar(
    "cada Pedlogo viaja a IV00108 + 34.48",
    j.Pedlogos.length === 2 &&
      j.Pedlogos.every(
        (k) =>
          Math.abs(k.preciou - (precioDeLogotipoEnErp(k.cve_logotipo, k.cve_lp)! + 34.48)) < 0.005,
      ),
    JSON.stringify(j.Pedlogos.map((k) => [k.cve_logotipo, k.cantidad, k.preciou, k.total])),
  );
  comprobar(
    "subtotal = Σ renglones al centavo = subtotal de la tablet",
    j.pedidoEnc.subtotal === sumaRenglones(j) && j.pedidoEnc.subtotal === tablet.subtotal,
    `${j.pedidoEnc.subtotal} / ${sumaRenglones(j)} / ${tablet.subtotal}`,
  );
  comprobar(
    "sin pendiente de Fast ni de subtotal",
    !r.pendientes.some((x) => /subtotal|pvPedKitLog\.(total|preciou)/.test(x.campo)),
    JSON.stringify(r.pendientes.filter((x) => /subtotal|pvPedKitLog/.test(x.campo))),
  );
  comprobar(
    "bridge: con pvPrecioSF cuadra",
    diferenciasDeMontos(j, preciosDeLista(j), RECARGOS).length === 0,
    diferenciasDeMontos(j, preciosDeLista(j), RECARGOS).join(" | "),
  );
  comprobar(
    "bridge: sin pvPrecioSF lo rechaza (nunca se cree el monto)",
    diferenciasDeMontos(j, preciosDeLista(j)).some((d) => d.startsWith("Pedlogos[0]")),
  );
  const sinMarca = { ...j, pedidoEnc: { ...j.pedidoEnc, super_fast: "N" as const } };
  comprobar(
    "bridge: precio Fast con el pedido marcado 'N' se rechaza",
    diferenciasDeMontos(sinMarca, preciosDeLista(j), RECARGOS).some((d) => d.includes("Pedlogos")),
  );
  comprobar(
    "bridge: pide pvPrecioSF de los bordados y de nada más",
    articulosConRecargoPosible(j).every((a) => /^LG/.test(a) || a.startsWith("DIGITALIZ")),
    articulosConRecargoPosible(j).join(","),
  );
}

console.log("\n— 2. Fast: 1 digitalización (arte nuevo) × 3 piezas —");
{
  const p = partida(true, { "0803Y1": logoNuevo() });
  const fast = cargoFastDelPedido([p], true);
  comprobar(
    "cargoFastDelPedido: 3 × 34.48 + 1 × 43.10 = 146.54",
    fast.digitalizaciones === 1 && fast.monto === 146.54,
    JSON.stringify(fast),
  );
  const { r, tablet } = await armar(p);
  const j = JsonDelBridgeZ.parse(r.json);
  const dig = j.PedidoPartidas.filter((x) => x.clave === "DIGITALIZACIO");
  comprobar(
    "DIGITALIZACIO viaja a 137.93 + 43.10 = 181.03",
    dig.length === 1 && dig[0]!.preciou === 181.03 && dig[0]!.cantidad === 1,
    JSON.stringify(dig),
  );
  comprobar(
    "subtotal = Σ renglones = tablet",
    j.pedidoEnc.subtotal === sumaRenglones(j) && j.pedidoEnc.subtotal === tablet.subtotal,
    `${j.pedidoEnc.subtotal} / ${sumaRenglones(j)} / ${tablet.subtotal}`,
  );
  comprobar(
    "bridge: cuadra con pvPrecioSF",
    diferenciasDeMontos(j, preciosDeLista(j), RECARGOS).length === 0,
    diferenciasDeMontos(j, preciosDeLista(j), RECARGOS).join(" | "),
  );
}

console.log("\n— 3. Fast con sólo texto: $0 de Fast —");
{
  const p = partida(true, { "0803Y1": soloTexto() });
  comprobar("cargoFastDelPedido del texto = 0", cargoFastDelPedido([p], true).monto === 0);
  const { r, tablet } = await armar(p);
  const j = JsonDelBridgeZ.parse(r.json);
  comprobar(
    "el texto viaja a precio de lista (sin recargo)",
    j.Pedlogos.length === 1 &&
      Math.abs(
        j.Pedlogos[0]!.preciou -
          precioDeLogotipoEnErp(j.Pedlogos[0]!.cve_logotipo, j.Pedlogos[0]!.cve_lp)!,
      ) < 0.005,
    JSON.stringify(j.Pedlogos.map((k) => [k.cve_logotipo, k.preciou])),
  );
  comprobar(
    "subtotal = Σ renglones = tablet",
    j.pedidoEnc.subtotal === sumaRenglones(j) && j.pedidoEnc.subtotal === tablet.subtotal,
  );
  comprobar("bridge: cuadra", diferenciasDeMontos(j, preciosDeLista(j), RECARGOS).length === 0);
}

console.log("\n— 4. Sin Fast: igual que antes —");
{
  const p = partida(false, {
    "0803Y1": logoExistente("LG-PRUEBA"),
    "0803C8": logoExistente("LG-OTRO"),
  });
  comprobar("cargoFastDelPedido = 0", cargoFastDelPedido([p], true).monto === 0);
  const { r, tablet } = await armar(p);
  const j = JsonDelBridgeZ.parse(r.json);
  comprobar("super_fast 'N'", j.pedidoEnc.super_fast === "N");
  comprobar(
    "cada Pedlogo a precio de lista",
    j.Pedlogos.every(
      (k) => Math.abs(k.preciou - precioDeLogotipoEnErp(k.cve_logotipo, k.cve_lp)!) < 0.005,
    ),
  );
  comprobar(
    "subtotal = Σ renglones = tablet",
    j.pedidoEnc.subtotal === sumaRenglones(j) && j.pedidoEnc.subtotal === tablet.subtotal,
  );
  comprobar("bridge: cuadra sin recargos", diferenciasDeMontos(j, preciosDeLista(j)).length === 0);
  const nueva = partida(false, { "0803Y1": logoNuevo() });
  const { r: rn } = await armar(nueva);
  const jn = JsonDelBridgeZ.parse(rn.json);
  comprobar(
    "sin Fast la digitalización sigue a 137.93",
    jn.PedidoPartidas.some((x) => x.clave === "DIGITALIZACIO" && x.preciou === 137.93),
  );
}

console.log("\n— 5. Recodificación: gratis siempre (Diego 2026-11-24) —");
{
  const e: Eleccion = {
    ...logoExistente("LY24569A"),
    recodificar: { cveLogo: "LY24569A", deSucursal: "OTRA", impreso: false },
  } as Eleccion;
  for (const express of [false, true]) {
    const p = partida(express, { "0803Y1": e });
    const rec = recodificacionesConPrecio([p]);
    comprobar(
      `${express ? "con" : "sin"} Fast: la recodificación se lista con $0`,
      rec.length === 1 && rec[0]!.monto === 0,
      JSON.stringify(rec),
    );
    const t = calcularTotales([p], OPCIONES, "PRUEBAS");
    const fast = cargoFastDelPedido([p], true);
    comprobar(
      `${express ? "con" : "sin"} Fast: cargos = sólo el Fast del bordado (${fast.monto})`,
      t.cargos === fast.monto,
      `${t.cargos}`,
    );
  }
}

console.log("\n— 6. Fast en un pedido: 2 logotipos + 1 digitalización (verificador 24-nov) —");
{
  const p = partida(true, {
    "0803Y1": logoExistente("LG-PRUEBA"),
    "0803C8": logoExistente("LG-OTRO"),
    "0804C8": logoNuevo(),
  });
  const { r, tablet } = await armar(p);
  const j = JsonDelBridgeZ.parse(r.json);
  comprobar(
    "cada Pedlogo LG001A MENUDEO viaja a 38.79 + 34.48 = 73.27",
    j.Pedlogos.length >= 2 &&
      j.Pedlogos.filter((k) => k.cve_logotipo === "LG001A" && k.cve_lp === "MENUDEO").every(
        (k) => k.preciou === 73.27,
      ),
    JSON.stringify(j.Pedlogos.map((k) => [k.cve_logotipo, k.cve_lp, k.cantidad, k.preciou])),
  );
  const dig = j.PedidoPartidas.filter((x) => x.clave === "DIGITALIZACIO");
  comprobar(
    "una DIGITALIZACIO a 137.93 + 43.10 = 181.03",
    dig.length === 1 && dig[0]!.preciou === 181.03,
    JSON.stringify(dig.map((d) => [d.cantidad, d.preciou])),
  );
  comprobar(
    "subtotal = Σ renglones = tablet",
    j.pedidoEnc.subtotal === sumaRenglones(j) && j.pedidoEnc.subtotal === tablet.subtotal,
    `${j.pedidoEnc.subtotal} / ${sumaRenglones(j)} / ${tablet.subtotal}`,
  );
  comprobar(
    "bridge: cuadra con pvPrecioSF",
    diferenciasDeMontos(j, preciosDeLista(j), RECARGOS).length === 0,
    diferenciasDeMontos(j, preciosDeLista(j), RECARGOS).join(" | "),
  );
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nreglas-fast-en-precio-erp: todo ok");
if (fallas) process.exit(1);
