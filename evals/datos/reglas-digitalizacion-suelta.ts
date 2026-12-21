import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  ELECCION_INICIAL,
  type ArteAjustado,
  type Eleccion,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { bloqueosParaLevantar } from "@/lib/cierre";
import { MENSAJE_DIGITALIZACION_SOLA } from "@/lib/digitalizacion-suelta";
import {
  OBSERVACION_PENDIENTE_DE_LOGO,
  type DigitalizacionSuelta,
} from "@/lib/digitalizacion-suelta";
import { altasDeLasPartidas, envioPedidoPvDelPlan } from "@/lib/erp/plan-json";
import { huellasDeSueltas, revisarLoFirmado } from "@/lib/evidencia-preview";
import { partidasADisco, sueltasDeDisco } from "@/lib/borrador";
import { solicitudSinFirma } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { calcularPedido } from "@/server/pedidos/calcular";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";

/* LA DIGITALIZACIÓN COMO PRODUCTO DEL CATÁLOGO (Diego, 2026-11-04).
 * `src/lib/digitalizacion-suelta.ts`. Cobro en el servidor + envío al PV:
 *   1 · sólo pendiente: 1 partida DIGITALIZACIO ×1 a $137.93, sin pvpeddigit,
 *       observación «PENDIENTE DE SUBIR LOGOTIPO», listo para enviar.
 *   2 · sólo logo: partida + pvpeddigit ligado al alta del logotipo, con la
 *       técnica, el tamaño y la medida planeados.
 *   3 · dos sueltas: UNA partida DIGITALIZACIO cantidad 2.
 *   4 · suelta + prenda con el mismo logo: no se cobra dos veces.
 *   5 · lista DISTRIBUIDOR: mismo $137.93, cve_lp de la lista.
 *   + validación Zod, huellas de lo firmado, borrador. */

let fallas = 0;
let pasan = 0;
function ok(que: string, cond: boolean, detalle = "") {
  if (cond) pasan += 1;
  else {
    fallas += 1;
    console.error(`✗ ${que}${detalle ? ` — ${detalle}` : ""}`);
  }
}

const PRECIO = 137.93;
const MODELO = "BAISTCBA6830U";
const POS = "0803Y1";
const ARTE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const opciones: Opciones = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const encabezado = {
  cliente: "CLIENTE DE PRUEBA",
  clienteClave: "C000123",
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
  registrado: true,
  factura: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "fisica",
} as unknown as Encabezado;
const entrega: Entrega = {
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

const arte = (anchoCm: number, altoCm: number): ArteAjustado =>
  ({
    aro: null,
    anchoCm,
    altoCm,
    vertices: [],
    segmentos: [],
    claveTamano: "",
    confianza: 1,
    anchoPx: 100,
    altoPx: 100,
  }) as ArteAjustado;

const logoDelCliente: Eleccion = {
  ...ELECCION_INICIAL,
  modo: "imagen",
  logo: "ARTE-CLIENTE",
  logoNombre: ARTE,
  arteDelCliente: true,
  arte: arte(8, 6),
  tamano: "chico",
  tipo: "Bordado dry action",
  texto: { ...TEXTO_INICIAL },
  descripcion: "LOGO SUELTO DE PRUEBA",
  generado: true,
};

const suelta = (
  id: string,
  modo: "logo" | "pendiente",
  lista: DigitalizacionSuelta["lista"] = "MENUDEO",
): DigitalizacionSuelta => ({
  id,
  modo,
  ...(modo === "logo" ? { eleccion: logoDelCliente } : {}),
  tecnica: "Bordado dry action",
  tamanoPlaneado: "chico",
  posicionPlaneada: { clave: POS, descripcion: "Arriba de la bolsa izquierda" },
  lista,
});

const prendaCon = (e: Eleccion): Partida =>
  ({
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
        sku: `${MODELO}-40`,
        talla: "40",
        cantidad: 2,
        precio: precioOficialDe(MODELO, "40", "MENUDEO"),
        manga: "Original",
        recorte: false,
        elecciones: { [POS]: e },
      },
    ],
  }) as unknown as Partida;

function caso(
  partidas: Partida[],
  sueltas: DigitalizacionSuelta[],
  enc: Encabezado = encabezado,
  observaciones = "",
) {
  const t = calcularTotales(partidas, opciones, enc.sucursal, sueltas);
  const estado = {
    encabezado: enc,
    opciones,
    partidas,
    entrega,
    observaciones,
    pagos: [{ id: "p0", clave: "EF", importe: t.total, referencia: "", autorizacion: "" }] as never,
    totalMostrado: t.total,
    digitalizaciones: sueltas,
  };
  const sol = solicitudSinFirma(estado, "00000000-0000-4000-8000-000000000001");
  const zod = SolicitudLevantarPedido.safeParse(sol);
  const calc = calcularPedido(sol);
  const altas = altasDeLasPartidas(enc, partidas, () => 1, sueltas);
  const envio = envioPedidoPvDelPlan({
    estado,
    altas,
    hoy: new Date("2026-11-04T12:00:00Z"),
  });
  const digit = envio.json.PedidoPartidas.filter((x) => x.clave.startsWith("DIGITALIZ"));
  return { t, sol, zod, calc, altas, envio, digit };
}

const bloqueantes = (r: ReturnType<typeof caso>) =>
  r.envio.porTipo.captura.concat(r.envio.porTipo.plataforma);

/* ── 1 · sólo pendiente ─────────────────────────────────────────────────── */
{
  const r = caso([], [suelta("d1", "pendiente")]);
  /* C41 (2026-12-21): la digitalización sola ya no es pedido, es solicitud de logotipo. */
  ok("1 · la solicitud sin prendas YA NO pasa el Zod (C41)", !r.zod.success && (r.zod.error?.message ?? "").includes(MENSAJE_DIGITALIZACION_SOLA));
  ok("1 · cargos = 137.93 en tablet", r.t.cargos === PRECIO, String(r.t.cargos));
  ok("1 · el servidor cobra 137.93", r.calc.montos.cargos === PRECIO, String(r.calc.montos.cargos));
  ok("1 · total con IVA 160.00", r.calc.montos.total === 160, String(r.calc.montos.total));
  ok("1 · el servidor bloquea sólo por C41", r.calc.bloqueos.join("|") === MENSAJE_DIGITALIZACION_SOLA, r.calc.bloqueos.join(" | "));
  ok("1 · una partida DIGITALIZACIO", r.digit.length === 1);
  ok("1 · cantidad 1", r.digit[0]?.cantidad === 1);
  ok("1 · preciou 137.93", r.digit[0]?.preciou === PRECIO, String(r.digit[0]?.preciou));
  ok("1 · sólo esa partida en pvpedmod", r.envio.json.PedidoPartidas.length === 1);
  ok("1 · sin pvpeddigit", r.envio.json.PedidoDigit.length === 0);
  ok("1 · sin alta de logotipo", r.envio.json.logotipos.length === 0 && r.altas.length === 0);
  ok(
    "1 · observación PENDIENTE DE SUBIR LOGOTIPO",
    (r.envio.json.PedidoObserv.observaciones ?? "").includes(OBSERVACION_PENDIENTE_DE_LOGO),
    String(r.envio.json.PedidoObserv.observaciones),
  );
  ok("1 · listo para enviar", r.envio.listoParaEnviar, bloqueantes(r).join(" | "));
  ok("1 · subtotal del encabezado 137.93", r.envio.json.pedidoEnc.subtotal === PRECIO);

  /* La observación se SUMA a la de la vendedora. */
  const c = caso([], [suelta("d1", "pendiente")], encabezado, "SE RECOGE EL VIERNES");
  const o = c.envio.json.PedidoObserv.observaciones ?? "";
  ok(
    "1 · se suma a lo que ya había",
    o.startsWith("SE RECOGE EL VIERNES") && o.includes(OBSERVACION_PENDIENTE_DE_LOGO),
    o,
  );
}

/* ── 2 · sólo logo ──────────────────────────────────────────────────────── */
{
  const r = caso([], [suelta("d1", "logo")]);
  ok("2 · Zod la rechaza por C41", !r.zod.success && (r.zod.error?.message ?? "").includes(MENSAJE_DIGITALIZACION_SOLA));
  ok("2 · el servidor cobra 137.93", r.calc.montos.cargos === PRECIO, String(r.calc.montos.cargos));
  ok("2 · el servidor bloquea sólo por C41", r.calc.bloqueos.join("|") === MENSAJE_DIGITALIZACION_SOLA, r.calc.bloqueos.join(" | "));
  ok("2 · una partida DIGITALIZACIO ×1", r.digit.length === 1 && r.digit[0]?.cantidad === 1);
  ok("2 · un alta de logotipo", r.envio.json.logotipos.length === 1);
  ok("2 · un pvpeddigit", r.envio.json.PedidoDigit.length === 1);
  const l = r.envio.json.logotipos[0];
  ok(
    "2 · pvpeddigit ligado al alta por ref_logo",
    !!l && r.envio.json.PedidoDigit[0]?.ref_logo === l.ref_logo,
    `${r.envio.json.PedidoDigit[0]?.ref_logo} vs ${l?.ref_logo}`,
  );
  ok("2 · alta con la técnica planeada", r.altas[0]?.entrada?.tecnica === "Bordado dry action");
  ok(
    "2 · alta con la medida planeada",
    r.altas[0]?.entrada?.anchoCm === 8 && r.altas[0]?.entrada?.altoCm === 6,
    `${r.altas[0]?.entrada?.anchoCm}×${r.altas[0]?.entrada?.altoCm}`,
  );
  ok(
    "2 · lo planeado va en la observación del alta",
    (l?.observacion ?? "").includes("planeado: Bordado dry action, chico") &&
      (l?.observacion ?? "").includes(POS),
    l?.observacion,
  );
  ok(
    "2 · sin observación de pendiente",
    !(r.envio.json.PedidoObserv.observaciones ?? "").includes(OBSERVACION_PENDIENTE_DE_LOGO),
  );
  ok("2 · sin renglón de kit (no se aplica a prenda)", r.envio.json.Pedlogos.length === 0);
  ok(
    "2 · los únicos pendientes que bloquean son del alta del logotipo (tela, hilos, contorno)",
    bloqueantes(r).every((x) => x.startsWith("logotipos[0].")),
    bloqueantes(r).join(" | "),
  );
}

/* ── 3 · dos sueltas ────────────────────────────────────────────────────── */
{
  const r = caso([], [suelta("d1", "pendiente"), suelta("d2", "logo")]);
  ok("3 · cobra dos", r.calc.montos.cargos === 2 * PRECIO, String(r.calc.montos.cargos));
  ok(
    "3 · UNA partida DIGITALIZACIO cantidad 2",
    r.digit.length === 1 && r.digit[0]?.cantidad === 2,
  );
  ok("3 · un pvpeddigit (sólo la de logo)", r.envio.json.PedidoDigit.length === 1);
  const dosPend = caso([], [suelta("d1", "pendiente"), suelta("d2", "pendiente")]);
  ok("3 · dos pendientes = dos cobros", dosPend.calc.montos.cargos === 2 * PRECIO);
}

/* ── 4 · suelta + prenda con el mismo logo ─────────────────────────────── */
{
  const r = caso([prendaCon(logoDelCliente)], [suelta("d1", "logo")]);
  const sola = caso([prendaCon(logoDelCliente)], []);
  ok("4 · Zod", r.zod.success, r.zod.error?.message);
  ok(
    "4 · no se cobra dos veces",
    r.calc.montos.cargos === sola.calc.montos.cargos && r.calc.montos.cargos === PRECIO,
    `${r.calc.montos.cargos} vs ${sola.calc.montos.cargos}`,
  );
  ok("4 · DIGITALIZACIO ×1", r.digit.length === 1 && r.digit[0]?.cantidad === 1);
  ok("4 · una sola alta", r.envio.json.logotipos.length === 1 && r.altas.length === 1);
  ok("4 · tablet y servidor coinciden", r.t.total === r.calc.montos.total);
  /* Otra técnica sí es otra digitalización. */
  const otra = caso([prendaCon(logoDelCliente)], [{ ...suelta("d1", "logo"), tecnica: "Impreso" }]);
  ok(
    "4 · otra técnica sí cobra aparte",
    otra.calc.montos.cargos === 2 * PRECIO,
    String(otra.calc.montos.cargos),
  );
}

/* ── 5 · lista DISTRIBUIDOR ─────────────────────────────────────────────── */
{
  const r = caso([], [suelta("d1", "pendiente", "DISTRIBUIDOR")]);
  ok(
    "5 · DISTRIBUIDOR cobra 137.93",
    r.calc.montos.cargos === PRECIO,
    String(r.calc.montos.cargos),
  );
  ok("5 · preciou 137.93", r.digit[0]?.preciou === PRECIO, String(r.digit[0]?.preciou));
  const sinMenudeo = caso([], [suelta("d1", "pendiente")]);
  ok(
    "5 · cve_lp de la lista (distinta a MENUDEO)",
    !!r.digit[0]?.cve_lp && r.digit[0]?.cve_lp !== sinMenudeo.digit[0]?.cve_lp,
    `${r.digit[0]?.cve_lp} / ${sinMenudeo.digit[0]?.cve_lp}`,
  );
  ok("5 · listo para enviar", r.envio.listoParaEnviar, bloqueantes(r).join(" | "));
}

/* ── El servidor LEVANTA un pedido de sólo digitalización ───────────────── */
{
  const r = caso([], [suelta("d1", "pendiente")]);
  const repos = repositoriosEnMemoria();
  const res = await levantarCon({ ...r.sol, llaveIdempotencia: crypto.randomUUID() }, repos, {
    requestId: "req",
    usuarioId: null,
    ahora: new Date("2026-11-04T12:00:00Z"),
  });
  /* C41 (2026-12-21): antes se levantaba; ahora el servidor lo rechaza. */
  ok(
    "el servidor NO levanta el pedido de sólo digitalización (C41)",
    res.ok === false && JSON.stringify(res).includes(MENSAJE_DIGITALIZACION_SOLA),
    JSON.stringify(res).slice(0, 300),
  );
  if (res.ok) ok("con su total de 160.00", res.montos.total === 160, String(res.montos.total));
}

/* ── Validación, firma y borrador ───────────────────────────────────────── */
{
  const vacio = caso([], []);
  ok("Zod rechaza un pedido sin prendas ni digitalizaciones", !vacio.zod.success);
  const bl = bloqueosParaLevantar({
    encabezado,
    partidas: [],
    totales: calcularTotales([], opciones, "EJERCITO"),
    entrega,
    firma: null,
    incluirLogo: true,
    pagos: [],
    aCobrar: 0,
  });
  ok("sin sueltas el pedido vacío sigue bloqueado", bl.includes("El pedido está vacío."));

  const malo = SolicitudLevantarPedido.safeParse({
    ...caso([], [suelta("d1", "pendiente")]).sol,
    digitalizaciones: [
      {
        id: "x",
        modo: "pendiente",
        tecnica: "Bordado",
        tamano: "chico",
        lista: "MENUDEO",
        logo: { logo: "L1", logoNombre: "L1", arteDelCliente: false },
      },
    ],
  });
  ok("Zod: modo pendiente no lleva logotipo", !malo.success);
  const conMonto = SolicitudLevantarPedido.safeParse({
    ...caso([], [suelta("d1", "pendiente")]).sol,
    digitalizaciones: [
      {
        id: "x",
        modo: "pendiente",
        tecnica: "Bordado",
        tamano: "chico",
        lista: "MENUDEO",
        monto: 1,
      },
    ],
  });
  ok("Zod: la suelta no admite monto del cliente", !conMonto.success);

  const a = huellasDeSueltas([suelta("d1", "logo")]);
  const b = huellasDeSueltas([{ ...suelta("d1", "logo"), tamanoPlaneado: "grande" }]);
  ok("cambiar el tamaño planeado tira la firma", revisarLoFirmado(a, b).invalida);
  ok(
    "sin cambio no la tira",
    !revisarLoFirmado(a, huellasDeSueltas([suelta("d1", "logo")])).invalida,
  );
  const pend = huellasDeSueltas([suelta("d1", "pendiente")]);
  ok("pasar de logo a pendiente la tira", revisarLoFirmado(a, pend).invalida);

  const disco = partidasADisco([], [suelta("d1", "logo")]);
  const json = JSON.parse(JSON.stringify(disco)) as typeof disco;
  ok(
    "al disco el arte va por referencia",
    !JSON.stringify(json.digitalizaciones).includes("data:"),
  );
  const vuelta = sueltasDeDisco(json.digitalizaciones, json.artes);
  ok("y vuelve completo tras la recarga", vuelta[0]?.eleccion?.logoNombre === ARTE);
}

/* ── 6 · «¿Algo más específico?» (Diego, 2026-11-06): pvlogoobserv es la caja
 *     de especificaciones; pendiente de logotipo, va a pvpedobserv. ────────── */
{
  const NOTA = "RESPETAR EL AZUL DEL LOGOTIPO";
  const conLogo = caso([], [{ ...suelta("d1", "logo"), nota: NOTA }]);
  ok("6 · Zod admite la nota (su único rechazo es C41)", conLogo.zod.success || (conLogo.zod.error?.issues ?? []).every((i) => i.message === MENSAJE_DIGITALIZACION_SOLA), conLogo.zod.error?.message);
  const obs = conLogo.altas[0]?.entrada.observacion ?? "";
  ok("6 · con logo la nota abre la observación del alta (pvlogoobserv)", obs.startsWith(NOTA), obs);
  ok("6 · y lo planeado sigue ahí", obs.includes("Digitalización sin prenda"), obs);
  const pend = caso([], [{ ...suelta("d1", "pendiente"), nota: NOTA }]);
  const po = pend.envio.json.PedidoObserv.observaciones ?? "";
  ok("6 · pendiente: la nota va a pvpedobserv", po.includes(`Digitalización: ${NOTA}`), po);
  ok("6 · y conserva PENDIENTE DE SUBIR LOGOTIPO", po.includes(OBSERVACION_PENDIENTE_DE_LOGO), po);
  const sinNota = caso([], [suelta("d1", "pendiente")]);
  ok(
    "6 · sin nota no agrega renglón vacío",
    !(sinNota.envio.json.PedidoObserv.observaciones ?? "").includes("Digitalización:"),
  );
}

console.log(`reglas-digitalizacion-suelta: ${pasan} pasan, ${fallas} fallan`);
if (fallas > 0) process.exit(1);
