import type { Partida } from "@/lib/calculo";
import { OBSERVACIONES_DEFAULT } from "@/lib/calculo";

/* Entrega en exhibiciones · módulo EntregaPedidos del ERP (leído el 2026-09-14).
 *
 * POR QUÉ EXISTE ESTE ARCHIVO. Un pedido de 200 uniformes no sale del mostrador
 * de una sola vez. Llegan 60 el martes, 80 el viernes y el resto cuando el área
 * de bordado termina. Cada salida es una entrega distinta, con su fecha, con la
 * persona que la recibió y con su propia lista de prendas. Si la plataforma
 * trata el pedido como "entregado / no entregado", nadie en la sucursal puede
 * contestar la única pregunta que el cliente hace al volver: **qué me falta**.
 * Y sin esa cuenta, se vuelve a surtir lo que ya se entregó.
 *
 * El ERP lo tiene así desde siempre: la consulta de un pedido devuelve una
 * LISTA de entregas, y por cada entrega una lista de prendas con SKU,
 * descripción y cantidad
 * (`Unitam.Repositories/EntregaPedidos/EntregaPedidosRepository.cs:22-51`, el
 * `foreach` de entregas con su `dtPrendas.Select("IdEntrega = ...")` anidado;
 * el tipo está en `Unitam.Core/EntregaPedidos/EntregaPedidoGridItem.cs:11-19` y
 * `Unitam.Core/EntregaPedidos/EntregaPedidoPrenda.cs:11-13`).
 *
 * Aquí se traducen cinco reglas del catálogo que seguían pendientes. La sexta
 * —domicilio completo cuando la entrega no es local— ya vive en
 * `src/lib/domicilio.ts` y no se repite.
 *
 * BRECHAS DECLARADAS, para que nadie las descubra tarde:
 *
 * 1. El ERP de escritorio **no da de alta entregas**: su repositorio solo tiene
 *    `Listar` (`EntregaPedidosRepository.cs:13`). No hay alta, edición ni
 *    borrado. De dónde salen las entregas es un proceso que no está en este
 *    código.
 * 2. La firma se guarda como una URL externa (`UrlFirmaRecibido`,
 *    `EntregaPedidosRepository.cs:32`). Qué sistema genera esa imagen y dónde
 *    se aloja **no consta**. Por eso aquí la firma es una URL que puede venir
 *    vacía, y se dice en pantalla cuando viene vacía en vez de mostrar un
 *    recuadro en blanco.
 * 3. Las columnas `Existencia` y `PorSurtir` del seguimiento las calcula un
 *    procedimiento de la base del ERP que no tenemos. No se estiman aquí.
 */

/* ── 1. Un pedido, varias entregas ───────────────────────────────────────── */

/** Una prenda dentro de una entrega. Copia fiel de `EntregaPedidoPrenda.cs`. */
export type PrendaEntregada = {
  sku: string;
  descripcion: string;
  cantidad: number;
};

/** Una salida de mercancía. Copia fiel de `EntregaPedidoGridItem.cs`.
 *
 * `urlFirma` puede venir vacía: ver brecha 2 de la cabecera. */
export type EntregaParcial = {
  id: string;
  sucursal: string;
  serie: string;
  folio: string;
  /** yyyy-mm-dd. */
  fecha: string;
  /** Quién recibió la mercancía y firmó. */
  nombreRecibe: string;
  /** Quién la entregó desde la sucursal. */
  usuarioEntrego: string;
  urlFirma: string;
  prendas: PrendaEntregada[];
};

/** El ERP solo consulta entregas; no existe alta en su código.
 * Ver brecha 1 de la cabecera. */
export const HAY_ALTA_DE_ENTREGAS_EN_EL_ERP = false;

export function piezasDeEntrega(e: EntregaParcial): number {
  return e.prendas.reduce((a, p) => a + p.cantidad, 0);
}

export function piezasEntregadas(entregas: EntregaParcial[]): number {
  return entregas.reduce((a, e) => a + piezasDeEntrega(e), 0);
}

/** Cuánto se ha entregado de cada SKU, sumando todas las exhibiciones. */
export function entregadoPorSku(entregas: EntregaParcial[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entregas) {
    for (const p of e.prendas) {
      out[p.sku] = (out[p.sku] ?? 0) + p.cantidad;
    }
  }
  return out;
}

/** Cuánto se pidió de cada SKU. Un mismo SKU puede venir en varias partidas y
 * en varias tallas; para la entrega lo que cuenta es la pieza, no la talla. */
export function pedidoPorSku(partidas: Partida[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of partidas) {
    for (const r of p.renglones) {
      out[r.sku] = (out[r.sku] ?? 0) + r.cantidad;
    }
  }
  return out;
}

export type SaldoSku = {
  sku: string;
  descripcion: string;
  pedidas: number;
  entregadas: number;
  /** Lo que el cliente todavía no se lleva. Nunca negativo. */
  faltan: number;
  /** Se entregó de más: casi siempre un error de captura, se avisa. */
  sobran: number;
};

/** Qué falta por entregar, renglón por renglón.
 *
 * Es la respuesta a la pregunta del mostrador. Incluye los SKU que se
 * entregaron y no estaban en el pedido: eso es un error de captura y se ve. */
export function saldoDeEntrega(partidas: Partida[], entregas: EntregaParcial[]): SaldoSku[] {
  const pedidas = pedidoPorSku(partidas);
  const entregadas = entregadoPorSku(entregas);

  const descripciones: Record<string, string> = {};
  for (const p of partidas) {
    for (const r of p.renglones) {
      if (!descripciones[r.sku]) descripciones[r.sku] = p.descripcion;
    }
  }
  for (const e of entregas) {
    for (const p of e.prendas) {
      if (!descripciones[p.sku]) descripciones[p.sku] = p.descripcion;
    }
  }

  const skus = Array.from(new Set([...Object.keys(pedidas), ...Object.keys(entregadas)]));
  skus.sort();

  return skus.map((sku) => {
    const pide = pedidas[sku] ?? 0;
    const lleva = entregadas[sku] ?? 0;
    return {
      sku,
      descripcion: descripciones[sku] ?? "",
      pedidas: pide,
      entregadas: lleva,
      faltan: Math.max(0, pide - lleva),
      sobran: Math.max(0, lleva - pide),
    };
  });
}

/** El pedido está entregado completo cuando no falta ninguna pieza.
 *
 * Un pedido sin ninguna entrega registrada NO está completo, aunque no tenga
 * partidas: eso sería un pedido vacío, no un pedido entregado. */
export function entregaCompleta(partidas: Partida[], entregas: EntregaParcial[]): boolean {
  if (entregas.length === 0) return false;
  const saldo = saldoDeEntrega(partidas, entregas);
  return saldo.length > 0 && saldo.every((s) => s.faltan === 0);
}

/** Lo que se le dice a la trabajadora al abrir el pedido. */
export function resumenDeEntregas(partidas: Partida[], entregas: EntregaParcial[]): string {
  if (entregas.length === 0) return "Todavía no sale nada de este pedido.";

  const saldo = saldoDeEntrega(partidas, entregas);
  const faltan = saldo.reduce((a, s) => a + s.faltan, 0);
  const salidas =
    entregas.length === 1 ? "en una salida" : `en ${entregas.length} salidas distintas`;
  const llevadas = piezasEntregadas(entregas);

  if (faltan === 0) {
    return `Ya se entregaron las ${llevadas} piezas ${salidas}. No queda nada pendiente.`;
  }
  const renglones = saldo.filter((s) => s.faltan > 0).length;
  const detalle = renglones === 1 ? "de un modelo" : `de ${renglones} modelos`;
  return (
    `Se han entregado ${llevadas} piezas ${salidas}. ` +
    `Faltan ${faltan} piezas ${detalle}: revísalo con el cliente antes de volver a surtir.`
  );
}

/* ── 2. El tope de 10 eventos de cada tipo ───────────────────────────────── */

/* ESTO NO ES UNA REGLA DEL NEGOCIO: ES UN LÍMITE DE LA PANTALLA VIEJA.
 *
 * El ERP guarda el seguimiento aplanado en columnas fijas: Parc1..Parc10,
 * Rec1..Rec10, EntV1..EntV10, EntC1..EntC10
 * (`Unitam.Core/ConsultaPedido/DTO/SurtidoGridItem.cs:17-56`). Cuarenta enteros
 * y ni uno más. Nadie decidió que un pedido no pueda surtirse once veces:
 * simplemente no hay dónde anotarlo.
 *
 * Se replica porque hoy la sucursal trabaja contra esa base y un onceavo evento
 * se perdería en silencio. Quitarlo exige una tabla de eventos de entrega, que
 * no existe. */

export type TipoEvento = "PARCIAL" | "RECEPCION" | "ENTREGA_VENDEDORA" | "ENTREGA_CLIENTE";

/** El orden en que el ERP muestra los cuatro bloques de columnas
 * (`Unitam.UI/ConsultaPedido/UscConsultaPedido.cs:357-399`). */
export const TIPOS_DE_EVENTO: readonly TipoEvento[] = [
  "PARCIAL",
  "RECEPCION",
  "ENTREGA_VENDEDORA",
  "ENTREGA_CLIENTE",
];

/** Prefijo de la columna del ERP para cada tipo. */
export const PREFIJO_COLUMNA: Record<TipoEvento, string> = {
  PARCIAL: "Parc",
  RECEPCION: "Rec",
  ENTREGA_VENDEDORA: "EntV",
  ENTREGA_CLIENTE: "EntC",
};

/** Cómo se llama cada evento en el mostrador, no en la base de datos. */
export const NOMBRE_EVENTO: Record<TipoEvento, string> = {
  PARCIAL: "surtido parcial",
  RECEPCION: "recepción de mercancía",
  ENTREGA_VENDEDORA: "entrega a la vendedora",
  ENTREGA_CLIENTE: "entrega al cliente",
};

/** Diez de cada tipo. Límite del ERP, no del negocio. */
export const TOPE_EVENTOS = 10;

export type Cupo = {
  tipo: TipoEvento;
  registrados: number;
  quedan: number;
  /** ¿Cabe uno más? */
  cabeUnoMas: boolean;
  /** Vacío mientras no haya nada que avisar. */
  aviso: string;
};

/** Cuántos eventos de este tipo caben todavía, y qué decirle a quien captura.
 *
 * En el noveno no pasa nada. En el décimo se avisa que es el último hueco. A
 * partir del décimo ya no cabe: el onceavo no se puede registrar y hay que
 * juntar lo que falte en una sola salida, o cerrar este pedido y levantar otro
 * por el resto. Lo que NO puede pasar es capturarlo y que se pierda. */
export function cupoDeEventos(tipo: TipoEvento, registrados: number): Cupo {
  const hechos = Math.max(0, Math.trunc(registrados));
  const quedan = Math.max(0, TOPE_EVENTOS - hechos);
  const nombre = NOMBRE_EVENTO[tipo];

  if (quedan === 0) {
    return {
      tipo,
      registrados: hechos,
      quedan: 0,
      cabeUnoMas: false,
      aviso:
        `Ya hay ${TOPE_EVENTOS} registros de ${nombre} en este pedido y el sistema no tiene ` +
        `dónde anotar el siguiente. Junta lo que falte en una sola salida, o cierra este pedido ` +
        `y levanta uno nuevo por el resto. Si lo capturas de todos modos, no queda.`,
    };
  }
  if (quedan === 1) {
    return {
      tipo,
      registrados: hechos,
      quedan: 1,
      cabeUnoMas: true,
      aviso:
        `Este es el último registro de ${nombre} que cabe en el pedido (van ${hechos} de ` +
        `${TOPE_EVENTOS}). Procura que salga todo lo que falta en esta vuelta.`,
    };
  }
  return { tipo, registrados: hechos, quedan, cabeUnoMas: true, aviso: "" };
}

/** ¿Se puede registrar un evento más de este tipo? */
export function cabeOtroEvento(tipo: TipoEvento, registrados: number): boolean {
  return cupoDeEventos(tipo, registrados).cabeUnoMas;
}

/* ── 3. Qué columnas se ven y cuáles se ocultan ──────────────────────────── */

/* El ERP apaga las cuarenta columnas y luego enciende solo aquellas donde algún
 * renglón trae una cantidad distinta de cero
 * (`UscConsultaPedido.cs:313-399` apaga, y `TieneCtd` en
 * `Unitam.Core/ConsultaPedido/Models/ConsultaPedidoEditor.cs:160-487` es la que
 * decide: `where a.Parc1 != 0` y así hasta la cuarenta).
 *
 * POR QUÉ IMPORTA. Un pedido que se entregó de una vez enseñaría 39 columnas
 * vacías. En una tablet eso es una pantalla que no se puede leer y una fila de
 * casillas en blanco que invitan a escribir donde no se debe. La pantalla nunca
 * enseña huecos de entregas que no ocurrieron.
 *
 * Ojo con el detalle: el ERP compara contra cero, no contra "mayor que cero".
 * Una devolución capturada en negativo también enciende su columna. Se replica
 * igual: un número negativo es algo que pasó y hay que verlo. */

/** Un renglón del seguimiento de surtido. Traduce `SurtidoGridItem.cs`, con los
 * cuarenta enteros agrupados en vez de aplanados. */
export type RenglonSurtido = {
  sku: string;
  descripcion: string;
  /** Piezas pedidas de este SKU. */
  cantidad: number;
  /** Por tipo, hasta 10 cantidades: la posición 0 es el evento 1. */
  eventos: Partial<Record<TipoEvento, number[]>>;
};

/** La cantidad capturada en el evento número `n` (1 a 10) de ese tipo. */
export function cantidadDeEvento(r: RenglonSurtido, tipo: TipoEvento, n: number): number {
  if (n < 1 || n > TOPE_EVENTOS) return 0;
  return r.eventos[tipo]?.[n - 1] ?? 0;
}

/** ¿Se muestra la columna del evento `n` de ese tipo?
 *
 * Solo si algún renglón trae ahí una cantidad distinta de cero. */
export function columnaVisible(renglones: RenglonSurtido[], tipo: TipoEvento, n: number): boolean {
  if (n < 1 || n > TOPE_EVENTOS) return false;
  return renglones.some((r) => cantidadDeEvento(r, tipo, n) !== 0);
}

export type ColumnaSurtido = {
  tipo: TipoEvento;
  n: number;
  /** Nombre de la columna en el ERP: Parc1, Rec7, EntC10… */
  columna: string;
  /** Cómo se lee en la pantalla nueva. */
  etiqueta: string;
};

/** Las columnas que se muestran, en el orden del ERP: los diez parciales, las
 * diez recepciones, las diez entregas a vendedora y las diez al cliente. */
export function columnasVisibles(renglones: RenglonSurtido[]): ColumnaSurtido[] {
  const out: ColumnaSurtido[] = [];
  for (const tipo of TIPOS_DE_EVENTO) {
    for (let n = 1; n <= TOPE_EVENTOS; n += 1) {
      if (!columnaVisible(renglones, tipo, n)) continue;
      out.push({
        tipo,
        n,
        columna: `${PREFIJO_COLUMNA[tipo]}${n}`,
        etiqueta: `${NOMBRE_EVENTO[tipo]} ${n}`,
      });
    }
  }
  return out;
}

/** Las cuarenta columnas que el ERP tiene reservadas, se usen o no. Sirve para
 * saber cuáles se están ocultando. */
export const COLUMNAS_TOTALES = TIPOS_DE_EVENTO.length * TOPE_EVENTOS;

/* ── 4. La leyenda del pedido apartado ───────────────────────────────────── */

/* El ERP escribe esta leyenda como observación por omisión en todo pedido nuevo
 * (`Unitam.UI/Pedidos/UscComentariosEdit.cs:194-197`), y la condición es la que
 * importa: la escribe **cuando las observaciones están vacías**. No pisa lo que
 * la vendedora haya anotado, pero tampoco deja salir un apartado sin ella.
 *
 * POR QUÉ. El apartado es mercancía cobrada que se queda en la sucursal. El
 * comprobante firmado es lo único que autoriza a entregarla después, y la
 * leyenda es la que se lo dice al cliente por escrito. Un apartado impreso sin
 * esa leyenda es un pedido que alguien va a reclamar sin papel de por medio. */

/** La leyenda, tal como sale impresa. Es la misma constante que ya usa el resto
 * de la plataforma: no se duplica el texto. */
export const LEYENDA_APARTADO = OBSERVACIONES_DEFAULT;

/** Las observaciones con las que se imprime el apartado.
 *
 * Si la vendedora escribió algo, se respeta. Si el campo quedó vacío —porque lo
 * borró, o porque el borrador se guardó en blanco— vuelve la leyenda. Nunca
 * sale un apartado sin ella. */
export function observacionesDeApartado(actual: string): string {
  return actual.trim() === "" ? LEYENDA_APARTADO : actual;
}

/** ¿Este texto se va a imprimir sin el aviso de que hay que presentar el
 * comprobante firmado? Sirve para avisarlo antes de imprimir. */
export function faltaLeyendaApartado(actual: string): boolean {
  return !observacionesDeApartado(actual).includes("presentar este comprobante");
}

/* ── 5. "Ver Firma" solo cuando hay algo que ver ─────────────────────────── */

/* El botón arranca apagado (`Unitam.UI/Pedidos/UscEntregas.cs:36`) y solo se
 * enciende cuando la lista de entregas del pedido trae al menos un renglón
 * (`UscEntregas.cs:85-88`: `this.gridDataSource.Count > 0`).
 *
 * POR QUÉ. Sin entregas no hay firma que enseñar. Un botón encendido que abre
 * una ventana vacía hace que la trabajadora crea que la firma se perdió, y lo
 * siguiente es pedirle al cliente que firme otra vez algo que ya firmó.
 *
 * DEFECTO DEL ERP QUE AQUÍ NO SE COPIA: el ERP enciende el botón contando
 * renglones, sin mirar si la entrega seleccionada trae `UrlFirmaRecibido`. Con
 * la URL vacía el botón abre igual y no enseña nada. Por eso además de
 * `puedeVerFirma` hay `firmaDisponible`, que mira la entrega concreta. */

/** El botón se enciende cuando el pedido tiene al menos una entrega. */
export function puedeVerFirma(entregas: EntregaParcial[]): boolean {
  return entregas.length > 0;
}

/** Por qué está apagado, dicho para quien está en el mostrador. */
export function motivoVerFirma(entregas: EntregaParcial[]): string {
  if (puedeVerFirma(entregas)) return "";
  return "Todavía no hay ninguna entrega de este pedido, así que no hay firma que mostrar.";
}

/** Esta entrega en concreto, ¿trae imagen de firma? Ver brecha 2. */
export function firmaDisponible(entrega: EntregaParcial): boolean {
  return entrega.urlFirma.trim() !== "";
}

/** Qué decir cuando la entrega existe pero la firma no llegó. */
export function motivoFirmaDeEntrega(entrega: EntregaParcial): string {
  if (firmaDisponible(entrega)) return "";
  return (
    `La entrega del ${entrega.fecha} quedó registrada a nombre de ` +
    `${entrega.nombreRecibe || "quien la recibió"}, pero no tiene imagen de firma guardada. ` +
    `No se la vuelvas a pedir al cliente: repórtalo para que la recuperen.`
  );
}
