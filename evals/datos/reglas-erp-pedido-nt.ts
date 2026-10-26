import { anticipoDe } from "@/lib/anticipo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  ELECCION_INICIAL,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { armarPedidoNT, llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { esPendiente, NOMBRES_DE_PARAMETRO, validarPedidoNT } from "@/lib/erp/pedido-nt/contrato";
import {
  mandarPedidoAlNT,
  PuertoPedidoHttp,
  PuertoPedidoSimulado,
} from "@/lib/erp/pedido-nt/puerto";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";

/* EL PEDIDO HACIA EL NT · spu_Pedidos_Ins_Upd, armado desde lo que guardó el
 * servidor. Pedido realista con el adaptador en memoria (mismo camino que
 * reglas-levantar-pedido.ts): BAISTCBA6830U talla 44, MENUDEO, EJERCITO. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const MODELO = "BAISTCBA6830U";
const TALLA = "44";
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

function partida(conBordado: boolean): Partida {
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
    express: false,
    costoCintas: 0,
    renglones: [
      {
        sku: `${MODELO}-${TALLA}`,
        talla: TALLA,
        cantidad: 3,
        precio: precioOficialDe(MODELO, TALLA, "MENUDEO")!,
        manga: "Original",
        recorte: false,
        elecciones: conBordado
          ? {
              PECHOIZQ: {
                ...ELECCION_INICIAL,
                logo: "LG-PRUEBA",
                logoNombre: "LOGO DE PRUEBA",
                tamano: "chico",
                tipo: "Bordado dry action",
                texto: { ...TEXTO_INICIAL },
                generado: true,
              },
            }
          : {},
      },
    ],
  };
}

async function registroDe(conBordado: boolean) {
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
    factura: false,
    regimenFiscal: "",
    usoCfdi: "",
    tipoPersona: "",
  };
  const partidas = [partida(conBordado)];
  const tablet = calcularTotales(partidas, OPCIONES, enc.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const sol = SolicitudLevantarPedido.parse(
    await armarSolicitud(
      {
        encabezado: enc,
        opciones: OPCIONES,
        partidas,
        entrega: ENTREGA,
        observaciones: "SIN PRISA",
        pagos: [
          {
            id: "p0",
            clave: "EF",
            importe: anticipoDe(tablet.total).montoMinimo,
            referencia: "",
            autorizacion: "",
          },
        ],
        firma: conBordado ? "data:image/png;base64,iVBORw0KGgo=" : null,
        evidencia: conBordado
          ? {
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
            }
          : null,
        consentimiento: conBordado
          ? { texto: "Acepto el diseño.", version: "v1", aceptadoEn: "2026-09-27T11:59:00.000Z" }
          : null,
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
  const registro = await repos.pedidos.porLlave(sol.llaveIdempotencia);
  return { res, registro: registro! };
}

console.log("\n— Pedido sin bordado: lo que se deriva, se deriva —");
const { res, registro } = await registroDe(false);
comprobar("el servidor levantó el pedido", res.ok === true);
const p = armarPedidoNT(registro);
const nombres = Object.keys(p.parametros);
comprobar(
  "los 51 parámetros del SP, ni uno más",
  nombres.length === 51 && NOMBRES_DE_PARAMETRO.every((n) => n in p.parametros),
);
comprobar(
  "todo campo es valor o pendiente con motivo",
  Object.values(p.parametros).every((c) =>
    esPendiente(c) ? c.motivo.trim().length > 10 : "valor" in c,
  ),
);
const val = (n: (typeof NOMBRES_DE_PARAMETRO)[number]) => {
  const c = p.parametros[n];
  return esPendiente(c) ? undefined : c.valor;
};
const m = registro.calculado.montos;
comprobar(
  "subtotal / IVA / total = los del servidor",
  val("pSubtotal") === m.subtotal && val("pIVA") === m.iva && val("pTotal") === m.total,
);
comprobar("monto apartado = suma de pagos del servidor", val("pMontoApartado") === m.apartado);
comprobar(
  "alta nueva: serie y folio en null (el NT los asigna)",
  val("pSerie") === null && val("pFolio") === null,
);
comprobar(
  "idempotencia = llave del pedido",
  p.contexto.idempotencia === registro.llaveIdempotencia,
);
comprobar("IVA desglosado → IVAIncluido N", val("pIVAIncluido") === "N");
const xml = String(val("pPartidas") ?? "");
comprobar(
  "partida con SKU 13+2 y precio del servidor",
  xml.includes(`SKU="${MODELO}${TALLA}"`) &&
    xml.includes(`PrecioUnitario="${registro.calculado.renglones[0]!.precioUnitario}"`),
  xml.slice(0, 90),
);
comprobar("sin bordado no se manda XML de logotipos", val("pLogotipos") === null);
comprobar(
  "el agente es JBARRIOS fijo (Diego 2026-10-06), no el nombre tecleado",
  !esPendiente(p.parametros.pAgente) && p.parametros.pAgente.valor === "JBARRIOS",
);

console.log("\n— Un monto colado en la solicitud no llega al NT —");
const trucada = { ...registro, solicitud: { ...registro.solicitud, totalMostrado: 1 } };
const pt = armarPedidoNT(trucada);
comprobar(
  "totalMostrado alterado no cambia pTotal",
  !esPendiente(pt.parametros.pTotal) && pt.parametros.pTotal.valor === m.total,
);

console.log("\n— Con bordado de arte nuevo: el logo necesita su clave primero —");
const b = await registroDe(true);
if (!b.res.ok) console.log(JSON.stringify(b.res.error).slice(0, 400));
comprobar("el pedido con logo de catálogo se levantó", b.res.ok === true);
comprobar(
  "logo de catálogo: su clave viaja tal cual",
  armarPedidoNT(b.registro).contexto.logos[0]?.cveLogotipo === "LG-PRUEBA",
);
/* El mismo renglón con arte nuevo del cliente (sin clave en el NT todavía). */
const conArte = structuredClone(b.registro);
const bor = conArte.solicitud.partidas[0]!.renglones[0]!.bordados[0]!;
Object.assign(bor, { logo: "", logoNombre: "arte:abc123", arteDelCliente: true });
const LLAVE_CHICO = llaveDeLogo(bor);
comprobar(
  "llaveDeLogo = arte + tamaño + técnica, estable",
  LLAVE_CHICO === "arte:abc123::chico::Bordado dry action" &&
    llaveDeLogo({ ...bor }) === LLAVE_CHICO &&
    llaveDeLogo({ ...bor, tamano: "grande" }) !== LLAVE_CHICO &&
    llaveDeLogo({ ...bor, tipo: "Bordado 3D" }) !== LLAVE_CHICO,
);
comprobar(
  "catálogo: la llave usa b.logo, no el nombre",
  llaveDeLogo({ ...bor, arteDelCliente: false, logo: "LG-X" }) ===
    "LG-X::chico::Bordado dry action",
);
const pb = armarPedidoNT(conArte);
const vb = validarPedidoNT(pb);
comprobar(
  "logo sin clave → pendiente «primero su alta»",
  vb.pendientes.some((x) => x.campo === `logo:${LLAVE_CHICO}` && /primero su alta/.test(x.motivo)),
);
comprobar(
  "arte sin clave → motivo en pLogotipos «primero el alta del logotipo»",
  esPendiente(pb.parametros.pLogotipos) &&
    /primero el alta del logotipo, luego el pedido/.test(pb.parametros.pLogotipos.motivo),
);
comprobar(
  "la clave vieja por referencia sola ya no referencia el logo",
  armarPedidoNT(conArte, { "arte:abc123": "LG000456" }).contexto.logos[0]?.cveLogotipo === null,
);

/* El mismo arte en pecho «chico» y espalda «grande»: dos altas del NT. */
const dos = structuredClone(conArte);
const ren0 = dos.solicitud.partidas[0]!.renglones[0]!;
ren0.bordados.push({ ...structuredClone(bor), tamano: "grande" });
const LLAVE_GRANDE = llaveDeLogo(ren0.bordados[1]!);
const pd = armarPedidoNT(dos, { [LLAVE_CHICO]: "LG000456", [LLAVE_GRANDE]: "LG000789" });
comprobar(
  "mismo arte en dos tamaños → dos logos, cada uno con su clave",
  pd.contexto.logos.length === 2 &&
    pd.contexto.logos.find((l) => l.referencia === LLAVE_CHICO)?.cveLogotipo === "LG000456" &&
    pd.contexto.logos.find((l) => l.referencia === LLAVE_GRANDE)?.cveLogotipo === "LG000789",
  JSON.stringify(pd.contexto.logos),
);
const pd1 = armarPedidoNT(dos, { [LLAVE_CHICO]: "LG000456" });
comprobar(
  "solo uno dado de alta → el otro sigue pendiente, sin heredar clave",
  pd1.contexto.logos.find((l) => l.referencia === LLAVE_GRANDE)?.cveLogotipo === null &&
    validarPedidoNT(pd1).pendientes.some((x) => x.campo === `logo:${LLAVE_GRANDE}`),
);

comprobar("Peso=0 en la partida: el ERP también lo manda en 0", / Peso="0" /.test(xml));
const conCinta = {
  ...registro,
  solicitud: {
    ...registro.solicitud,
    opciones: { ...registro.solicitud.opciones, incluirCinta: true },
  },
};
const pcc = armarPedidoNT(conCinta).parametros.pPartidas;
comprobar(
  "incluir cinta sin cintas capturadas → pPartidas pendiente (CostoCinta)",
  esPendiente(pcc) && /CostoCinta/.test(pcc.motivo),
);
const pbc = armarPedidoNT(conArte, { [LLAVE_CHICO]: "LG000456" });
comprobar(
  "con la clave del alta el logo queda referenciado",
  pbc.contexto.logos[0]?.cveLogotipo === "LG000456" &&
    !validarPedidoNT(pbc).pendientes.some((x) => x.campo.startsWith("logo:")),
);
comprobar(
  "el precio por bordado sigue pendiente (no se inventa)",
  esPendiente(pbc.parametros.pLogotipos),
);

console.log("\n— PuertoPedidoSimulado: nunca inventa folio —");
const rs = await new PuertoPedidoSimulado().alta(p);
comprobar("contesta no-conectado", rs.estado === "no-conectado");
comprobar("no trae serie ni folio del NT", !("folio" in rs) && !("serie" in rs));
comprobar(
  "el cuerpo manda los pendientes en null",
  rs.estado === "no-conectado" && rs.cuerpo.parametros.pCve_Entrega === null,
);
const desb = armarPedidoNT({
  ...registro,
  solicitud: {
    ...registro.solicitud,
    cliente: { ...registro.solicitud.cliente, ordenCompra: "X".repeat(51) },
  },
});
const rd = await new PuertoPedidoSimulado().alta(desb);
comprobar(
  "orden de compra de 51 no cabe en varchar(50): rechazado",
  rd.estado === "rechazado" && rd.validacion.errores.some((e) => e.campo === "pOrd_Compra"),
);

console.log("\n— PuertoPedidoHttp con fetch falso —");
/* Un pedido sin pendientes, para ver el envío: se completan a mano SOLO en la
 * prueba, con valores de prueba evidentes. */
const completo = armarPedidoNT(registro);
for (const n of NOMBRES_DE_PARAMETRO) {
  const c = completo.parametros[n];
  if (esPendiente(c))
    completo.parametros[n] = {
      valor:
        n === "pId_Paqueteria" || n === "pFletesCalculados" || n === "pPesoCalculado"
          ? 1
          : n === "pCve_Entrega"
            ? "01"
            : "T",
    };
}
comprobar("el pedido de prueba queda sin pendientes", validarPedidoNT(completo).lista);
let visto: { url: string; init: RequestInit } | null = null;
const fetchOk = (async (url: string, init: RequestInit) => {
  visto = { url, init };
  return new Response(JSON.stringify({ serie: "A-", folio: "000000000012345", status: "A" }), {
    status: 200,
  });
}) as unknown as typeof fetch;
const rh = await new PuertoPedidoHttp({
  url: "https://nt.invalid/pedidos/alta",
  token: "tk",
  fetch: fetchOk,
}).alta(completo);
comprobar(
  "200 → levantado-en-nt con el folio del NT",
  rh.estado === "levantado-en-nt" && rh.folio === "000000000012345",
);
const hdr = (visto as { init: RequestInit } | null)?.init.headers as
  Record<string, string> | undefined;
comprobar(
  "manda token e Idempotency-Key = llave",
  hdr?.Authorization === "tk" && hdr?.["Idempotency-Key"] === registro.llaveIdempotencia,
);
const cuerpo = JSON.parse(String((visto as { init: RequestInit } | null)?.init.body ?? "{}"));
comprobar(
  "cuerpo JSON: version 1, folioPvNt y pTotal del servidor",
  cuerpo.version === 1 &&
    cuerpo.folioPvNt === registro.folio &&
    cuerpo.parametros.pTotal === m.total,
);

const r500 = await new PuertoPedidoHttp({
  url: "https://x.invalid",
  token: "t",
  fetch: (async () =>
    new Response(JSON.stringify({ mensaje: "Existen partidas con SKU incorrectos" }), {
      status: 500,
    })) as unknown as typeof fetch,
}).alta(completo);
comprobar(
  "500 → error http con el mensaje del SP",
  r500.estado === "error" &&
    r500.error.tipo === "http" &&
    /SKU incorrectos/.test(r500.error.mensaje),
);
const rTo = await new PuertoPedidoHttp({
  url: "https://x.invalid",
  token: "t",
  timeoutMs: 20,
  fetch: ((_u: string, init: RequestInit) =>
    new Promise((_, rej) =>
      init.signal?.addEventListener("abort", () => rej(new Error("abort"))),
    )) as unknown as typeof fetch,
}).alta(completo);
comprobar(
  "sin respuesta → tiempo-agotado",
  rTo.estado === "error" && rTo.error.tipo === "tiempo-agotado",
);
const rInv = await new PuertoPedidoHttp({
  url: "https://x.invalid",
  token: "t",
  fetch: (async () =>
    new Response(JSON.stringify({ ok: true }), { status: 200 })) as unknown as typeof fetch,
}).alta(completo);
comprobar(
  "200 sin serie/folio → respuesta-invalida",
  rInv.estado === "error" && rInv.error.tipo === "respuesta-invalida",
);
const rPend = await mandarPedidoAlNT(
  registro,
  {},
  new PuertoPedidoHttp({ url: "https://x.invalid", token: "t", fetch: fetchOk }),
);
comprobar(
  "con pendientes el puerto real no manda",
  rPend.estado === "error" && rPend.error.tipo === "pendientes",
);
const rSin = await new PuertoPedidoHttp({ url: "", token: "" }).alta(completo);
comprobar(
  "sin URL/token → sin-configuracion",
  rSin.estado === "error" && rSin.error.tipo === "sin-configuracion",
);

/* SuperFast sólo se marca (Diego, 2026-10-06): EditorPedido.cs:2048 → @pSuperFast. */
{
  const sinMarca = p.parametros.pSuperFast;
  comprobar("SuperFast · sin marca viaja 'N'", !esPendiente(sinMarca) && sinMarca.valor === "N");
  const marcado = structuredClone(registro);
  marcado.solicitud.partidas[0]!.express = true;
  const sf = armarPedidoNT(marcado).parametros.pSuperFast;
  comprobar(
    "SuperFast · una partida marcada → el pedido viaja 'S'",
    !esPendiente(sf) && sf.valor === "S",
  );
  const conBordadoSf = structuredClone(b.registro);
  conBordadoSf.solicitud.partidas[0]!.express = true;
  const pl = armarPedidoNT(conBordadoSf).parametros.pLogotipos;
  comprobar(
    "SuperFast con bordados · pLogotipos dice que el NT rechaza el precio normal",
    esPendiente(pl) && /SuperFast/.test(pl.motivo),
    esPendiente(pl) ? pl.motivo.slice(0, 80) : "con valor",
  );
}

const pend = validarPedidoNT(p).pendientes;
console.log(`\n  parámetros con valor: ${51 - pend.length} · pendientes: ${pend.length}`);
console.log(fallas === 0 ? "\nTodo en verde." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
