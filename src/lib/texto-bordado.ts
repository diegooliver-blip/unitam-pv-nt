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
import {
  ANCHO_POR_OMISION_CM,
  LARGO_MAX_TEXTO,
  LETRAS_PARA_TEXTO,
  anchoDelErpCm,
  caracteresNoValidos,
  initCapRechaza,
  mensajeTextoLargo,
  soloAdmiteInicial,
  articuloDeRuta,
  textosQueCobraLaRuta,
  HUECO_RUTA_123,
} from "@/lib/erp/textos-bordados";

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

/** Cuántos textos cobra un texto en su posición: la ruta de sus renglones
 *  con la regla única (`articuloDeRuta`) más lo que dicta la posición. Es lo
 *  que usan calculo.ts, pedido-pv/partidas.ts y pedido-nt/armar.ts, para que
 *  el precio de la pantalla, el del PV y el del NT sean el mismo. */
export function cuantosTextosDeRuta(ruta: string, clavePosicion: string): CuantosTextos {
  return textosQueCobraLaRuta(ruta, cuantosTextosDeClave(clavePosicion) === 2) === 2 ? 2 : 1;
}
export { HUECO_RUTA_123 };

/** La ruta del ERP de un texto de la elección (`"1"`, `"13"`, …): los
 *  renglones CONSERVANDO SU POSICIÓN (un renglón 2 vacío deja al 3 como texto
 *  3, igual que pvpednombre) y, con nombres por pieza, cualquiera que use
 *  algún nombre. Es la entrada de `cuantosTextosDeRuta` en los tres cobros. */
export function rutaDelTexto(
  texto: string,
  nombresPorPieza?: readonly { textos: readonly string[] }[] | null,
): CodigoTextos {
  const base = texto.split(/\r?\n/).map((r) => r.trim());
  const usa = (i: number) =>
    (base[i] ?? "") !== "" ||
    (nombresPorPieza ?? []).some((n) => (n.textos[i] ?? "").trim() !== "");
  return [1, 2, 3].filter((n) => usa(n - 1)).join("") as CodigoTextos;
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

/* El alto libre (ALTOS_DE_LETRA, ALTO_LETRA_MIN 0.4 / ALTO_LETRA_MAX 10 cm)
 * se QUITÓ el 2026-10-16 por orden de Diego: el alto sale de la fuente del
 * ERP (`FUENTES_PARA_PRENDA`, §7). `altoLetraCm` sigue en el modelo viejo
 * sólo para escalar el dibujo de la vista previa. */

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

/* ════════════════════════════════════════════════════════════════════════
 * 7. EL TEXTO BORDADO COMPLETO (Diego, 2026-10-16) — API PARA LA PANTALLA
 * ════════════════════════════════════════════════════════════════════════
 *
 * Fuente: `conocimiento/negocio/textos-bordados.md` (reglas T, L, V, C, W, M,
 * G, N, $ y D; cada una con su archivo:línea de NT-ventas o el SP vivo).
 * Decisiones de Diego del 2026-10-16:
 *   (1) La letra se elige entre las FUENTES REALES del ERP para prenda (16) y
 *       el alto SALE DE LA FUENTE (7, 8.5, 10, 10.5, 13, 15, 22 mm). Ya no
 *       hay alto libre: `altoLetraCm` del modelo viejo sólo dibuja.
 *   (2) Sí hay NOMBRE POR PIEZA (pvPedNomMod del NT).
 *
 * API (todo puro, sin red; el catálogo es el snapshot
 * `datos-reales/derivados/erp-catalogo-letras.json`; el bridge lo sirve vivo
 * en `/textos/letras` y el ancho de posición en `/textos/ancho-posicion`;
 * los colores, en `/hilos` — `clave` = cve_color):
 *
 *   FUENTES_PARA_PRENDA: FuenteDeTexto[]               las 16 letras, con altoMm
 *   FUENTE_POR_OMISION = "14"                           Normal Chica 7mm
 *   fuenteDeTexto(cve): FuenteDeTexto | null
 *   anchoDePosicionCm(fila?): number                    W3: Ancho ?? Diametro ?? 13
 *   corregirInitCap(texto): string                      M1: «Corregir» de un toque
 *   codigoDeTextos(t): CodigoTextos                     "1" | "12" | "13" | "123" | ""
 *   revisarTextoBordado(t, ctx): RevisionTextoBordado   todas las validaciones
 *   cobroDeTexto(codigo, piezas, lista): CobroDeTexto   LG006A / LG007A
 *   armarTextosNt(partidas): { pNombres, pNombresPartidas, faltas }
 *   atributosDeCobroNt(partida): { Clave, Tamanio, Texto } para pLogotipos
 */

/** Una fuente del ERP que sirve para bordar texto en prenda. */
export type FuenteDeTexto = {
  cve: string;
  nombre: string;
  /** Alto de la letra en mm, leído del nombre del ERP (L2: la letra ES el tamaño). */
  altoMm: number;
  /** pvcatletras.longitud: aviso en rojo del ERP, no bloqueo (G1). */
  longitud: number;
  /** M1: cursiva, especial y script sólo aceptan mayúscula inicial por palabra. */
  soloInicialMayuscula: boolean;
};

const altoDelNombre = (nombre: string): number | null => {
  const m = /(\d+(?:\.\d+)?)\s*mm/i.exec(nombre);
  return m ? Number(m[1]) : null;
};

/** L1 + L3: activas (`status='S'`) y con caracteres en pvletrasTamanio. */
export const FUENTES_PARA_PRENDA: readonly FuenteDeTexto[] = LETRAS_PARA_TEXTO.flatMap((l) => {
  const altoMm = altoDelNombre(l.nombre);
  return altoMm == null
    ? []
    : [
        {
          cve: l.cve,
          nombre: l.nombre,
          altoMm,
          longitud: l.longitud,
          soloInicialMayuscula: soloAdmiteInicial(l.cve),
        },
      ];
}).sort((a, b) => a.altoMm - b.altoMm || a.cve.localeCompare(b.cve));

/** La más usada del ERP (519 937 renglones de pvpednombre). */
export const FUENTE_POR_OMISION = "14";

export const fuenteDeTexto = (cve: string | null | undefined): FuenteDeTexto | null =>
  FUENTES_PARA_PRENDA.find((f) => f.cve === (cve ?? "").trim()) ?? null;

/** W3 (Usp_ObtieneCaracteresTextosPrendas): ancho de la posición en la talla;
 *  si no hay, el diámetro; si tampoco, 13 cm. `fila` = [talla, ancho, alto, diámetro]. */
export function anchoDePosicionCm(
  fila?: readonly [string, number | null, number | null, number | null] | null,
): number {
  return fila?.[1] ?? fila?.[3] ?? ANCHO_POR_OMISION_CM;
}

/** M3/M1: «Capitalizar» del ERP — inicial mayúscula en cada palabra, lo demás
 *  en minúscula. Es la corrección que se ofrece cuando InitCap rechaza. */
export const corregirInitCap = (texto: string): string =>
  texto
    .toLowerCase()
    .replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_m, sep: string, c: string) => sep + c.toUpperCase());

/** Un renglón: hasta 50 caracteres, con su fuente y su color de hilo (T1/T2). */
export type RenglonBordado = {
  texto: string;
  /** cve_letra de pvcatletras (una de FUENTES_PARA_PRENDA). */
  cveLetra: string | null;
  /** cve_color de pvcatcolor (bridge `/hilos`, campo `clave`). */
  cveColor: string | null;
};

/** Un nombre de la lista por pieza (N1/N4): sus textos heredan fuente y color
 *  del renglón correspondiente del texto base, como al pegar la lista en el NT. */
export type NombreDePieza = {
  /** Texto por renglón: [nombre, departamento?, texto3?]. */
  textos: string[];
  talla: string;
  /** Cuántas piezas de esa talla llevan este nombre. */
  cantidad: number;
};

export type TextoBordadoPartida = {
  /** Renglón 1 = Nombre, 2 = Departamento, 3 = Texto3. Hasta 3. */
  renglones: RenglonBordado[];
  posicion: {
    /** linea(2)+sublinea(2)+clave(2), p. ej. "0806CU". */
    clave: string;
    descripcion: string;
  };
  /** Opcional: un nombre distinto por pieza. Debe cuadrar con las piezas. */
  nombresPorPieza?: NombreDePieza[];
};

export type ContextoDelTexto = {
  /** Clave de sucursal del ERP; "MATRIZ" se salta las validaciones (V2). */
  sucursal: string;
  /** Piezas de la partida por talla (lo que se va a bordar). */
  piezasPorTalla: Record<string, number>;
  /** Ancho de la posición por talla (cm, `anchoDePosicionCm`). Sin dato ⇒ 13 cm (W3). */
  anchoPorTallaCm?: Record<string, number | null | undefined>;
  /** Código de textos ya cobrado en la partida (pvPedKitLog.Texto). Sin él,
   *  se cobra lo que pidan los renglones (el cobro se deriva y V1 se cumple). */
  codigoCobrado?: string | null;
};

export type ReglaDelTexto = "V1" | "P1" | "L50" | "G2" | "L1" | "C1" | "M1" | "W3" | "N";

export type FalloDelTexto = {
  regla: ReglaDelTexto;
  renglon?: 1 | 2 | 3;
  talla?: string;
  mensaje: string;
  /** Texto corregido que la pantalla puede aplicar de un toque (M1). */
  correccion?: string;
};

export type MedidaDeRenglon = {
  renglon: 1 | 2 | 3;
  texto: string;
  talla: string | null;
  anchoCm: number | null;
  disponibleCm: number;
  fuente: string;
  altoMm: number;
};

/** La ruta del ERP (UscEstilos.cs:259-330): qué renglones cubre el cobro. */
export type CodigoTextos = "" | "1" | "2" | "3" | "12" | "13" | "23" | "123";

export type RevisionTextoBordado = {
  ok: boolean;
  /** MATRIZ: el ERP no valida (V2); `fallos` queda vacío y se avisa. */
  matriz: boolean;
  fallos: FalloDelTexto[];
  avisos: string[];
  medidas: MedidaDeRenglon[];
  codigo: CodigoTextos;
};

const NUM: readonly (1 | 2 | 3)[] = [1, 2, 3];

/** Qué renglones lleva el texto (con nombres por pieza cuenta cualquiera de la
 *  lista), como la ruta del ERP: un texto 3 sin texto 2 es «13» (LG007A,
 *  120 filas reales en pvpedkitlog), no «123» —esa ruta el ERP nunca la cobró—. */
export function codigoDeTextos(t: TextoBordadoPartida): CodigoTextos {
  const usa = (i: number) =>
    (t.renglones[i]?.texto.trim() ?? "") !== "" ||
    (t.nombresPorPieza ?? []).some((n) => (n.textos[i] ?? "").trim() !== "");
  if (!usa(0)) return "";
  return `1${usa(1) ? "2" : ""}${usa(2) ? "3" : ""}` as CodigoTextos;
}

/** Los textos efectivos (texto + fuente + color) de cada nombre: la lista por
 *  pieza, o el texto base para todas las piezas. */
function nombresEfectivos(
  t: TextoBordadoPartida,
  piezasPorTalla: Record<string, number>,
): { talla: string | null; cantidad: number; renglones: RenglonBordado[] }[] {
  const base = (i: number): RenglonBordado =>
    t.renglones[i] ?? { texto: "", cveLetra: null, cveColor: null };
  if (t.nombresPorPieza && t.nombresPorPieza.length > 0)
    return t.nombresPorPieza.map((n) => ({
      talla: n.talla,
      cantidad: n.cantidad,
      renglones: NUM.map((_, i) => ({ ...base(i), texto: n.textos[i] ?? "" })),
    }));
  const total = Object.values(piezasPorTalla).reduce((s, n) => s + n, 0);
  return [{ talla: null, cantidad: total, renglones: NUM.map((_, i) => base(i)) }];
}

/** TODAS las validaciones del ERP, en su orden (V2 → V1 → P1 → N3 → 50 → G2 →
 *  L1 → C1 → M1 → W3). Los fallos bloquean; los avisos (G1) no. */
export function revisarTextoBordado(
  t: TextoBordadoPartida,
  ctx: ContextoDelTexto,
): RevisionTextoBordado {
  const fallos: FalloDelTexto[] = [];
  const avisos: string[] = [];
  const medidas: MedidaDeRenglon[] = [];
  const codigo = codigoDeTextos(t);
  const matriz = ctx.sucursal.trim().toUpperCase() === "MATRIZ";
  if (matriz) {
    avisos.push(
      "Sucursal MATRIZ: el NT no valida los textos (UscGridPedidosAdv.cs:789-792); revísalos a ojo.",
    );
    return { ok: true, matriz, fallos, avisos, medidas, codigo };
  }
  const vistos = new Set<string>();
  const agrega = (f: FalloDelTexto) => {
    const k = `${f.regla}|${f.renglon}|${f.talla}|${f.mensaje}`;
    if (!vistos.has(k)) {
      vistos.add(k);
      fallos.push(f);
    }
  };
  if (t.renglones.length > MAX_RENGLONES_TEXTO)
    agrega({
      regla: "L50",
      mensaje: `Van ${t.renglones.length} renglones y el NT guarda ${MAX_RENGLONES_TEXTO} (nombre, departamento y texto 3).`,
    });
  if (codigo === "")
    agrega({ regla: "V1", renglon: 1, mensaje: "Falta escribir el texto 1 (el nombre)." });

  /* V1: no se captura el texto N sin su cobro. */
  const cobrado = ctx.codigoCobrado ?? codigo;
  for (const n of NUM)
    if (codigo.includes(String(n)) && !cobrado.includes(String(n)))
      agrega({
        regla: "V1",
        renglon: n,
        mensaje: `Primero debes hacer el cobro para el texto ${n} (la partida cobra «${cobrado || "ningún texto"}»).`,
      });

  /* P1: sólo posiciones de TEXTO. */
  if (!/TEXTO/i.test(t.posicion.descripcion))
    agrega({
      regla: "P1",
      mensaje: `La posición ${t.posicion.clave} «${t.posicion.descripcion}» es de logotipo; el texto va en una posición que diga «TEXTO».`,
    });

  /* N3: la lista por pieza tiene que cuadrar con las piezas de cada talla. */
  if (t.nombresPorPieza && t.nombresPorPieza.length > 0) {
    const tallas = new Set([
      ...Object.keys(ctx.piezasPorTalla),
      ...t.nombresPorPieza.map((n) => n.talla),
    ]);
    for (const talla of tallas) {
      const piezas = ctx.piezasPorTalla[talla] ?? 0;
      const asignadas = t.nombresPorPieza
        .filter((n) => n.talla === talla)
        .reduce((s, n) => s + n.cantidad, 0);
      if (asignadas !== piezas)
        agrega({
          regla: "N",
          talla,
          mensaje:
            piezas === 0
              ? `Hay ${asignadas} nombre(s) en talla ${talla}, pero la partida no lleva piezas de esa talla.`
              : `Talla ${talla}: ${piezas} pieza(s) y ${asignadas} con nombre. ${asignadas < piezas ? `Faltan ${piezas - asignadas}.` : `Sobran ${asignadas - piezas}.`}`,
        });
    }
    for (const n of t.nombresPorPieza)
      if (!(n.cantidad > 0) || !Number.isInteger(n.cantidad))
        agrega({
          regla: "N",
          talla: n.talla,
          mensaje: `«${n.textos[0] ?? ""}» en talla ${n.talla}: la cantidad tiene que ser un entero mayor que cero.`,
        });
  }

  for (const nom of nombresEfectivos(t, ctx.piezasPorTalla)) {
    nom.renglones.forEach((r, i) => {
      const renglon = NUM[i]!;
      const texto = r.texto.trim();
      if (texto === "") return;
      if (texto.length > LARGO_MAX_TEXTO)
        agrega({ regla: "L50", renglon, mensaje: mensajeTextoLargo(renglon, texto.length) });
      if (!r.cveLetra || !r.cveColor)
        agrega({
          regla: "G2",
          renglon,
          mensaje: `Renglón ${renglon}: falta ${!r.cveLetra ? "la letra" : "el color de hilo"} (el NT no deja guardar un texto sin letra o sin color).`,
        });
      if (!r.cveLetra) return;
      const fuente = fuenteDeTexto(r.cveLetra);
      if (!fuente) {
        agrega({
          regla: "L1",
          renglon,
          mensaje: `Renglón ${renglon}: la letra ${r.cveLetra} no es de las ${FUENTES_PARA_PRENDA.length} que el ERP borda en prenda.`,
        });
        return;
      }
      const malos = caracteresNoValidos(texto, fuente.cve);
      if (malos.length > 0) {
        agrega({
          regla: "C1",
          renglon,
          mensaje: `Renglón ${renglon} «${texto}»: ${malos.map((c) => `«${c}»`).join(", ")} no existe${malos.length > 1 ? "n" : ""} en la letra ${fuente.nombre}.`,
        });
        return; /* el ERP no llega a medir: C1 corre antes que W3. */
      }
      if (fuente.soloInicialMayuscula && initCapRechaza(texto))
        agrega({
          regla: "M1",
          renglon,
          mensaje: `Renglón ${renglon} «${texto}»: la letra ${fuente.nombre} sólo admite mayúscula en la inicial de cada palabra.`,
          correccion: corregirInitCap(texto),
        });
      if (texto.length > fuente.longitud)
        avisos.push(
          `Renglón ${renglon} «${texto}»: ${texto.length} caracteres; ${fuente.nombre} admite ${fuente.longitud} (el ERP lo marca en rojo, no bloquea).`,
        );
      const anchoCm = anchoDelErpCm(texto, fuente.cve);
      const tallas: (string | null)[] =
        nom.talla != null ? [nom.talla] : Object.keys(ctx.piezasPorTalla);
      for (const talla of tallas.length > 0 ? tallas : [null]) {
        const disponibleCm =
          (talla != null ? ctx.anchoPorTallaCm?.[talla] : null) ?? ANCHO_POR_OMISION_CM;
        medidas.push({
          renglon,
          texto,
          talla,
          anchoCm,
          disponibleCm,
          fuente: fuente.nombre,
          altoMm: fuente.altoMm,
        });
        if (anchoCm != null && anchoCm > disponibleCm)
          agrega({
            regla: "W3",
            renglon,
            ...(talla != null ? { talla } : {}),
            mensaje: `Renglón ${renglon} «${texto}»: mide ${anchoCm.toFixed(1)} cm; en ${t.posicion.descripcion.toLowerCase()}${talla ? ` (talla ${talla})` : ""} caben ${disponibleCm.toFixed(1)} cm con ${fuente.nombre}.`,
          });
      }
    });
  }
  return { ok: fallos.length === 0, matriz, fallos, avisos, medidas, codigo };
}

/* ── 8. El cobro del texto completo ─────────────────────────────────────── */

/** $2 (IV00108 vivo, 2026-10-16): LG006A 31.90 y LG007A 50.00 en MENUDEO,
 *  MEDIO MAYOREO, MAYOREO y DISTRIBUIDOR; **FLDISTRIBU = 0** en los dos. El
 *  volcado de `precios.ts` filtra UOMPRICE > 0 y por eso no trae el 0 de FL:
 *  se declara aquí con su origen (procedencia.ts, «Texto bordado · FL $0»).
 *  PLATINO y APROMOCION no tienen fila: sin precio (null), no cero. */
export const PRECIO_TEXTO_FL_DISTRIBUIDOR = 0;

export type PartidaDeCobroTexto = {
  sku: string;
  descripcion: string;
  /** pvPedKitLog.Texto (varchar(5)): qué textos cubre este renglón de cobro. */
  codigoTexto: string;
  cantidad: number;
  precioUnitario: number | null;
  importe: number | null;
  motivoSinPrecio: string;
};

export type CobroDeTexto = {
  partidas: PartidaDeCobroTexto[];
  /** D1: el texto no se digitaliza — es AUSENCIA de artículo, no confirmación. */
  digitalizacion: null;
  motivoSinDigitalizacion: string;
  /** Huecos declarados que afectan este cobro (texto 3). */
  huecos: string[];
};

export const HUECO_TEXTO_3 =
  "Texto 3: el NT marca el código «123» en la personalización (UscEstilos.cs:259-330), pero en IV00101 no hay artículo de tres textos y no se sabe con qué se cobra el tercero. Sin precio hasta que Sistemas lo confirme.";

export const MOTIVO_SIN_DIGITALIZACION_TEXTO =
  "El texto no se digitaliza: no existe artículo de digitalización de texto en IV00101 (sólo LG012A/LG013A de logotipo). Es una ausencia, no una confirmación.";

function precioDeArticuloTexto(sku: string, lista: Lista): number | null {
  if (lista === "FL DISTRIBUIDOR") return PRECIO_TEXTO_FL_DISTRIBUIDOR;
  const art = articuloPorSku(sku);
  return art ? precioDe(art, "", lista) : null;
}

/** El artículo sale de `articuloDeRuta` (textos-bordados.ts), la ÚNICA regla:
 *  un renglón LG006A, dos o más (o posición «TEXTO 1 Y TEXTO 2») LG007A, ×
 *  piezas, con la lista del cliente. Sólo con "123" —que el ERP nunca cobró— el
 *  texto 3 queda SIN PRECIO, declarado (HUECO_TEXTO_3): nunca se inventa. */
export function cobroDeTexto(
  codigo: CodigoTextos,
  piezas: number,
  lista: Lista,
  posicionDeDosTextos = false,
): CobroDeTexto {
  const partidas: PartidaDeCobroTexto[] = [];
  const huecos: string[] = [];
  const linea = (sku: string, codigoTexto: string): PartidaDeCobroTexto => {
    const precio = precioDeArticuloTexto(sku, lista);
    return {
      sku,
      descripcion: articuloPorSku(sku)?.descripcion ?? "",
      codigoTexto,
      cantidad: piezas,
      precioUnitario: precio,
      importe: precio == null ? null : Math.round(precio * piezas * 100) / 100,
      motivoSinPrecio:
        precio == null ? `${sku} no tiene precio en la lista ${lista} (IV00108).` : "",
    };
  };
  const { articulo, hueco } = articuloDeRuta(codigo, posicionDeDosTextos);
  if (articulo) partidas.push(linea(articulo, codigo));
  if (hueco) {
    huecos.push(HUECO_TEXTO_3);
    partidas.push({
      sku: "",
      descripcion: "TEXTO 3 (artículo sin confirmar)",
      codigoTexto: "3",
      cantidad: piezas,
      precioUnitario: null,
      importe: null,
      motivoSinPrecio: HUECO_TEXTO_3,
    });
  }
  return {
    partidas,
    digitalizacion: null,
    motivoSinDigitalizacion: MOTIVO_SIN_DIGITALIZACION_TEXTO,
    huecos,
  };
}

/* ── 9. El envío al NT (spu_Pedidos_Ins_Upd) ────────────────────────────── */

const xmlEsc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type PartidaConTexto = {
  /** POS de la partida en pPartidas. */
  pos: number;
  /** SKU de 15 (clave 13 + talla 2) por talla. */
  skuPorTalla: Record<string, string>;
  piezasPorTalla: Record<string, number>;
  texto: TextoBordadoPartida;
};

/** pNombres (T3: un <Nombre/> por consecutivo, 3 textos + 3 letras + 3
 *  colores, orden de PedidosCRUDRepository.cs:331) y pNombresPartidas (N1-N3:
 *  un <Item/> POR PIEZA con su consecutivo; el SP agrupa y cuenta).
 *  Consecutivos únicos en el pedido. `faltas` ⇒ PENDIENTE honesto. */
export function armarTextosNt(partidas: readonly PartidaConTexto[]): {
  pNombres: string | null;
  pNombresPartidas: string | null;
  faltas: string[];
} {
  const nombres: string[] = [];
  const items: string[] = [];
  const faltas: string[] = [];
  let consecutivo = 0;
  for (const p of partidas) {
    for (const nom of nombresEfectivos(p.texto, p.piezasPorTalla)) {
      if (!nom.renglones.some((r) => r.texto.trim() !== "")) continue;
      consecutivo += 1;
      const campo = (i: number) => {
        const r = nom.renglones[i]!;
        const t = r.texto.trim();
        if (t !== "" && (!r.cveLetra || !r.cveColor))
          faltas.push(`POS ${p.pos}, texto ${consecutivo}, renglón ${i + 1}: sin letra o color`);
        return t === "" ? { t: "", c: "", l: "" } : { t, c: r.cveColor ?? "", l: r.cveLetra ?? "" };
      };
      const [n, d, t3] = [campo(0), campo(1), campo(2)];
      nombres.push(
        `<Nombre Consecutivo="${consecutivo}" Nombre="${xmlEsc(n.t)}" Departamento="${xmlEsc(d.t)}" ColorN="${n.c}" LetraN="${n.l}" ColorD="${d.c}" LetraD="${d.l}" Texto3="${xmlEsc(t3.t)}" ColorT3="${t3.c}" LetraT3="${t3.l}" />`,
      );
      /* Una fila por pieza: sin lista por pieza, todas las piezas de todas
       * las tallas llevan este mismo consecutivo. */
      const reparto: [string, number][] =
        nom.talla != null ? [[nom.talla, nom.cantidad]] : Object.entries(p.piezasPorTalla);
      for (const [talla, cant] of reparto) {
        const sku = p.skuPorTalla[talla];
        if (!sku || sku.length !== 15) {
          faltas.push(`POS ${p.pos}: sin SKU de 15 para la talla ${talla}`);
          continue;
        }
        for (let k = 0; k < cant; k++)
          items.push(
            `<Item POS="${p.pos}" Consecutivo="${consecutivo}" SKU="${xmlEsc(sku)}" MC="N" />`,
          );
      }
    }
  }
  return {
    pNombres: nombres.length > 0 ? `<Nombres>${nombres.join("")}</Nombres>` : null,
    pNombresPartidas:
      items.length > 0 ? `<NombresPartidas>${items.join("")}</NombresPartidas>` : null,
    faltas,
  };
}

/** Los atributos propios del texto en el <Item/> de pLogotipos ($1/$3):
 *  Clave = Tamanio = el artículo (LG006A/LG007A) y `Texto` = el código. El
 *  texto 3 sin artículo (hueco) no viaja. */
export function atributosDeCobroNt(cobro: PartidaDeCobroTexto): Record<string, string> | null {
  if (!cobro.sku) return null;
  return { Clave: cobro.sku, Tamanio: cobro.sku, Texto: cobro.codigoTexto };
}
