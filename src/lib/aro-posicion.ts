import { POSICIONES_BORDADO, type PosicionBordado } from "@/lib/datos-reales";
import { encuadreDe, POSICIONES_PREVIA } from "@/lib/bordado";
import { AROS_CONOCIDOS, holguraDeAro } from "@/lib/medidas-aro";
import { excedeElTope, describirTope, motivoNoEntra, type Tope } from "@/lib/posicion-talla";

/* ⚠ 2026-12-14 · ESTA TABLA YA NO DECIDE EL ARO DEL CONTORNO EN PRODUCCIÓN.
 *
 * `POSICIONES_BORDADO` son 131 filas con claves de 2 letras, sin tipo de prenda
 * ni talla: 2 061 de las 2 152 claves de bordado del ERP no resuelven aquí y
 * `aroParaLaPosicion(null)` admite todos los aros. En el NT el aro es el de la
 * posición por tipo de prenda × clave completa × talla (MME:736-759).
 * La fuente única es `erp/aro-de-trabajo.ts` (`aroDeTrabajoDe`), que usan el
 * pipeline (`logo-imagen.ts`), el paso 3 (`camino-automatico.ts`), el plan
 * (`erp/plan-json.ts`) y el cierre (`cierre.ts`).
 * Este módulo queda para el laboratorio de /logotipo, que no tiene prenda ni
 * talla (`PreviaDelAro`, `BastidorClaro`, `AjustarLogotipo`), y para
 * `aroParaLaPosicion(null, …)` cuando no hay posición.
 *
 * El aro depende de DÓNDE va el bordado (2026-09-15).
 *
 * QUÉ SE ROMPÍA. El compilador elegía «el aro más chico donde quepa» mirando
 * solo el arte, sin saber en qué parte de la prenda iba. Con una foto grande
 * eso terminaba en el aro de 28 cm — un bastidor que existe, pero que solo se
 * monta en una espalda. En un pecho o en una manga es físicamente imposible:
 * el catálogo real de posiciones topa en 13 cm el pecho y en 11 la manga.
 *
 * El resultado no era un error en pantalla: era una medida creíble y falsa. Se
 * cotizaba un bordado de 30 cm sobre un pecho, se cobraba como Grande, y el
 * área de bordado lo devolvía. Nadie se enteraba hasta que la prenda ya estaba
 * cortada.
 *
 * DE DÓNDE SALE EL LÍMITE. De `POSICIONES_BORDADO` (131 posiciones reales del
 * ERP). Cada renglón trae una de dos cosas, y la diferencia importa:
 *
 *   `diametro`      la posición se monta en ARO: el bastidor no puede ser más
 *                   grande que eso (manga 11, pecho 13).
 *   `ancho`/`alto`  centímetros libres de tela (espalda 28 × 27).
 *
 * Hay renglones con las dos, y ahí el aro manda en la columna que lo trae. Eso
 * ya está modelado en `posicion-talla.ts` con los cuatro modos del ERP; aquí no
 * se vuelve a escribir la regla, se usa.
 *
 * LO QUE NO SE INVENTA. Si una posición no trae ninguna medida, no se le pone
 * una: se dice que no se puede prometer y se deja pasar sin tope. Poner un
 * número «razonable» sería exactamente el error que este módulo arregla.
 */

/* ── 1. El tope de una posición ──────────────────────────────────────────── */

export function topeDePosicion(p: PosicionBordado): Tope | null {
  const d = p.diametro;
  const ancho = p.ancho;
  const alto = p.alto;

  // Con aro y alto: el aro manda en el ancho. (`05 B2`: diámetro 11, alto 13.)
  if (d != null && alto != null) return { modo: "diametro-en-ancho", aroCm: d, altoCm: alto };
  // Solo aro: es un bastidor redondo y punto. (Manga 11, pecho 13.)
  if (d != null) return { modo: "diametro", aroCm: d };
  // Centímetros libres de tela. (Espalda 28 × 27.)
  if (ancho != null && alto != null) return { modo: "ancho-y-alto", anchoCm: ancho, altoCm: alto };
  return null;
}

/* LAS DOS FORMAS DE NOMBRAR LA MISMA POSICIÓN, Y EL BUG QUE ABRÍAN.
 *
 * El catálogo de posiciones se nombra de dos maneras en este repo, y hasta
 * aquí solo se entendía una:
 *
 *   · `POSICIONES_BORDADO` (este módulo) guarda `sublinea` + `clave` sueltos:
 *     { sublinea: "01", clave: "DZ" }.
 *   · `matriz-posiciones.json` —la que usan `ajuste-logo.ts`, el estudio de
 *     bordado y el compilador— guarda la clave COMPUESTA de seis caracteres,
 *     `linea + sublinea + clave`: "0801DZ". Es la que viaja por la pantalla,
 *     la que se enseña en "8601DZ · máximo aro 13 cm" y la que llega aquí.
 *
 * Buscar "0801DZ" entre claves de dos letras no encuentra NADA, y un `null`
 * aquí no se lee como "no sé": se lee como "esta posición no tiene tope".
 * `aroParaLaPosicion` con tope nulo admite TODOS los bastidores, así que el
 * pecho izquierdo —que topa en 13 cm— aceptaba el de 28.
 *
 * MEDIDO EN LA TABLET, no deducido: con un logotipo puesto a 13 cm de ancho en
 * pecho izquierdo, la franja de respuesta decía «BASTIDOR 28 cm · la posición
 * se mide con aro · cabe sin cambios». Y al oprimir AJUSTAR LOGOTIPO el
 * compilador remataba con «MEDIDA 20.5 × 16.1 cm · ARO 28 cm · TAMAÑO Grande»
 * sobre el mismo pecho, con su lista de precios de logotipo GRANDE.
 *
 * LA SUBLÍNEA SE RESPETA AL RESOLVER, y conviene decir con precisión por qué,
 * porque el motivo NO es que hoy haya topes en conflicto: se revisaron los 131
 * renglones y hay 7 claves que se repiten entre sublíneas —`B2`, `B6`, `A1`,
 * `A2`, `C2`, `DZ`, `4C`— con el MISMO diámetro y las mismas medidas en las
 * dos. Hoy, buscar solo por la clave de dos letras daría la misma respuesta en
 * los 131 casos.
 *
 * Se respeta igual porque la clave compuesta ya trae la sublínea y usarla no
 * cuesta nada, y porque la sublínea es la que distingue la FORMA de trabajar
 * —01 bordado, 03 espalda, 05 impreso—: el día que el catálogo capture un
 * impreso con centímetros libres donde el bordado lleva aro, la diferencia
 * aparece sola y aquí ya está atendida. Con 131 de 131 resolviendo, esto no
 * cambia ningún resultado actual: es lo que evita que cambie mañana. */
const COMPUESTA = /^(\d{2})(\d{2})([A-Z0-9]{2})$/;

export const topePorClave = (clave: string): Tope | null => {
  const c = clave.trim().toUpperCase();

  const compuesta = COMPUESTA.exec(c);
  if (compuesta) {
    const [, , sublinea, propia] = compuesta;
    const p = POSICIONES_BORDADO.find((x) => x.sublinea === sublinea && x.clave === propia);
    /* Y si esa sublínea no está capturada, NO se cae a la clave suelta: sería
     * contestar con el tope de otra forma de trabajar. Sin dato, sin tope, y
     * quien llame dirá que no se puede prometer una medida. Hoy esta rama no
     * se toma nunca —las 131 posiciones del catálogo resuelven— y está aquí
     * para el catálogo que falta por cargar, no para tapar un hueco actual. */
    return p ? topeDePosicion(p) : null;
  }

  const p = POSICIONES_BORDADO.find((x) => x.clave === c);
  return p ? topeDePosicion(p) : null;
};

/* ── 2. Qué aros caben ahí ───────────────────────────────────────────────── */

/** El bastidor más grande que se puede montar en esta posición.
 *
 * Con aro, el propio aro: un bastidor no entra en otro más chico. Con
 * centímetros libres, el lado MAYOR — no el menor. La diferencia se paga en los
 * dos sentidos y por eso está escrita:
 *
 *  · Topar por el lado menor dejaría una espalda de 28 × 27 en el bastidor de
 *    13, midiendo de menos y cobrando de menos.
 *  · No topar nada deja un pecho de 13 × 13 escalando al de 28, que es el error
 *    que se reportó desde mostrador. */
export function ladoQueAdmite(tope: Tope): number {
  switch (tope.modo) {
    case "diametro":
      return tope.aroCm;
    case "diametro-en-ancho":
      return tope.aroCm;
    case "diametro-en-alto":
      return tope.aroCm;
    case "ancho-y-alto":
      /* El ancho y el alto de una posición son el tamaño máximo del LOGOTIPO,
       * no el pedazo de tela disponible: una espalda de 28 × 27 se borda con el
       * bastidor grande. Por eso aquí el aro no se topa — lo que topa es la
       * medida, y de eso se encarga `noCabeEnLaPosicion`. */
      return Infinity;
  }
}

/** Los bastidores que de verdad se pueden montar ahí. Un aro más grande que el
 * de la posición no se puede tensar: la tela no da. */
export function arosQueAdmite(tope: Tope): number[] {
  const lado = ladoQueAdmite(tope);
  return [...AROS_CONOCIDOS].sort((a, b) => a - b).filter((a) => a <= lado);
}

export function aroMaximoDe(tope: Tope): number | null {
  const posibles = arosQueAdmite(tope);
  return posibles.length > 0 ? posibles[posibles.length - 1]! : null;
}

/* ── 2b. El aro CAMBIA la medida, y por eso lo decide la posición ─────────── */

/** Los mismos píxeles miden distinto según el aro, porque cada aro tiene su
 * holgura (28 → 17, 13 → 32). El de 28 da casi el doble de centímetros que el
 * de 13. Por eso elegir el aro no es un detalle de montaje: es elegir la escala
 * con la que se va a cobrar. */
export function medidaEnOtroAro(cm: number, aroOrigen: number, aroDestino: number): number | null {
  const ho = holguraDeAro(aroOrigen);
  const hd = holguraDeAro(aroDestino);
  if (ho === null || hd === null || hd === 0) return null;
  return (cm * ho) / hd;
}

export type EleccionDeAro = { aro: number | null; motivo: string | null };

/** El aro para esta posición: el más chico donde el dibujo quepa, SIN pasarse
 * del que la posición admite.
 *
 * ESTE ES EL ARREGLO DEL REPORTE DE MOSTRADOR. La regla de «el más chico donde
 * quepa» estaba bien y se conserva; lo que faltaba era la segunda mitad, que el
 * ERP sí tiene: `this.aro = listArosPosc.Min()` — el aro sale del MÍNIMO de las
 * posiciones elegidas. Sin esa parte, una foto grande se iba al bastidor de
 * 28 cm, que sobre un pecho no existe.
 *
 * Cuando el dibujo no cabe en ninguno de los admitidos se devuelve el mayor de
 * ellos y se dice por qué: es la medida con la que se va a trabajar, y quien
 * atiende tiene que saber que hay que achicar el logotipo o cambiarlo de lugar. */
export function aroParaLaPosicion(tope: Tope | null, diagonalCm: number): EleccionDeAro {
  const candidatos =
    tope === null ? [...AROS_CONOCIDOS].sort((a, b) => a - b) : arosQueAdmite(tope);

  if (candidatos.length === 0) {
    return {
      aro: null,
      motivo: `Ningún bastidor del área de bordado se puede montar en esta posición (${describirTope(tope!)}).`,
    };
  }

  const elegido = candidatos.find((a) => a >= diagonalCm);
  if (elegido !== undefined) return { aro: elegido, motivo: null };

  const mayor = candidatos[candidatos.length - 1]!;
  return {
    aro: mayor,
    motivo:
      tope === null
        ? `El logotipo no cabe ni en el bastidor más grande (${mayor} cm).`
        : `En esta posición el bastidor más grande que se puede montar es el de ${mayor} cm (${describirTope(tope)}), y el logotipo pide más. Hay que bajarle el tamaño o cambiar de posición.`,
  };
}

/* ── 3. ¿Cabe, ya medido? ────────────────────────────────────────────────── */

/** La revisión final, con los centímetros ya calculados. La regla es la del
 * ERP y vive en `posicion-talla.ts`: aquí solo se le da el tope real. */
export function noCabeEnLaPosicion(
  tope: Tope | null,
  anchoCm: number,
  altoCm: number,
): string | null {
  if (tope === null) return null;
  const fuera = excedeElTope(tope, anchoCm, altoCm);
  return fuera.length === 0 ? null : motivoNoEntra(fuera);
}

export { describirTope };

/* ── 4. El tope de un encuadre, que es lo que ve la pantalla ─────────────── */

/** El aro de un encuadre —«Pecho izquierdo», «Manga»—, sacado de los renglones
 * del catálogo que SÍ traen diámetro.
 *
 * Hace falta porque la pantalla no ofrece las 131 posiciones sino cinco
 * encuadres, y el renglón representativo de cada uno se eligió por la medida
 * más repetida, sin mirar si esa medida era un aro o centímetros libres. Para
 * el pecho izquierdo quedó un renglón de IMPRESO medido en centímetros, y por
 * ahí se colaba el bastidor de 28.
 *
 * Los renglones de bordar del pecho (`01 KG`, `01 PU`, `01 95`) sí traen
 * diámetro, y dicen 13. Eso es lo que manda cuando el trabajo es bordado. */
export function aroDelEncuadre(nombreEncuadre: string): number | null {
  const delEncuadre = POSICIONES_BORDADO.filter(
    (p) => encuadreDe(p.descripcion).nombre === nombreEncuadre,
  );
  const conAro = delEncuadre.filter((p) => p.diametro != null);
  const conCentimetros = delEncuadre.filter((p) => p.diametro == null && p.ancho != null);

  /* Solo manda el aro si el encuadre se trabaja ASÍ en la mayoría de sus
   * renglones. Una espalda tiene algún renglón con aro chico, pero casi todos
   * sus renglones son centímetros libres: tomar aquel aro dejaría todas las
   * espaldas en un bastidor de 11 cm. */
  if (conAro.length === 0 || conAro.length <= conCentimetros.length) return null;

  // El mayor de los aros que el encuadre usa: es el techo, no el promedio.
  return Math.max(...conAro.map((p) => p.diametro!));
}

/** El tope que la pantalla debe usar para un encuadre cuando el trabajo es
 * bordado: el aro de sus renglones de bordar si lo hay, y si no el tope del
 * renglón representativo. */
export function topeDelEncuadre(nombreEncuadre: string, clave: string): Tope | null {
  const aro = aroDelEncuadre(nombreEncuadre);
  if (aro !== null) return { modo: "diametro", aroCm: aro };
  return topePorClave(clave);
}

/** El tope de la posición que se eligió en la pantalla, por su clave. Es el
 * punto de entrada del compilador: resuelve el encuadre y de ahí el aro real. */
export function topeDeLaPosicionElegida(clave: string): Tope | null {
  const previa = POSICIONES_PREVIA.find((p) => p.clave === clave);
  return previa ? topeDelEncuadre(previa.nombre, clave) : topePorClave(clave);
}
