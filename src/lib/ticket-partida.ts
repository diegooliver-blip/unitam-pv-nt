import { leerConsulta } from "@/lib/busqueda-rapida";
import { articuloPorSku, precioDe, type Lista } from "@/lib/precios";
import { CP_VALIDO, RFC_MOSTRADOR, rfcValido } from "@/lib/sat";

/* La partida del ticket · módulos Facturas y ConsultaPedido del ERP (2026-09-11).
 *
 * Cuatro reglas que el ERP aplica al capturar y al corregir un ticket, y que
 * aquí no existían. Todas comparten una misma idea: el mostrador no debe poder
 * meter al ticket una línea que después no se pueda cobrar.
 *
 * ── 1. LO QUE CONTESTA EL SERVIDOR AL BUSCAR UN SKU ──────────────────────
 * `Unitam.Core/Facturas/Models/EditorVentaMostrador.cs:208-224`. El buscador
 * no devuelve solo el artículo: devuelve un estado, y tres de esos estados
 * abortan la captura antes de que la prenda entre al ticket.
 *
 *   13  "tiene precio cero en la escala de lista de precio seleccionada"
 *   14  "No existe el SKU"
 *   15  "no hay existencia en tienda"
 *
 * QUÉ SE ROMPE SIN ESTO, hoy, en la plataforma. El estado 13 es el caro: una
 * prenda que no se vende en la lista elegida entra al ticket **en cero**
 * (`Paso2Prendas.tsx:497` y `catalogo-oficial.ts:182` hacen `?? 0`). El
 * resultado es un pedido firmado por el cliente con una prenda regalada. El
 * ERP nunca dejó pasar eso: corta la captura y nombra el SKU.
 *
 * El 14 es el que se ve todos los días: se teclea mal un código y, sin este
 * corte, la búsqueda simplemente no muestra nada y la trabajadora no sabe si
 * escribió mal o si la prenda no se vende aquí.
 *
 * BRECHA DECLARADA · estado 15. No tenemos existencia en tienda: ni el feed de
 * inventario ni una sola cifra en `datos-reales/`. Inventarla sería justo lo
 * que la regla de procedencia prohíbe. Así que `estadoDeExistencia` está
 * escrita y probada, `EXISTENCIA_EN_TIENDA_DISPONIBLE` dice que todavía no
 * muerde, y el día que llegue el feed empieza a bloquear sin tocar producto.
 *
 * ── 2. EL SKU TECLEADO CON MULTIPLICADOR ─────────────────────────────────
 * `EditorVentaMostrador.cs:185-201`. En el campo de SKU se teclea
 * `3*PLCSCTPD0310C` y entran tres piezas. El ERP exige el formato EXACTO —dos
 * partes, número al inicio— y lo que no cumple lo **rechaza con mensaje**:
 * "El SKU ... tiene formato incorrecto".
 *
 * El atajo ya vive en `busqueda-rapida.ts`, pero allá el formato inválido cae
 * en silencio: `polo*3` se busca tal cual, que en un buscador por texto es lo
 * correcto. En el campo de SKU no lo es —ahí no hay nada que buscar— así que
 * `leerSkuTecleado` reusa el mismo lector y añade el rechazo del ERP.
 *
 * ── 3. LA EDICIÓN DE UNA PARTIDA DEL TICKET ──────────────────────────────
 * `Unitam.UI/Facturas/UscPartidaEdit.cs:59-71`: sin lista de precio no se
 * guarda ("Seleccione una lista de precio"), y la cantidad no puede ser menor
 * que 1 ("La cantidad no puede ser menor que 1"); el control ya arranca con
 * mínimo 1 (`UscPartidaEdit.cs:27`).
 *
 * Y la parte que importa de verdad, `EditorVentaMostrador.cs:335-341`: al
 * cambiar de escala el ERP **vuelve a preguntar el precio al servidor**
 * (`buscadorArticulosRepository.Buscar`) y copia el que llega. No multiplica,
 * no interpola, no toca el precio que ya tenía en pantalla. Es la misma regla
 * dura de este proyecto: los montos nunca vienen del cliente, el servidor los
 * calcula. Por eso aquí el cambio de escala deja la partida con
 * `precioPendiente: true` y sin importe, hasta que la respuesta llegue.
 *
 * ── 4. CORREGIR EL RFC PARA VOLVER A TIMBRAR ─────────────────────────────
 * `Unitam.UI/Facturas/UscRFC.cs:52-77`. Una factura que no timbró no se tira:
 * se corrige RFC, código postal y nombre, y se manda a timbrar de nuevo
 * (`ActualizaRFC(...)` y, si contesta 1, `LlamarTimbrar()`). Hay un botón que
 * escribe el RFC genérico de mostrador (`UscRFC.cs:146`).
 *
 * Sin esto, un RFC mal capturado convierte la venta en una factura muerta: el
 * cliente ya pagó, ya se llevó la mercancía, y vuelve al mostrador por un
 * comprobante que nadie puede reemitir.
 *
 * BRECHA DECLARADA · el endpoint de re-timbrado no existe de este lado
 * (`RETIMBRADO_DISPONIBLE`). La corrección se valida y se deja lista; quien la
 * mande al PAC es otro proceso.
 *
 * ── 5. UN SOLO RESULTADO SE ABRE SOLO ────────────────────────────────────
 * `Unitam.UI/ConsultaPedido/UscGridBusqPedidos.cs:59-66`. Si la búsqueda
 * devuelve exactamente un pedido, el ERP lo abre sin pedir que lo elijan; si
 * devuelve varios, manda el foco a la lista. Un toque menos por consulta, y en
 * mostrador los toques se cuentan.
 */

/* ── 1. Estados que bloquean la captura ──────────────────────────────────── */

/** Los tres estados del buscador de artículos que abortan la captura. */
export type EstadoSku = 13 | 14 | 15;

export const ESTADOS_QUE_BLOQUEAN: readonly EstadoSku[] = [13, 14, 15];

export function bloquea(estado: number): estado is EstadoSku {
  return (ESTADOS_QUE_BLOQUEAN as readonly number[]).includes(estado);
}

/** Lo que se le dice a la trabajadora. Nunca el número del estado: el número
 * es del servidor, el mensaje es del mostrador. */
export function motivoEstadoSku(estado: number, sku: string, lista?: Lista): string {
  const clave = sku.trim().toUpperCase();
  if (estado === 13) {
    const donde = lista ? `en la lista ${lista}` : "en la lista de precio elegida";
    return `${clave} no tiene precio ${donde}. Sin precio no se puede cobrar: cambia de lista o pídele el precio a oficinas. En cero no se vende.`;
  }
  if (estado === 14) return `El SKU ${clave} no existe. Revisa el código letra por letra.`;
  if (estado === 15) {
    return `No queda ${clave} en esta tienda. Confírmalo con almacén antes de prometerlo.`;
  }
  return "";
}

/** El estado que se puede saber de este lado, con la lista de precios oficial:
 * 14 cuando el SKU no está en el catálogo, 13 cuando está pero esa lista no lo
 * cotiza. Sin talla se revisan todos los tramos del artículo.
 *
 * Nunca devuelve 15: la existencia no la tenemos. Ver `estadoDeExistencia`. */
export function estadoDeSku(sku: string, lista: Lista, talla?: string): EstadoSku | null {
  const clave = sku.trim().toUpperCase();
  if (clave === "") return 14;
  const a = articuloPorSku(clave) ?? articuloPorSku(clave.slice(0, 10));
  if (!a) return 14;

  if (talla != null && talla.trim() !== "") {
    const p = precioDe(a, talla, lista);
    return p == null || p <= 0 ? 13 : null;
  }
  return a.tramos.some((t) => (t.precios[lista] ?? 0) > 0) ? null : 13;
}

/** BRECHA DECLARADA. Mientras no haya feed de inventario, la plataforma no
 * puede levantar el estado 15 y no finge que puede. */
export const EXISTENCIA_EN_TIENDA_DISPONIBLE = false;

/** La regla del estado 15, escrita y probada para el día que llegue la cifra.
 * `null` de entrada significa "no sabemos" y no bloquea: bloquear por un dato
 * que no tenemos dejaría la plataforma inservible. */
export function estadoDeExistencia(existenciaEnTienda: number | null): 15 | null {
  if (existenciaEnTienda == null) return null;
  return existenciaEnTienda <= 0 ? 15 : null;
}

/* ── 2. El SKU tecleado, con o sin multiplicador ─────────────────────────── */

export type SkuTecleado = { sku: string; cantidad: number };

export const MOTIVO_FORMATO_SKU =
  "Así no se escribe. Es la cantidad, un asterisco y el código: 3*PLCSCTPD0310C.";

/** Lee el campo de SKU del ticket. `null` = formato incorrecto, y entonces no
 * se agrega nada: es el rechazo del ERP, no una búsqueda a ciegas. */
export function leerSkuTecleado(entrada: string): SkuTecleado | null {
  const t = entrada.trim();
  if (t === "") return null;
  if (!t.includes("*")) return { sku: t.toUpperCase(), cantidad: 1 };

  const c = leerConsulta(t);
  if (c.cantidad == null || c.texto.trim() === "") return null;
  return { sku: c.texto.trim().toUpperCase(), cantidad: c.cantidad };
}

/* ── 3. Editar una partida del ticket ────────────────────────────────────── */

export const CANTIDAD_MINIMA = 1;

export type PartidaTicket = {
  sku: string;
  talla: string;
  cantidad: number;
  /** null = todavía no se eligió lista de precio. */
  lista: Lista | null;
  /** Lo que contestó el servidor. Nunca se calcula aquí. */
  precioUnitario: number | null;
  /** true mientras el servidor no haya contestado el precio de la escala. */
  precioPendiente: boolean;
};

export type FaltaPartida = { campo: "lista" | "cantidad"; que: string };

/** Qué le falta a la edición para poder guardarse. En el mismo orden que el
 * ERP acumula los errores (`UscPartidaEdit.cs:59` y luego `:66`). */
export function faltaPartida(cantidad: number, lista: Lista | null): FaltaPartida[] {
  const out: FaltaPartida[] = [];
  if (lista == null) out.push({ campo: "lista", que: "elegir la lista de precio" });
  if (!Number.isInteger(cantidad) || cantidad < CANTIDAD_MINIMA) {
    out.push({ campo: "cantidad", que: "al menos una pieza" });
  }
  return out;
}

export function motivoPartida(faltan: FaltaPartida[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para guardar el cambio falta ${texto}. Una partida en cero piezas no es una partida: quítala del ticket.`;
}

export type ResultadoEdicion =
  | {
      ok: true;
      partida: PartidaTicket;
      /** true = cambió la escala, hay que volver a pedirle el precio al
       *  servidor. El precio NO se recalcula en pantalla. */
      consultarPrecio: boolean;
    }
  | { ok: false; faltan: FaltaPartida[]; motivo: string };

export function editarPartida(
  partida: PartidaTicket,
  cantidad: number,
  lista: Lista | null,
): ResultadoEdicion {
  const faltan = faltaPartida(cantidad, lista);
  if (faltan.length > 0 || lista == null) {
    return { ok: false, faltan, motivo: motivoPartida(faltan) };
  }

  const cambioEscala = lista !== partida.lista;
  return {
    ok: true,
    consultarPrecio: cambioEscala,
    partida: {
      ...partida,
      cantidad,
      lista,
      precioUnitario: cambioEscala ? null : partida.precioUnitario,
      precioPendiente: cambioEscala ? true : partida.precioPendiente,
    },
  };
}

/** El precio que contestó el servidor, tal cual. Única puerta por la que un
 * precio entra a una partida. */
export function precioConfirmado(partida: PartidaTicket, precioDelServidor: number): PartidaTicket {
  return { ...partida, precioUnitario: precioDelServidor, precioPendiente: false };
}

/** Importe de la partida. `null` mientras el precio esté pendiente: no se
 * enseña un total que todavía nadie confirmó. */
export function importePartida(partida: PartidaTicket): number | null {
  if (partida.precioPendiente || partida.precioUnitario == null) return null;
  return partida.precioUnitario * partida.cantidad;
}

/* ── 4. Corregir el RFC para volver a timbrar ────────────────────────────── */

export type CorreccionRfc = { rfc: string; codigoPostal: string; nombre: string };

export type FaltaRfc = { campo: keyof CorreccionRfc; que: string };

export function faltaCorreccionRfc(c: CorreccionRfc): FaltaRfc[] {
  const out: FaltaRfc[] = [];

  const rfc = c.rfc.trim().toUpperCase();
  if (rfc === "") out.push({ campo: "rfc", que: "el RFC" });
  else if (!rfcValido(rfc)) out.push({ campo: "rfc", que: "un RFC bien escrito" });

  if (c.nombre.trim() === "") out.push({ campo: "nombre", que: "el nombre o razón social" });

  const cp = c.codigoPostal.trim();
  if (cp === "") out.push({ campo: "codigoPostal", que: "el código postal" });
  else if (!CP_VALIDO(cp))
    out.push({ campo: "codigoPostal", que: "un código postal de cinco dígitos" });

  return out;
}

export function motivoCorreccionRfc(faltan: FaltaRfc[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para volver a timbrar falta ${texto}. Con los datos mal, el SAT rechaza la factura otra vez.`;
}

/** El botón del RFC genérico de mostrador. Solo toca el RFC —el nombre y el
 * código postal quedan como se capturaron, igual que en el ERP
 * (`UscRFC.cs:146`). */
export const conRfcGenerico = (c: CorreccionRfc): CorreccionRfc => ({ ...c, rfc: RFC_MOSTRADOR });

export const esRfcGenerico = (c: CorreccionRfc): boolean =>
  c.rfc.trim().toUpperCase() === RFC_MOSTRADOR;

/** BRECHA DECLARADA. La corrección se valida aquí; mandarla al PAC todavía no
 * tiene endpoint de este lado. */
export const RETIMBRADO_DISPONIBLE = false;

/* ── 5. Un solo resultado se abre solo ───────────────────────────────────── */

export type Apertura<T> = { abrir: T; enfocarLista: false } | { abrir: null; enfocarLista: true };

/** Exactamente un resultado: se abre sin preguntar. Cero o varios: el foco se
 * va a la lista para que escojan. */
export function aperturaDeBusqueda<T>(resultados: readonly T[]): Apertura<T> {
  if (resultados.length === 1) return { abrir: resultados[0]!, enfocarLista: false };
  return { abrir: null, enfocarLista: true };
}
