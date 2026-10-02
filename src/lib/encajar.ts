import { aroMinimoPara, areaDelAro, cajaDe, medidasDe, type Punto } from "@/lib/logo-compilador";
import { AROS_CONOCIDOS, holguraDeAro, truncarUnDecimal } from "@/lib/medidas-aro";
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
 * Y TAMBIÉN AGRANDA (decisión de Diego, 2026-10-02, `conocimiento/negocio/
 * pendientes.md`, «Contestado por Diego»). No hay tamaño fijo de logotipo: la
 * POSICIÓN pone el tope (pecho, aro de 13 cm de diámetro; manga, 11; espalda,
 * la del ERP, aro 28 / tela 28×27) y el logotipo va SIEMPRE lo más grande
 * posible dentro de ese tope — si llegó chico, se agranda. Antes este módulo
 * nunca agrandaba, con el argumento de que un arte de baja resolución estirado
 * se ve borroso; ese riesgo no desaparece, así que no se calla: se mide
 * cuántos píxeles del ORIGEN quedan por centímetro bordado y, si son menos de
 * `PX_POR_CM_MINIMO_DE_ORIGEN`, se agranda igual y se AVISA
 * (`avisoDeResolucion`). Un SVG no tiene resolución que perder: no avisa.
 *
 * QUÉ NO HACE. No decide colores, hilos ni contorno: solo la escala. Y no toca
 * `encajar()` de `ajuste-logo.ts`, que es el validador del ERP sobre una
 * medida YA dada, no el que la escoge.
 *
 * MÓDULO PURO. Sin React, sin DOM, sin canvas: los vértices ya vienen leídos,
 * en píxeles del lienzo de trabajo, igual que en `logo-compilador.ts`. Corre en
 * Node porque no toca nada que dependa del navegador.
 */

/** Píxeles del ORIGEN por centímetro bordado por debajo de los cuales se
 *  avisa que el arte puede verse borroso. 30 px/cm ≈ 76 ppp.
 *
 *  CRITERIO PROPIO, NO DEL ERP (pendiente en `procedencia.ts`): la línea más
 *  fina que se borda es de 1 mm (`bordabilidad.json`), y en una foto
 *  comprimida hacen falta unos 3 px para resolver un milímetro sin que el
 *  borde se lo coma el ruido. 3 px/mm = 30 px/cm. Se ajusta cuando Bordados
 *  diga desde cuánto un arte sí les sirve. */
export const PX_POR_CM_MINIMO_DE_ORIGEN = 30;

export type Encaje = {
  /** 1 = no hizo falta tocarlo. <1 = se redujo. >1 = se agrandó para llenar
   *  el tope de su posición (decisión del 2026-10-02). */
  factor: number;
  /** Cuánto se agrandó y desde qué medida. null si no se agrandó. */
  agrandado: { porcentaje: number; deAnchoCm: number; deAltoCm: number } | null;
  /** Píxeles del arte ORIGINAL que quedan por centímetro bordado. null si el
   *  origen es vectorial (SVG) o si quien llama no dijo de qué tamaño era. */
  pxPorCmDeOrigen: number | null;
  /** Una línea para el mostrador cuando el origen no alcanza para esa medida
   *  (`pxPorCmDeOrigen < PX_POR_CM_MINIMO_DE_ORIGEN`). Se agranda igual. */
  avisoDeResolucion: string | null;
  /** El contorno ya encajado, en coordenadas del lienzo. */
  vertices: Punto[];
  anchoCm: number;
  altoCm: number;
  /** Qué topó la escala —al encoger o al agrandar—. null si no se tocó.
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
    agrandado: null,
    pxPorCmDeOrigen: null,
    avisoDeResolucion: null,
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
 *  `factor === 1` no toca nada: solo se copian los puntos; arriba de 1 crece
 *  desde la misma esquina, igual que abajo de 1 se encoge. */
function escalarAlrededorDelCentro(
  vertices: readonly Punto[],
  caja: { x: number; y: number; ancho: number; alto: number },
  factor: number,
): Punto[] {
  if (factor === 1) return vertices.map((p) => ({ ...p }));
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

/** El factor que pide el tope de la POSICIÓN, hacia arriba o hacia abajo:
 *  diámetro contra la diagonal si esa posición controla por aro, ancho y alto
 *  sueltos si no (regla 3). Sin dato no se inventa un tope: Infinity, para que
 *  el mínimo lo ponga el aro o el área. */
function factorDeLaPosicion(maximo: Maximo | null, anchoCm: number, altoCm: number): number {
  if (!maximo) return Infinity;
  if (maximo.modo === "diametro" && maximo.aroCm != null) {
    return maximo.aroCm / Math.hypot(anchoCm, altoCm);
  }
  if (maximo.modo === "ancho-y-alto") {
    const porAncho = maximo.anchoCm != null ? maximo.anchoCm / anchoCm : Infinity;
    const porAlto = maximo.altoCm != null ? maximo.altoCm / altoCm : Infinity;
    return Math.min(porAncho, porAlto);
  }
  return Infinity;
}

/** Al agrandar, el factor exacto deja la caja JUSTO en el borde del aro, y el
 *  redondeo binario puede pasarla una millonésima: `cabeEnElAro` (que compara
 *  con <=) la rechazaría. Se le quita una parte en un billón; `truncarUnDecimal`
 *  ya trata esa diferencia como ruido y la medida sale igual. */
function factorSeguro(factor: number): number {
  return factor > 1 ? factor * (1 - 1e-12) : factor;
}

/** Píxeles del origen por centímetro bordado, y el aviso si no alcanzan. */
function resolucionDelOrigen(
  pxDeOrigenPorPxDelLienzo: number | undefined,
  holgura: number,
  factor: number,
): { pxPorCmDeOrigen: number | null; avisoDeResolucion: string | null } {
  if (pxDeOrigenPorPxDelLienzo == null || !(pxDeOrigenPorPxDelLienzo > 0) || !(factor > 0))
    return { pxPorCmDeOrigen: null, avisoDeResolucion: null };
  const pxPorCmDeOrigen = (pxDeOrigenPorPxDelLienzo * holgura) / factor;
  const avisoDeResolucion =
    pxPorCmDeOrigen < PX_POR_CM_MINIMO_DE_ORIGEN
      ? `El arte llegó con poca resolución para este tamaño (${Math.round(pxPorCmDeOrigen)} px por cm; se recomiendan al menos ${PX_POR_CM_MINIMO_DE_ORIGEN}): se agrandó igual, pero puede verse borroso al bordar. Si el cliente tiene el archivo original o uno más grande, pídeselo.`
      : null;
  return { pxPorCmDeOrigen, avisoDeResolucion };
}

/** El dato de cuánto se agrandó, con la medida de la que partió. */
function agrandadoDe(
  factor: number,
  anchoCmCrudo: number,
  altoCmCrudo: number,
): Encaje["agrandado"] {
  return factor > 1
    ? {
        porcentaje: Math.round(factor * 100),
        deAnchoCm: truncarUnDecimal(anchoCmCrudo),
        deAltoCm: truncarUnDecimal(altoCmCrudo),
      }
    : null;
}

/** La línea de bitácora: dice si se redujo o se agrandó, y hasta dónde. */
function notaDeEscala(
  factor: number,
  donde: string,
  anchoCm: number,
  altoCm: number,
): string | null {
  if (factor === 1) return null;
  return factor < 1
    ? `Se redujo al ${Math.round(factor * 100)} % para que quepa en ${donde}: queda en ${anchoCm} × ${altoCm} cm.`
    : `Se agrandó al ${Math.round(factor * 100)} % para llenar ${donde}: queda en ${anchoCm} × ${altoCm} cm.`;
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
   *  Si la medida final la cruza —aun ya llevada al máximo—, es `imposible`,
   *  no un encaje silencioso. */
  minimoCm?: number;
  /** Cuántos píxeles del archivo ORIGINAL hay en cada píxel del lienzo de
   *  trabajo (= 1 / escala de `logo-imagen.ts`). Solo para medir la
   *  resolución que queda al agrandar. No se manda si el origen es SVG. */
  pxDeOrigenPorPxDelLienzo?: number;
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
    pxDeOrigenPorPxDelLienzo,
  } = entrada;

  if (vertices.length < 3)
    return encajeImposiblePorEntrada(
      `El contorno tiene ${vertices.length} punto${vertices.length === 1 ? "" : "s"}: hacen falta al menos 3 para cerrar una figura que se pueda encajar.`,
    );

  /* Impreso y Vinil no tienen aro que montar: si se dio un área, es esa regla
   * la que aplica, sin importar si además llegó un `aro` (se ignora a
   * propósito, no se combinan las dos medidas). */
  if (areaElegida)
    return encajarEnElArea({
      vertices,
      area: areaElegida,
      areasDelCatalogo,
      maximo,
      minimoCm,
      pxDeOrigenPorPxDelLienzo,
    });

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

  /* ── 1. Cuánto pide escalar cada tope, en centímetros SIN truncar ────────
   * Truncar aquí y escalar con ese número movería el vértice a un lugar que ya
   * no corresponde a la fracción real que hace falta reducir: el truncado es
   * el ÚLTIMO paso (regla 6), nunca un insumo del cálculo. */
  const anchoCmCrudo = caja.ancho / holgura;
  const altoCmCrudo = caja.alto / holgura;

  // El aro redondo restringe la DIAGONAL de la caja contra el diámetro; el
  // rectángulo redondeado del aro 28 restringe ancho y alto por separado.
  // `areaDelAro` ya distingue cuál de los dos es (regla 2).
  // Ya no se pregunta "¿se pasa?": el factor es el que deja la caja JUSTO en
  // el borde, sea mayor o menor que 1. Una caja de ancho o alto cero (una
  // línea) da Infinity en ese eje y el otro manda.
  const factorAro = area.redondo
    ? area.ancho / Math.hypot(caja.ancho, caja.alto)
    : Math.min(area.ancho / caja.ancho, area.alto / caja.alto);

  // El tope de la posición ya viene en centímetros (`maximoDe()`), así que se
  // compara en centímetros con el mismo criterio (regla 3).
  const factorPosicion = factorDeLaPosicion(maximo, anchoCmCrudo, altoCmCrudo);

  /* ── 2. El factor final es el mínimo de los topes, hacia arriba o hacia
   * abajo (regla 4, reescrita por la decisión del 2026-10-02: el logotipo va
   * lo más grande posible dentro del tope de su posición). Antes aquí había
   * un `Math.min(1, …)` que impedía agrandar; ya no. */
  const factorExacto = Math.min(factorAro, factorPosicion);
  const factor = Number.isFinite(factorExacto) ? factorSeguro(factorExacto) : 1;
  const tope: "aro" | "posicion" | null =
    factor === 1 ? null : factorAro <= factorPosicion ? "aro" : "posicion";

  /* ── 3. Se escala alrededor del CENTRO de la caja (regla 5). Con factor 1
   * no hace falta tocar nada. */
  const verticesFinales: Punto[] = escalarAlrededorDelCentro(vertices, caja, factor);

  /* ── 4. La medida final sale de MEDIR los vértices ya escalados con la misma
   * fórmula del ERP, no de multiplicar la medida anterior por el factor
   * (regla 6): el ERP trunca a un decimal y las dos cuentas no siempre
   * coinciden. */
  const medida = medidasDe(verticesFinales, aro)!; // aro ya se validó arriba.

  /* ── 5. ¿La medida final quedó bajo el mínimo legible? Se revisa SIEMPRE,
   * no solo al encoger: aun llevado al máximo de su tope, un arte muy
   * alargado puede quedar con un lado ilegible. Ahí no hay encaje posible: se
   * dice el problema y, junto con él, qué SÍ lo admitiría (regla 8). */
  let imposible: string | null = null;
  if (minimoCm != null && (medida.anchoCm < minimoCm || medida.altoCm < minimoCm)) {
    let salida: string;
    if (tope === "aro") {
      const aroQueSirve = aroMinimoPara(anchoCmCrudo, altoCmCrudo, AROS_CONOCIDOS);
      salida = aroQueSirve
        ? `Con un aro de ${aroQueSirve} cm cabe sin reducirlo tanto.`
        : `Ni el aro más grande que se conoce (${Math.max(...AROS_CONOCIDOS)} cm) alcanza: hay que achicar el arte antes de subirlo, o bordarlo en varias piezas.`;
    } else {
      salida = `Hace falta una posición con más espacio que ${describirMaximo(maximo!)}.`;
    }
    imposible = `El logotipo no cabe en ${nombrarTope(tope ?? "aro", aro, maximo)} sin quedar por debajo de ${minimoCm} cm, que es la medida mínima legible en bordado: al ${Math.round(factor * 100)} % quedaría en ${medida.anchoCm} × ${medida.altoCm} cm. ${salida}`;
  }

  /* ── 6. La nota de bitácora, con cifras reales, solo cuando de verdad se
   * tocó algo y sí se pudo resolver (regla 7). */
  const nota =
    imposible == null
      ? notaDeEscala(factor, nombrarTope(tope ?? "aro", aro, maximo), medida.anchoCm, medida.altoCm)
      : null;

  return {
    factor,
    agrandado: agrandadoDe(factor, anchoCmCrudo, altoCmCrudo),
    ...resolucionDelOrigen(pxDeOrigenPorPxDelLienzo, holgura, factor),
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
  pxDeOrigenPorPxDelLienzo?: number | undefined;
}): Encaje {
  const { vertices, area, areasDelCatalogo, maximo, minimoCm, pxDeOrigenPorPxDelLienzo } = entrada;

  const holgura = holguraDeArea(area);
  if (!holgura)
    return encajeImposiblePorEntrada(
      `El área de ${area.ancho}×${area.alto} cm no tiene un ancho válido: no se puede calcular la escala de píxeles a centímetros (evidencia: ManualMedidasEditor.cs:2870-2888).`,
    );

  const caja = cajaDe(vertices)!; // ya se validó que hay al menos 3 vértices.

  /* ── 1. Cuánto pide escalar el área, en centímetros SIN truncar. Mismo
   * motivo que en el camino de aro: truncar aquí movería el vértice a un
   * lugar que ya no corresponde a la fracción real que hace falta reducir. */
  const anchoCmCrudo = caja.ancho / holgura;
  const altoCmCrudo = caja.alto / holgura;

  // Un recuadro no es un círculo: ANCHO y ALTO se juzgan cada uno contra su
  // propio lado del área, nunca contra la diagonal.
  const factorArea = Math.min(area.ancho / anchoCmCrudo, area.alto / altoCmCrudo);

  // El tope de la posición se juzga exactamente igual que en el camino de
  // aro: por diámetro si esa posición en particular controla por aro, por
  // ancho y alto sueltos si no. Sin dato: Infinity, y manda el área.
  const factorPosicion = factorDeLaPosicion(maximo, anchoCmCrudo, altoCmCrudo);

  /* ── 2. El factor final es el mínimo de todos los topes, hacia arriba o
   * hacia abajo (decisión del 2026-10-02: lo más grande que quepa).
   *
   * `capadoPor` es de uso interno de esta función, para armar el texto de
   * `nota` e `imposible` ("el área de 20×20 cm" en vez de "el aro de..."). El
   * campo `tope` que de verdad se devuelve usa el literal `"aro"` para este
   * caso — ver el comentario de `Encaje.tope`. */
  const factorExacto = Math.min(factorArea, factorPosicion);
  const factor = Number.isFinite(factorExacto) ? factorSeguro(factorExacto) : 1;
  const capadoPor: "area" | "posicion" | null =
    factor === 1 ? null : factorArea <= factorPosicion ? "area" : "posicion";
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

  /* ── 5. ¿La medida final quedó bajo el mínimo legible? Se revisa siempre,
   * igual que en el camino de aro. Ahí no hay encaje posible: se dice el
   * problema y, junto con él, qué SÍ lo admitiría. */
  let imposible: string | null = null;
  if (minimoCm != null && (medida.anchoCm < minimoCm || medida.altoCm < minimoCm)) {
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
    imposible = `El logotipo no cabe en ${nombrarTopeArea(capadoPor ?? "area", area, maximo)} sin quedar por debajo de ${minimoCm} cm, que es la medida mínima legible: al ${Math.round(factor * 100)} % quedaría en ${medida.anchoCm} × ${medida.altoCm} cm. ${salida}`;
  }

  /* ── 6. La nota de bitácora, con cifras reales, solo cuando de verdad se
   * tocó algo y sí se pudo resolver. */
  const nota =
    imposible == null
      ? notaDeEscala(
          factor,
          nombrarTopeArea(capadoPor ?? "area", area, maximo),
          medida.anchoCm,
          medida.altoCm,
        )
      : null;

  return {
    factor,
    agrandado: agrandadoDe(factor, anchoCmCrudo, altoCmCrudo),
    ...resolucionDelOrigen(pxDeOrigenPorPxDelLienzo, holgura, factor),
    vertices: verticesFinales,
    anchoCm: medida.anchoCm,
    altoCm: medida.altoCm,
    tope,
    nota,
    imposible,
  };
}
