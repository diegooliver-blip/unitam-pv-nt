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
import { llaveDeLogo, POSICION } from "@/lib/erp/pedido-nt/armar";
import {
  repartoTiendaAlmPt,
  PARTIDA_DIGIT,
  posicionCompletaDe,
  seccionPartidas,
} from "@/lib/erp/pedido-pv/partidas";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";

/* PARTIDAS DE `Usp_InsPedidoPv` (pvpedmod + pvPedKitLog + pvpeddigit), armadas
 * desde lo que guardó el servidor por el mismo camino que reglas-erp-pedido-nt:
 * BAISTCBA6830U en tallas 40 (16), 44 (3) y 46 (10), un logo en 0803Y1 (arriba de la bolsa izquierda; PT_BATA en
 * pvuPosicionPrenda). Hasta el 2026-10-20 decía 0803ÑB, que es de CHAMARRA:
 * el mismo error de PB 10572 que ahora se frena (`claveDeOtraPrenda`). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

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

/* Con `conTexto`, cada talla lleva además un texto bordado en 0801PZ (bordar
 * texto lado izquierdo, del catálogo real de esta prenda). */
let conTexto = false;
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
      ...(conTexto
        ? {
            "0801PZ": {
              ...ELECCION_INICIAL,
              modo: "texto" as const,
              texto: { ...TEXTO_INICIAL, texto: "DIEGO RUIZ", hiloClave: "1018", tipoLetra: "14" },
              generado: true,
            },
          }
        : {}),
    },
  };
}

function partida(arteNuevo: boolean): Partida {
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
      renglon("40", 16, arteNuevo),
      renglon("44", 3, arteNuevo),
      renglon("46", 10, arteNuevo),
    ],
  };
}

async function registroDe(arteNuevo: boolean) {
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
  const partidas = [partida(arteNuevo)];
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

console.log("\n— Posición: el patrón acepta Ñ —");
const partes = POSICION.exec(POS);
comprobar(
  "0803Y1 → linea 08, sublinea 03, posición Y1",
  !!partes && partes[1] === "08" && partes[2] === "03" && partes[3] === "Y1",
);
comprobar("0803PI sigue partiendo", POSICION.exec("0803PI")?.[3] === "PI");

console.log("\n— Logo existente: 3 tallas (16, 3, 10), un bordado —");
const reg = await registroDe(false);
const llave = llaveDeLogo(reg.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
const existencia = (sku: string) => ({ tienda: sku.endsWith("40") ? 5 : 100, almacen: 100 });
const s = seccionPartidas({ registro: reg, claves: { [llave]: "LN0042" } }, existencia);
const { pvpedmod, pvPedKitLog } = s.datos;
comprobar("3 renglones de pvpedmod", pvpedmod.length === 3, String(pvpedmod.length));
comprobar(
  "clave de 13, talla del ERP, cantidad entera, sucursal PRUEBAS",
  pvpedmod.every(
    (r) =>
      r.clave === MODELO &&
      r.talla.length === 2 &&
      Number.isInteger(r.cantidad) &&
      r.cve_sucursal === "PRUEBAS",
  ),
);
comprobar(
  "xsurtir = cantidad",
  pvpedmod.every((r) => r.xsurtir === r.cantidad),
);
comprobar(
  "preciou sin IVA = precio del servidor",
  pvpedmod.every((r, i) => r.preciou === r2(reg.calculado.renglones[i]!.precioUnitario)),
  pvpedmod.map((r) => r.preciou).join(", "),
);
comprobar(
  "cve_lp = ID de lista del ERP",
  pvpedmod.every((r) => r.cve_lp === "MENUDEO"),
);
comprobar(
  "con logotipo nada sale de tienda: todo a ALM PT (spu_Pedidos_Ins_Upd:1381-1405)",
  pvpedmod.every((r) => r.cant_tienda === 0 && r.cant_almpt === r.cantidad),
  JSON.stringify(pvpedmod.map((r) => [r.cant_tienda, r.cant_almpt])),
);
{
  /* Sin logotipo: de tienda lo que alcance (40 → 5 de 16), el resto a ALM PT. */
  const sinLogo = structuredClone(reg);
  sinLogo.solicitud.opciones.incluirLogo = false;
  const m = seccionPartidas({ registro: sinLogo }, existencia).datos.pvpedmod;
  comprobar(
    "sin logotipo: tienda lo que alcanza y el resto a ALM PT; tienda + almpt = cantidad",
    m[0]!.cant_tienda === 5 &&
      m[0]!.cant_almpt === m[0]!.cantidad - 5 &&
      m.every((r) => r.cant_tienda! + r.cant_almpt! === r.cantidad),
    JSON.stringify(m.map((r) => [r.talla, r.cantidad, r.cant_tienda, r.cant_almpt])),
  );
  const conCinta = structuredClone(sinLogo);
  conCinta.solicitud.opciones.incluirCinta = true;
  comprobar(
    "con cinta nada sale de tienda",
    seccionPartidas({ registro: conCinta }, existencia).datos.pvpedmod.every(
      (r) => r.cant_tienda === 0,
    ),
  );
  const poco = seccionPartidas({ registro: sinLogo }, () => ({ tienda: 0, almacen: 2 }));
  comprobar(
    "ALM PT sin piezas suficientes: aviso de Sistemas (el excedente iría a producción)",
    poco.pendientes.some((p) => p.campo === "pvpedmod.cant_almpt" && p.tipo === "sistemas"),
  );
}
comprobar(
  "reparto: la tienda se topa a la cantidad y nunca es negativa",
  JSON.stringify(repartoTiendaAlmPt(3, 10, false)) === '{"cant_tienda":3,"cant_almpt":0}' &&
    JSON.stringify(repartoTiendaAlmPt(3, -4, false)) === '{"cant_tienda":0,"cant_almpt":3}' &&
    JSON.stringify(repartoTiendaAlmPt(3, 10, true)) === '{"cant_tienda":0,"cant_almpt":3}',
);
const sumaPrendas = r2(pvpedmod.reduce((a, r) => a + r.cantidad * r.preciou!, 0));
comprobar(
  "Σ prendas = subtotal de prendas del servidor",
  Math.abs(sumaPrendas - reg.calculado.montos.subtotalPrendas) <= 0.01,
  `${sumaPrendas} vs ${reg.calculado.montos.subtotalPrendas}`,
);
/* LA PARTIDA DEL NT (num_part): tallas del mismo modelo y precio juntas; una
 * talla con otro precio (extendida) es otra partida (N- 110526, NORTE). */
const porPrecio = new Map<number, string[]>();
for (const x of pvpedmod)
  porPrecio.set(x.preciou!, [...(porPrecio.get(x.preciou!) ?? []), x.num_part]);
comprobar(
  "num_part: mismo precio → misma partida; otro precio → otra",
  [...porPrecio.values()].every((ns) => new Set(ns).size === 1) &&
    new Set([...porPrecio.values()].map((ns) => ns[0])).size === porPrecio.size,
  JSON.stringify(pvpedmod.map((x) => [x.talla, x.preciou, x.num_part])),
);
comprobar(
  "num_part en orden de aparición: 001, 002…",
  pvpedmod[0]?.num_part === "001" &&
    [...new Set(pvpedmod.map((x) => x.num_part))].every(
      (n, i) => n === String(i + 1).padStart(3, "0"),
    ),
);
const partidasNt = [...new Set(pvpedmod.map((x) => x.num_part))];
comprobar(
  "un renglón de kitlog por partida del NT",
  pvPedKitLog.length === partidasNt.length &&
    pvPedKitLog.every((kk) => partidasNt.includes(kk.num_part)),
  `${pvPedKitLog.length} kit vs ${partidasNt.length} partidas`,
);
comprobar(
  "cada kit lleva las piezas de SU partida (29 = 16 + 3 + 10 en total)",
  pvPedKitLog.every(
    (kk) =>
      kk.cantidad ===
      pvpedmod.filter((x) => x.num_part === kk.num_part).reduce((a, x) => a + x.cantidad, 0),
  ) && pvPedKitLog.reduce((a, kk) => a + kk.cantidad, 0) === 29,
  JSON.stringify(pvPedKitLog.map((kk) => [kk.num_part, kk.cantidad])),
);
const k = pvPedKitLog[0]!;
comprobar("Y1 / 08 / 03", k.cve_posic === "Y1" && k.cve_linea === "08" && k.cve_sublinea === "03");
comprobar(
  "cve_logotipo = LG00xx del tamaño",
  /^LG\d{3}[A-Z]$/.test(k.cve_logotipo ?? ""),
  String(k.cve_logotipo),
);
comprobar("logo existente viaja en logo, sin ref_logo", k.logo === "LN0042" && k.ref_logo === null);
const precioBordado = reg.calculado.renglones[0]!.bordados![0]!.precioUnitario;
comprobar("preciou sin IVA del servidor", k.preciou === r2(precioBordado), `${k.preciou}`);
comprobar(
  "total = cantidad × preciou en cada kit",
  pvPedKitLog.every((kk) => kk.total === r2(kk.cantidad * kk.preciou!)),
);
const sumaKit = r2(pvPedKitLog.reduce((a, kk) => a + kk.total!, 0));
comprobar(
  "Σ kitlog = subtotal de bordados",
  Math.abs(sumaKit - reg.calculado.montos.subtotalBordados) <= 0.01,
  `${sumaKit} vs ${reg.calculado.montos.subtotalBordados}`,
);
comprobar("sin pendientes", s.pendientes.length === 0, JSON.stringify(s.pendientes));
comprobar(
  "el SP ya inserta las partidas: sin aviso de secciones comentadas",
  !s.pendientes.some((p) => p.campo === "Usp_InsPedidoPv"),
);
comprobar(
  "logo existente: viaja en pvPedKitLog.logo sin pendiente (SP con LEFT JOIN desde 2026-10-12)",
  s.datos.pvPedKitLog.every((k) => k.logo === "LN0042" && k.ref_logo === null) &&
    !s.pendientes.some((p) => p.campo === "pvPedKitLog.logo"),
);
const sinEx = seccionPartidas({ registro: reg, claves: { [llave]: "LN0042" } });
comprobar(
  "sin existencia conocida: nunca null — todo a ALM PT + aviso",
  sinEx.datos.pvpedmod.every((r) => r.cant_tienda === 0 && r.cant_almpt === r.cantidad) &&
    sinEx.pendientes.some((p) => p.campo === "pvpedmod.cant_tienda"),
);

console.log("\n— Mismo modelo, dos precios (dos partidas), logo Y texto en ambas —");
conTexto = true;
const regT = await registroDe(false);
conTexto = false;
const llaveT = llaveDeLogo(regT.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
const sT = seccionPartidas({ registro: regT, claves: { [llaveT]: "LN0042" } }, existencia);
const modT = sT.datos.pvpedmod;
const kitT = sT.datos.pvPedKitLog;
const partesT = [...new Set(modT.map((x) => x.num_part))];
const piezasDe = (np: string) =>
  modT.filter((x) => x.num_part === np).reduce((a, x) => a + x.cantidad, 0);
comprobar(
  "dos partidas del NT para el mismo modelo (talla 46 con otro precio)",
  partesT.length === 2 && new Set(modT.map((x) => x.clave)).size === 1,
  JSON.stringify(modT.map((x) => [x.talla, x.preciou, x.num_part])),
);
comprobar(
  "cada partida lleva SU logo y SU texto en pvPedKitLog (2 × 2 renglones)",
  kitT.length === 4 &&
    partesT.every(
      (np) =>
        kitT.filter((k) => k.num_part === np && k.ruta === "").length === 1 &&
        kitT.filter((k) => k.num_part === np && k.ruta !== "").length === 1,
    ),
  JSON.stringify(kitT.map((k) => [k.num_part, k.cve_logotipo, k.ruta, k.cantidad])),
);
comprobar(
  "el num_part de cada renglón del kit (logo y texto) es el de su prenda: mismo modelo y sus piezas",
  kitT.every(
    (k) =>
      modT.some((x) => x.num_part === k.num_part && x.clave === k.clave) &&
      k.cantidad === piezasDe(k.num_part),
  ),
  JSON.stringify(kitT.map((k) => [k.num_part, k.cantidad, piezasDe(k.num_part)])),
);
comprobar(
  "Σ kitlog (logos + textos) = subtotal de bordados, sin pendientes de monto",
  Math.abs(
    r2(kitT.reduce((a, k) => a + (k.total ?? 0), 0)) - regT.calculado.montos.subtotalBordados,
  ) <= 0.01 && !sT.pendientes.some((p) => /total|preciou/.test(p.campo)),
  JSON.stringify(sT.pendientes),
);

console.log("\n— Arte nuevo: ref_logo y DIGITALIZACION como servicio —");
const reg2 = await registroDe(true);
const s2 = seccionPartidas({ registro: reg2 }, () => ({ tienda: 100, almacen: 100 }));
const k2 = s2.datos.pvPedKitLog;
comprobar(
  "un kitlog por partida, con ref_logo y sin logo",
  k2.length ===
    new Set(s2.datos.pvpedmod.filter((x) => !x.clave.startsWith("DIGIT")).map((x) => x.num_part))
      .size && k2.every((kk) => !!kk.ref_logo && kk.logo === null),
  JSON.stringify(k2[0]),
);
const digit = s2.datos.pvpedmod.filter((r) => r.clave === PARTIDA_DIGIT.clave);
comprobar(
  "una partida DIGITALIZACION, como el ERP: cant_tienda 1, cant_almpt 0",
  digit.length === 1 &&
    digit[0]!.cant_tienda === 1 &&
    digit[0]!.cant_almpt === 0 &&
    digit[0]!.cantidad === 1,
  JSON.stringify(digit),
);
comprobar(
  "DIGITALIZACION como en el ERP: clave «DIGITALIZACIO» + talla «N» (176 045 filas reales de pvpedmod)",
  digit[0]?.clave === "DIGITALIZACIO" &&
    digit[0]?.talla === "N" &&
    `${digit[0]?.clave}${digit[0]?.talla}` === "DIGITALIZACION" &&
    !s2.pendientes.some((p) => p.campo === "pvpedmod.talla"),
  JSON.stringify(digit),
);
comprobar(
  "pvpeddigit liga el mismo ref_logo",
  s2.datos.pvpeddigit?.length === 1 && s2.datos.pvpeddigit[0]!.ref_logo === k2[0]!.ref_logo,
  JSON.stringify(s2.datos.pvpeddigit),
);
const prendas2 = s2.datos.pvpedmod.filter((r) => r.clave !== PARTIDA_DIGIT.clave);
const suma2 = r2(prendas2.reduce((a, r) => a + r.cantidad * r.preciou!, 0));
comprobar(
  "Σ prendas (sin el servicio) = subtotal de prendas",
  Math.abs(suma2 - reg2.calculado.montos.subtotalPrendas) <= 0.01,
);
comprobar(
  "ningún pendiente de montos",
  !s2.pendientes.some((p) => /preciou|total/.test(p.campo)),
  JSON.stringify(s2.pendientes),
);

/* Simulación de Diego 2026-10-08: las clásicas «98», «NX», «EX» son la clave
 * representativa de un encuadre (POSICIONES_PREVIA), no de la prenda; se
 * traducen al encuadre en el catálogo real de la prenda y la técnica. */
for (const corta of ["98", "NX", "EX", "U4"]) {
  const r = posicionCompletaDe(corta, "BLCG00DA27", "Bordado");
  comprobar(
    `«${corta}» bordado en BLCG00DA27 → posición 0801/0803 de la prenda`,
    !("motivo" in r) && r.linea === "08" && ["01", "03"].includes(r.sublinea),
    JSON.stringify(r),
  );
  /* Diego, 2026-10-08: la traducción es respaldo de datos viejos, no se
   * aplica en silencio: pide confirmar la posición. */
  comprobar(
    `«${corta}» traducida pide «Confirma la posición: …»`,
    !("motivo" in r) && /^Confirma la posición: /.test(r.confirmar ?? ""),
    JSON.stringify(r),
  );
}
{
  const r = posicionCompletaDe("0803P5", "BLCG00DA27", "Bordado");
  comprobar(
    "una clave completa del ERP viaja tal cual, sin pedir confirmación",
    !("motivo" in r) && r.confirmar === undefined && r.clave === "P5",
    JSON.stringify(r),
  );
}
{
  const r = posicionCompletaDe("NX", "BLCG00DA27", "Impreso");
  comprobar(
    "«NX» impreso → sublínea 05",
    !("motivo" in r) && r.sublinea === "05",
    JSON.stringify(r),
  );
  const sin = posicionCompletaDe("NX", "BLCG00DA27", "Vinil");
  comprobar(
    "posición sin alta para prenda+técnica → captura, en palabras de mostrador",
    "motivo" in sin &&
      sin.tipo === "captura" &&
      /no está dada de alta en el ERP.*elige otra/.test(sin.motivo),
    JSON.stringify(sin),
  );
}

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
