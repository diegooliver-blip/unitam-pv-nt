import { aroMinimoPara, areaDelAro, cajaDe, medidasDe, type Punto } from "@/lib/logo-compilador";
import { AROS_CONOCIDOS, holguraDeAro } from "@/lib/medidas-aro";
import { describirMaximo, type Maximo } from "@/lib/ajuste-logo";
import { areaMinimaPara, holguraDeArea, medidasEnCmDeArea } from "@/lib/area-de-medida";
import type { AreaDeMedida } from "@/lib/limites-bordado";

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
  /** Qué mandó el encogimiento. null si no se encogió.
   *
   *  `"aro"` cubre las DOS formas del marco de medida propio: el bastidor
   *  circular Y el recuadro de área de Impreso/Vinil. No se abre un tercer
   *  valor aquí porque este campo ya lo consume un componente con su propio
   *  tipo, hardcoded, fuera de los archivos que esta tarea puede tocar
   *  (`PreviaDelAro.tsx`: `encaje?: { factor: number; tope: "aro" |
   *  "posicion" | null } | null`) — abrir un tercer literal habría roto esa
   *  pantalla sin poder arreglarla. La distinción real entre "era un aro" y
   *  "era un área" SÍ se puede leer, en texto, en `nota` e `imposible`: dicen
   *  literalmente "el área de 20×20 cm" o "el aro de 13 cm". */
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

/** Escala un contorno alrededor del CENTRO de su caja, y corre el resultado de
 *  vuelta a la misma esquina superior izquierda (regla 5, compartida por el
 *  camino de aro y el de área): el recorte posterior corta con ese mismo
 *  `x, y` y no puede quedar descuadrado solo porque el arte se hizo chico.
 *  `factor >= 1` no toca nada: solo se copian los puntos. */
function escalarAlrededorDelCentro(
  vertices: readonly Punto[],
  caja: { x: number; y: number; ancho: number; alto: number },
  factor: number,
): Punto[] {
  if (factor >= 1) return vertices.map((p) => ({ ...p }));
  const centro = { x: caja.x + caja.ancho / 2, y: caja.y + caja.alto / 2 };
  const escalados = vertices.map((p) => ({
    x: centro.x + (p.x - centro.x) * factor,
    y: centro.y + (p.y - centro.y) * factor,
  }));
  const cajaEscalada = cajaDe(escalados)!;
  const dx = caja.x - cajaEscalada.x;
  const dy = caja.y - cajaEscalada.y;
  return escalados.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

/** La misma idea que `nombrarTope`, para el camino de área (Impreso/Vinil). */
function nombrarTopeArea(
  tope: "area" | "posicion",
  area: AreaDeMedida,
  maximo: Maximo | null,
): string {
  return tope === "area"
    ? `el área de ${area.ancho}×${area.alto} cm`
    : `la posición elegida (${describirMaximo(maximo!)})`;
}

export function encajarEnElAro(entrada: {
  vertices: readonly Punto[];
  /** El bastidor circular (o el rectángulo redondeado del aro 28). Se ignora
   *  cuando se manda `area`: un logotipo se mide con UNA de las dos reglas,
   *  nunca con las dos (`UscManualMedidas.cs:66-77` — Impreso y Vinil miden
   *  con Área; los demás seis tipos, con Aro). Por eso queda opcional: quien
   *  ya sabe que su logotipo es Impreso o Vinil no tiene que inventarse un
   *  aro para poder llamar a esta función. */
  aro?: number;
  /** El recuadro de medida para Impreso (3) y Vinil (8). Viene de
   *  `areasDeTipoLogotipo()` en `limites-bordado.ts` (o de `areaMinimaDeTipo`
   *  en `area-de-medida.ts`, que ya elige el más chico que sirve). Si se da,
   *  manda sobre `aro` y el encaje sigue el camino de área. */
  area?: AreaDeMedida;
  /** El catálogo completo de áreas de ese tipo, solo para poder decir "con un
   *  área más grande sí cabe" cuando el encaje resulta imposible — la misma
   *  idea que `aroMinimoPara` en el mensaje del camino de aro. Opcional: sin
   *  él el mensaje declara el problema igual, solo que sin la salida. */
  areasDelCatalogo?: readonly AreaDeMedida[];
  /** El tope de la posición elegida, si hay. De `maximoDe()` en ajuste-logo.ts. */
  maximo?: Maximo | null;
  /** Medida mínima en cm por debajo de la cual el bordado deja de ser legible.
   *  Si el encogimiento la cruza, es `imposible`, no un encaje silencioso. */
  minimoCm?: number;
}): Encaje {
  // `area` se renombra al desestructurar porque más abajo, en el camino de
  // aro, ya existe una variable local `area` con otro significado por
  // completo (el área en PÍXELES del círculo del aro, de `areaDelAro`). Son
  // dos conceptos distintos que comparten nombre por casualidad del español;
  // aquí se separan para que TypeScript no los confunda.
  const {
    vertices,
    aro,
    area: areaElegida,
    areasDelCatalogo = [],
    maximo = null,
    minimoCm,
  } = entrada;

  if (vertices.length < 3)
    return encajeImposiblePorEntrada(
      `El contorno tiene ${vertices.length} punto${vertices.length === 1 ? "" : "s"}: hacen falta al menos 3 para cerrar una figura que se pueda encajar.`,
    );

  /* Impreso y Vinil no tienen aro que montar: si se dio un área, es esa regla
   * la que aplica, sin importar si además llegó un `aro` (se ignora a
   * propósito, no se combinan las dos medidas). */
  if (areaElegida)
    return encajarEnElArea({ vertices, area: areaElegida, areasDelCatalogo, maximo, minimoCm });

  if (aro == null)
    return encajeImposiblePorEntrada(
      "Hace falta un aro o un área para poder encajar el logotipo, y no llegó ninguno de los dos.",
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

  /* ── 3. Se escala alrededor del CENTRO de la caja (regla 5). Sin
   * encogimiento no hace falta tocar nada. */
  const verticesFinales: Punto[] = escalarAlrededorDelCentro(vertices, caja, factor);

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

/* ── El camino de ÁREA · Impreso (3) y Vinil (8) ─────────────────────────── */

/** El mismo encaje, para un logotipo que se mide contra un RECUADRO en vez de
 *  un aro (`UscManualMedidas.cs:66-77`: Impreso y Vinil usan `Área`, no
 *  `Aro`). La diferencia con `encajarEnElAro` es exactamente una: un recuadro
 *  no tiene diagonal que valga como límite. Ancho y alto se comparan cada
 *  uno contra su propio lado del área — lo mismo que ya hace el bloque del
 *  aro 28 (que tampoco es redondo) unas líneas arriba, aplicado aquí siempre,
 *  porque un área NUNCA es redonda.
 *
 *  No se llama directamente desde fuera de este módulo: `encajarEnElAro` la
 *  invoca cuando recibe `area`, para que quien ya tiene su logotipo
 *  clasificado como Impreso o Vinil use la misma función de siempre sin tener
 *  que acordarse de cuál de las dos internamente le toca. */
function encajarEnElArea(entrada: {
  vertices: readonly Punto[];
  area: AreaDeMedida;
  areasDelCatalogo: readonly AreaDeMedida[];
  maximo: Maximo | null;
  minimoCm?: number | undefined;
}): Encaje {
  const { vertices, area, areasDelCatalogo, maximo, minimoCm } = entrada;

  const holgura = holguraDeArea(area);
  if (!holgura)
    return encajeImposiblePorEntrada(
      `El área de ${area.ancho}×${area.alto} cm no tiene un ancho válido: no se puede calcular la escala de píxeles a centímetros (evidencia: ManualMedidasEditor.cs:2870-2888).`,
    );

  const caja = cajaDe(vertices)!; // ya se validó que hay al menos 3 vértices.

  /* ── 1. Cuánto pide encoger el área, en centímetros SIN truncar. Mismo
   * motivo que en el camino de aro: truncar aquí movería el vértice a un
   * lugar que ya no corresponde a la fracción real que hace falta reducir. */
  const anchoCmCrudo = caja.ancho / holgura;
  const altoCmCrudo = caja.alto / holgura;

  // Un recuadro no es un círculo: ANCHO y ALTO se juzgan cada uno contra su
  // propio lado del área, nunca contra la diagonal.
  const porAnchoArea = anchoCmCrudo > area.ancho ? area.ancho / anchoCmCrudo : 1;
  const porAltoArea = altoCmCrudo > area.alto ? area.alto / altoCmCrudo : 1;
  const factorArea = Math.min(porAnchoArea, porAltoArea);

  // El tope de la posición se juzga exactamente igual que en el camino de
  // aro: por diámetro si esa posición en particular controla por aro, por
  // ancho y alto sueltos si no. Sin dato no se inventa un tope: se deja en 1.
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

  /* ── 2. El factor final es el mínimo de todos los topes. Nunca agranda.
   *
   * `capadoPor` es de uso interno de esta función, para armar el texto de
   * `nota` e `imposible` ("el área de 20×20 cm" en vez de "el aro de..."). El
   * campo `tope` que de verdad se devuelve usa el literal `"aro"` para este
   * caso — ver el comentario de `Encaje.tope`. */
  const factor = Math.min(1, factorArea, factorPosicion);
  const capadoPor: "area" | "posicion" | null =
    factor >= 1 ? null : factorArea <= factorPosicion ? "area" : "posicion";
  const tope: "aro" | "posicion" | null = capadoPor === "area" ? "aro" : capadoPor;

  /* ── 3. Se escala alrededor del CENTRO de la caja, igual que en el camino
   * de aro (regla 5, función compartida). */
  const verticesFinales = escalarAlrededorDelCentro(vertices, caja, factor);

  /* ── 4. La medida final sale de MEDIR los vértices ya escalados con la
   * misma fórmula del ERP para área, no de multiplicar la medida anterior por
   * el factor (regla 6: el ERP trunca a un decimal y las dos cuentas no
   * siempre coinciden). */
  const cajaFinal = cajaDe(verticesFinales)!;
  const medida = medidasEnCmDeArea(area, cajaFinal.ancho, cajaFinal.alto)!; // holgura ya se validó arriba.

  /* ── 5. ¿El encogimiento cruzó el mínimo legible? Ahí no hay encaje
   * posible: se dice el problema y, junto con él, qué SÍ lo admitiría. */
  let imposible: string | null = null;
  if (factor < 1 && minimoCm != null && (medida.anchoCm < minimoCm || medida.altoCm < minimoCm)) {
    let salida: string;
    if (capadoPor === "area") {
      const areaQueSirve = areaMinimaPara(anchoCmCrudo, altoCmCrudo, areasDelCatalogo);
      salida = areaQueSirve
        ? `Con un área de ${areaQueSirve.ancho}×${areaQueSirve.alto} cm cabe sin reducirlo tanto.`
        : areasDelCatalogo.length > 0
          ? `Ni el área más grande del catálogo de este tipo alcanza: hay que achicar el arte antes de subirlo, o dividirlo en varias piezas.`
          : `Hay que escoger una posición que permita un área más grande, o achicar el arte antes de subirlo.`;
    } else {
      salida = `Hace falta una posición con más espacio que ${describirMaximo(maximo!)}.`;
    }
    imposible = `El logotipo no cabe en ${nombrarTopeArea(capadoPor!, area, maximo)} sin quedar por debajo de ${minimoCm} cm, que es la medida mínima legible: al ${Math.round(factor * 100)} % quedaría en ${medida.anchoCm} × ${medida.altoCm} cm. ${salida}`;
  }

  /* ── 6. La nota de bitácora, con cifras reales, solo cuando de verdad se
   * tocó algo y sí se pudo resolver. */
  const nota =
    imposible == null && factor < 1
      ? `Se redujo al ${Math.round(factor * 100)} % para que quepa en ${nombrarTopeArea(capadoPor!, area, maximo)}: queda en ${medida.anchoCm} × ${medida.altoCm} cm.`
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
