import { extraer, normalizar, type Extraido } from "@/lib/reno";
import { NOMBRE_CLASE } from "@/lib/catalogo-oficial";
import { POSICIONES_PREVIA } from "@/lib/bordado";
import { formatoTelefono } from "@/lib/momentos";

/* De lo dicho a la ficha.
 *
 * QUÉ HACE. Toma una frase dictada y devuelve QUÉ RENGLONES DE LA FICHA
 * llenaría. Nada más. El parser no se reimplementa aquí: `extraer()` de
 * `reno.ts` ya saca clase, color, talla, cantidad, manga, posiciones, tipo,
 * tamaño y logotipo de una sola frase, y es el mismo que usa el chat. Lo que
 * este módulo agrega es el MAPEO a los ids de hueco de `momentos.ts`.
 *
 * R4 · AQUÍ NO ENTRA NADA AL PEDIDO. `proponer` es una función pura que
 * devuelve texto. No escribe estado, no confirma, no toca partidas. Por eso el
 * tipo que devuelve ni siquiera tiene dónde decir "confirmado": la confirmación
 * es un toque y vive en la UI. Una frase dictada mal entendida que se aplicara
 * sola sería un pedido equivocado firmado por el cliente.
 *
 * UNA FRASE, VARIOS RENGLONES. "doce polos azules, seis medianas y seis grandes,
 * con el logo en el pecho" llena prendas Y bordado de una sola vez. Eso es lo
 * que la voz aporta sobre el tacto: no hay que abrir cuatro pantallas para
 * decir lo que se dice en una respiración.
 *
 * LO QUE NO SE ENTENDIÓ NO SE TIRA. Va en `sobra`, para que la pantalla lo
 * pueda enseñar tal cual y la trabajadora decida qué hacer con eso. Callarse lo
 * que no se entendió es la forma más rápida de perder un dato del cliente.
 */

export type PropuestaDeVoz = {
  /** Renglones de la ficha que esta frase llenaría, con el id de hueco de
   * `momentos.ts`, su título tal como se lee en la ficha y el valor propuesto. */
  campos: { id: string; titulo: string; valor: string }[];
  /** Lo que se dijo y no encajó en ningún renglón. Nunca se descarta. */
  sobra: string;
};

/* ── Limpiezas específicas del dictado ───────────────────────────────────── */

/* El dictado escribe los números como se dicen: "833 123 45 67", "ocho tres
 * tres...". Los espacios y las palabras son del reconocedor, no del cliente. */
const DIGITO: Record<string, string> = {
  cero: "0",
  uno: "1",
  dos: "2",
  tres: "3",
  cuatro: "4",
  cinco: "5",
  seis: "6",
  siete: "7",
  ocho: "8",
  nueve: "9",
};

/** Teléfono a diez dígitos, o cadena vacía si no llegan a diez.
 *
 * NO se propone un teléfono incompleto: un número a medias que espera un toque
 * de confirmación es una trampa —se ve escrito, se toca, y el logo se manda a
 * autorizar a ningún lado—. Mientras no haya diez dígitos, el renglón sigue
 * pendiente y el detalle de la ficha ya dice cuántos faltan. */
export function limpiarTelefono(texto: string): string {
  let d = texto.replace(/\D/g, "");
  if (d.length < 10) {
    const porPalabras = normalizar(texto)
      .split(/[^a-z0-9]+/)
      .map((w) => DIGITO[w] ?? (/^\d+$/.test(w) ? w : ""))
      .join("");
    if (porPalabras.length > d.length) d = porPalabras;
  }
  /* Lada de país dictada. 52 al frente de doce dígitos es el país, no el
   * teléfono. */
  if (d.length === 12 && d.startsWith("52")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  if (d.length < 10) return "";
  return formatoTelefono(d.slice(0, 10));
}

/* Muletillas con las que se dicta un nombre y que no son parte del nombre. */
const ANTES_DEL_NOMBRE =
  /^\s*(?:a\s+nombre\s+de|el\s+cliente\s+es|el\s+cliente|se\s+llama|me\s+llamo|soy|es\s+para|para|es)\s+/i;

/* Partículas que en un nombre mexicano van en minúscula. */
const PARTICULAS = new Set(["de", "del", "la", "las", "los", "y", "e"]);

/** Nombre con las mayúsculas donde van. El dictado devuelve "juan de la cruz"
 * o "JUAN DE LA CRUZ" según el navegador y el micrófono; ninguna de las dos es
 * lo que se imprime en el pedido. */
export function limpiarNombre(texto: string): string {
  const crudo = texto
    .replace(ANTES_DEL_NOMBRE, "")
    .replace(/[.,;:]+\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (crudo.length < 2) return "";
  return crudo
    .split(" ")
    .map((w, i) => {
      const b = w.toLowerCase();
      if (i > 0 && PARTICULAS.has(b)) return b;
      return b.charAt(0).toUpperCase() + b.slice(1);
    })
    .join(" ");
}

/* ── Curva de tallas ─────────────────────────────────────────────────────── */

/* `extraer()` devuelve UNA talla y UNA cantidad: es su contrato y está bien.
 * Pero "seis medianas y seis grandes" es una curva, y en mostrador se dicta
 * así de seguido. En vez de reimplementar el parser, se le pasa la frase por
 * pedazos: cada pedazo es una talla con su cantidad, y el mismo `extraer` de
 * siempre resuelve cada uno. */
export function curvaDeTallas(texto: string): Array<{ talla: string; cantidad: number }> {
  const out: Array<{ talla: string; cantidad: number }> = [];
  for (const pedazo of normalizar(texto).split(/[,;]| y | e /)) {
    const e = extraer(pedazo);
    if (!e.talla || e.cantidad == null || e.cantidad <= 0) continue;
    const ya = out.find((x) => x.talla === e.talla);
    if (ya) ya.cantidad = e.cantidad;
    else out.push({ talla: e.talla, cantidad: e.cantidad });
  }
  return out;
}

/* ── Lo que sobra ────────────────────────────────────────────────────────── */

/* Conectores y cortesías. No son datos del pedido y no tienen por qué salir en
 * la pantalla como "esto no lo entendí". */
const RELLENO = new Set([
  "a",
  "al",
  "con",
  "de",
  "del",
  "el",
  "en",
  "es",
  "esta",
  "este",
  "gracias",
  "hola",
  "la",
  "las",
  "le",
  "lo",
  "los",
  "me",
  "mi",
  "por",
  "favor",
  "porfavor",
  "para",
  "pon",
  "ponme",
  "que",
  "quiero",
  "dame",
  "necesito",
  "ocupo",
  "y",
  "e",
  "o",
  "un",
  "una",
  "unos",
  "unas",
  "son",
  "va",
  "van",
  "tambien",
  "talla",
  "tallas",
  "pieza",
  "piezas",
  "pzas",
  "prenda",
  "prendas",
  "logo",
  "logos",
  "logotipo",
  "logotipos",
  "bordado",
  "bordados",
]);

/** ¿Esta palabra sola ya la entiende el parser? Se le pregunta a `extraer`, que
 * es quien tiene el vocabulario; duplicar aquí las tablas de colores y tallas
 * garantizaría que un día digan cosas distintas. */
function laEntiende(palabra: string): boolean {
  const e = extraer(palabra);
  return Boolean(
    e.clase ||
    e.color ||
    e.talla ||
    e.cantidad != null ||
    e.manga ||
    e.posiciones.length > 0 ||
    e.tipo ||
    e.tamano,
  );
}

/* Se mira palabra por palabra Y de dos en dos. "pecho izquierdo" es una
 * posición que el parser sí entiende, pero ni "pecho" ni "izquierdo" solas
 * significan nada: sin mirar los pares, una frase perfectamente entendida
 * acababa saliendo en pantalla como "esto no lo entendí". */
function sobrante(texto: string, e: Extraido): string {
  const ws = normalizar(texto)
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .split(" ")
    .filter(Boolean);
  /* El nombre del logotipo ya quedó dentro de su renglón: no vuelve a salir
   * como resto. */
  const delLogo = new Set(
    normalizar(e.logoTexto ?? "")
      .split(" ")
      .filter(Boolean),
  );
  const par = (a: string | undefined, b: string | undefined) =>
    a !== undefined && b !== undefined && laEntiende(`${a} ${b}`);
  return ws
    .filter((w, i) => {
      if (RELLENO.has(w) || delLogo.has(w)) return false;
      if (laEntiende(w)) return false;
      if (par(ws[i - 1], w) || par(w, ws[i + 1])) return false;
      return true;
    })
    .join(" ")
    .trim();
}

/* ── Cómo se lee cada propuesta ──────────────────────────────────────────── */

const nombrePos = (clave: string) =>
  POSICIONES_PREVIA.find((p) => p.clave === clave)?.nombre.toLowerCase() ?? clave;

/* "Grande" es una talla de prenda y también un tamaño de bordado, y `extraer`
 * —con razón— devuelve las dos lecturas de la misma palabra. En "logo de PEMEX
 * en la espalda, grande" la única lectura correcta es el bordado: proponer
 * además "talla 0L" sería inventarle una curva al pedido. Cuando la frase dicta
 * tallas de verdad ("seis medianas y seis grandes") hay curva, y entonces manda
 * la curva y esta regla no se asoma. */
const TALLA_DE_TAMANO: Record<string, string> = { grande: "0L", mediano: "0M", chico: "CH" };

function tallaDePrenda(e: Extraido, hayBordado: boolean): string | null {
  if (!e.talla) return null;
  if (hayBordado && e.tamano && TALLA_DE_TAMANO[e.tamano] === e.talla) return null;
  return e.talla;
}

function describirPrendas(
  e: Extraido,
  curva: Array<{ talla: string; cantidad: number }>,
  hayBordado: boolean,
): string {
  const total = curva.length > 0 ? curva.reduce((a, x) => a + x.cantidad, 0) : e.cantidad;
  const talla = curva.length > 0 ? null : tallaDePrenda(e, hayBordado);
  const partes = [
    total != null ? `${total} ${total === 1 ? "pieza" : "piezas"}` : "",
    e.clase ? (NOMBRE_CLASE[e.clase] ?? e.clase) : "",
    e.color ? e.color.toLowerCase() : "",
    e.manga ? `manga ${e.manga}` : "",
    curva.length > 0 ? curva.map((x) => `${x.cantidad} ${x.talla}`).join(", ") : "",
    talla ? `talla ${talla}` : "",
  ].filter(Boolean);
  return partes.join(" · ");
}

function describirBordado(e: Extraido): string {
  const partes = [
    e.logoTexto ? e.logoTexto.toUpperCase() : "",
    e.tipo ? e.tipo.toLowerCase() : "",
    e.tamano ?? "",
    e.posiciones.length > 0 ? e.posiciones.map(nombrePos).join(", ") : "",
  ].filter(Boolean);
  return partes.length > 0 ? `Con bordado · ${partes.join(" · ")}` : "Con bordado";
}

/* Se menciona el bordado aunque no se diga dónde ni cuál logotipo. El hueco de
 * bordado es una decisión de sí o no; el logotipo, la posición y el tamaño se
 * eligen viéndolos puestos sobre la prenda, con los seis taps intocables. */
const DICE_BORDADO = /\b(logo|logos|logotipos?|bordad\w*|bordar|impres\w*|vinil|parche\w*)\b/;

/* ── La propuesta ────────────────────────────────────────────────────────── */

export function proponer(texto: string, huecoVivoId?: string): PropuestaDeVoz {
  const campos: PropuestaDeVoz["campos"] = [];
  const t = texto.trim();
  if (!t) return { campos, sobra: "" };

  /* El hueco vivo manda: si la ficha está preguntando el teléfono, "ocho tres
   * tres uno dos..." es el teléfono y no una cantidad de piezas. Sin esto, el
   * parser del catálogo se come el dictado del cliente. */
  if (huecoVivoId === "cliente.telefono") {
    const tel = limpiarTelefono(t);
    if (tel)
      return { campos: [{ id: "cliente.telefono", titulo: "WhatsApp", valor: tel }], sobra: "" };
    return { campos, sobra: t };
  }
  if (huecoVivoId === "cliente.nombre") {
    const nombre = limpiarNombre(t);
    if (nombre)
      return {
        campos: [{ id: "cliente.nombre", titulo: "A nombre de", valor: nombre }],
        sobra: "",
      };
    return { campos, sobra: t };
  }

  const e = extraer(t);
  const curva = curvaDeTallas(t);
  const hayBordado = e.posiciones.length > 0 || Boolean(e.logoTexto) || DICE_BORDADO.test(e.libre);

  if (e.clase || e.color || e.manga || curva.length > 0 || (e.cantidad != null && e.talla)) {
    campos.push({
      id: "prendas",
      titulo: "Prendas",
      valor: describirPrendas(e, curva, hayBordado),
    });
  }

  if (hayBordado) {
    campos.push({ id: "bordado", titulo: "Bordado", valor: describirBordado(e) });
  }

  return { campos, sobra: sobrante(t, e) };
}
