import type { Encabezado, Entrega, Opciones, Partida, Totales } from "@/lib/calculo";
import { bordadosDeRenglon, piezasDe } from "@/lib/calculo";
import { bordadosSinGenerar, hayBordado, revisarCierre, type PuntoDeCierre } from "@/lib/cierre";
import { correoCompleto, facturaDe } from "@/lib/sat";
import type { Pago } from "@/lib/pago";
import { SUCURSALES } from "@/lib/datos-reales";

/* Los dos momentos del pedido, y los huecos de la ficha.
 *
 * POR QUÉ EXISTE ESTE ARCHIVO.
 *
 * Un formulario le pide al cliente que llene campos. Una ficha viva le enseña
 * el documento que se está escribiendo y le pregunta solo por los huecos. La
 * diferencia no es estética: en un formulario la unidad es el campo y el
 * cliente trabaja para el sistema; aquí la unidad es el DATO DEL PEDIDO, y lo
 * que se le pide trae su porqué a la vista.
 *
 * Este módulo es el que decide qué hueco está iluminado. Es puro: no sabe de
 * React ni de pantallas, y no valida nada nuevo —las reglas siguen donde
 * estaban, en cierre.ts, sat.ts, existencia.ts y compañía—. Lo único que hace
 * es ORDENAR: qué se pregunta ahora, qué ya está escrito, y por qué.
 *
 * EL AVANCE NO ES UN NÚMERO. No hay "paso 2 de 4": el avance se lee en la
 * propia ficha, en cuántos renglones ya tienen valor y cuántos siguen siendo
 * huecos. Por eso `huecosDe` devuelve TODOS los renglones, resueltos y
 * pendientes, y no solo lo que falta.
 */

export type Momento = "armar" | "cerrar";

/** Cómo se ve un renglón de la ficha. La forma, no solo el color: esto se lee
 * a un metro de distancia bajo la luz de una sucursal. */
export type EstadoDeHueco =
  /** Todavía no tiene valor. Se ve como un hueco marcado. */
  | "pendiente"
  /** Algo lo llenó —la voz, una frase compuesta— y espera un toque. R4. */
  | "propuesto"
  /** Tiene valor y nadie tiene nada que decirle. */
  | "confirmado"
  /** Tiene valor, pero arrastra un aviso honesto: precio estimado, foto
   * genérica, medida pendiente, existencia sin verificar. R6. */
  | "aviso";

/** Cuál de los nueve patrones de captura usa este hueco. Un hueco que no
 * encaja en ninguno está mal planteado y hay que reportarlo, no maquetarlo. */
export type Patron =
  | "P3.chips"
  | "P3.cantidad"
  | "P3.texto"
  | "P3.telefono"
  | "P4.compuesta"
  | "P5.default"
  | "P7.enSitio"
  | "P-taller";

export type Hueco = {
  id: string;
  /** El bloque de la ficha donde cae. Los renglones del mismo bloque
   * comparten márgenes, líneas base y posición de cada dato. */
  bloque: "Cliente" | "Prendas" | "Bordado" | "Entrega" | "Cobro" | "Sucursal";
  momento: Momento;
  /** Cómo se llama el dato en la ficha, en dos o tres palabras. */
  titulo: string;
  estado: EstadoDeHueco;
  /** Lo que ya está escrito en su lugar definitivo. */
  valor?: string | undefined;
  /** Lo que falta o lo que hay que advertir, dicho como en mostrador: qué
   * pasó y cómo se arregla. Sin disculpas y sin signos de admiración. */
  detalle?: string | undefined;
  patron: Patron;
  /** El porqué. Es lo que convierte "llenar un campo" en "me están
   * atendiendo", y por eso no es opcional en los huecos que se preguntan. */
  motivo?: string | undefined;
};

export type EstadoDelPedido = {
  encabezado: Encabezado;
  partidas: Partida[];
  totales: Totales;
  entrega: Entrega;
  opciones: Opciones;
  firma: string | null;
  pagos: readonly Pago[];
  /** Lo que la voz o una frase compuesta propuso y todavía nadie confirmó. */
  propuestas?: Record<string, string> | undefined;
};

const RESUELTO = new Set<EstadoDeHueco>(["confirmado", "aviso"]);

/** Un renglón cuenta como escrito cuando ya tiene valor, traiga o no un aviso
 * honesto colgado. Se exporta porque la hoja necesita el MISMO criterio para
 * decir "4 de 6 renglones escritos" que el que usa `avanceDe` para el arco:
 * dos definiciones de "resuelto" en dos archivos es exactamente la clase de
 * doble verdad que este proyecto viene arrancando del ERP -el arco lleno al
 * 80 % junto a un texto que dice 3 de 6 y nadie sabe a cuál creerle. */
export function estaResuelto(h: Hueco): boolean {
  return RESUELTO.has(h.estado);
}

/* ── Momento 1 · ARMAR ───────────────────────────────────────────────────── */

function huecosDeArmar(p: EstadoDelPedido): Hueco[] {
  const { encabezado: e, partidas, opciones } = p;
  const prop = p.propuestas ?? {};
  const out: Hueco[] = [];

  const propuesto = (id: string) => prop[id] !== undefined && prop[id] !== "";

  /* ── Sucursal · P5 · se detecta y se muestra, no se pregunta ──────────── */
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  out.push({
    id: "sucursal",
    bloque: "Sucursal",
    momento: "armar",
    titulo: "Sucursal",
    // Todo es PRUEBAS por orden del 2026-10-06: ya no se avisa (limpieza 2026-10-15).
    estado: "confirmado",
    valor: suc?.clave ?? e.sucursal,
    detalle: `IVA ${(p.totales.tasaIva * 100).toFixed(0)} % · serie ${suc?.serie ?? "—"} · lista ${e.lista}`,
    patron: "P5.default",
    motivo: "Sale de esta tablet. Decide el IVA y la lista de precios.",
  });

  /* ── Cliente ──────────────────────────────────────────────────────────── */
  const conNombre = e.cliente.trim().length > 1;
  out.push({
    id: "cliente.nombre",
    bloque: "Cliente",
    momento: "armar",
    titulo: "A nombre de",
    estado: propuesto("cliente.nombre") ? "propuesto" : conNombre ? "confirmado" : "pendiente",
    valor: prop["cliente.nombre"] ?? (conNombre ? e.cliente : undefined),
    detalle: conNombre ? undefined : "Todavía no sé a quién se le levanta el pedido.",
    patron: "P3.texto",
    motivo: "Es el nombre que va impreso en el pedido.",
  });

  /* P6 · El teléfono NO se pide al abrir. Se pide cuando hay algo que
   * autorizar, y diciendo para qué sirve. Un teléfono mal capturado rompe la
   * autorización del logotipo, así que su motivo cambia según el pedido. */
  const hayBordado = tieneBordado(partidas, opciones);
  const telOk = e.telefono.replace(/\D/g, "").length === 10;
  /* Sin WhatsApp pero con correo, el contacto ya está (Diego, 2026-11-13). */
  const soloCorreo = e.telefono.replace(/\D/g, "").length === 0 && correoCompleto(e.correo);
  out.push({
    id: "cliente.telefono",
    bloque: "Cliente",
    momento: "armar",
    titulo: "WhatsApp",
    estado: propuesto("cliente.telefono")
      ? "propuesto"
      : telOk || soloCorreo
        ? "confirmado"
        : "pendiente",
    valor:
      prop["cliente.telefono"] ??
      (telOk ? formatoTelefono(e.telefono) : soloCorreo ? "Sin WhatsApp · por correo" : undefined),
    detalle:
      telOk || soloCorreo
        ? undefined
        : e.telefono.trim()
          ? `Ese teléfono va con 10 dígitos — te faltan ${10 - e.telefono.replace(/\D/g, "").length}.`
          : "Falta el WhatsApp, diez dígitos.",
    patron: "P3.telefono",
    motivo: hayBordado
      ? "Es para mandarle el logo a autorizar antes de bordarlo."
      : "Es para avisarle cuando el pedido esté listo.",
  });

  /* ── Facturación · P9: lo fiscal no se pinta hasta que toca ───────────── */
  /* "Ya contestó" no es `tipoDocumento`: ese arranca en "BO" y daría la
   * pregunta por respondida antes de preguntarla. Lo que de verdad lo dice es
   * el RFC: vacío es que nadie ha contestado, el genérico de mostrador es que
   * dijo que no factura, y cualquier otro es que sí. */
  const facturaContestada = e.rfc.trim() !== "" || typeof e.factura === "boolean";
  /* Un registrado sin respuesta no pide datos fiscales aquí: la pregunta va en
   * el cobro (`facturaDe`, Diego 2026-10-25). */
  const facturar = facturaDe(e) === true;
  out.push({
    id: "cliente.factura",
    bloque: "Cliente",
    momento: "armar",
    titulo: "Comprobante",
    estado: facturaContestada ? "confirmado" : "pendiente",
    valor: facturar ? "Con factura" : facturaContestada ? "Venta de mostrador" : undefined,
    detalle: facturaContestada ? undefined : "Falta decir si va a facturar.",
    patron: "P3.chips",
    motivo: "Si factura, el SAT pide RFC, régimen y uso de CFDI desde el alta.",
  });

  if (facturar) {
    const faltaRfc = e.rfc.trim().length < 12;
    const faltaRegimen = e.regimenFiscal.trim() === "";
    const faltaUso = e.usoCfdi.trim() === "";
    const fiscalOk = !faltaRfc && !faltaRegimen && !faltaUso;
    /* El texto nombra SOLO lo que la regla revisa (auditoria A15). Pedía
     * también «código postal», que `fiscalOk` no mira: el hueco seguía
     * pendiente con el CP capturado, o se daba por bueno sin él. */
    const faltan = [
      faltaRfc && "RFC",
      faltaRegimen && "régimen fiscal",
      faltaUso && "uso de CFDI",
    ].filter(Boolean) as string[];
    out.push({
      id: "cliente.fiscal",
      bloque: "Cliente",
      momento: "armar",
      titulo: "Datos fiscales",
      estado: fiscalOk ? "confirmado" : "pendiente",
      valor: fiscalOk ? `${e.rfc} · ${e.regimenFiscal} · ${e.usoCfdi}` : e.rfc.trim() || undefined,
      detalle: fiscalOk
        ? undefined
        : `Para facturar falta${faltan.length > 1 ? "n" : ""} ${faltan.join(", ").replace(/, ([^,]*)$/, " y $1")}.`,
      patron: "P3.chips",
      motivo: "Con catálogos vigentes del SAT. Sin esto la factura se rechaza.",
    });
  }

  /* ── Prendas · P4: una frase llena producto, color, tallas y cantidades ── */
  const piezas = partidas.reduce((a, x) => a + piezasDe(x), 0);
  out.push({
    id: "prendas",
    bloque: "Prendas",
    momento: "armar",
    titulo: "Prendas",
    estado: partidas.length === 0 ? "pendiente" : "confirmado",
    valor:
      partidas.length > 0
        ? `${piezas} ${piezas === 1 ? "pieza" : "piezas"} en ${partidas.length} ${partidas.length === 1 ? "partida" : "partidas"}`
        : undefined,
    detalle: partidas.length === 0 ? "El pedido está vacío." : undefined,
    patron: "P4.compuesta",
    motivo: "Dime la prenda, el color y las tallas; puedes decirlo todo junto.",
  });

  /* ── Bordado · aquí viven los seis taps intocables ────────────────────── */
  if (partidas.length > 0) {
    /* Todos, no uno: ver `bordadosSinGenerar`. */
    const generado = bordadosSinGenerar(partidas) === 0;
    out.push({
      id: "bordado",
      bloque: "Bordado",
      momento: "armar",
      titulo: "Bordado",
      estado: !opciones.incluirLogo
        ? "confirmado"
        : !hayBordado
          ? "pendiente"
          : generado
            ? "confirmado"
            : "aviso",
      valor: !opciones.incluirLogo
        ? "Sin bordado"
        : hayBordado
          ? describirBordados(partidas)
          : undefined,
      detalle: !opciones.incluirLogo
        ? undefined
        : !hayBordado
          ? "La prenda ya está aquí: se le trabaja encima."
          : generado
            ? undefined
            : "Falta generar el bordado para que el cliente lo vea y lo firme.",
      patron: "P-taller",
      motivo: "Lo que se borda se ve en la prenda antes de que nadie firme.",
    });
  }

  return out;
}

/* ── Momento 2 · CERRAR ──────────────────────────────────────────────────── */

/* No reimplementa nada: los renglones de este momento SON los puntos de
 * cierre.ts, traducidos a la forma de la ficha. Si aquí hubiera una segunda
 * lista de reglas volveríamos al defecto que acabamos de quitar: dos verdades
 * del cierre que se desmienten entre sí. */
function huecosDeCerrar(p: EstadoDelPedido): Hueco[] {
  const puntos = revisarCierre(
    p.encabezado,
    p.partidas,
    p.totales,
    p.entrega,
    p.firma,
    p.opciones.incluirLogo,
    p.pagos,
  );
  return puntos.filter((x) => !SOLO_DE_ARMAR.has(x.id)).map(deCierreAHueco);
}

/** Puntos que ya se resuelven en Armar: en Cerrar solo estorbarían. */
const SOLO_DE_ARMAR = new Set(["cliente", "prendas", "sucursal"]);

function deCierreAHueco(x: PuntoDeCierre): Hueco {
  return {
    id: `cierre.${x.id}`,
    bloque: bloqueDe(x.id),
    momento: "cerrar",
    titulo: x.titulo,
    estado: x.estado === "listo" ? "confirmado" : x.estado === "bloquea" ? "pendiente" : "aviso",
    valor: x.estado === "listo" ? x.detalle : undefined,
    detalle: x.estado === "listo" ? undefined : x.detalle,
    patron: "P7.enSitio",
  };
}

function bloqueDe(id: string): Hueco["bloque"] {
  if (id.startsWith("entrega") || id === "domicilio" || id === "fecha") return "Entrega";
  if (id === "cobro" || id === "anticipo" || id === "pago") return "Cobro";
  if (id.includes("logo") || id === "firma" || id === "digitalizacion") return "Bordado";
  if (id === "existencia") return "Prendas";
  return "Cliente";
}

/* ── La ficha completa ───────────────────────────────────────────────────── */

export function huecosDe(p: EstadoDelPedido, momento: Momento): Hueco[] {
  return momento === "armar" ? huecosDeArmar(p) : huecosDeCerrar(p);
}

/** El hueco iluminado: UNO a la vez. Lo demás se retira, no se apaga —el
 * cliente tiene que poder ver que el sistema no olvidó nada—. */
export function huecoVivo(huecos: Hueco[]): Hueco | null {
  return (
    huecos.find((h) => h.estado === "propuesto") ??
    huecos.find((h) => h.estado === "pendiente") ??
    null
  );
}

/** Cuánto lleva la ficha, de 0 a 1. No se enseña como "paso N de M": alimenta
 * la forma de los renglones, que es donde de verdad se lee el avance. */
export function avanceDe(huecos: Hueco[]): number {
  if (huecos.length === 0) return 0;
  return huecos.filter((h) => RESUELTO.has(h.estado)).length / huecos.length;
}

/** ¿Ya se puede pasar a cerrar? El gesto es explícito —nadie debe sentir que
 * el sistema cerró el pedido por él—, así que esto solo habilita el botón. */
export function listoParaCerrar(p: EstadoDelPedido): boolean {
  return (
    p.encabezado.cliente.trim().length > 1 &&
    p.partidas.length > 0 &&
    (!tieneBordado(p.partidas, p.opciones) || bordadosSinGenerar(p.partidas) === 0)
  );
}

/* ── Utilidades ──────────────────────────────────────────────────────────── */

/** La misma pregunta que `hayBordado` de cierre.ts, con las opciones. */
export function tieneBordado(partidas: Partida[], opciones: Opciones): boolean {
  return hayBordado(partidas, opciones.incluirLogo);
}

/** Teléfono agrupado y legible de un vistazo. */
export function formatoTelefono(t: string): string {
  const d = t.replace(/\D/g, "").slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `${d.slice(0, 3)} ${d.slice(3)}`;
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
}

function describirBordados(partidas: Partida[]): string {
  const posiciones = new Set<string>();
  let cuantos = 0;
  for (const p of partidas)
    for (const r of p.renglones)
      for (const b of bordadosDeRenglon(r)) {
        cuantos += 1;
        posiciones.add(b.tipo);
      }
  const donde = [...posiciones].slice(0, 2).join(" y ");
  return `${cuantos} ${cuantos === 1 ? "bordado" : "bordados"}${donde ? ` · ${donde}` : ""}`;
}
