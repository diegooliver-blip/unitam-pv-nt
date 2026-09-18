import { aroMinimoPara, areaDelAro, cajaDe, medidasDe, type Punto } from "@/lib/logo-compilador";
import { AROS_CONOCIDOS, holguraDeAro } from "@/lib/medidas-aro";
import { describirMaximo, type Maximo } from "@/lib/ajuste-logo";

/* EL ENCAJE · lo que el ERP nunca hizo y un taller de bordado sí: si el arte no
 * cabe, se ACHICA hasta que quepa. No se rechaza a la primera.
 *
 * LA ARITMÉTICA DEL FALLO QUE ESTO RESUELVE. `logo-imagen.ts` lleva todo arte a
 * un lienzo de trabajo de `LADO_DEL_ERP` = 350 px de lado máximo. Un arte que
 * llena ese lienzo mide, en el aro de 13 cm (holgura 32 px/cm), una caja de
 * 350×350 px = 10.9×10.9 cm, diagonal 15.4 cm — y el aro redondo exige que
 * quepa la DIAGONAL en el diámetro. 15.4 > 13, así que CUALQUIER arte que
 * llenara el lienzo se rechazaba siempre, sin excepción: `faltaParaSolicitar`
 * (`logo-alta.ts`) contestaba "móntalo en un aro más grande o achícalo" y nadie
 * lo achicaba. Ese achicado es justo la habilidad central del producto: un
 * taller de bordado escala el arte a la medida que pide el bastidor, no le pide
 * al cliente que adivine el tamaño exacto de antemano.
 *
 * QUÉ NO HACE. Nunca agranda: un arte de baja resolución estirado se ve
 * borroso ya bordado, y esa es una decisión que toma una persona, no este
 * módulo — el mismo principio que ya sigue `escalarAlMaximo` en
 * `ajuste-logo.ts`. Tampoco decide colores, hilos ni contorno: solo la escala,
 * y solo hacia abajo.
 *
 * MÓDULO PURO. Sin React, sin DOM, sin canvas: los vértices ya vienen leídos,
 * en píxeles del lienzo de trabajo, igual que en `logo-compilador.ts`. Corre en
 * Node porque no toca nada que dependa del navegador.
 */

export type Encaje = {
  /** 1 = no hizo falta tocarlo. <1 = se redujo. Nunca se agranda. */
  factor: number;
  /** El contorno ya encajado, en coordenadas del lienzo. */
  vertices: Punto[];
  anchoCm: number;
  altoCm: number;
  /** Qué mandó el encogimiento. null si no se encogió. */
  tope: "aro" | "posicion" | null;
  /** Una línea para la bitácora, en el idioma del mostrador. null si no se tocó. */
  nota: string | null;
  /** Por qué NO se pudo encajar, cuando ni al mínimo funciona. null = se pudo. */
  imposible: string | null;
};

/** Un contorno o un aro que no se pueden procesar nunca truenan: se declaran
 *  (regla 9). Con esto no hay medida ni vértices que enseñar, así que se
 *  devuelven vacíos en vez de inventar un cero que alguien podría leer como
 *  una medida real. */
function encajeImposiblePorEntrada(motivo: string): Encaje {
  return {
    factor: 1,
    vertices: [],
    anchoCm: 0,
    altoCm: 0,
    tope: null,
    nota: null,
    imposible: motivo,
  };
}

/** Cómo se nombra, en el idioma del mostrador, lo que puso el tope. */
function nombrarTope(tope: "aro" | "posicion", aro: number, maximo: Maximo | null): string {
  return tope === "aro"
    ? `el aro de ${aro} cm`
    : `la posición elegida (${describirMaximo(maximo!)})`;
}

export function encajarEnElAro(entrada: {
  vertices: readonly Punto[];
  aro: number;
  /** El tope de la posición elegida, si hay. De `maximoDe()` en ajuste-logo.ts. */
  maximo?: Maximo | null;
  /** Medida mínima en cm por debajo de la cual el bordado deja de ser legible.
   *  Si el encogimiento la cruza, es `imposible`, no un encaje silencioso. */
  minimoCm?: number;
}): Encaje {
  const { vertices, aro, maximo = null, minimoCm } = entrada;

  if (vertices.length < 3)
    return encajeImposiblePorEntrada(
      `El contorno tiene ${vertices.length} punto${vertices.length === 1 ? "" : "s"}: hacen falta al menos 3 para cerrar una figura que se pueda encajar.`,
    );

  const holgura = holguraDeAro(aro);
  const area = areaDelAro(aro);
  if (!holgura || !area)
    return encajeImposiblePorEntrada(
      `El aro de ${aro} cm no es de los que el sistema conoce (${AROS_CONOCIDOS.join(", ")} cm): no se puede calcular cuánto encoger.`,
    );

  const caja = cajaDe(vertices)!; // ya se validó que hay al menos 3 vértices.

  /* ── 1. Cuánto pide encoger cada tope, en centímetros SIN truncar ────────
   * Truncar aquí y escalar con ese número movería el vértice a un lugar que ya
   * no corresponde a la fracción real que hace falta reducir: el truncado es
   * el ÚLTIMO paso (regla 6), nunca un insumo del cálculo. */
  const anchoCmCrudo = caja.ancho / holgura;
  const altoCmCrudo = caja.alto / holgura;

  // El aro redondo restringe la DIAGONAL de la caja contra el diámetro; el
  // rectángulo redondeado del aro 28 restringe ancho y alto por separado.
  // `areaDelAro` ya distingue cuál de los dos es (regla 2).
  let factorAro = 1;
  if (area.redondo) {
    const diagonalPx = Math.hypot(caja.ancho, caja.alto);
    if (diagonalPx > area.ancho) factorAro = area.ancho / diagonalPx;
  } else {
    const porAncho = caja.ancho > area.ancho ? area.ancho / caja.ancho : 1;
    const porAlto = caja.alto > area.alto ? area.alto / caja.alto : 1;
    factorAro = Math.min(porAncho, porAlto);
  }

  // El tope de la posición ya viene en centímetros (`maximoDe()`), así que se
  // compara en centímetros con el mismo criterio: diámetro si el tope de esa
  // posición también es un aro de bastidor, ancho y alto sueltos si no
  // (regla 3). Sin dato no se inventa un tope: se deja en 1.
  let factorPosicion = 1;
  if (maximo) {
    if (maximo.modo === "diametro" && maximo.aroCm != null) {
      const diagonalCm = Math.hypot(anchoCmCrudo, altoCmCrudo);
      if (diagonalCm > maximo.aroCm) factorPosicion = maximo.aroCm / diagonalCm;
    } else if (maximo.modo === "ancho-y-alto") {
      const porAncho =
        maximo.anchoCm != null && anchoCmCrudo > maximo.anchoCm ? maximo.anchoCm / anchoCmCrudo : 1;
      const porAlto =
        maximo.altoCm != null && altoCmCrudo > maximo.altoCm ? maximo.altoCm / altoCmCrudo : 1;
      factorPosicion = Math.min(porAncho, porAlto);
    }
  }

  /* ── 2. El factor final es el mínimo de todos los topes. Nunca agranda
   * (regla 4): si ambos factores salieran arriba de 1 —no debería pasar, pero
   * no se confía ciegamente en la aritmética previa—, el `Math.min(1, …)` es
   * la garantía de que este módulo solo achica. */
  const factor = Math.min(1, factorAro, factorPosicion);
  const tope: "aro" | "posicion" | null =
    factor >= 1 ? null : factorAro <= factorPosicion ? "aro" : "posicion";

  /* ── 3. Se escala alrededor del CENTRO de la caja, y el resultado se corre de
   * vuelta a la misma esquina superior izquierda (regla 5): el recorte
   * posterior corta con ese mismo `x, y` y no puede quedar descuadrado solo
   * porque el arte se hizo chico. Sin encogimiento no hace falta tocar nada. */
  const verticesFinales: Punto[] =
    factor >= 1
      ? vertices.map((p) => ({ ...p }))
      : (() => {
          const centro = { x: caja.x + caja.ancho / 2, y: caja.y + caja.alto / 2 };
          const escalados = vertices.map((p) => ({
            x: centro.x + (p.x - centro.x) * factor,
            y: centro.y + (p.y - centro.y) * factor,
          }));
          const cajaEscalada = cajaDe(escalados)!;
          const dx = caja.x - cajaEscalada.x;
          const dy = caja.y - cajaEscalada.y;
          return escalados.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        })();

  /* ── 4. La medida final sale de MEDIR los vértices ya escalados con la misma
   * fórmula del ERP, no de multiplicar la medida anterior por el factor
   * (regla 6): el ERP trunca a un decimal y las dos cuentas no siempre
   * coinciden. */
  const medida = medidasDe(verticesFinales, aro)!; // aro ya se validó arriba.

  /* ── 5. ¿El encogimiento cruzó el mínimo legible? Ahí no hay encaje posible:
   * se dice el problema y, junto con él, qué SÍ lo admitiría (regla 8). */
  let imposible: string | null = null;
  if (factor < 1 && minimoCm != null && (medida.anchoCm < minimoCm || medida.altoCm < minimoCm)) {
    let salida: string;
    if (tope === "aro") {
      const aroQueSirve = aroMinimoPara(anchoCmCrudo, altoCmCrudo, AROS_CONOCIDOS);
      salida = aroQueSirve
        ? `Con un aro de ${aroQueSirve} cm cabe sin reducirlo tanto.`
        : `Ni el aro más grande que se conoce (${Math.max(...AROS_CONOCIDOS)} cm) alcanza: hay que achicar el arte antes de subirlo, o bordarlo en varias piezas.`;
    } else {
      salida = `Hace falta una posición con más espacio que ${describirMaximo(maximo!)}.`;
    }
    imposible = `El logotipo no cabe en ${nombrarTope(tope!, aro, maximo)} sin quedar por debajo de ${minimoCm} cm, que es la medida mínima legible en bordado: al ${Math.round(factor * 100)} % quedaría en ${medida.anchoCm} × ${medida.altoCm} cm. ${salida}`;
  }

  /* ── 6. La nota de bitácora, con cifras reales, solo cuando de verdad se
   * tocó algo y sí se pudo resolver (regla 7). */
  const nota =
    imposible == null && factor < 1
      ? `Se redujo al ${Math.round(factor * 100)} % para que quepa en ${nombrarTope(tope!, aro, maximo)}: queda en ${medida.anchoCm} × ${medida.altoCm} cm.`
      : null;

  return {
    factor,
    vertices: verticesFinales,
    anchoCm: medida.anchoCm,
    altoCm: medida.altoCm,
    tope,
    nota,
    imposible,
  };
}
