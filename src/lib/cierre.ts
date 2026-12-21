import {
  faltasDeSuelta,
  MENSAJE_DIGITALIZACION_SOLA,
  type DigitalizacionSuelta,
} from "@/lib/digitalizacion-suelta";
import { detallesEnClaro, seArreglaReintentando } from "@/lib/erp/pedido-pv/buzon";
import type { Encabezado, Entrega, Partida, Totales } from "@/lib/calculo";
import { partidasConBordado, serviciosDe } from "@/lib/calculo";
import {
  motivoPorTopeDeRenglones,
  partidaPorGrupos,
  partidasPorGrupos,
} from "@/lib/personalizacion/grupos-de-piezas";
import { faltanDigitalizaciones, motivoDigitalizacion } from "@/lib/digitalizacion";
import { faltaExistencia, motivoExistencia, sinVerificar, sucursalEsLibre } from "@/lib/existencia";
import { estadoEntrega, motivoEntrega } from "@/lib/entrega-plazo";
import { faltaDomicilio, motivoDomicilio } from "@/lib/domicilio";
import { faltasDeEnvio, motivosDeEnvio } from "@/lib/erp/entrega-domicilio";
import { anticipoDe } from "@/lib/anticipo";
import {
  cobroBloqueado,
  faltaParaCobrar,
  formaDe,
  metodoDePago,
  redondear,
  totalPagado,
  type Pago,
} from "@/lib/pago";
import { facturaDe } from "@/lib/sat";
import { bordadosImposibles, falta3D, motivo3D } from "@/lib/limites-logo";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";
import { bordadosDeRenglon } from "@/lib/calculo";
import { logosSinPosicion, motivoSinPosicion } from "@/lib/logo-sin-posicion";
import { textosIncompletos } from "@/lib/textos/texto-incompleto";
import { tecnicasQueLaPartidaNoAcepta } from "@/lib/erp/familia";
import { TIPOS_PERSONALIZACION } from "@/lib/datos-reales";
import { logosEncimados, motivoEncimados } from "@/lib/logos-encimados";
import { encimadosEnPartidas, motivoEncimado } from "@/lib/bordados-sin-encimar";
import { contornosQueNoSeEnvian } from "@/lib/erp/aro-del-pedido";
import {
  AVISO_NO_CONTINUA,
  medidasFueraDelBastidor,
  TITULO_FUERA_DEL_BASTIDOR,
} from "@/lib/medida-libre";
import type { EvidenciaArmada } from "@/lib/evidencia-preview";
import { problemasDeLaPartida } from "@/lib/edicion-pedido";
import { estadoDeConfirmacion } from "@/lib/erp/confirmacion-de-telas";
import { listasDeBordadoDelEncabezado, listasDelEncabezado } from "@/lib/erp/listas-del-cliente";
import { faltaDelClienteNuevo, motivoClienteNuevoIncompleto } from "@/lib/cliente-nuevo-al-final";

/** Los topes de la solicitud que el servidor exige (`server/pedidos/contrato.ts`:
 *  `partidas … max(40)`, `observaciones` 2000). `reglas-cierre.ts` los ata. */
export const TOPE_DE_PRENDAS_POR_PEDIDO = 40;
export const TOPE_DE_OBSERVACIONES = 2000;

/* Qué le falta a este pedido para poder cerrarse.
 *
 * POR QUÉ EXISTE. Todas las reglas que se tradujeron del ERP viven al final del
 * flujo: existencia, fecha de entrega, digitalización, cobro, firma. Eso
 * significa que la vendedora se entera de que algo falta CUANDO YA CAPTURÓ
 * TODO — exactamente el defecto del ERP, donde el aviso llega al intentar
 * guardar y hay que deshacer.
 *
 * Este módulo calcula el estado del pedido completo en cualquier momento, para
 * que la pantalla lo pueda mostrar desde el paso 1. No decide nada nuevo: es la
 * misma verdad de siempre, dicha antes.
 *
 * El único que BLOQUEA por sí solo es lo que ya bloqueaba. Los demás avisan.
 */

/* ── ¿El pedido lleva bordado? ───────────────────────────────────────────
 *
 * UNA sola definición. Estaba copiada cuatro veces —aquí dos, en momentos.ts
 * y en la ruta— y bastaba que una cambiara para que el checklist pidiera
 * firma y el botón no, o al revés. Con el bordado apagado no hay diseño que
 * aprobar aunque las partidas conserven sus elecciones. */
export function hayBordado(partidas: readonly Partida[], incluirLogo: boolean): boolean {
  return (
    incluirLogo &&
    /* Con grupos de piezas basta que CUALQUIER grupo lleve bordado. */
    partidasPorGrupos(partidas).some((p) =>
      p.renglones.some((r) => bordadosDeRenglon(r).length > 0),
    )
  );
}

/* ── ¿Falta generar algún bordado? ───────────────────────────────────────
 *
 * «Generar» es el tap 4 de los seis intocables, y es POR BORDADO: con dos
 * bordados y uno solo generado, el cliente todavía no vio el otro. Se contaba
 * con `some(b => b.generado)` —basta uno— y «Pagar ahora» saltaba al cierre
 * con un bordado que nadie había visto, listo para firmarse a ciegas.
 *
 * Solo cuentan los renglones con piezas: es lo que entra a la firma. */
export function bordadosSinGenerar(partidas: readonly Partida[]): number {
  let n = 0;
  for (const p of partidasPorGrupos(partidas))
    for (const r of p.renglones)
      if (r.cantidad > 0) for (const b of bordadosDeRenglon(r)) if (!b.generado) n += 1;
  return n;
}

/* ── Lo que se cobra, tal como se firmó ────────────────────────────────────
 *
 * Las huellas de `evidencia-preview` vigilan cada BORDADO. Pero el cliente
 * firma también un desglose: cuántas piezas, a qué lista y por cuánto. Cambiar
 * una cantidad, la lista o una opción que mueve el total no tocaba ninguna
 * huella de bordado, y la firma sobrevivía aprobando un monto que ya no era.
 *
 * Texto estable: piezas por renglón en orden fijo, la lista y el total a
 * centavos. Mismo pedido, misma huella; cualquier cambio de dinero, otra. */
export function huellaDelCobro(
  partidas: readonly Partida[],
  lista: string,
  total: number,
  /** La digitalización como producto (2026-11-04): agregar o quitar una suelta
   *  mueve el cobro aunque el total coincidiera. */
  sueltas: readonly DigitalizacionSuelta[] = [],
): string {
  const renglones = partidas
    .flatMap((p) =>
      p.renglones
        .filter((r) => r.cantidad > 0)
        .map(
          (r) =>
            `${p.id}|${r.sku}|${r.cantidad}|${Math.round(r.precio * 100)}|${r.recorte ? "MC" : ""}`,
        ),
    )
    .sort();
  const digit = sueltas.map((d) => `${d.id}|${d.modo}|${d.tecnica}|${d.lista}`).sort();
  return JSON.stringify({
    lista,
    total: Math.round(total * 100),
    renglones,
    ...(digit.length > 0 ? { digit } : {}),
  });
}

/** Qué decir cuando la firma se cae por dinero, no por diseño. */
export function avisoDelCobro(firmado: string, ahora: string): string | null {
  return firmado === ahora
    ? null
    : "Cambiaron las cantidades, el corte de manga, la lista o el total después de firmar. Que el cliente firme otra vez.";
}

export type Severidad = "bloquea" | "avisa" | "listo";

export type PuntoDeCierre = {
  id: string;
  /** Lo que se ve en la lista, en dos o tres palabras. */
  titulo: string;
  estado: Severidad;
  /** Qué falta, dicho para alguien que está atendiendo, no para un programador. */
  detalle: string;
  /** A qué paso hay que ir para resolverlo. -1 = no se resuelve navegando. */
  paso: number;
};

export function revisarCierre(
  encabezado: Encabezado,
  partidas: Partida[],
  totales: Totales,
  entrega: Entrega,
  firma: string | null,
  incluirLogo: boolean,
  /* Con qué se está pagando. Opcional porque el checklist también corre antes
   * de que exista un solo peso capturado. */
  pagos: readonly Pago[] = [],
  /* Cuántas digitalizaciones sueltas lleva (Diego, 2026-11-04): un pedido con
   * SÓLO digitalizaciones no está vacío (`digitalizacion-suelta.ts`). */
  sueltas = 0,
): PuntoDeCierre[] {
  const puntos: PuntoDeCierre[] = [];

  /* ── Cliente ─────────────────────────────────────────────────────────── */
  const conCliente = encabezado.cliente.trim().length > 1;
  puntos.push({
    id: "cliente",
    titulo: "Cliente",
    estado: conCliente ? "listo" : "bloquea",
    detalle: conCliente ? encabezado.cliente : "Falta capturar a quién se le levanta el pedido.",
    paso: 0,
  });

  /* ── Quién atiende · el pedido no existe sin vendedor ─────────────────
   * El ERP no guarda un cliente sin vendedor (UscClientesEdit.cs:455) ni
   * factura sin agente (UscVentaMostrador.cs:699). Un pedido sin agente se ve
   * terminado en la tablet y lo rechazan al llegar.
   *
   * BLOQUEA (auditoría UX 2026-10-05, punto 1). Antes avisaba y el botón
   * seguía encendido: el error llegaba al final, en el ERP. Ahora se puede
   * capturar desde la bienvenida y desde el pie en cualquier pantalla
   * (`AtencionDeLaTablet.tsx`), así que no hay camino en que falte sin poder
   * corregirse en un toque. */
  const conAgente = encabezado.agente.trim().length > 0;
  puntos.push({
    id: "agente",
    titulo: "Quién atiende",
    estado: conAgente ? "listo" : "bloquea",
    detalle: conAgente ? encabezado.agente : MOTIVO_SIN_AGENTE,
    paso: 0,
  });

  /* ── Tela de muestra · UN botón y frena «Levantar» (Diego, 2026-10-14, D5) ──
   * Cada logotipo nuevo que pide tela (todos menos Pin) necesita la suya
   * confirmada en «Telas de muestra»; si después cambió algo, se confirma otra
   * vez (`confirmacion-de-telas.ts`). */
  const telas = estadoDeConfirmacion(partidas, encabezado.confirmacionTelas);
  if (telas.tipo !== "no-aplica")
    puntos.push({
      id: "telas",
      titulo: "Tela de muestra",
      estado: telas.tipo === "confirmada" ? "listo" : "bloquea",
      detalle: telas.tipo === "confirmada" ? "Confirmada" : motivoDeTelas(telas.vencida),
      paso: 3,
    });

  /* ── Prendas ─────────────────────────────────────────────────────────── */
  const piezas = partidas.reduce((a, p) => a + p.renglones.reduce((b, r) => b + r.cantidad, 0), 0);
  puntos.push({
    id: "prendas",
    titulo: "Prendas",
    estado: piezas > 0 || sueltas > 0 ? "listo" : "bloquea",
    detalle:
      piezas > 0
        ? `${piezas} ${piezas === 1 ? "pieza" : "piezas"} en ${partidas.length} ${partidas.length === 1 ? "partida" : "partidas"}`
        : sueltas > 0
          ? `Sin prendas: ${sueltas} ${sueltas === 1 ? "digitalización" : "digitalizaciones"}`
          : "El pedido está vacío.",
    paso: 1,
  });

  /* ── Existencia · R1 y R2 ──────────────────────────────────────────────
   * Solo cuenta si hay prendas: un pedido vacio no tiene existencia que
   * verificar, y darlo por resuelto inflaria el avance con nada. */
  const faltaStock = faltaExistencia(partidas, sucursalEsLibre(encabezado.sucursal));
  const sinVer = sinVerificar(partidas);
  if (piezas > 0)
    puntos.push({
      id: "existencia",
      titulo: "Existencia",
      estado: faltaStock.length > 0 ? "bloquea" : sinVer > 0 ? "avisa" : "listo",
      detalle:
        faltaStock.length > 0
          ? motivoExistencia(faltaStock)
          : sinVer > 0
            ? `Sin verificar en ${sinVer} ${sinVer === 1 ? "talla" : "tallas"}: no hay conexión con el inventario del ERP.`
            : "Hay existencia para todo el pedido.",
      paso: 1,
    });

  /* ── Digitalización · R24 ────────────────────────────────────────────── */
  const conLogos = partidasConBordado(partidas, incluirLogo);
  const servicios = serviciosDe(conLogos);
  const faltaDigi = faltanDigitalizaciones(
    conLogos,
    servicios.map((x) => x.detalle),
  );
  if (servicios.length > 0 || faltaDigi.length > 0) {
    puntos.push({
      id: "digitalizacion",
      titulo: "Digitalización",
      estado: faltaDigi.length > 0 ? "bloquea" : "listo",
      detalle:
        faltaDigi.length > 0
          ? motivoDigitalizacion(faltaDigi)
          : `${servicios.length} ${servicios.length === 1 ? "logotipo nuevo" : "logotipos nuevos"} con su línea de servicio.`,
      paso: 2,
    });
  }

  /* ── Logotipo sin posición (2026-10-15) ───────────────────────────────
   * Elegido en 4.1 y sin dónde va en 4.2: no se cobra ni viaja, pero el
   * pedido no puede cerrarse como si no existiera. Se arregla en 4.2. */
  for (const l of logosSinPosicion(partidas))
    puntos.push({
      id: `sin-posicion-${l.partida}-${l.clave}`,
      titulo: "Dónde va el logotipo",
      estado: "bloquea",
      detalle: motivoSinPosicion(l),
      paso: 2,
    });
  /* v46 · A1 · dos logotipos distintos cobrados en la MISMA parte. Con claves
   * distintas la previa los pinta cada uno en su punto, pero no hay certeza de
   * que la parte los distinga (alturas de un mismo pecho): AVISA, no bloquea
   * (coordinación v46, 1-dic). Que no nazcan así lo cuida el Editor
   * (`cajonParaEstacionar`, `parteConOtroLogotipo`). */
  for (const l of logosEncimados(partidas))
    puntos.push({
      id: `encimados-${l.partida}-${l.parte}`,
      titulo: "Dónde va el logotipo",
      estado: "avisa",
      detalle: motivoEncimados(l),
      paso: 2,
    });
  /* C47 · comentario 18 (2026-12-21): dos bordados (logo o texto) que se
   * enciman A TAMAÑO REAL sobre la prenda NO dejan levantar: candado, no aviso.
   * Mismo cálculo que la previa (`escena-de-prenda.ts`); los textos que el ERP
   * declara junto al logotipo («ARRIBA/ABAJO DEL LOGOTIPO») conviven. */
  for (const e of encimadosEnPartidas(partidas))
    puntos.push({
      id: `encimado-${e.partida}-${e.a}-${e.b}`,
      titulo: "Bordados encimados",
      estado: "bloquea",
      detalle: motivoEncimado(e),
      paso: 2,
    });

  /* ── Medida fuera del bastidor (Diego, 2026-10-15) ────────────────────
   * La medida escrita a mano rebasa su posición en alguna talla
   * (`ValidaMedidaPosicionTalla`, ManualMedidasEditor.cs:2797-2869). Ver
   * `lib/medida-libre.ts`. Desde el 2026-10-16 (Diego) AVISA, no bloquea:
   * se puede levantar y Bordados lo revisa. */
  for (const f of medidasFueraDelBastidor(partidas))
    puntos.push({
      id: `fuera-del-bastidor-${f.partida}-${f.clave}`,
      titulo: TITULO_FUERA_DEL_BASTIDOR,
      /* 2026-11-24 (Diego, orden 11): vuelve a bloquear. */
      estado: "bloquea",
      detalle: `${f.que} ${AVISO_NO_CONTINUA}`,
      paso: 2,
    });

  /* ── Fecha de entrega · R9 ───────────────────────────────────────────── */
  const acuerdo = estadoEntrega(entrega);
  puntos.push({
    id: "entrega",
    titulo: "Fecha de entrega",
    estado: acuerdo === "acordada" ? "listo" : "avisa",
    detalle:
      acuerdo === "acordada"
        ? "Acordada y aceptada por el cliente."
        : acuerdo === "sin-conformidad"
          ? motivoEntrega(entrega)
          : "Sin fecha. Consulta la carga de bordado y acuérdala en voz alta.",
    paso: 3,
  });

  /* ── Domicilio · solo si el pedido se manda ───────────────────────────── */
  if (entrega.tipo === "DOMICILIO") {
    const faltaDir = faltaDomicilio(entrega);
    puntos.push({
      id: "domicilio",
      titulo: "Domicilio de envío",
      estado: faltaDir.length > 0 ? "bloquea" : "listo",
      detalle:
        faltaDir.length > 0 ? motivoDomicilio(faltaDir) : "Dirección completa para la paquetería.",
      paso: 3,
    });
  }

  /* ── Lo que la prenda o la máquina no admiten ─────────────────────────
   * El ERP frena esto antes de abrir la ventana de logotipos; la plataforma
   * no frenaba nada y dejaba levantar pedidos que producción rechaza.
   * Ver src/lib/limites-logo.ts */
  const imposibles = bordadosImposibles(partidas);
  const sin3D = falta3D(partidas);
  if (imposibles.length > 0 || sin3D.length > 0) {
    puntos.push({
      id: "limites-logo",
      titulo: "Bordado posible",
      estado: "bloquea",
      detalle:
        imposibles.length > 0
          ? `${imposibles[0]!.que} Quita el bordado de esa prenda o cámbiala.`
          : motivo3D(sin3D),
      paso: 2,
    });
  }

  /* ── Nada se regala ───────────────────────────────────────────────────
   * Dos agujeros de dinero que estaban abiertos:
   *   · Una prenda sin precio en la lista elegida entraba al pedido en $0.00
   *     (`precioPrenda(...) ?? 0`). Es el estado 13 del ERP, que corta ANTES
   *     de agregar la partida (EditorVentaMostrador.cs:209).
   *   · Un logotipo cuya variante no está cotizada se cobraba al precio de
   *     otra variante de la misma técnica. Ver servicioLogo().
   * El ERP no guarda ni una cosa ni la otra; aquí tampoco. */
  const sinPrecioLogo = logotiposSinPrecio(partidas);
  const renglonesRegalados = partidas.flatMap((p) =>
    p.renglones
      .filter((r) => r.cantidad > 0 && r.precio <= 0)
      .map((r) => `${p.descripcion} ${r.talla}`),
  );
  /* La lista que se nombra es la del RENGLÓN regalado (listas mezcladas,
   * 2026-12-14): antes decía la del encabezado aunque la prenda fuera en otra. */
  const listaRegalada =
    partidas.find((p) => p.renglones.some((r) => r.cantidad > 0 && r.precio <= 0))?.lista ||
    encabezado.lista;
  if (sinPrecioLogo.length > 0 || renglonesRegalados.length > 0) {
    puntos.push({
      id: "precio",
      titulo: "Precio",
      estado: "bloquea",
      detalle:
        renglonesRegalados.length > 0
          ? `Sin precio en la lista ${listaRegalada}: ${renglonesRegalados.slice(0, 3).join(", ")}. Así saldría regalado.`
          : sinPrecioLogo[0]!.que,
      paso: renglonesRegalados.length > 0 ? 1 : 2,
    });
  }

  /* ── Firma · los 6 taps ──────────────────────────────────────────────── */
  if (hayBordado(partidas, incluirLogo)) {
    puntos.push({
      id: "firma",
      titulo: "Firma del bordado",
      estado: firma ? "listo" : "bloquea",
      detalle: firma
        ? "El cliente aprobó el diseño."
        : "El cliente tiene que firmar el diseño que vio en pantalla.",
      paso: 3,
    });
  }

  /* ── Cobro · R26 ─────────────────────────────────────────────────────── */
  if (totales.total > 0) {
    const anticipo = anticipoDe(totales.total);
    const cobrado = encabezado.montoApartado || 0;
    puntos.push({
      id: "cobro",
      titulo: "Cobro",
      /* Sin apartado BLOQUEA, igual que `bloqueosParaLevantar` (pago.ts,
       * «sin-forma»): el checklist y el botón no pueden decir cosas distintas. */
      estado: cobrado === 0 ? "bloquea" : cobrado < anticipo.montoMinimo ? "bloquea" : "listo",
      detalle:
        cobrado === 0
          ? anticipo.explicacion
          : cobrado < anticipo.montoMinimo
            ? `No alcanza el mínimo para dejarlo en firme.`
            : `${medios(pagos)}. Queda a deber ${quedaADeber(totales.total, cobrado).toLocaleString("es-MX", { style: "currency", currency: "MXN" })} · ${metodoDePago(pagos)}.`,
      paso: 3,
    });
  }

  return puntos;
}

/** Lo que queda a deber, a centavos y nunca negativo. Restar dos montos en
 *  coma flotante deja residuos como -0.0000001, que en pesos se imprimían
 *  «-$0.00»; y un cobro de más no es deuda, es cambio. */
export function quedaADeber(total: number, cobrado: number): number {
  return Math.max(0, redondear(total - cobrado));
}

/** Con qué se pagó, dicho corto para el renglón del checklist. */
function medios(pagos: readonly Pago[]): string {
  if (pagos.length === 0) return "Recibido";
  return pagos.map((p) => formaDe(p.clave).corto).join(" + ");
}

export function bloqueos(puntos: PuntoDeCierre[]): PuntoDeCierre[] {
  return puntos.filter((p) => p.estado === "bloquea");
}

export function avisos(puntos: PuntoDeCierre[]): PuntoDeCierre[] {
  return puntos.filter((p) => p.estado === "avisa");
}

/** Qué tan listo está el pedido, de 0 a 1. Para la barra de avance. */
export function avance(puntos: PuntoDeCierre[]): number {
  if (puntos.length === 0) return 0;
  return puntos.filter((p) => p.estado === "listo").length / puntos.length;
}

/* ── Lo que impide levantar el pedido ───────────────────────────────────── */

/** El texto único de «falta quién atiende»: lo usan el checklist, el bloqueo
 *  del botón y el punto ámbar de la etiqueta CLIENTE. */
export const MOTIVO_SOLO_COTIZACION =
  "Hay tallas sin existencia de una prenda que el ERP sólo vende con existencia (chamarras, gorras y calzado): este pedido se guarda como cotización.";

/** Las tallas marcadas `soloCotizacion` (R12 de estado-de-talla.ts), como
 *  «Descripción talla» para la línea discreta del cierre. */
export function tallasSoloCotizacion(partidas: readonly Partida[]): string[] {
  return partidas.flatMap((p) =>
    p.renglones
      .filter((r) => r.soloCotizacion && r.cantidad > 0)
      .map((r) => `${p.descripcion} ${r.talla}`),
  );
}

export const MOTIVO_SIN_AGENTE =
  "Falta decir quién atiende: el ERP rechaza un pedido sin vendedor.";

/** El motivo de la tela de muestra sin confirmar: el mismo en la campana y
 *  en «Levantar el pedido». */
export function motivoDeTelas(vencida: boolean): string {
  return vencida
    ? "Cambió un logotipo o su tela después de confirmar: confírmala otra vez en «Telas de muestra»."
    : "Falta confirmar la tela de muestra en «Telas de muestra», al final del resumen.";
}

/** El texto único de «bordado sin generar»: `resolver-alarma.ts` lo reconoce
 *  para llevar al estudio de ESA prenda. */
export const MOTIVO_SIN_GENERAR = "Hay un bordado sin generar: el cliente todavía no lo ha visto.";

/** La etiqueta que resuelve cada motivo. «cliente» vive en el hilo; las otras
 *  tres son los sub-pasos del cierre. */
export type PasoQueResuelve = "cliente" | "pedido" | "cobro" | "firma";

export type BloqueoConPaso = { paso: PasoQueResuelve; que: string };

/** Lo que falta en la etiqueta CLIENTE del hilo. Solo lee el encabezado, para
 *  que el hilo lo marque desde cualquier pantalla, no solo en el cierre. */
export function faltaEnCliente(encabezado: Pick<Encabezado, "agente">): string[] {
  return encabezado.agente.trim() ? [] : [MOTIVO_SIN_AGENTE];
}

/** Qué necesita saber la regla de cierre. Nada de esto se calcula en pantalla. */
export type ContextoDeLevantar = {
  encabezado: Encabezado;
  partidas: Partida[];
  totales: Totales;
  entrega: Entrega;
  firma: string | null;
  incluirLogo: boolean;
  pagos: readonly Pago[];
  /** Lo que se está cobrando hoy: el anticipo mínimo, o lo que se haya subido. */
  aCobrar: number;
  /** El paquete de hashes que prueba QUÉ se firmó. `null` = no se armó;
   *  sin la clave, quien llama todavía no lo pasa y la regla no puede juzgar.
   *  Basta con las dos huellas: es lo único que la regla mira, y es lo que el
   *  servidor recibe (`server/pedidos/contrato.ts`), no el paquete entero. */
  evidencia?: Pick<EvidenciaArmada, "sha256Posicion" | "sha256Params"> | null | undefined;
  /** `true` sólo en el servidor: la solicitud al NT no trae la confirmación
   *  de telas (`confirmacionTelas` vive en el encabezado de la tablet), así
   *  que ahí no se puede juzgar y la frena la tablet. */
  telaDeMuestraNoViaja?: boolean | undefined;
  /** La digitalización como producto (Diego, 2026-11-04,
   *  `digitalizacion-suelta.ts`). Un pedido con SÓLO sueltas no está vacío. */
  sueltas?: readonly DigitalizacionSuelta[] | undefined;
};

/* POR QUÉ ESTÁ AQUÍ Y NO EN LA PANTALLA.
 *
 * Esta lista vivía como diez condiciones encadenadas dentro del `disabled` del
 * botón "Levantar el pedido", mientras `revisarCierre` —arriba, en este mismo
 * archivo— calculaba lo mismo para el checklist. Dos verdades del cierre, una
 * en JSX y otra en lib: en cuanto una cambiaba, el checklist decía "todo en
 * orden" y el botón seguía muerto, o al revés.
 *
 * Devuelve los motivos, no un booleano, porque la pantalla tiene que poder
 * decir QUÉ falta. Vacío = se puede levantar.
 */
export function bloqueosConPaso(c: ContextoDeLevantar): BloqueoConPaso[] {
  const out: BloqueoConPaso[] = [];
  /* Cada motivo nace con el paso que lo resuelve: la pantalla lo marca como
   * punto ámbar en esa etiqueta (cliente en el hilo; pedido, cobro y firma en
   * el cierre) en vez de juntarlos en una lista al final. */
  const falta = (paso: PasoQueResuelve, que: string) => out.push({ paso, que });

  /* UscVentaMostrador.cs:699 · sin agente el ERP rechaza el pedido. */
  if (!c.encabezado.agente.trim()) falta("cliente", MOTIVO_SIN_AGENTE);

  /* CLIENTE NUEVO SIN LOS DATOS DEL ALTA: NO SE LEVANTA (comentario 14 de
   * sucursal, 2026-12-21). El cliente nuevo ya no da sus datos al inicio; se
   * piden en «¿A nombre de quién?» antes del resumen. Sin nombre y WhatsApp o
   * correo (y lo fiscal, si factura) `spu_GuardaCliente` no lo da de alta, y
   * el pedido saldría colgado de una clave que no existe o que es de otro. */
  const faltaAlta = faltaDelClienteNuevo(c.encabezado, c.entrega.codigoPostal ?? "");
  if (faltaAlta.length > 0) falta("cliente", motivoClienteNuevoIncompleto(faltaAlta));

  const sueltas = c.sueltas ?? [];
  if (c.partidas.length === 0 && sueltas.length === 0) falta("pedido", "El pedido está vacío.");
  /* C41 (comentario 12 de sucursal, 2026-12-21): espejo de `contrato.ts`. */
  if (c.partidas.length === 0 && sueltas.length > 0) falta("pedido", MENSAJE_DIGITALIZACION_SOLA);
  for (const su of sueltas) for (const q of faltasDeSuelta(su)) falta("pedido", q);

  /* Un pedido con bordado necesita firma; uno sin bordado no tiene diseño que
   * aprobar, y pedirla sería un trámite inventado. */
  const conBordado = hayBordado(c.partidas, c.incluirLogo);
  if (conBordado && !c.firma) falta("firma", "Falta la firma de aprobación del bordado.");
  /* UN TRAZO SIN EVIDENCIA PRUEBA QUE ALGUIEN FIRMÓ, NO QUÉ FIRMÓ. La
   * evidencia se arma ANTES del trazo (captura + hashes); si falló o se cayó,
   * el pedido saldría con una firma que no se puede cotejar contra nada. */
  if (conBordado && c.firma && c.evidencia === null)
    falta("firma", "Falta la evidencia de la firma: vuelve a firmar para que quede registrada.");
  /* GENERAR YA NO ES OBLIGATORIO (Diego, 2026-11-14: «quita la restricción de
   * que el cliente a huevo tiene que ver el bordado generado, NO ES DE AHUEVO
   * ESO»). Generar sigue disponible y se recomienda, pero no detiene la firma
   * ni el pedido. La firma se amarra al arte y sus parámetros (evidencia). */

  /* R24 · Sin la línea de digitalización el pedido no recibe seguimiento. */
  const conLogos = partidasConBordado(c.partidas, c.incluirLogo);
  const servicios = serviciosDe(conLogos, sueltas);
  if (
    faltanDigitalizaciones(
      conLogos,
      servicios.map((x) => x.detalle),
    ).length > 0
  )
    falta("pedido", "Falta la línea de digitalización de algún logotipo.");

  /* 2026-10-15 · un logotipo elegido en 4.1 sin posición en 4.2. */
  for (const l of logosSinPosicion(c.partidas)) falta("pedido", motivoSinPosicion(l));
  /* C47 (2026-12-21) · dos bordados encimados a tamaño real no se levantan. */
  for (const e of encimadosEnPartidas(c.partidas)) falta("pedido", motivoEncimado(e));
  /* 2026-12-14 (orden de Diego) · un TEXTO bordado sin terminar no avanza:
   * vacío, con piezas sin su texto o sin el hilo elegido. Cada motivo dice la
   * prenda y la pieza y lleva a ese texto (`textos/texto-incompleto.ts`). No
   * toca a los logotipos ni a «generar», que sigue opcional. */
  for (const t of textosIncompletos(conLogos)) falta("pedido", t.que);
  /* 2026-10-15 · medida escrita fuera del bastidor: del 2026-10-16 al 24-nov sólo
   * avisaba; desde el 2026-11-24 (Diego, orden 11) vuelve a frenar «Levantar». */
  for (const f of medidasFueraDelBastidor(c.partidas))
    falta("pedido", f.que ?? TITULO_FUERA_DEL_BASTIDOR);
  /* 2026-12-14 (reporte del Ing. Matías; orden de Diego) · el contorno de un
   * logotipo nuevo que el NT mediría distinto de lo declarado, que no cabe en
   * el aro de su posición, o cuya posición trae un aro que el NT no acepta, NO
   * se envía (`erp/aro-del-pedido.ts`, `revisarContornoParaElNt`). */
  if (c.incluirLogo !== false)
    for (const f of contornosQueNoSeEnvian(c.partidas)) falta("pedido", f.que);
  /* Prueba 6 · BOR-01 (2026-12-04) · `spu_ValTipoLogoXTipoPrenda`: el ERP no
   * guarda el pedido si el modelo no acepta la técnica del logotipo. */
  for (const p of c.partidas)
    for (const m of tecnicasQueLaPartidaNoAcepta(partidaPorGrupos(p), TIPOS_PERSONALIZACION))
      falta("pedido", m);

  /* Auditoría 2026-12-09 · el tope de renglones por prenda de la solicitud
   * (`EsquemaPartida`, contrato.ts: max 12). Con grupos de piezas cada grupo
   * distinto es un renglón; antes sólo avisaba el panel de grupos y el servidor
   * rechazaba DESPUÉS de firmar. */
  for (const p of c.partidas) {
    const m = motivoPorTopeDeRenglones(p);
    if (m) falta("pedido", m);
  }
  /* El tope de PRENDAS de la solicitud (`contrato.ts`: partidas max 40). Sin
   * este motivo el pedido 41 se capturaba, se cobraba y se firmaba, y el
   * servidor contestaba «datos que no se pueden leer» (auditoría 2026-12-15). */
  if (c.partidas.length > TOPE_DE_PRENDAS_POR_PEDIDO)
    falta(
      "pedido",
      `Este pedido lleva ${c.partidas.length} prendas distintas y el tope por pedido es ${TOPE_DE_PRENDAS_POR_PEDIDO}. Levanta las que sobran en un segundo pedido.`,
    );

  /* D5 (Diego, 2026-10-14) · «CONFIRMAR TELA DE MUESTRA» frena «Levantar el
   * pedido», no sólo la campana: se resuelve en 5 · Pedido, «Telas de muestra». */
  if (!c.telaDeMuestraNoViaja) {
    const telas = estadoDeConfirmacion(c.partidas, c.encabezado.confirmacionTelas);
    if (telas.tipo === "por-confirmar") falta("pedido", motivoDeTelas(telas.vencida));
  }

  /* R1 y R2 · Existencia, traducidas de ValidarInventario.cs. */
  if (faltaExistencia(c.partidas, sucursalEsLibre(c.encabezado.sucursal)).length > 0)
    falta("pedido", "Hay piezas sin existencia confirmada.");

  /* R12/R13 de estado-de-talla.ts · sólo las clases que el ERP valida contra
   * existencia (pvValidaExiClase: chamarras, gorras, calzado) quedan como
   * cotización sin existencia; toda otra vigente se levanta y se surte de
   * producción (bitácora 4-dic-2026, REV-2). */
  if (tallasSoloCotizacion(c.partidas).length > 0) falta("pedido", MOTIVO_SOLO_COTIZACION);

  /* Si no es entrega local, el domicilio va completo o el pedido no sale. */
  /* Entrega a domicilio (2026-10-06): cada dato que falta, con su nombre, con
   * las reglas del ERP para pvpedobserv (src/lib/erp/entrega-domicilio.ts). */
  for (const m of motivosDeEnvio(faltasDeEnvio(c.entrega))) falta("pedido", m);

  /* Prendas que no aceptan bordado y mínimo de piezas del 3D. */
  if (bordadosImposibles(c.partidas).length > 0)
    falta("pedido", "Hay bordado pedido en una prenda que no lo acepta.");
  if (falta3D(c.partidas).length > 0)
    falta("pedido", "El bordado 3D no llega al mínimo de piezas.");

  /* Nada se regala: ni una prenda sin precio en la lista, ni un logotipo sin
   * cotizar. */
  if (logotiposSinPrecio(c.partidas).length > 0)
    falta("pedido", "Hay un logotipo cuya variante no está cotizada.");
  if (c.partidas.some((p) => p.renglones.some((r) => r.cantidad > 0 && r.precio <= 0)))
    falta("pedido", "Hay piezas sin precio en la lista elegida.");

  /* 7-C · LO QUE UNA EDICIÓN DEJÓ INVÁLIDO EN UNA LÍNEA. El carrito y el
   * desglose marcan la línea con su motivo (`problemasDeLaPartida`); aquí solo
   * se frena el cierre. Existencia y precio ya tienen su propio motivo
   * arriba (o en el cobro): no se repiten. */
  const problemas = c.partidas.flatMap((p) =>
    problemasDeLaPartida(
      p,
      listasDelEncabezado(c.encabezado),
      listasDeBordadoDelEncabezado(c.encabezado),
    ),
  );
  if (problemas.some((x) => x.tipo === "corte"))
    falta("pedido", "Hay un corte de manga en una prenda que no lo admite.");
  /* La lista de una prenda o de su bordado que el cliente no tiene
   * habilitada (prioridad del ERP, `spu_Pedidos_Ins_Upd:432-444`). */
  if (problemas.some((x) => x.tipo === "lista"))
    falta(
      "pedido",
      "Hay una prenda o un bordado con una lista de precios que este cliente no tiene habilitada o en la que el bordado no tiene precio.",
    );
  if (problemas.some((x) => x.tipo === "talla"))
    falta("pedido", "Hay una talla que no existe en el modelo elegido.");
  if (c.partidas.length > 0 && problemas.some((x) => x.tipo === "sin-piezas"))
    falta("pedido", "Hay una prenda sin piezas en el pedido.");

  /* R26 · Cobro: umbral de anticipo, forma de pago y lo que exige el SAT si
   * se va a facturar. */
  const facturar = facturaDe(c.encabezado);
  /* La suelta «pendiente» no lleva logotipo por orden de Diego (2026-11-04):
   * cuenta como relacionada; el logo se sube después (UscVentaMostrador.cs:594
   * es del ERP de mostrador, el SP del PV no lo valida). */
  const logosRelacionados =
    servicios.filter((x) => x.detalle.logo.trim() || x.detalle.logoNombre.trim()).length +
    sueltas.filter((x) => x.modo === "pendiente").length;
  const faltaCobro = faltaParaCobrar({
    aCobrar: c.aCobrar,
    pagos: c.pagos,
    hayDigitalizacion: servicios.length > 0,
    logosRelacionados,
    regimenFiscal: c.encabezado.regimenFiscal,
    facturar,
    rfc: c.encabezado.rfc,
  });
  if (cobroBloqueado(faltaCobro)) {
    for (const f of faltaCobro) if (f.bloquea) falta("cobro", f.que);
  } else if ((c.partidas.length > 0 || sueltas.length > 0) && totalPagado(c.pagos) <= 0) {
    /* APARTADO EN CERO: NUNCA SE LEVANTA. `UscPedidosEdit.cs:1474-1479` —
     * uiMontoApartado <= 0 → "El monto del apartado debe ser mayor que cero",
     * ok = false, sin excepción por total. `faltaParaCobrar` no dice nada cuando
     * `aCobrar` es 0 (no hay qué cubrir), así que un pedido de $0.00 —o uno cuyo
     * mínimo saliera en 0— se colaba hasta la base y el CHECK `apartado > 0`
     * de `pv_pedidos` lo convertía en INTERNO. Se rechaza aquí, con el texto
     * del ERP, para que el servidor conteste BLOQUEADO antes de tocar la base. */
    falta("cobro", "El monto del apartado debe ser mayor que cero.");
  }

  /* El apartado no pasa del total. `UscPedidosEdit.cs:1500-1504` —
   * apartado > decimal.Round(Total, 2) → "El apartado no puede exceder el
   * monto total". En la tablet no se llega aquí (el efectivo de más se vuelve
   * cambio y los demás medios no admiten cobrar de más, `pago.ts`), pero el
   * servidor recibe los importes de la red y no de ese botón. */
  if (c.totales.total > 0 && totalPagado(c.pagos) > redondear(c.totales.total) + 0.005)
    falta("cobro", "El apartado no puede exceder el monto total del pedido.");

  return out;
}

/** Los mismos motivos, sin el paso: lo que apaga el botón «Levantar el pedido». */
export function bloqueosParaLevantar(c: ContextoDeLevantar): string[] {
  return bloqueosConPaso(c).map((b) => b.que);
}

/** Atajo legible para el `disabled` del botón. */
export function sePuedeLevantar(c: ContextoDeLevantar): boolean {
  return bloqueosParaLevantar(c).length === 0;
}

/* ── LA REVISIÓN DEL ERP ANTES DE COBRAR (bitácora 4-dic-2026, CIE-02) ───────
 * El bridge revisaba montos, listas y posiciones sólo cuando el pedido ya
 * estaba cobrado y firmado. Ahora la MISMA revisión corre sin escritura
 * (`POST /erp/pedido-pv/revisar`, `bridge/pedido-pv.ts: revisar`) al llegar
 * al cierre. Un rechazo CIERTO (de los que reintentar no arregla:
 * `seArreglaReintentando` de `pedido-pv/buzon.ts`) frena «Levantar» y la
 * firma; un bridge que no contesta NO frena: se dice y se sigue (Diego,
 * 2026-10-26: los pendientes informativos no bloquean). */
export type RevisionDelErp =
  | { estado: "revisando" }
  | { estado: "aprobado" }
  | { estado: "rechazado"; tipo: string; mensaje: string; detalles: string[] }
  | { estado: "sin-respuesta"; motivo: string };

export const MOTIVO_REVISANDO_ERP = "Revisando el pedido con el ERP…";
export const MOTIVO_RECHAZO_DEL_ERP =
  "El ERP no aceptaría este pedido: corrígelo en el pedido antes de cobrar.";
export const MOTIVO_SIN_REVISION_DEL_ERP =
  "No se pudo revisar el pedido con el ERP antes de cobrar; el ERP lo revisará al mandarlo.";

/** Lo que contestó `/erp/pedido-pv/revisar` (o null si no hubo respuesta
 *  legible), vuelto estado. Sólo es «rechazado» lo que el ERP rechazaría igual
 *  cada vez; una falla de SQL, un 503 o un bridge sin la ruta son «sin
 *  respuesta». */
export function leerRevisionDelErp(status: number | null, cuerpo: unknown): RevisionDelErp {
  const c = (cuerpo ?? null) as {
    ok?: unknown;
    error?: { tipo?: unknown; mensaje?: unknown; detalles?: unknown };
  } | null;
  if (c?.ok === true) return { estado: "aprobado" };
  const tipo = typeof c?.error?.tipo === "string" ? c.error.tipo : null;
  const mensaje = typeof c?.error?.mensaje === "string" ? c.error.mensaje.trim() : "";
  if (c?.ok === false && tipo && mensaje && !seArreglaReintentando(tipo))
    return { estado: "rechazado", tipo, mensaje, detalles: detallesEnClaro(c.error?.detalles) };
  return {
    estado: "sin-respuesta",
    motivo: mensaje || (status == null ? "sin conexión con el enlace del ERP" : `HTTP ${status}`),
  };
}

/** ¿La revisión frena el cierre? Rechazado, sí. Un rechazo de FORMA sólo si a
 *  la captura ya no le falta nada (`faltaCaptura`): con el cliente o el pedido
 *  a medias el JSON sale incompleto y eso ya lo dice su propio motivo.
 *  Revisando frena sólo ese instante, para que no se cobre antes de saber. */
export function bloqueoPorRevisionDelErp(
  r: RevisionDelErp,
  faltaCaptura: boolean,
): BloqueoConPaso | null {
  if (r.estado === "revisando")
    return faltaCaptura ? null : { paso: "pedido", que: MOTIVO_REVISANDO_ERP };
  if (r.estado !== "rechazado") return null;
  if (r.tipo === "validacion" && faltaCaptura) return null;
  return { paso: "pedido", que: MOTIVO_RECHAZO_DEL_ERP };
}

/* ── LO QUE DICE EL COMPROBANTE SEGÚN EL ENVÍO (CIE-02) ──────────────────────
 * «Pedido levantado», la palomita y el festejo sólo con folio del ERP. Mientras
 * viaja o está en cola no se afirma que ya se levantó; si el ERP lo rechazó se
 * dice «Pedido NO registrado» y se ofrece corregirlo. */
export type ComprobanteSegunEnvio = {
  tono: "exito" | "espera" | "fallo";
  titulo: string;
  detalle: string;
  /** Lo que va en el lugar del folio mientras no hay folio PB. */
  sinFolio: string;
  estatus: string | null;
  /** «Corregir pedido»: el punto de venta contestó que NO lo registró. */
  corregir: boolean;
};
export function comprobanteSegunEnvio(
  fase: "esperando" | "mandando" | "en-cola" | "listo" | "fallo",
  tipoDeRechazo?: string | null,
): ComprobanteSegunEnvio {
  if (fase === "listo")
    return {
      tono: "exito",
      titulo: "Pedido levantado",
      detalle: "Dale al cliente el folio del pedido para su seguimiento y despáchalo.",
      sinFolio: "Asignando folio…",
      estatus: null,
      corregir: false,
    };
  if (fase === "en-cola")
    return {
      tono: "espera",
      titulo: "Pedido en cola para el punto de venta",
      detalle:
        "Todavía no tiene folio: se enviará solo en cuanto el enlace con el ERP esté encendido. Espera el folio antes de despachar al cliente.",
      sinFolio: "En cola · sin folio",
      estatus: "En cola",
      corregir: false,
    };
  if (fase !== "fallo")
    return {
      tono: "espera",
      titulo: "Mandando el pedido al punto de venta…",
      detalle: "Espera el folio del punto de venta antes de despachar al cliente.",
      sinFolio: "Asignando folio…",
      estatus: "Enviándose",
      corregir: false,
    };
  if (tipoDeRechazo === "dudoso")
    return {
      tono: "fallo",
      titulo: "No sabemos si el pedido quedó en el punto de venta",
      detalle:
        "Búscalo en el punto de venta antes de volver a mandarlo; si no aparece, avisa a Sistemas.",
      sinFolio: "Sin folio confirmado",
      estatus: "Por confirmar",
      corregir: false,
    };
  if (tipoDeRechazo)
    return {
      tono: "fallo",
      titulo: "Pedido NO registrado en el punto de venta",
      detalle:
        "El ERP no lo aceptó y no tiene folio. Toca «Corregir pedido» para regresar al pedido con todo lo capturado; no despaches al cliente con este pedido.",
      sinFolio: "Sin folio",
      estatus: "No registrado",
      corregir: true,
    };
  return {
    tono: "fallo",
    titulo: "El pedido todavía no llega al punto de venta",
    detalle: "No tiene folio. Toca «Reintentar»: no se duplica el pedido.",
    sinFolio: "Sin folio",
    estatus: "Sin enviar",
    corregir: false,
  };
}
