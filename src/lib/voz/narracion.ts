import { huecoVivo, type Hueco } from "@/lib/momentos";

/* QUÉ dice RENO. La parte de contenido de la capa de voz.
 *
 * LOS TRES TIEMPOS. Toda narración tiene la misma forma, y siempre en este
 * orden:
 *
 *   1. ACUSE     — qué acaba de pasar. "Listo, anoté doce polos azules."
 *   2. ESTADO    — dónde va la ficha.  "Ya tengo las prendas y las tallas."
 *   3. PETICIÓN  — qué falta, CON SU MOTIVO. "Me falta tu WhatsApp. Es para
 *                  mandarle el logo a autorizar antes de bordarlo."
 *
 * EL MOTIVO NO ES DECORACIÓN. Es lo único que separa "llenar un campo" de "me
 * están atendiendo". Sale del campo `motivo` del hueco vivo —el mismo que la
 * ficha enseña escrito—, así que nunca hay dos verdades: la voz repite el
 * porqué que ya está en el documento, no inventa uno propio.
 *
 * CÓMO SE REDACTA. Segunda persona. Frases cortas, una idea por frase. Sin
 * jerga de sistema: nunca "procesando", "validando" ni "cargando datos". Sin
 * signos de admiración. La narración COMPLEMENTA la pantalla, no la recita: lo
 * que ya está escrito grande no se vuelve a decir palabra por palabra.
 *
 * RENO NO FINGE SER HUMANO. No tiene nombre propio en boca, ni biografía, ni
 * "estoy feliz de ayudarte". Es una presencia que atiende. Cuando no entiende
 * lo dice sin disculparse y ofrece salida, porque disculparse le pasa al
 * cliente un problema que no es suyo.
 */

export type Narracion = {
  /** Qué acaba de pasar. Solo existe si algo acaba de pasar. */
  acuse?: string;
  /** Dónde va la ficha. */
  estado: string;
  /** Qué necesita ahora. Vacío cuando no falta nada: RENO no inventa
   * peticiones para tener algo que decir. */
  peticion: string;
  /** Para qué sirve lo que pide. Vacío solo si el hueco no trae porqué. */
  motivo: string;
};

/* ── Acuse ───────────────────────────────────────────────────────────────── */

/* Cada dato se acusa como se diría en mostrador, no como se llama el campo.
 * "Listo, anoté Prendas: 12 piezas" es jerga de sistema con buenos modales. */
const ACUSE: Record<string, (v: string) => string> = {
  "a nombre de": (v) => `Listo, el pedido va a nombre de ${v}.`,
  whatsapp: (v) => `Listo, anoté el WhatsApp ${v}.`,
  prendas: (v) => `Listo, anoté ${v}.`,
  bordado: (v) => `Listo, anoté el bordado: ${v}.`,
  comprobante: (v) => `Listo, queda como ${v}.`,
  "datos fiscales": (v) => `Listo, anoté los datos fiscales: ${v}.`,
};

function acusar(cambio: { titulo: string; valor: string }): string | null {
  const v = cambio.valor.trim();
  if (!v) return null;
  const f = ACUSE[cambio.titulo.trim().toLowerCase()];
  return f ? f(v) : `Listo, anoté ${v}.`;
}

/* ── Estado ──────────────────────────────────────────────────────────────── */

/* Cómo se nombra cada bloque de la ficha cuando se dice en voz alta. */
const DE_BLOQUE: Record<Hueco["bloque"], string> = {
  Cliente: "los datos del cliente",
  Prendas: "las prendas",
  Bordado: "el bordado",
  Entrega: "la entrega",
  Cobro: "el cobro",
  Sucursal: "la sucursal",
};

/* La sucursal no se cuenta en el estado: no la dio nadie, la trae la tablet.
 * Decir "ya tengo la sucursal" sería felicitarse por un dato que el cliente
 * nunca puso, y al primer pedido ya suena a relleno. */
const NO_SE_CUENTA = new Set<Hueco["bloque"]>(["Sucursal"]);

const RESUELTO = new Set(["confirmado", "aviso"]);

function enumerar(xs: string[]): string {
  if (xs.length === 0) return "";
  if (xs.length === 1) return xs[0]!;
  return `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]!}`;
}

/** Los bloques que ya están completos, en el orden en que aparecen en la
 * ficha. Un bloque cuenta cuando NINGUNO de sus renglones sigue pendiente. */
export function bloquesListos(huecos: Hueco[]): Array<Hueco["bloque"]> {
  const orden: Array<Hueco["bloque"]> = [];
  const completo = new Map<Hueco["bloque"], boolean>();
  for (const h of huecos) {
    if (NO_SE_CUENTA.has(h.bloque)) continue;
    if (!completo.has(h.bloque)) orden.push(h.bloque);
    completo.set(h.bloque, (completo.get(h.bloque) ?? true) && RESUELTO.has(h.estado));
  }
  return orden.filter((b) => completo.get(b) === true);
}

/* Cómo se nombra un renglón suelto cuando su bloque todavía no está completo.
 * No es el título del campo: "ya tengo A nombre de" es jerga de sistema. */
const DE_RENGLON: Record<string, string> = {
  "cliente.nombre": "el nombre",
  "cliente.telefono": "el WhatsApp",
  "cliente.factura": "cómo va el comprobante",
  "cliente.fiscal": "los datos fiscales",
  prendas: "las prendas",
  bordado: "el bordado",
};

function decirEstado(huecos: Hueco[], falta: Hueco | null): string {
  const listos = bloquesListos(huecos);
  if (listos.length > 0) {
    const frase = enumerar(listos.map((b) => DE_BLOQUE[b]));
    /* «COMPLETA» SOLO SI LO ESTÁ (C9). Antes bastaba con que no quedara un
     * renglón pendiente, y la frase salía con avisos abiertos —la clave sin
     * confirmar, la sucursal de pruebas— o con bloques que ni siquiera se
     * habían empezado. Ahora exige que todos los renglones estén
     * confirmados; con un aviso vivo se dice lo que se tiene y nada más. */
    const completa = falta === null && huecos.every((h) => h.estado === "confirmado");
    return completa ? `Ya tengo ${frase}. La ficha está completa.` : `Ya tengo ${frase}.`;
  }

  /* NINGÚN BLOQUE COMPLETO NO ES LA FICHA EN BLANCO.
   *
   * El bloque Cliente tiene tres renglones: con el nombre ya escrito y el
   * WhatsApp pendiente, el bloque no está completo, pero la hoja tampoco está
   * vacía —el nombre se está viendo, en grande, a medio metro del cliente—.
   * Decirle "la ficha todavía está en blanco" mientras su nombre está escrito
   * ahí es la clase de desmentido que le enseña a la vendedora que la pantalla
   * no sabe lo que dice. Así que se nombra lo que sí se tiene, renglón por
   * renglón, y la frase de ficha vacía se reserva para cuando de verdad no hay
   * nada. */
  const sueltos = huecos
    .filter((h) => !NO_SE_CUENTA.has(h.bloque) && RESUELTO.has(h.estado))
    .map((h) => DE_RENGLON[h.id])
    .filter((x): x is string => Boolean(x));

  if (sueltos.length === 0) return "La ficha todavía está en blanco.";
  return `Ya tengo ${enumerar(sueltos)}.`;
}

/* ── Petición ────────────────────────────────────────────────────────────── */

/* Lo que se pide, dicho en segunda persona y en una sola idea. El `detalle` del
 * hueco NO se reusa aquí: ese texto ya está escrito grande en la ficha, y
 * repetirlo palabra por palabra convierte la voz en un lector de pantalla. */
const PETICION: Record<string, string> = {
  "a nombre de": "Me falta a nombre de quién va el pedido.",
  whatsapp: "Me falta tu WhatsApp.",
  comprobante: "Dime si lo quieres con factura o es venta de mostrador.",
  "datos fiscales": "Me faltan tus datos fiscales.",
  prendas: "Dime qué prendas llevas.",
  bordado: "Falta dejar listo el bordado.",
};

function pedir(h: Hueco): string {
  if (h.estado === "propuesto") {
    /* R4 · lo que la voz entendió no entra al pedido sola. Se enseña escrito y
     * espera un toque. La petición, entonces, es el toque. */
    return h.valor
      ? `Entendí ${h.valor}. Tócalo para dejarlo en el pedido.`
      : `Entendí eso. Tócalo para dejarlo en el pedido.`;
  }
  return PETICION[h.titulo.trim().toLowerCase()] ?? `Me falta ${h.titulo.toLowerCase()}.`;
}

/* El porqué sale del hueco. Los renglones del cierre no traen `motivo` propio
 * —su porqué es el `detalle` que explica qué pasó y cómo se arregla—, así que
 * se usa ese. Lo que nunca se hace es fabricar un motivo: un porqué inventado
 * es peor que ninguno, porque suena a que el sistema sabe algo que no sabe. */
function porQue(h: Hueco): string {
  return (h.motivo ?? h.detalle ?? "").trim();
}

/* ── La narración completa ───────────────────────────────────────────────── */

export function narrar(huecos: Hueco[], cambio?: { titulo: string; valor: string }): Narracion {
  const falta = huecoVivo(huecos);
  const acuse = cambio ? acusar(cambio) : null;
  const base = {
    estado: decirEstado(huecos, falta),
    peticion: falta ? pedir(falta) : "",
    motivo: falta ? porQue(falta) : "",
  };
  return acuse ? { acuse, ...base } : base;
}

/** Los tres tiempos en una sola cadena, para mandarla al narrador o pintarla
 * de corrido. El mismo contenido que se lee: voz y texto no se separan. */
export function enVoz(n: Narracion): string {
  return [n.acuse, n.estado, n.peticion, n.motivo]
    .map((x) => (x ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

/** Cuando no entiende. Se dice, no se pide perdón, y se ofrece salida: dictarlo
 * otra vez o escribirlo. La ruta al tacto siempre está abierta (R7). */
export function noEntendi(que: string): string {
  const q = que.trim();
  return `No te capté ${q || "lo último"}. ¿Me lo dictas otra vez o mejor lo escribes?`;
}
