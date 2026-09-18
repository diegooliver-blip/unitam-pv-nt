import {
  anchoDeTexto,
  caracteresSinPuntada,
  espaciosImaginarios,
  excedeElTope,
  motivoCaracteresSinPuntada,
  motivoNoEntra,
  type AnchoDeCaracter,
  type Tope,
} from "@/lib/posicion-talla";
import { articuloPorSku, precioDe, type Lista } from "@/lib/precios";
import { POSICIONES_BORDADO } from "@/lib/datos-reales";

/* EL TEXTO BORDADO, CON LAS REGLAS DEL ERP.
 *
 * Vive aparte de `bordado.ts` porque `bordado.ts` es de IMAGEN —factores de
 * escala, tamaños Chico/Mediano/Grande, artículos por técnica— y el texto no
 * funciona así en el ERP: no tiene tamaño, no se cobra por técnica y no se
 * mide por su caja sino letra por letra. Mezclarlos fue justamente lo que
 * dejó el texto cobrándose como si fuera un logotipo.
 *
 * Y vive aparte de `posicion-talla.ts` porque aquel es la traducción literal
 * del ERP —`UscGridPedidosAdv.cs`, `CatLetrasTamanios`, los tres veredictos— y
 * no debe saber nada de precios ni de cómo se dibuja una vista previa. Este
 * módulo COMPONE aquellas reglas con la lista de precios oficial y con lo que
 * la pantalla necesita para escalar el texto sobre la foto de la prenda.
 *
 * ── LO QUE ESTÁ RESPALDADO Y LO QUE NO ───────────────────────────────────
 *
 * Respaldado (ver las citas de cada bloque): el artículo y el precio, el
 * número de renglones, cómo se mide el ancho letra por letra, los espacios
 * imaginarios entre letras, los caracteres sin puntada y que el ajuste solo
 * reduce, nunca amplía.
 *
 * NO respaldado, y por eso declarado: el catálogo de anchos por carácter
 * (`Usp_ObtieneCatLetrasTam`), cuántos caracteres caben por posición y talla
 * (`Usp_ObtieneCaracteresTextosPrendas`), el alto mínimo de letra y la
 * separación entre renglones. Mientras no lleguen, la medida que enseña la
 * pantalla sale de la TIPOGRAFÍA DE LA VISTA PREVIA y va marcada como
 * estimada —el mismo trato que `esPrecioEstimado` y `fotoEsGenerica`—, nunca
 * disfrazada de medida de máquina.
 */

/* ── 1. El artículo y el precio ──────────────────────────────────────────── */

/** `LG006A · "1 BORDADO TEXTO"` — Lista de Precios OFICIAL, `precios.ts`. */
export const SKU_TEXTO_1 = "LG006A";
/** `LG007A · "2 BORDADO TEXTO 1 Y TEXTO 2"` — misma fuente. */
export const SKU_TEXTO_2 = "LG007A";

/** Cuántos textos se cobran en una posición. El catálogo real distingue las
 *  dos cosas con claves propias —«BORDAR TEXTO 1 Y TEXTO 2 LADO IZQUIERDO» es
 *  una posición distinta de «BORDAR TEXTO LADO IZQUIERDO»—, así que esto no se
 *  pregunta: se deriva de la posición elegida. */
export type CuantosTextos = 1 | 2;

export const SKU_DE_TEXTOS: Record<CuantosTextos, string> = {
  1: SKU_TEXTO_1,
  2: SKU_TEXTO_2,
};

/** EL PRECIO DEL TEXTO NO PASA POR `servicioLogo()`, y ese fue el error caro.
 *
 * `servicioLogo()` busca dentro de la matriz técnica × tamaño
 * (`tamanos-logotipos-precios.json`), y ni `LG006A` ni `LG007A` están ahí:
 * el texto NO tiene tamaño —los dos artículos traen `tamano: ""`—. Como no los
 * encontraba, `precioBordado()` cobraba el texto como si fuera un logotipo de
 * imagen de esa técnica y ese tamaño: un texto en «Bordado / Grande» salía en
 * $111.21 en vez de $31.90.
 *
 * Aquí el artículo se resuelve por SKU directo contra la lista oficial.
 *
 * Devuelve `null` —no cero— en las listas que no cotizan el texto
 * (`FL DISTRIBUIDOR`, `PLATINO`, `APROMOCION`): «la lista sin precio en un SKU
 * significa que ese producto no se vende en esa lista, no que valga cero»
 * (encabezado de `precios.ts`). Cero sería un texto regalado en un pedido
 * firmado. */
export function precioTexto(cuantos: CuantosTextos, lista: Lista): number | null {
  const art = articuloPorSku(SKU_DE_TEXTOS[cuantos]);
  if (!art) return null;
  return precioDe(art, "", lista);
}

/** El nombre con el que el artículo aparece en la lista oficial. Se enseña en
 *  pantalla para que el precio del texto sea rastreable hasta su renglón. */
export function articuloDeTexto(cuantos: CuantosTextos): { sku: string; descripcion: string } {
  const sku = SKU_DE_TEXTOS[cuantos];
  return { sku, descripcion: articuloPorSku(sku)?.descripcion ?? "" };
}

/** CUÁNTOS TEXTOS COBRA UNA POSICIÓN. No se pregunta: lo dice el catálogo.
 *
 * El catálogo real de posiciones distingue las dos cosas con claves propias —
 * «BORDAR TEXTO LADO IZQUIERDO» es una posición y «BORDAR TEXTO 1 Y TEXTO 2
 * LADO IZQUIERDO» es otra (`datos-reales/catalogo-bordado/catalogo_posiciones.csv`)—,
 * y a cada una le toca su artículo. Preguntarle a la vendedora «¿son uno o dos
 * textos?» sería pedirle que adivine algo que la posición ya decidió. */
export function cuantosTextosDe(descripcionDeLaPosicion: string): CuantosTextos {
  return /TEXTO\s*1\s*Y\s*TEXTO\s*2/i.test(descripcionDeLaPosicion) ? 2 : 1;
}

/** Lo mismo, a partir de la CLAVE de la posición. Es la forma en la que lo
 *  necesita el motor de cálculo, que guarda las elecciones por clave y no
 *  tiene a mano la descripción. */
export function cuantosTextosDeClave(clave: string): CuantosTextos {
  const pos = POSICIONES_BORDADO.find((p) => p.clave === clave);
  return pos ? cuantosTextosDe(pos.descripcion) : 1;
}

/** El texto NO se digitaliza. En la lista oficial solo hay digitalización de
 *  LOGOTIPO —`LG012A` bordado y `LG013A` impreso—; no existe un artículo de
 *  digitalización de texto, y tiene sentido: la puntada de cada letra ya vive
 *  en la máquina, no hay arte que convertir.
 *
 *  Es una AUSENCIA, no una confirmación, así que queda declarada: el día que
 *  Bordados diga lo contrario, se cambia aquí y en un solo lugar. */
export const EL_TEXTO_NO_SE_DIGITALIZA = true;

/* ── 2. Los renglones ────────────────────────────────────────────────────── */

/** `ImpresionPedidosRepository.cs:676-730`: el ERP arma hasta TRES renglones
 *  por pieza —nombre, departamento y un tercer texto— y así los imprime.
 *
 *  OJO CON LO QUE ESTO PRUEBA Y LO QUE NO: prueba que el papel lleva tres, no
 *  que la captura permita tres. Se toma como tope porque un cuarto renglón no
 *  tendría dónde imprimirse, que es razón suficiente para no ofrecerlo. */
export const MAX_RENGLONES_TEXTO = 3;

/** El texto capturado, partido en renglones. Un salto de línea es un renglón;
 *  los de más se declaran y no se bordan a escondidas. */
export function renglonesDeTexto(texto: string): string[] {
  return texto
    .split("\n")
    .map((r) => r.trim())
    .filter((r) => r !== "")
    .slice(0, MAX_RENGLONES_TEXTO);
}

/** Los renglones que se escribieron de más y no van a bordarse. */
export function renglonesSobrantes(texto: string): number {
  const todos = texto.split("\n").filter((r) => r.trim() !== "").length;
  return Math.max(0, todos - MAX_RENGLONES_TEXTO);
}

/* ── 3. El alto de letra ─────────────────────────────────────────────────── */

/** El alto de letra que viene puesto. Se declara en `bordado.ts`, junto a
 *  `TEXTO_INICIAL`, que lo necesita al cargar el módulo; se reexporta aquí
 *  para que quien trabaje con texto lo encuentre donde lo busca. */
export { ALTO_LETRA_DEFAULT } from "@/lib/bordado";

/** Los altos que se ofrecen de un toque. Pasos de captura, no del catálogo:
 *  entre ellos y fuera de ellos se puede escribir cualquier medida. */
export const ALTOS_DE_LETRA: readonly number[] = [0.8, 1, 1.2, 1.5, 2, 2.5];

/** Los extremos del CONTROL, para que no se teclee un 40 por un 4.0.
 *
 *  NO son un límite técnico de la máquina. El alto mínimo con el que un
 *  bordado sigue siendo legible es un dato que UNITAM no tiene escrito en
 *  ninguna parte —no está en `datos-reales/`, ni en `conocimiento/`, ni en
 *  `docs/`—, y la cifra que circula en la industria no es de aquí. Queda
 *  declarado en vez de puesto como si fuera regla. */
export const ALTO_LETRA_MIN = 0.4;
export const ALTO_LETRA_MAX = 10;

export const MOTIVO_SIN_ALTO_MINIMO =
  "UNITAM no tiene escrito un alto mínimo de letra. Si el texto va muy chico, confírmalo con Bordados antes de cerrar.";

/* ── 4. La medida ────────────────────────────────────────────────────────── */

/** EL CATÁLOGO DE ANCHOS POR CARÁCTER. HUECO DECLARADO.
 *
 * El ERP mide un texto sumando el `TamanioX` tabulado de cada carácter en su
 * tipo de letra (`UscGridPedidosAdv.cs:1066-1082`, tabla `CatLetrasTamanios`).
 * Ese vaciado todavía no lo tenemos: está pedido en
 * `conocimiento/negocio/reglas-posiciones-bordado.md`, «Lo que hay que pedirle
 * a sistemas» §2, junto con la lista de tipos de letra.
 *
 * Se deja vacío A PROPÓSITO y no se rellena con anchos plausibles: un ancho
 * inventado por carácter se convierte en un «sí cabe» que la máquina después
 * desmiente. Vacío, `anchoDeTexto()` devuelve su motivo y la pantalla pasa al
 * camino estimado, que va marcado.
 *
 * El día que llegue el vaciado, se llena esta constante y nada más: todo lo de
 * abajo ya prefiere la medida real cuando existe. */
export const CATALOGO_LETRAS: readonly AnchoDeCaracter[] = [];

export const CATALOGO_LETRAS_PENDIENTE = CATALOGO_LETRAS.length === 0;

export const MOTIVO_MEDIDA_ESTIMADA =
  "La medida sale de la tipografía de la vista previa, no del catálogo de letras de la máquina. Confírmala con Bordados antes de cerrar.";

/** LA RAZÓN ANCHO/ALTO DE UNA LETRA, ESTIMADA.
 *
 * Es el ancho medio que ocupa una letra respecto de su alto en la tipografía
 * con la que se dibuja la vista previa. NO es un dato de la máquina: la
 * máquina tiene un ancho por carácter y por tipo de letra, y ese es el hueco
 * de arriba.
 *
 * Existe para que el texto de la vista previa ESCALE de verdad —que un nombre
 * de doce letras se vea más ancho que uno de cuatro, y que los dos encojan al
 * bajarles el alto de letra— en vez de quedarse en un tamaño fijo que no
 * corresponde a nada. Quien la use está obligado a marcar la medida como
 * estimada; por eso `medirTexto` la devuelve con su bandera. */
export const RAZON_ANCHO_ALTO_ESTIMADA = 0.62;

/** LA SEPARACIÓN ENTRE LETRAS, ESTIMADA, EN ALTOS DE LETRA.
 *
 * El ERP cuenta «espacios imaginarios» —`(largo de la palabra − 1)` por cada
 * palabra— y les suma un ancho que pone el servidor y que no tenemos
 * (`posicion-talla.ts`, `anchoDeTexto` los devuelve aparte y no los suma).
 * Aquí se estima para poder dibujar; va dentro de la misma bandera. */
export const SEPARACION_ESTIMADA = 0.12;

/** LA SEPARACIÓN ENTRE RENGLONES, ESTIMADA, EN ALTOS DE LETRA. HUECO §8.
 *
 * Que el ERP imprima tres renglones no dice a cuánto los borda. No hay una
 * sola cifra de interlineado en `datos-reales/`, `conocimiento/` ni `docs/`. */
export const INTERLINEADO_ESTIMADO = 0.55;

export type MedidaDeTexto = {
  /** Ancho del renglón más largo, en cm. */
  anchoCm: number;
  /** Alto de la mancha completa: renglones y sus separaciones, en cm. */
  altoCm: number;
  anchoPorRenglonCm: number[];
  /** `false` cuando el ancho salió del catálogo real de la máquina. */
  estimada: boolean;
  /** Por qué es estimada. Vacío cuando no lo es. */
  porQueEstimada: string;
};

/** Cuánto mide un texto bordado, con el catálogo real si lo hay y con la
 *  tipografía de la vista previa si todavía no.
 *
 *  `altoLetraCm` es el parámetro que de verdad maneja la máquina y el único
 *  que la vendedora elige: el ancho SIEMPRE se deriva del texto, nunca se
 *  teclea. Ese es el orden del ERP y es el que evita prometer un ancho que
 *  después no cuadra con las letras. */
export function medirTexto(
  renglones: readonly string[],
  altoLetraCm: number,
  tipoLetra = "",
): MedidaDeTexto {
  const vivos = renglones.filter((r) => r.trim() !== "");
  if (vivos.length === 0 || !(altoLetraCm > 0)) {
    return {
      anchoCm: 0,
      altoCm: 0,
      anchoPorRenglonCm: [],
      estimada: CATALOGO_LETRAS_PENDIENTE,
      porQueEstimada: CATALOGO_LETRAS_PENDIENTE ? MOTIVO_MEDIDA_ESTIMADA : "",
    };
  }

  const anchos = vivos.map((linea) => {
    /* Con catálogo real se usa el ancho tabulado, que es el que borda la
     * máquina. `anchoDeTexto` devuelve las separaciones aparte justamente
     * porque su ancho lo pone el servidor; aquí se les aplica la estimación,
     * y por eso la medida sigue marcándose. */
    const real = anchoDeTexto(CATALOGO_LETRAS, tipoLetra, linea);
    if (real.calculado) return real.cm + real.separaciones * SEPARACION_ESTIMADA * altoLetraCm;
    const letras = [...linea.replace(/\s/g, "")].length;
    const espaciosEscritos = [...linea].length - letras;
    return (
      letras * RAZON_ANCHO_ALTO_ESTIMADA * altoLetraCm +
      espaciosImaginarios(linea) * SEPARACION_ESTIMADA * altoLetraCm +
      espaciosEscritos * RAZON_ANCHO_ALTO_ESTIMADA * altoLetraCm
    );
  });

  const altoCm =
    vivos.length * altoLetraCm + (vivos.length - 1) * INTERLINEADO_ESTIMADO * altoLetraCm;

  return {
    anchoCm: Math.max(...anchos),
    altoCm,
    anchoPorRenglonCm: anchos,
    /* Con un solo renglón y catálogo real la medida sigue llevando la
     * estimación de las separaciones; con varios, además, la del
     * interlineado. Mientras alguna de las dos siga en pie, estimada es. */
    estimada: true,
    porQueEstimada: MOTIVO_MEDIDA_ESTIMADA,
  };
}

/* ── 5. Que quepa ────────────────────────────────────────────────────────── */

/** EL AJUSTE SOLO REDUCE, NUNCA AMPLÍA.
 *
 * Regla dura del ERP (`Spu_ValMedLogoXPedido.sql`): un arte que no llena la
 * posición se queda como está; uno que se pasa, se baja. Ampliar un texto para
 * que «llene bonito» el pecho es cambiar lo que el cliente pidió.
 *
 * Devuelve el alto de letra con el que el texto entra en el ancho disponible.
 * Si ya entra, devuelve el mismo que le dieron. */
export function altoQueEntra(
  renglones: readonly string[],
  altoLetraCm: number,
  anchoDisponibleCm: number,
  tipoLetra = "",
): number {
  if (!(anchoDisponibleCm > 0) || !(altoLetraCm > 0)) return altoLetraCm;
  const m = medirTexto(renglones, altoLetraCm, tipoLetra);
  if (m.anchoCm <= anchoDisponibleCm || m.anchoCm === 0) return altoLetraCm;
  /* El ancho es proporcional al alto de letra en las dos ramas de `medirTexto`,
   * así que la reducción es una regla de tres y no hace falta iterar. */
  return Math.floor((altoLetraCm * anchoDisponibleCm * 100) / m.anchoCm) / 100;
}

export type RevisionDeTexto = {
  /** `false` cuando hay algo que impide bordarlo tal como está. */
  sePuede: boolean;
  /** Lo que hay que corregir, en palabras de mostrador. */
  problemas: string[];
  /** Lo que no se puede afirmar todavía por falta de datos del ERP. */
  pendientes: string[];
  medida: MedidaDeTexto;
};

/** El texto contra su posición, de una sola pasada.
 *
 * Los tres veredictos reales del servidor (`UscGridPedidosAdv.cs:949-990`)
 * son: no cabe, el tipo de letra solo admite la inicial en mayúscula, y hay
 * caracteres sin puntada. El tercero se resuelve aquí en cuanto haya catálogo;
 * los otros dos los decide `Usp_ObtieneCaracteresTextosPrendas`, que no
 * tenemos —y por eso esta función NUNCA afirma que un texto cabe: dice que no
 * encontró impedimento y deja el pendiente escrito—. */
export function revisarTexto(entrada: {
  texto: string;
  altoLetraCm: number;
  tipoLetra?: string;
  /** Tope real de la posición y la talla, cuando se conoce. */
  tope?: Tope | null;
  /** Ancho máximo de la posición, cuando solo se conoce eso. */
  anchoDisponibleCm?: number | null;
}): RevisionDeTexto {
  const tipoLetra = entrada.tipoLetra ?? "";
  const renglones = renglonesDeTexto(entrada.texto);
  const medida = medirTexto(renglones, entrada.altoLetraCm, tipoLetra);
  const problemas: string[] = [];
  const pendientes: string[] = [];

  if (renglones.length === 0) problemas.push("Falta escribir el texto que va bordado.");

  const sobran = renglonesSobrantes(entrada.texto);
  if (sobran > 0) {
    problemas.push(
      `El pedido lleva ${MAX_RENGLONES_TEXTO} renglones como máximo y hay ${sobran} de más: ${sobran === 1 ? "ese renglón no se va a bordar" : "esos renglones no se van a bordar"}.`,
    );
  }

  if (!(entrada.altoLetraCm > 0)) problemas.push("Falta el alto de letra.");

  if (CATALOGO_LETRAS_PENDIENTE) {
    pendientes.push(
      "Todavía no tenemos el catálogo de letras del ERP, así que no se puede confirmar que todos los caracteres se puedan bordar ni cuánto va a medir exactamente el texto.",
    );
  } else {
    for (const linea of renglones) {
      const fuera = caracteresSinPuntada(CATALOGO_LETRAS, tipoLetra, linea);
      if (fuera.length > 0) problemas.push(motivoCaracteresSinPuntada(linea, fuera));
    }
  }

  if (entrada.tope) {
    const noEntra = excedeElTope(entrada.tope, medida.anchoCm, medida.altoCm);
    if (noEntra.length > 0) problemas.push(motivoNoEntra(noEntra));
  } else if (entrada.anchoDisponibleCm != null && entrada.anchoDisponibleCm > 0) {
    if (medida.anchoCm > entrada.anchoDisponibleCm) {
      problemas.push(
        `El texto mide ${medida.anchoCm.toFixed(1)} cm de ancho y en esta posición caben ${entrada.anchoDisponibleCm.toFixed(1)} cm. Hay que bajarle el alto de letra o cambiar de posición.`,
      );
    }
  } else {
    pendientes.push(
      "Esta posición no trae medida capturada, así que no se puede decir si el texto cabe.",
    );
  }

  pendientes.push(
    "Cuántos caracteres caben en esta posición y esta talla lo decide el ERP al guardar el pedido; aquí no se puede anticipar.",
  );

  return { sePuede: problemas.length === 0, problemas, pendientes, medida };
}

/* ── 6. Lo que necesita la vista previa ──────────────────────────────────── */

/** LA ALTURA DE MAYÚSCULA DE LA TIPOGRAFÍA CON LA QUE SE DIBUJA.
 *
 * Una letra dibujada con `font-size: 1` no mide 1 de alto: mide su altura de
 * mayúscula, que en las tipografías de esta vista ronda 0.72 em. Sin este
 * factor, el texto de la vista previa sale un 28 % más chico que los
 * centímetros que la pantalla está declarando al lado.
 *
 * Es un número de DIBUJO, no del ERP: convierte centímetros a `font-size` del
 * SVG. No entra en ninguna medida que se le prometa al cliente. */
export const ALTURA_DE_MAYUSCULA = 0.72;

/** El `font-size`, en las mismas unidades del `viewBox`, con el que una letra
 *  mide `altoLetraCm` de alto de verdad. */
export const fontSizeParaAlto = (altoLetraCm: number): number => altoLetraCm / ALTURA_DE_MAYUSCULA;
