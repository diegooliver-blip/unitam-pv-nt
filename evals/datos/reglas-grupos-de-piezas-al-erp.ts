import { anticipoDe } from "@/lib/anticipo";
import { clavePosicion, POSICIONES } from "@/lib/ajuste-logo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  ELECCION_INICIAL,
  type Eleccion,
  type Entrega,
  type Opciones,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { JsonPedidoPvZ } from "@/lib/erp/pedido-pv/tipos";
import { precioDeLogotipoEnErp } from "@/lib/erp/precios-de-logotipo";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { activarGrupo, separarPiezas } from "@/lib/personalizacion/grupos-de-piezas";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { cuantosTextosDeClave, precioTexto, SKU_TEXTO_1 } from "@/lib/texto-bordado";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";
import {
  crearEnvioPedidoPv,
  diferenciasDeMontos,
  JsonPedidoPvZ as JsonDelBridgeZ,
  llavePrecio,
  preciosQueHacenFalta,
  validarSucursal,
  type AccesoPedidoPv,
  type JsonPedidoPv as JsonDelBridge,
} from "../../bridge/pedido-pv";

/* GRUPOS DE PIEZAS HASTA EL ERP (orden de Diego, 2026-12-09) · el ejemplo de la
 * orden armado COMPLETO con las funciones reales: tablet (`calcularTotales`) →
 * solicitud (`armarSolicitud`) → servidor (`levantarCon`) → `armarPedidoPv` →
 * las revisiones puras del bridge (`bridge/pedido-pv.ts`) con un acceso falso.
 * Nada toca el SQL: `ejecutar` es un doble y nunca corre el SP.
 *
 *   30 piezas de una prenda: 10 CH, 10 0L, 10 XL →
 *   3 CH logo A · 7 CH logo B · 10 0L logo C · 8 XL texto · 1 XL logo D · 1 XL sin bordado. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

/* Una prenda REAL del catálogo con CH, 0L y XL, una posición de logotipo (0803…)
 * y una de UN texto (0801… «TEXTO»), las dos de su propio catálogo de posiciones. */
const TALLAS = ["CH", "0L", "XL"] as const;
const elegida = PRENDAS.map((p) => {
  if (!TALLAS.every((t) => p.tallas.includes(t))) return null;
  if (!TALLAS.every((t) => (precioOficialDe(p.sku, t, "MENUDEO") ?? 0) > 0)) return null;
  const suyas = POSICIONES.filter(
    (x) => x.genericos.includes(genericoDeSku(p.sku)) && x.estatus !== 2,
  );
  const logo = suyas.find((x) => x.sublinea === "03" && !/NO USAR|TEXTO|NOMBRE/i.test(x.descripcion));
  const texto = suyas.find(
    (x) =>
      x.sublinea === "01" &&
      /TEXTO/i.test(x.descripcion) &&
      !/NO USAR/i.test(x.descripcion) &&
      cuantosTextosDeClave(clavePosicion(x)) === 1,
  );
  return logo && texto ? { p, logo: clavePosicion(logo), texto: clavePosicion(texto) } : null;
}).find((x) => x != null);
if (!elegida) throw new Error("Ninguna prenda del catálogo sirve para el ejemplo (CH, 0L, XL)");
const MODELO = elegida.p.sku;
const POS = elegida.logo;
const POS_TEXTO = elegida.texto;
console.log(`Prenda ${MODELO} · logotipo en ${POS} · texto en ${POS_TEXTO}`);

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

/* Logotipos EXISTENTES (claves de prueba, sólo para distinguirlos). */
const logo = (clave: string): Record<string, Eleccion> => ({
  [POS]: {
    ...ELECCION_INICIAL,
    logo: clave,
    logoNombre: `LOGO ${clave}`,
    arteDelCliente: false,
    tamano: "chico",
    tipo: "Bordado dry action",
    texto: { ...TEXTO_INICIAL },
    generado: true,
  },
});
type Nombres = { talla: string; cantidad: number; textos: string[] }[];
const texto = (t: string, nombres?: Nombres, hilo = "1018"): Record<string, Eleccion> => ({
  [POS_TEXTO]: {
    ...ELECCION_INICIAL,
    modo: "texto",
    texto: {
      ...TEXTO_INICIAL,
      texto: t,
      hiloClave: hilo,
      tipoLetra: "14",
      ...(nombres ? { nombresPorPieza: nombres } : {}),
    },
    generado: true,
  },
});
const A = "LN9001";
const B = "LN9002";
const C = "LN9003";
const D = "LN9004";

const renglon = (
  talla: string,
  cantidad: number,
  elecciones: Record<string, Eleccion> = {},
): RenglonTalla => ({
  sku: `${MODELO}-${talla}`,
  talla,
  cantidad,
  precio: precioOficialDe(MODELO, talla, "MENUDEO"),
  manga: "Original",
  recorte: false,
  elecciones,
});
const poner = (r: RenglonTalla, elecciones: Record<string, Eleccion>): RenglonTalla => ({
  ...r,
  elecciones,
});
const partida = (renglones: RenglonTalla[]): Partida => ({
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
  renglones,
});

const ENC = {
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

/** Tablet → solicitud → servidor. Con la misma llave, el mismo registro. */
async function levantar(partidas: Partida[], llave: string) {
  const tablet = calcularTotales(partidas, OPCIONES, ENC.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const cruda = await armarSolicitud(
    {
      encabezado: ENC,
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
    llave,
  );
  const forma = SolicitudLevantarPedido.safeParse(cruda);
  if (!forma.success)
    return { tablet, cruda, registro: null, error: JSON.stringify(forma.error.issues).slice(0, 300) };
  const repos = repositoriosEnMemoria();
  const res = await levantarCon(forma.data, repos, {
    requestId: "req",
    usuarioId: null,
    ahora: new Date("2026-09-27T12:00:00Z"),
  });
  const registro = res.ok ? ((await repos.pedidos.porLlave(llave)) ?? null) : null;
  return { tablet, cruda, registro, error: res.ok ? "" : JSON.stringify(res).slice(0, 400) };
}
const EXISTENCIAS = Object.fromEntries(
  TALLAS.map((t) => [`${MODELO}${t}`, { tienda: 5, almacen: 100 }]),
);

/* ── 1. EL EJEMPLO DE DIEGO ─────────────────────────────────────────────── */
console.log("\n— 1. El ejemplo de Diego, armado completo —");
let ch = poner(separarPiezas(renglon("CH", 10, logo(B)), 3), logo(A)); // g1 7 B · g2 3 A
const l0 = renglon("0L", 10, logo(C));
let xl = poner(separarPiezas(renglon("XL", 10, texto("DIEGO RUIZ")), 1), logo(D)); // g1 8 texto · g2 1 D
xl = separarPiezas(activarGrupo(xl, "g1"), 1); // g3: 1 sin bordado
const ejemplo = await levantar([partida([ch, l0, xl])], "11111111-1111-4111-8111-111111111111");
comprobar("el servidor levantó el pedido con grupos", !!ejemplo.registro, ejemplo.error);
if (!ejemplo.registro) process.exit(1);
const reg = ejemplo.registro;
const armado = armarPedidoPv({ registro: reg }, { existencias: EXISTENCIAS });
const j = armado.json;
comprobar("el JSON cumple la estructura de salida", JsonPedidoPvZ.safeParse(j).success);
const bloquean = armado.pendientes.filter((p) => p.tipo === "captura" || p.tipo === "plataforma");
comprobar(
  "sin pendientes de captura ni de plataforma",
  bloquean.length === 0,
  bloquean.map((p) => `${p.campo}: ${p.motivo}`).join(" | "),
);
const prendas = j.PedidoPartidas.filter((p) => p.clave === MODELO);
const fila = (talla: string, cantidad: number, n = 0) =>
  prendas.filter((p) => p.talla === talla && p.cantidad === cantidad)[n];

/* (a) */
comprobar(
  "(a) Σ piezas por SKU = lo pedido (10 CH, 10 0L, 10 XL)",
  TALLAS.every(
    (t) => prendas.filter((p) => p.talla === t).reduce((a, p) => a + p.cantidad, 0) === 10,
  ) && prendas.reduce((a, p) => a + p.cantidad, 0) === 30,
  prendas.map((p) => `${p.num_part}:${p.talla}×${p.cantidad}`).join(" "),
);
comprobar(
  "(a) cant_tienda + cant_almpt = cantidad en cada renglón, y la tienda no se promete dos veces",
  prendas.every((p) => p.cant_tienda + p.cant_almpt === p.cantidad) &&
    TALLAS.every(
      (t) => prendas.filter((p) => p.talla === t).reduce((a, p) => a + p.cant_tienda, 0) <= 5,
    ),
  prendas.map((p) => `${p.talla}×${p.cantidad}: ${p.cant_tienda}t/${p.cant_almpt}a`).join(" "),
);

/* (b) */
const nums = j.PedidoPartidas.map((p) => p.num_part);
comprobar(
  "(b) 6 personalizaciones = 6 num_part, sin duplicados ni huecos (001…006)",
  prendas.length === 6 &&
    new Set(nums).size === nums.length &&
    [...nums].sort().join() === nums.map((_, i) => String(i + 1).padStart(3, "0")).join(),
  nums.join(","),
);
comprobar(
  "(b) ninguna talla se repite dentro de un num_part",
  new Set(prendas.map((p) => `${p.num_part}|${p.talla}`)).size === prendas.length,
);

/* (c) */
const kitDe = (clave: string) => j.Pedlogos.filter((k) => k.logo === clave);
const liga = (clave: string, talla: string, cantidad: number) => {
  const k = kitDe(clave);
  const de = prendas.filter((p) => p.num_part === k[0]?.num_part);
  return (
    k.length === 1 &&
    k[0]!.cantidad === cantidad &&
    de.length === 1 &&
    de[0]!.talla === talla &&
    de[0]!.cantidad === cantidad
  );
};
const verKit = j.Pedlogos.map((k) => `${k.num_part}:${k.logo}/${k.cve_logotipo}×${k.cantidad}`).join(" ");
comprobar("(c) logo A → el num_part de las 3 CH, cantidad 3", liga(A, "CH", 3), verKit);
comprobar("(c) logo B → el num_part de las 7 CH, cantidad 7", liga(B, "CH", 7), verKit);
comprobar("(c) logo C → el num_part de las 10 0L, cantidad 10", liga(C, "0L", 10), verKit);
comprobar("(c) logo D → un num_part de 1 XL, cantidad 1", liga(D, "XL", 1), verKit);
comprobar(
  "(c) el texto cobra LG006A × 8 en el num_part de las 8 XL",
  liga(SKU_TEXTO_1, "XL", 8) && kitDe(SKU_TEXTO_1)[0]?.cve_logotipo === SKU_TEXTO_1,
  verKit,
);
comprobar("(c) 5 renglones de kit, ni uno más", j.Pedlogos.length === 5, String(j.Pedlogos.length));
const nombres = j.PedidoNombres ?? [];
const ligasN = j.PedidoNombresPartidas ?? [];
comprobar(
  "(c) el texto: UN pvpednombre y su liga a las 8 XL de SU num_part",
  nombres.length === 1 &&
    nombres[0]!.nombre === "DIEGO RUIZ" &&
    ligasN.length === 1 &&
    ligasN[0]!.kit === kitDe(SKU_TEXTO_1)[0]?.num_part &&
    ligasN[0]!.talla === "XL" &&
    ligasN[0]!.cantidad === 8,
  JSON.stringify(ligasN),
);

/* (d) */
const conKit = new Set([...j.Pedlogos.map((k) => k.num_part), ...ligasN.map((n) => n.kit)]);
const sinBordado = prendas.filter((p) => !conKit.has(p.num_part));
comprobar(
  "(d) el grupo sin bordado (1 XL) va en su num_part, sin kit, sin nombre y sin cargo",
  sinBordado.length === 1 && sinBordado[0]!.talla === "XL" && sinBordado[0]!.cantidad === 1,
  sinBordado.map((p) => `${p.num_part}:${p.talla}×${p.cantidad}`).join(" "),
);
comprobar("(d) y sin digitalización (logotipos existentes)", !j.PedidoDigit?.length);

/* (e) */
const m = reg.calculado.montos;
const t = ejemplo.tablet;
const pLogo = (clave: string) => kitDe(clave)[0]?.preciou ?? NaN;
const bordadosAMano = r2(
  3 * pLogo(A) + 7 * pLogo(B) + 10 * pLogo(C) + 1 * pLogo(D) + 8 * (precioTexto(1, "MENUDEO") ?? NaN),
);
const prendasAMano = r2(
  TALLAS.reduce((a, x) => a + 10 * (precioOficialDe(MODELO, x, "MENUDEO") ?? NaN), 0),
);
comprobar(
  "(e) prendas: armado = servidor = tablet = 10 × cada talla",
  r2(prendas.reduce((a, p) => a + p.total, 0)) === r2(m.subtotalPrendas) &&
    r2(m.subtotalPrendas) === r2(t.subtotalPrendas) &&
    r2(m.subtotalPrendas) === prendasAMano,
  `${r2(prendas.reduce((a, p) => a + p.total, 0))} / ${m.subtotalPrendas} / ${t.subtotalPrendas} / ${prendasAMano}`,
);
comprobar(
  "(e) bordados: armado = servidor = tablet = 3A + 7B + 10C + 1D + 8 textos",
  r2(j.Pedlogos.reduce((a, k) => a + k.total, 0)) === r2(m.subtotalBordados) &&
    r2(m.subtotalBordados) === r2(t.subtotalBordados) &&
    r2(m.subtotalBordados) === bordadosAMano,
  `${r2(j.Pedlogos.reduce((a, k) => a + k.total, 0))} / ${m.subtotalBordados} / ${t.subtotalBordados} / ${bordadosAMano}`,
);
comprobar(
  "(e) el precio de cada kit es el de IV00108 de su clave",
  j.Pedlogos.every(
    (k) =>
      Math.abs(
        (precioDeLogotipoEnErp(k.cve_logotipo, k.cve_lp) ?? precioTexto(1, "MENUDEO") ?? NaN) -
          k.preciou,
      ) < 0.005,
  ),
);
comprobar(
  "(e) total: encabezado del armado = servidor = tablet",
  Math.abs(j.pedidoEnc.total - m.total) <= 0.02 && Math.abs(m.total - t.total) <= 0.02,
  `${j.pedidoEnc.total} / ${m.total} / ${t.total}`,
);

/* ── 2. SIN GRUPOS: BYTE A BYTE ─────────────────────────────────────────── */
console.log("\n— 2. Un pedido sin grupos arma igual que siempre —");
{
  const llano = () => [
    renglon("CH", 10, logo(B)),
    renglon("0L", 10, logo(C)),
    renglon("XL", 10, texto("DIEGO RUIZ")),
  ];
  const arma = async (rs: RenglonTalla[]) => {
    const l = await levantar([partida(rs)], "22222222-2222-4222-8222-222222222222");
    return l.registro
      ? JSON.stringify(armarPedidoPv({ registro: l.registro }, { existencias: EXISTENCIAS }))
      : `ERROR ${l.error}`;
  };
  const base = await arma(llano());
  comprobar("el pedido sin grupos levanta y arma", !base.startsWith("ERROR"), base.slice(0, 200));
  const vacios = await arma(llano().map((r) => ({ ...r, grupos: [] })));
  comprobar("(f) `grupos` ausente = `grupos: []`: el mismo JSON, byte a byte", base === vacios);
  /* Partir una talla en grupos con la MISMA personalización no cambia nada. */
  const [c0, ...resto] = llano();
  const iguales = await arma([separarPiezas(c0!, 3, true), ...resto]);
  comprobar("(f) grupos con personalización idéntica: el mismo JSON, byte a byte", base === iguales);
  const jb = JSON.parse(base).json as typeof j;
  const np = (talla: string) => jb.PedidoPartidas.find((p) => p.talla === talla)?.num_part;
  const mismoPrecio =
    precioOficialDe(MODELO, "CH", "MENUDEO") === precioOficialDe(MODELO, "0L", "MENUDEO");
  comprobar(
    "(f) sin grupos la partida del NT sigue siendo modelo + precio + lista (CH y 0L juntas si cuestan igual)",
    jb.PedidoPartidas.length === 3 && (np("CH") === np("0L")) === mismoPrecio,
    jb.PedidoPartidas.map((p) => `${p.num_part}:${p.talla}`).join(" "),
  );
  comprobar(
    "(f) y el kit del logo cuelga de esa partida con las piezas de sus tallas",
    jb.Pedlogos.filter((k) => k.logo === B).length === 1 &&
      jb.Pedlogos.find((k) => k.logo === B)!.num_part === np("CH"),
  );
}

/* ── 3. EL BRIDGE, SIN LEVANTARLO ───────────────────────────────────────── */
console.log("\n— 3. Las revisiones puras del bridge con el pedido armado —");
{
  const forma = JsonDelBridgeZ.safeParse(j);
  comprobar(
    "forma: el JSON armado pasa el esquema del bridge",
    forma.success,
    forma.success ? "" : JSON.stringify(forma.error.issues).slice(0, 300),
  );
  const jb = j as unknown as JsonDelBridge;
  comprobar("sucursal: PRUEBAS pasa", validarSucursal(jb) === null, j.general.cve_sucursal);
  /* IV00108 de mentira, construido APARTE del armado: catálogo oficial y listas de bordado. */
  const precios = new Map<string, number>();
  const faltan = preciosQueHacenFalta(jb);
  for (const { articulo, lista } of faltan) {
    const precio = articulo.startsWith(MODELO)
      ? precioOficialDe(MODELO, articulo.slice(MODELO.length), "MENUDEO")
      : articulo === SKU_TEXTO_1
        ? precioTexto(1, "MENUDEO")
        : precioDeLogotipoEnErp(articulo, lista);
    if (precio != null) precios.set(llavePrecio(articulo, lista), precio);
  }
  comprobar(
    "precios: la misma SKU en dos num_part pide UN precio (por artículo y lista)",
    faltan.filter((f) => f.articulo.startsWith(MODELO)).length === 3,
    faltan.map((f) => f.articulo).join(","),
  );
  const dif = diferenciasDeMontos(jb, precios);
  comprobar("montos: cuadran renglón por renglón y en el encabezado", dif.length === 0, dif.join(" | "));

  let ejecutado = "";
  const acceso: AccesoPedidoPv = {
    precios: async () => precios,
    ejecutar: async (json) => {
      ejecutado = json;
      return { serie: "PB", folio: 1, mapa: new Map() };
    },
  };
  const envio = crearEnvioPedidoPv({
    acceso,
    imagen: () => ({ url: "http://no-se-usa", simular: true }),
    registro: null,
  });
  const rev = await envio.revisar({ json: j });
  comprobar(
    "revisar (sin escritura): 200, la SKU repetida en varios num_part NO se rechaza",
    rev.status === 200 && rev.cuerpo.ok && ejecutado === "",
    JSON.stringify(rev.cuerpo).slice(0, 300),
  );
  const env = await envio.manejar({ idempotencia: "grupos-al-erp-0001", json: j, imagenes: [] });
  comprobar(
    "envío con un SP de mentira: llega al EXEC",
    env.status === 200 && env.cuerpo.ok && ejecutado !== "",
    JSON.stringify(env.cuerpo).slice(0, 300),
  );
  const alSp = JSON.parse(ejecutado || "{}") as Record<string, { num_part?: string }[]>;
  const llaveDe = (n: string) => Object.keys(alSp).find((k) => k.toLowerCase() === n.toLowerCase());
  const partes = alSp[llaveDe("pedidoPartidas") ?? ""] ?? [];
  const logos = alSp[llaveDe("pedidoLogos") ?? ""] ?? [];
  comprobar(
    "lo que recibiría el SP: 6 partidas con su num_part y 5 kits con el suyo",
    partes.length === 6 &&
      new Set(partes.map((p) => p.num_part)).size === 6 &&
      logos.length === 5 &&
      logos.every((k) => partes.some((p) => p.num_part === k.num_part)),
    `${partes.map((p) => p.num_part).join(",")} · ${logos.map((k) => k.num_part).join(",")}`,
  );
}

/* ── 4. NOMBRES POR PIEZA: cada grupo, los suyos ────────────────────────── */
console.log("\n— 4. Nombre por pieza con dos grupos de la misma talla —");
{
  const de7: Nombres = [
    { talla: "CH", cantidad: 4, textos: ["ANA"] },
    { talla: "CH", cantidad: 3, textos: ["LUIS"] },
  ];
  const de3: Nombres = [
    { talla: "CH", cantidad: 2, textos: ["EVA"] },
    { talla: "CH", cantidad: 1, textos: ["RAUL"] },
  ];
  /* g1: 7 CH con sus nombres · g2: 3 CH con los suyos y otro hilo. */
  const chN = poner(separarPiezas(renglon("CH", 10, texto("ANA", de7)), 3), texto("EVA", de3, "1001"));
  const l = await levantar([partida([chN])], "33333333-3333-4333-8333-333333333333");
  comprobar("levanta", !!l.registro, l.error);
  const rs = l.cruda.partidas[0]?.renglones ?? [];
  const listaDe = (r: (typeof rs)[number]) => r.bordados[0]?.texto.nombresPorPieza ?? [];
  comprobar(
    "la solicitud abre dos renglones de CH (7 y 3), cada uno con SU lista",
    rs.length === 2 &&
      rs.map((r) => r.cantidad).join() === "7,3" &&
      listaDe(rs[0]!).map((n) => n.textos[0]).join() === "ANA,LUIS" &&
      listaDe(rs[1]!).map((n) => n.textos[0]).join() === "EVA,RAUL",
    rs.map((r) => `${r.cantidad}:${listaDe(r).map((n) => n.textos[0]).join("+")}`).join(" | "),
  );
  comprobar(
    "los nombres de cada renglón suman las piezas de SU grupo (no las 10 de la talla)",
    rs.every((r) => listaDe(r).reduce((a, n) => a + n.cantidad, 0) === r.cantidad),
  );
  if (l.registro) {
    const a = armarPedidoPv({ registro: l.registro }, { existencias: EXISTENCIAS });
    const malos = a.pendientes.filter((p) => /pvpednommod/.test(p.campo));
    comprobar("el armado no reclama la lista", malos.length === 0, malos.map((p) => p.motivo).join(" | "));
    const ns = a.json.PedidoNombres ?? [];
    const ls = a.json.PedidoNombresPartidas ?? [];
    const kitDeN = (nombre: string) =>
      ls.filter((x) => x.num_part === ns.find((n) => n.nombre === nombre)?.num_part);
    const np = (cantidad: number) =>
      a.json.PedidoPartidas.find((p) => p.clave === MODELO && p.cantidad === cantidad)?.num_part;
    const va = (nombre: string, piezas: number, grupo: number) => {
      const k = kitDeN(nombre);
      return k.length === 1 && k[0]!.cantidad === piezas && k[0]!.kit === np(grupo);
    };
    comprobar(
      "ANA (4) y LUIS (3) van al num_part de las 7; EVA (2) y RAUL (1), al de las 3",
      ns.length === 4 && va("ANA", 4, 7) && va("LUIS", 3, 7) && va("EVA", 2, 3) && va("RAUL", 1, 3),
      JSON.stringify(ls),
    );
    comprobar(
      "y el texto se cobra × las piezas de cada grupo (7 y 3)",
      a.json.Pedlogos.map((k) => k.cantidad).sort().join() === "3,7",
      a.json.Pedlogos.map((k) => `${k.num_part}×${k.cantidad}`).join(" "),
    );
  }
  /* La lista de la TALLA entera (10 nombres) en un grupo de 3: no viaja callada. */
  const de10: Nombres = [{ talla: "CH", cantidad: 10, textos: ["TODOS"] }];
  const mal = poner(separarPiezas(renglon("CH", 10, texto("ANA", de7)), 3), texto("TODOS", de10, "1001"));
  const lm = await levantar([partida([mal])], "44444444-4444-4444-8444-444444444444");
  if (lm.registro) {
    const a = armarPedidoPv({ registro: lm.registro }, { existencias: EXISTENCIAS });
    comprobar(
      "un grupo de 3 con 10 nombres se frena contra las piezas del GRUPO (pendiente de captura)",
      !a.listoParaEnviar &&
        a.pendientes.some((p) => p.tipo === "captura" && /3 pieza\(s\) y 10/.test(p.motivo)),
      a.pendientes.map((p) => p.motivo).join(" | ").slice(0, 300),
    );
  } else comprobar("el servidor frena el grupo de 3 con 10 nombres", true, lm.error.slice(0, 200));
}

console.log(
  fallas === 0 ? "\nGRUPOS DE PIEZAS AL ERP: todo en orden" : `\nGRUPOS DE PIEZAS AL ERP: ${fallas} falla(s)`,
);
process.exit(fallas === 0 ? 0 : 1);
