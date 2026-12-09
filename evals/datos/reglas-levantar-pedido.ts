import { readFileSync } from "node:fs";
import { anticipoDe } from "@/lib/anticipo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import { guardarBorrador, leerBorrador, VERSION_BORRADOR } from "@/lib/borrador";
import {
  cargosDe,
  CARGO_RECORTE_MANGA,
  SIN_COSTO,
  SIN_COSTO_POR_AHORA,
  calcularTotales,
  costoRecorteDe,
  ELECCION_INICIAL,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { aCentavos, leerImporte, redondear, sumar } from "@/lib/centavos";
import {
  bloqueosConPaso,
  bloqueosParaLevantar,
  faltaEnCliente,
  huellaDelCobro,
  MOTIVO_SIN_AGENTE,
} from "@/lib/cierre";
import { faltaParaCobrar } from "@/lib/pago";
import { armarSolicitud, nombreParaElServidor } from "@/lib/pedido-solicitud";
import { conLista, precioOficialDe } from "@/lib/precio-de-partida";
import { bordaLaManga, conCorteDeManga, esPosicionDeManga } from "@/lib/manga-del-renglon";
import { calcularPedido } from "@/server/pedidos/calcular";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import {
  BitacoraEnMemoria,
  PedidosEnMemoria,
  repositoriosEnMemoria,
} from "@/server/pedidos/repositorio";
import { huellaDeSolicitud, levantarCon, motivoSinSerie } from "@/server/pedidos/servicio";
import { armarRegistroDeTiempo } from "@/server/pedidos/tiempos";

/* LEVANTAR EL PEDIDO · lo que el servidor recalcula, rechaza y guarda.
 *
 * Corre el caso de uso (`server/pedidos/servicio.ts`) con el adaptador en
 * memoria: mismo código que sirve `levantarPedido`, sin red ni base. Y las
 * piezas de dinero que la tablet comparte con el servidor: centavos, lectura
 * de importes, recotizar al cambiar de lista, la huella del cobro que tira la
 * firma y el borrador con sus pagos.
 *
 * Datos REALES: el modelo BAISTCBA6830U talla 44 cuesta $344.83 en MENUDEO y
 * $318.10 en MAYOREO en la Lista de Precios OFICIAL, y no se vende en PLATINO.
 * TIJUANA es sucursal fronteriza (IVA 8 %). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const MODELO = "BAISTCBA6830U";
const TALLA = "44";
const MENUDEO = precioOficialDe(MODELO, TALLA, "MENUDEO");
const MAYOREO = precioOficialDe(MODELO, TALLA, "MAYOREO");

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
const ENCABEZADO: Encabezado = {
  cliente: "CLIENTE DE PRUEBA",
  clienteClave: "",
  rfc: "",
  correo: "",
  telefono: "8331234567",
  ordenCompra: "",
  agente: "AGENTE PRUEBA",
  sucursal: "EJERCITO",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "BO",
  montoApartado: 0,
  registrado: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "",
};

function partida(cantidad: number, precio: number, conBordado = false, id = "par1"): Partida {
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
    express: false,
    costoCintas: 0,
    renglones: [
      {
        sku: `${MODELO}-${TALLA}`,
        talla: TALLA,
        cantidad,
        precio,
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

const HEX = (c: string) => c.repeat(64);

/** Una solicitud como la arma la tablet, con el total que ELLA calculó. */
async function solicitud(o: {
  partidas: Partida[];
  sucursal?: string;
  pagos?: { clave: "EF" | "TA"; importe: number }[];
  llave?: string;
  firmada?: boolean;
  totalMostrado?: number;
}) {
  const enc = { ...ENCABEZADO, sucursal: o.sucursal ?? ENCABEZADO.sucursal };
  const tablet = calcularTotales(o.partidas, OPCIONES, enc.sucursal);
  const pagos = (o.pagos ?? [{ clave: "EF", importe: anticipoDe(tablet.total).montoMinimo }]).map(
    (p, i) => ({
      id: `p${i}`,
      clave: p.clave,
      importe: p.importe,
      referencia: "",
      autorizacion: "",
    }),
  );
  const sol = await armarSolicitud(
    {
      encabezado: enc,
      opciones: OPCIONES,
      partidas: o.partidas,
      entrega: ENTREGA,
      observaciones: "",
      pagos,
      firma: o.firmada ? "data:image/png;base64,iVBORw0KGgo=" : null,
      evidencia: o.firmada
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
      consentimiento: o.firmada
        ? { texto: "Acepto el diseño.", version: "v1", aceptadoEn: "2026-09-27T11:59:00.000Z" }
        : null,
      totalMostrado: o.totalMostrado ?? tablet.total,
    },
    o.llave ?? crypto.randomUUID(),
  );
  return { sol: SolicitudLevantarPedido.parse(sol), tablet };
}

const ctx = () => ({
  requestId: "req-prueba",
  usuarioId: null,
  ahora: new Date("2026-09-27T12:00:00Z"),
});

/* ═══════════════════════════════════════════════════════════════════════ */
console.log("\n— Centavos: redondeo al par, como decimal.Round del ERP —");

comprobar("1.005 → 1.00 (el ruido de coma flotante no decide)", redondear(1.005) === 1);
comprobar("1500.505 → 1500.50 (punto medio, al par)", redondear(1500.505) === 1500.5);
comprobar("1500.515 → 1500.52 (punto medio, al par)", redondear(1500.515) === 1500.52);
comprobar("0.1 + 0.2 suma 0.30 exactos", sumar(0.1, 0.2) === 0.3);
comprobar(
  "el anticipo de $3,001.01 es $1,500.50 (UscPedidosEdit.cs:1483)",
  anticipoDe(3001.01).montoMinimo === 1500.5,
  String(anticipoDe(3001.01).montoMinimo),
);
{
  const t = calcularTotales([partida(3, MENUDEO)], OPCIONES, "EJERCITO");
  comprobar(
    "IVA y total salen a centavos exactos",
    aCentavos(t.iva) / 100 === t.iva && aCentavos(t.total) / 100 === t.total,
    `iva ${t.iva} total ${t.total}`,
  );
  comprobar("total = subtotal + IVA, al centavo", t.total === sumar(t.subtotal, t.iva));
  comprobar("IVA 16 % en sucursal nacional", t.iva === redondear(t.subtotal * 0.16));
}

console.log("\n— Leer lo que se teclea en caja —");
for (const [texto, esperado] of [
  ["1.500,50", 1500.5],
  ["1,500.50", 1500.5],
  ["1,500", 1500],
  ["1500,5", 1500.5],
  ["$ 2,000.00", 2000],
  ["1.500.000", 1500000],
  ["1.5", 1.5],
  ["abc", null],
  ["1,50,0", null],
  ["-5", null],
  ["", null],
] as const)
  comprobar(
    `«${texto}» → ${esperado}`,
    leerImporte(texto) === esperado,
    String(leerImporte(texto)),
  );

console.log("\n— Cambiar de lista vuelve a cotizar lo capturado —");
{
  const base = [partida(2, MENUDEO)];
  const may = conLista(base, "MAYOREO");
  comprobar(
    "MENUDEO → MAYOREO cambia el precio del renglón",
    may[0]!.renglones[0]!.precio === MAYOREO,
    `${MENUDEO} → ${may[0]!.renglones[0]!.precio}`,
  );
  comprobar("y la partida queda en la lista nueva", may[0]!.lista === "MAYOREO");
  const plat = conLista(base, "PLATINO");
  comprobar(
    "a una lista donde no se vende queda en 0 (lo frena el cierre), no con el precio viejo",
    plat[0]!.renglones[0]!.precio === 0,
  );
  comprobar(
    "la huella del cobro cambia con la lista: la firma se cae",
    huellaDelCobro(base, "MENUDEO", 1) !== huellaDelCobro(may, "MAYOREO", 1),
  );
}

console.log("\n— La firma se cae con cualquier cambio de dinero (auditoría §2.4) —");
{
  const p = [partida(2, MENUDEO, true)];
  const t = (ps: Partida[], o = OPCIONES) => calcularTotales(ps, o, "EJERCITO").total;
  const h = (ps: Partida[], o = OPCIONES) => huellaDelCobro(ps, "MENUDEO", t(ps, o));
  const firmada = h(p);
  comprobar("actualizarRenglon (cantidad)", h([partida(3, MENUDEO, true)]) !== firmada);
  comprobar("eliminarPartida", h([]) !== firmada);
  comprobar("agregarPartida con piezas", h([...p, partida(1, MENUDEO, false, "par2")]) !== firmada);
  comprobar(
    "toggle que mueve el total (quitar el bordado)",
    h(p, { ...OPCIONES, incluirLogo: false }) !== firmada,
  );
  comprobar(
    "un toggle que no mueve dinero NO la tira (IVA aparte)",
    h(p, { ...OPCIONES, ivaDesglosado: false }) === firmada,
  );
}

console.log("\n— Sin pago registrado no se levanta (UscPedidosEdit.cs:1474) —");
{
  const f = faltaParaCobrar({
    aCobrar: 100,
    pagos: [],
    hayDigitalizacion: false,
    logosRelacionados: 0,
    regimenFiscal: "",
    facturar: false,
  });
  comprobar(
    "«sin-forma» bloquea",
    f.some((x) => x.id === "sin-forma" && x.bloquea),
  );
}

/* ═══════════════════════════════════════════════════════════════════════ */
console.log("\n— El servidor: contrato —");
{
  const { sol } = await solicitud({ partidas: [partida(2, MENUDEO)] });
  const texto = JSON.stringify(sol);
  comprobar(
    "la solicitud que arma la tablet no lleva precios",
    !/"precio"|"importe":\s*\d+\.?\d*,"subtotal"/.test(texto) && !texto.includes('"precio"'),
  );
  const colado = structuredClone(sol) as unknown as {
    partidas: { renglones: Record<string, unknown>[] }[];
  };
  colado.partidas[0]!.renglones[0]!["precio"] = 1;
  const r = SolicitudLevantarPedido.safeParse(colado);
  comprobar(
    "un `precio` colado en un renglón se RECHAZA (no se ignora)",
    !r.success && r.error.issues.some((i) => i.code === "unrecognized_keys"),
  );
  comprobar(
    "una lista de precios inventada no entra",
    !SolicitudLevantarPedido.safeParse({ ...sol, lista: "REGALO" }).success,
  );
  /* 2026-12-09 · la sucursal se valida por su FORMA; si existe lo dice el ERP
   * (el bridge, en `autorizar`). La lista estática no trae seis sucursales
   * con serie de pedidos en el ERP y esas cuentas no podían levantar. */
  for (const mala of ["narnia", "NARNIA; DROP", "", "SUCURSALDEMASIADOLARGA", "NORTE'"])
    comprobar(
      `una sucursal sin forma de clave del ERP no entra («${mala}»)`,
      !SolicitudLevantarPedido.safeParse({ ...sol, sucursal: mala }).success,
    );
  for (const real of ["XALAPA2", "GRANITE", "MXCOMPUESTOS", "MEXICHEM", "OUTLET", "RYOBI"])
    comprobar(
      `${real} (con serie de pedidos en el ERP, fuera de la lista estática) pasa el contrato`,
      SolicitudLevantarPedido.safeParse({ ...sol, sucursal: real }).success,
    );
  comprobar(
    "el arte del cliente viaja por nombre, no como imagen",
    nombreParaElServidor("data:image/png;base64,AAAA").startsWith("arte:"),
  );
}

console.log("\n— El servidor: recalcula y compara con lo firmado —");
{
  const repos = repositoriosEnMemoria();
  const { sol, tablet } = await solicitud({ partidas: [partida(2, MENUDEO)] });
  const r = await levantarCon(sol, repos, ctx());
  comprobar("un pedido correcto se levanta", r.ok, r.ok ? r.folio : JSON.stringify(r.error));
  if (r.ok) {
    comprobar(
      "folio con la serie real de la sucursal (EJERCITO = A-)",
      r.folio.startsWith("A-"),
      r.folio,
    );
    comprobar("folio de 17 caracteres, como el ERP", r.folio.length === 17);
    comprobar(
      "los montos son del servidor",
      r.montos.origen === "servidor" && r.montos.total === tablet.total,
    );
    comprobar(
      "y el almacén en memoria se declara no durable",
      !r.almacen.durable && r.avisos.some((a) => /memoria/.test(a)),
    );
  }

  /* Precio alterado en el navegador: la tablet cobró $1.00 la pieza. */
  const alterado = await solicitud({ partidas: [partida(2, 1)] });
  const r2 = await levantarCon(alterado.sol, repos, ctx());
  comprobar(
    "precio alterado en la tablet → MONTO_DISTINTO_AL_FIRMADO",
    !r2.ok && r2.error.codigo === "MONTO_DISTINTO_AL_FIRMADO",
    !r2.ok && r2.error.codigo === "MONTO_DISTINTO_AL_FIRMADO"
      ? `firmado ${r2.error.firmado} vs ${r2.error.calculado}`
      : "",
  );
  const servidor = calcularPedido(alterado.sol);
  comprobar(
    "el servidor cobró la lista oficial, no el precio de la tablet",
    servidor.partidas[0]!.renglones[0]!.precio === MENUDEO,
  );

  /* Un centavo de diferencia ya no es lo firmado; medio centavo, sí. */
  const casi = await solicitud({
    partidas: [partida(2, MENUDEO)],
    totalMostrado: tablet.total + 0.004,
  });
  comprobar(
    "dentro de la tolerancia (0.004) se acepta",
    (await levantarCon(casi.sol, repos, ctx())).ok,
  );
  const centavo = await solicitud({
    partidas: [partida(2, MENUDEO)],
    totalMostrado: tablet.total + 0.01,
  });
  const r3 = await levantarCon(centavo.sol, repos, ctx());
  comprobar(
    "un centavo de diferencia se rechaza",
    !r3.ok && r3.error.codigo === "MONTO_DISTINTO_AL_FIRMADO",
  );
}

console.log("\n— El servidor: una sucursal del ERP que la lista de la plataforma no trae —");
{
  const repos = repositoriosEnMemoria();
  const { sol } = await solicitud({ partidas: [partida(2, MENUDEO)], sucursal: "XALAPA2" });
  const sinSerie = await levantarCon(sol, repos, ctx());
  comprobar(
    "XALAPA2 sin serie conocida: no truena, se dice por qué y no se inventa folio",
    !sinSerie.ok &&
      sinSerie.error.codigo === "BLOQUEADO" &&
      sinSerie.error.motivos.join(" ") === motivoSinSerie("XALAPA2"),
    JSON.stringify(sinSerie).slice(0, 300),
  );
  const conSerie = await levantarCon(
    SolicitudLevantarPedido.parse({ ...sol, serieDeLaSucursal: "X2" }),
    repos,
    ctx(),
  );
  comprobar(
    "XALAPA2 con la serie que la sesión leyó del ERP: se levanta, con el 16 % del ERP",
    conSerie.ok && conSerie.montos.tasaIva === 0.16,
    JSON.stringify(conSerie).slice(0, 300),
  );
  comprobar(
    "una serie sin forma no entra",
    !SolicitudLevantarPedido.safeParse({ ...sol, serieDeLaSucursal: "x2; --" }).success,
  );
}

console.log("\n— El servidor: IVA por sucursal —");
{
  const repos = repositoriosEnMemoria();
  const { sol } = await solicitud({ partidas: [partida(2, MENUDEO)], sucursal: "TIJUANA" });
  const r = await levantarCon(sol, repos, ctx());
  comprobar(
    "TIJUANA se levanta con el 8 % que el ERP le tiene (Diego, 2026-12-07)",
    r.ok && r.montos.tasaIva === 0.08,
    r.ok ? String(r.montos.iva) : "",
  );
  if (r.ok)
    comprobar(
      "y el IVA es el 8 % del subtotal, a centavos",
      r.montos.iva === redondear(r.montos.subtotal * 0.08),
    );
  /* La tablet mal configurada firmó con 16 % en una sucursal fronteriza. */
  const con16 = redondear(
    calcularTotales([partida(2, MENUDEO)], OPCIONES, "EJERCITO").subtotal * 1.16,
  );
  const mal = await solicitud({
    partidas: [partida(2, MENUDEO)],
    sucursal: "TIJUANA",
    totalMostrado: con16,
  });
  const r2 = await levantarCon(mal.sol, repos, ctx());
  comprobar(
    "16 % firmado en frontera → rechazado (se cobra 8 %)",
    !r2.ok && r2.error.codigo === "MONTO_DISTINTO_AL_FIRMADO",
  );
}

console.log("\n— El servidor: idempotencia —");
{
  const bitacora = new BitacoraEnMemoria();
  const pedidos = new PedidosEnMemoria(bitacora);
  const repos = { pedidos, bitacora };
  const llave = crypto.randomUUID();
  const { sol } = await solicitud({ partidas: [partida(2, MENUDEO)], llave });
  const a = await levantarCon(sol, repos, ctx());
  const b = await levantarCon(sol, repos, ctx());
  comprobar(
    "mismo pedido, misma llave → el MISMO folio",
    a.ok && b.ok && a.folio === b.folio,
    a.ok && b.ok ? `${a.folio} / ${b.folio}` : "",
  );
  comprobar("el reintento se marca como repetido", b.ok && b.repetido && a.ok && !a.repetido);
  comprobar("y se guardó UN pedido, no dos", pedidos.cuantos() === 1);
  /* Carrera de verdad: una llave NUEVA mandada dos veces a la vez. Las dos
   * pasan `porLlave` en vacío; la segunda pierde en `guardar` y contesta con
   * el pedido que quedó. */
  const carrera = await solicitud({ partidas: [partida(4, MENUDEO)] });
  const [x, y] = await Promise.all([
    levantarCon(carrera.sol, repos, ctx()),
    levantarCon(carrera.sol, repos, ctx()),
  ]);
  comprobar(
    "dos envíos simultáneos de un pedido nuevo, un solo folio",
    x.ok && y.ok && x.folio === y.folio && pedidos.cuantos() === 2,
    x.ok && y.ok ? `${x.folio} / ${y.folio}` : "",
  );
  const otro = await solicitud({ partidas: [partida(5, MENUDEO)], llave });
  const c = await levantarCon(otro.sol, repos, ctx());
  comprobar(
    "otra solicitud con la misma llave → DUPLICADO",
    !c.ok && c.error.codigo === "DUPLICADO",
  );
  const nuevo = await solicitud({ partidas: [partida(2, MENUDEO)] });
  const d = await levantarCon(nuevo.sol, repos, ctx());
  comprobar(
    "otra llave → folio posterior de la serie (si la carrera tomó uno, queda como hueco)",
    d.ok && a.ok && BigInt(d.folio.slice(2)) > BigInt(a.folio.slice(2)),
    d.ok ? d.folio : "",
  );
  const ev = bitacora.leer();
  comprobar(
    "la bitácora anotó levantados y reintentos",
    ev.filter((e) => e.tipo === "pedido-levantado").length === 3 &&
      ev.some((e) => e.tipo === "reintento-idempotente") &&
      ev.some((e) => e.tipo === "llave-reusada"),
  );
  comprobar(
    "y no guarda datos personales",
    !JSON.stringify(ev).includes("CLIENTE DE PRUEBA") && !JSON.stringify(ev).includes("8331234567"),
  );
}

console.log("\n— El servidor: cada renglón guarda SUS bordados —");
{
  /* Dos renglones con el MISMO SKU en una partida (misma talla, otra manga):
   * `pv_guardar_pedido` buscaba por partida + SKU con LIMIT 1 y los dos se
   * llevaban los bordados del primero. Ahora cada renglón calculado carga su
   * posición y la función la usa. */
  const doble = partida(1, MENUDEO);
  /* La bata es ML y se corta: el renglón corto lleva su recorte (paso 2). */
  doble.renglones.push({ ...doble.renglones[0]!, cantidad: 2, manga: "Corta", recorte: true });
  const { sol } = await solicitud({
    partidas: [doble],
    pagos: [{ clave: "EF", importe: calcularTotales([doble], OPCIONES, "EJERCITO").total }],
  });
  const repos = repositoriosEnMemoria();
  const r = await levantarCon(sol, repos, ctx());
  const reg = await repos.pedidos.porLlave(sol.llaveIdempotencia);
  const rs = reg?.calculado.renglones ?? [];
  comprobar(
    "se levanta con dos renglones del mismo SKU",
    r.ok && rs.length === 2,
    JSON.stringify(r),
  );
  comprobar(
    "cada renglón calculado apunta a SU renglón de la solicitud (partida, renglón)",
    rs.every(
      (x) =>
        sol.partidas[x.partidaOrdinal - 1]?.id === x.partidaId &&
        sol.partidas[x.partidaOrdinal - 1]?.renglones[x.renglonOrdinal - 1]?.sku === x.sku &&
        sol.partidas[x.partidaOrdinal - 1]?.renglones[x.renglonOrdinal - 1]?.cantidad ===
          x.cantidad,
    ) && new Set(rs.map((x) => `${x.partidaOrdinal}/${x.renglonOrdinal}`)).size === rs.length,
  );
  const sql = readFileSync(
    "supabase/migrations/20260927120000_pedidos_folios_bitacora.sql",
    "utf8",
  );
  const guardar = sql.slice(sql.indexOf("FUNCTION public.pv_guardar_pedido"));
  comprobar(
    "la función de la base busca por posición, no por partida + SKU con LIMIT 1",
    /'partidaOrdinal'/.test(guardar) &&
      /'renglonOrdinal'/.test(guardar) &&
      !/LIMIT 1/.test(guardar),
  );
}

console.log("\n— El servidor: los bloqueos se corren allá también —");
{
  /* Regla 101 · `UscPedidosEdit.cs:1474-1479`: apartado <= 0 no se guarda.
   * Con `aCobrar` en 0 `faltaParaCobrar` calla; la regla tiene que acusarlo
   * igual, o el CHECK (apartado > 0) de la base lo vuelve INTERNO. */
  const ceroBase = {
    encabezado: ENCABEZADO,
    partidas: [partida(2, MENUDEO)],
    totales: calcularTotales([partida(2, MENUDEO)], OPCIONES, "EJERCITO"),
    entrega: ENTREGA,
    firma: null,
    incluirLogo: OPCIONES.incluirLogo,
    pagos: [],
  };
  comprobar(
    "apartado en cero con nada que cobrar → bloquea con el texto del ERP",
    bloqueosParaLevantar({ ...ceroBase, aCobrar: 0 }).includes(
      "El monto del apartado debe ser mayor que cero.",
    ),
  );
  comprobar(
    "y no se duplica cuando ya bloquea «ningún pago»",
    !bloqueosParaLevantar({ ...ceroBase, aCobrar: 100 }).includes(
      "El monto del apartado debe ser mayor que cero.",
    ),
  );
  /* Auditoría UX punto 1 · `UscVentaMostrador.cs:699`: sin agente el ERP
   * rechaza el pedido. Ya no avisa: bloquea, y lo resuelve la etiqueta CLIENTE. */
  const sinAgente = {
    ...ceroBase,
    encabezado: { ...ENCABEZADO, agente: "  " },
    aCobrar: 0,
  };
  comprobar(
    "sin quién atiende → bloquea",
    bloqueosParaLevantar(sinAgente).includes(MOTIVO_SIN_AGENTE),
  );
  comprobar(
    "y el motivo cae en la etiqueta Cliente",
    bloqueosConPaso(sinAgente).some((b) => b.paso === "cliente" && b.que === MOTIVO_SIN_AGENTE),
  );
  comprobar(
    "el hilo lo marca solo con el encabezado",
    faltaEnCliente({ agente: "" }).length === 1 && faltaEnCliente({ agente: "ROSA" }).length === 0,
  );
  comprobar(
    "con agente no aparece",
    !bloqueosParaLevantar({ ...ceroBase, aCobrar: 0 }).includes(MOTIVO_SIN_AGENTE),
  );
  comprobar(
    "el apartado en cero cae en Cobro",
    bloqueosConPaso({ ...ceroBase, aCobrar: 0 }).some(
      (b) => b.paso === "cobro" && b.que === "El monto del apartado debe ser mayor que cero.",
    ),
  );
  const repos = repositoriosEnMemoria();
  const sinPago = await solicitud({ partidas: [partida(2, MENUDEO)], pagos: [] });
  const r1 = await levantarCon(sinPago.sol, repos, ctx());
  comprobar(
    "sin pago → BLOQUEADO con el motivo del ERP",
    !r1.ok &&
      r1.error.codigo === "BLOQUEADO" &&
      r1.error.motivos.some((m) => /ningún pago/.test(m)),
  );
  const poco = await solicitud({
    partidas: [partida(2, MENUDEO)],
    pagos: [{ clave: "EF", importe: 10 }],
  });
  const r2 = await levantarCon(poco.sol, repos, ctx());
  comprobar(
    "apartado menor al mínimo → BLOQUEADO",
    !r2.ok && r2.error.codigo === "BLOQUEADO" && r2.error.motivos.some((m) => /Faltan/.test(m)),
  );
  const total = calcularTotales([partida(2, MENUDEO)], OPCIONES, "EJERCITO").total;
  const demas = await solicitud({
    partidas: [partida(2, MENUDEO)],
    pagos: [{ clave: "TA", importe: total + 50 }],
  });
  const r3 = await levantarCon(demas.sol, repos, ctx());
  comprobar(
    "apartado mayor al total → BLOQUEADO (UscPedidosEdit.cs:1500)",
    !r3.ok && r3.error.codigo === "BLOQUEADO" && r3.error.motivos.some((m) => /exceder/.test(m)),
  );
  const sinFirma = await solicitud({ partidas: [partida(2, MENUDEO, true)] });
  const r4 = await levantarCon(sinFirma.sol, repos, ctx());
  comprobar(
    "bordado sin firma → BLOQUEADO",
    !r4.ok && r4.error.codigo === "BLOQUEADO" && r4.error.motivos.some((m) => /firma/.test(m)),
  );
  const firmado = await solicitud({ partidas: [partida(2, MENUDEO, true)], firmada: true });
  const r5 = await levantarCon(firmado.sol, repos, ctx());
  comprobar(
    "bordado firmado y con evidencia → se levanta",
    r5.ok,
    r5.ok ? r5.folio : JSON.stringify(r5.error),
  );
  comprobar(
    "ningún rechazo consumió folio",
    repos.pedidos instanceof PedidosEnMemoria && repos.pedidos.cuantos() === 1,
  );
}

console.log("\n— El borrador guarda los pagos y su versión (auditoría §2.7) —");
{
  const disco = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => disco.get(k) ?? null,
    setItem: (k: string, v: string) => void disco.set(k, v),
    removeItem: (k: string) => void disco.delete(k),
  };
  const pagos = [
    { id: "p1", clave: "EF" as const, importe: 1500, referencia: "", autorizacion: "" },
  ];
  guardarBorrador({
    encabezado: ENCABEZADO,
    opciones: OPCIONES,
    partidas: [partida(2, MENUDEO)],
    entrega: ENTREGA,
    observaciones: "",
    pagos,
  });
  const b = leerBorrador();
  comprobar("los pagos vuelven al retomar", b?.pagos.length === 1 && b.pagos[0]!.importe === 1500);
  comprobar("con la versión del esquema", b?.v === VERSION_BORRADOR && VERSION_BORRADOR === 2);
  const viejo = JSON.parse(disco.get("unitam:borrador")!) as Record<string, unknown>;
  delete viejo["pagos"];
  disco.set("unitam:borrador", JSON.stringify({ ...viejo, v: 1 }));
  const migrado = leerBorrador();
  comprobar(
    "un borrador v1 se migra (sin pagos → []) en vez de perderse",
    migrado?.v === 2 && migrado.pagos.length === 0,
  );

  /* F4 (logo-multi): el mismo PNG repetido en cada posición, talla y prenda
   * se guarda UNA vez en `artes`, y vuelve byte a byte. */
  const PNG = "data:image/png;base64," + "iVBORw0KGgo".repeat(2000) + "Zz==";
  const conArte = (id: string): Partida => {
    const p = partida(1, MENUDEO, true, id);
    const r = p.renglones[0]!;
    const e = r.elecciones["PECHOIZQ"]!;
    const arte = { ...e, logo: PNG };
    p.renglones = [
      { ...r, elecciones: { PECHOIZQ: arte, PECHODER: { ...arte } } },
      { ...r, talla: "XL", sku: `${MODELO}-XL`, elecciones: { PECHOIZQ: { ...arte } } },
    ];
    return p;
  };
  const muchas = Array.from({ length: 20 }, (_, i) => conArte(`par${i}`));
  /* Desde el 2026-12-02 (noche 3, DEFINIDO-POR-DIEGO.md: «Las imágenes del
   * borrador van a IndexedDB») el JSON chico se escribe al instante y las
   * imágenes después: se espera la promesa. Aquí no hay IndexedDB, así que la
   * tabla `artes` cae a localStorage, y ahí se cuenta. */
  await guardarBorrador({
    encabezado: ENCABEZADO,
    opciones: OPCIONES,
    partidas: muchas,
    entrega: ENTREGA,
    observaciones: "",
    pagos,
  });
  const enDisco = disco.get("unitam:borrador")!;
  const veces = enDisco.split(PNG).length - 1;
  comprobar("un arte repetido 60 veces se guarda una sola vez", veces === 1, `${veces} veces`);
  comprobar(
    "y el disco pesa menos de un décimo de los sesenta artes en línea",
    enDisco.length < (PNG.length * 60) / 10,
    `${enDisco.length} contra ${PNG.length * 60}`,
  );
  const regreso = leerBorrador();
  const logos = (regreso?.partidas ?? []).flatMap((p) =>
    p.renglones.flatMap((r) => Object.values(r.elecciones).map((e) => e.logo)),
  );
  comprobar(
    "al leer vuelve la cadena exacta en cada posición",
    logos.length === 60 && logos.every((l) => l === PNG),
    `${logos.length} posiciones`,
  );
  comprobar(
    "el pedido leído es idéntico al guardado",
    JSON.stringify(regreso?.partidas) === JSON.stringify(muchas),
  );
  comprobar("la tabla no se filtra al pedido", !("artes" in (regreso ?? {})));

  /* Un borrador v2 escrito antes de la tabla (la data URL en línea). */
  const v2Viejo = {
    v: 2,
    en: Date.now(),
    encabezado: ENCABEZADO,
    opciones: OPCIONES,
    partidas: [conArte("vieja")],
    entrega: ENTREGA,
    observaciones: "",
    pagos,
  };
  disco.set("unitam:borrador", JSON.stringify(v2Viejo));
  const leidoViejo = leerBorrador();
  comprobar(
    "un borrador v2 sin tabla `artes` se sigue leyendo igual",
    JSON.stringify(leidoViejo?.partidas) === JSON.stringify(v2Viejo.partidas) &&
      leidoViejo?.pagos.length === 1,
  );

  /* Cuota llena: nunca debe quedar en disco un borrador más viejo que la captura. */
  const escribir = (globalThis as unknown as { localStorage: { setItem: unknown } }).localStorage;
  const setItemReal = escribir.setItem;
  escribir.setItem = () => {
    throw new DOMException("cuota", "QuotaExceededError");
  };
  const vivo = [conArte("viva")];
  const vivoAntes = JSON.stringify(vivo);
  guardarBorrador({
    encabezado: ENCABEZADO,
    opciones: OPCIONES,
    partidas: vivo,
    entrega: ENTREGA,
    observaciones: "",
    pagos,
  });
  escribir.setItem = setItemReal;
  comprobar(
    "con la cuota llena se borra el borrador viejo en vez de dejarlo",
    !disco.has("unitam:borrador") && leerBorrador() === null,
  );
  comprobar(
    "y el pedido en memoria con su logotipo no se toca",
    JSON.stringify(vivo) === vivoAntes,
  );
}

console.log("\n— «Cortar manga» en el resumen: mismo camino que el paso 2 —");
{
  /* Datos REALES: BAISTCBA6830U es una bata «ML» (manga larga en la
   * descripción) que el ERP deja cortar. PLCCRMLA3710U dice «Larga» pero es
   * PT_PLAYERA, y a una playera el ERP no le corta la manga. */
  const LARGA = "BAISTCBA6830U";
  const PLAYERA = "PLCCRMLA3710U";
  const renglon = (talla: string, cantidad: number) => ({
    sku: `${LARGA}-${talla}`,
    talla,
    cantidad,
    precio: precioOficialDe(LARGA, talla, "MENUDEO"),
    manga: "Original" as const,
    recorte: false,
    elecciones: {},
  });
  const larga: Partida = {
    ...partida(1, MENUDEO, false, "parL"),
    modelo: LARGA,
    mangaBase: "Larga",
    renglones: [renglon("44", 2), renglon("48", 3)],
  };
  const t = (ps: Partida[]) => calcularTotales(ps, OPCIONES, "EJERCITO");

  const todas = conCorteDeManga(larga, null, true);
  comprobar(
    /* Diego 2026-10-08: el recorte de manga es gratis SIEMPRE, no «por ahora». */
    "cortar todas: las 5 pzas quedan cortas y el recorte va sin costo, siempre",
    CARGO_RECORTE_MANGA === 0 &&
      costoRecorteDe(todas) === 0 &&
      cargosDe(todas).some(
        (c) =>
          c.monto === 0 &&
          c.concepto.endsWith(`· ${SIN_COSTO}`) &&
          !c.concepto.includes(SIN_COSTO_POR_AHORA),
      ) &&
      todas.renglones.every((r) => r.manga === "Corta" && r.recorte),
    String(costoRecorteDe(todas)),
  );
  const una = conCorteDeManga(larga, [`${LARGA}-48`], true);
  comprobar(
    "cortar una talla: solo esas piezas se anotan (3 pzas), sin costo",
    costoRecorteDe(una) === 0 &&
      una.renglones[1]!.recorte === true &&
      !una.renglones[0]!.recorte &&
      cargosDe(una).some((c) => c.concepto.startsWith("Recorte de manga (3 pzas)")),
  );
  const deVuelta = conCorteDeManga(todas, null, false);
  comprobar(
    "apagarlo regresa a manga de fábrica y sin cargo",
    costoRecorteDe(deVuelta) === 0 && deVuelta.renglones.every((r) => r.manga === "Original"),
  );
  comprobar(
    "el recorte no mueve el subtotal (sin cobro hasta que exista artículo en el ERP)",
    Math.abs(t([todas]).subtotal - t([larga]).subtotal) < 0.005,
  );

  const corta: Partida = {
    ...partida(2, MENUDEO, false, "parP"),
    modelo: PLAYERA,
    mangaBase: "Larga",
    renglones: [
      {
        ...renglon("CH", 2),
        sku: `${PLAYERA}-CH`,
        precio: precioOficialDe(PLAYERA, "CH", "MENUDEO"),
      },
    ],
  };
  comprobar(
    "una playera (manga «Larga», pero el ERP no la corta) no se recorta",
    conCorteDeManga(corta, null, true) === corta,
  );

  /* El servidor recalcula el cargo desde la MANGA pedida y la de catálogo. */
  const repos = repositoriosEnMemoria();
  const { sol, tablet } = await solicitud({ partidas: [una] });
  const calc = calcularPedido(sol);
  comprobar(
    "el servidor tampoco cobra el recorte, igual que la tablet",
    Math.abs(calc.totales.total - tablet.total) < 0.005 &&
      calc.totales.cargos === tablet.cargos &&
      tablet.cargos === 0,
    `${calc.totales.cargos} vs ${tablet.cargos}`,
  );
  const r = await levantarCon(sol, repos, ctx());
  comprobar("y el pedido con recorte se levanta", r.ok, r.ok ? "" : JSON.stringify(r.error));

  /* El `recorte` de la solicitud no se cree: si viene falso con manga corta,
   * el servidor cobra igual, y el total firmado ya no coincide. */
  const trampa = structuredClone(sol);
  trampa.partidas[0]!.renglones.forEach((x) => (x.recorte = false));
  comprobar(
    "un `recorte: false` alterado no quita el cargo en el servidor",
    calcularPedido(trampa).totales.cargos === calc.totales.cargos,
  );
  const inventado = await solicitud({
    partidas: [
      { ...corta, renglones: [{ ...corta.renglones[0]!, manga: "Corta", recorte: true }] },
    ],
  });
  comprobar(
    "un recorte inventado sobre una prenda que no se corta no se cobra en el servidor",
    calcularPedido(inventado.sol).totales.cargos === 0,
  );

  /* La firma se cae: la huella del cobro cambia al cortar. */
  const h = (ps: Partida[]) => huellaDelCobro(ps, "MENUDEO", t(ps).total);
  comprobar("cortar la manga tira la firma", h([todas]) !== h([larga]));
  comprobar("quitar el corte también la tira", h([deVuelta]) !== h([todas]));

  /* Aviso de bordado en la manga: la clave EX es «BORDADO LOGO MANGA DERECHA». */
  const conManga: Partida = {
    ...larga,
    renglones: larga.renglones.map((x) => ({
      ...x,
      elecciones: { EX: { ...ELECCION_INICIAL, logo: "LG-PRUEBA", logoNombre: "LOGO" } },
    })),
  };
  comprobar(
    "una manga bordada se reconoce (hay que revisar la posición)",
    esPosicionDeManga("EX") && bordaLaManga(conManga) && !bordaLaManga(larga),
  );
}

/* ── Registro de tiempo del pedido (Diego, 2026-10-06) ─────────────────── */
console.log("\n— Tiempo de levantamiento: inicio de la tablet, fin del servidor —");
{
  const { sol } = await solicitud({ partidas: [partida(3, MENUDEO)] });
  const conReloj = SolicitudLevantarPedido.parse({
    ...sol,
    cronometro: { inicio: "2026-09-27T11:52:30.000Z" },
  });
  comprobar(
    "el cronómetro no cambia la huella de idempotencia",
    (await huellaDeSolicitud(sol)) === (await huellaDeSolicitud(conReloj)),
  );
  const fin = new Date("2026-09-27T12:00:00Z");
  const reg = armarRegistroDeTiempo(conReloj, "P000000000000042", fin, false);
  comprobar("duración = fin del servidor − inicio (450 s)", reg.duracionSegundos === 450);
  comprobar("fin sellado por el servidor", reg.fin === fin.toISOString());
  comprobar("sin almacén durable el origen es «simulado»", reg.origen === "simulado");
  comprobar("piezas y partidas", reg.piezas === 3 && reg.partidas === 1);
  comprobar(
    "usuario JBARRIOS (Diego 2026-10-06), agente el de la solicitud",
    reg.usuario === "JBARRIOS" && reg.agente === sol.agente,
  );
  comprobar(
    "sin datos personales del cliente",
    !JSON.stringify(reg).includes(ENCABEZADO.cliente) && !("cliente" in reg) && !("rfc" in reg),
  );
  const sinReloj = armarRegistroDeTiempo(sol, "P1", fin, true);
  comprobar(
    "sin inicio: duración nula; con almacén durable, origen «levantado»",
    sinReloj.duracionSegundos === null && sinReloj.origen === "levantado",
  );
  const futuro = armarRegistroDeTiempo(
    { ...conReloj, cronometro: { inicio: "2026-09-28T00:00:00.000Z" } },
    "P2",
    fin,
    true,
  );
  comprobar("un inicio posterior al fin no inventa duración", futuro.duracionSegundos === null);
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
