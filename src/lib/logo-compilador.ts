import { holguraDeAro, truncarUnDecimal } from "@/lib/medidas-aro";

/** El DIÁMETRO del aro, en centímetros.
 *
 * Son cinco y el catálogo los trae escritos a mano en el propio procedimiento
 * del servidor: `spu_MedidasAros_Lkp` hace
 * `insert into #TmpAros(Aro) values(5.5),(8.5),(11),(13),(28)`. No es una tabla
 * que alguien pueda ampliar sin tocar código.
 *
 * La unidad es centímetro, no pulgada: el ERP dibuja el círculo con
 * `aro × HolguraAro()` píxeles (`ManualMedidasEditor.cs:1396-1420`) y la
 * holgura es píxeles POR CENTÍMETRO, así que el número es el diámetro en cm.
 * El comentario del autor lo dice con todas sus letras: "formula para obtener
 * el circulo de 5.5 de diametro" con `26 = cm*px` (`:1388-1391`) — ese 26 es un
 * resto de una versión vieja y no coincide con la tabla vigente, pero la unidad
 * sí. */
export type Aro = number;

/* El compilador de logotipos · Fase 2, prototipo aislado.
 *
 * QUÉ ES. El cliente entrega una imagen cualquiera desde su celular. El ERP
 * consume una cosa muy concreta: un JPG opaco, un polígono de contorno en
 * píxeles, un ancho y un alto en centímetros truncados a un decimal, un
 * IdTamaño derivado, y una lista de hilos del catálogo. Este módulo es la
 * traducción entre las dos cosas — igual que un compilador traduce código
 * humano a algo que una máquina ejecuta.
 *
 * TODO LO DE AQUÍ SALE DEL CÓDIGO DEL ERP, con su evidencia. Lo que no se pudo
 * confirmar está marcado PENDIENTE DE CONFIRMAR y no se rellena a ojo: una
 * medida inventada se ve razonable y manda mal una prenda a bordar.
 * Ver conocimiento/logotipo/00-REPORTE.md.
 *
 * ESTE MÓDULO ES PURO. Sin React, sin canvas, sin red. Lo que necesita píxeles
 * los recibe ya leídos, para que todo lo de aquí se pueda probar sin navegador.
 */

/* ── 1. El tamaño se deriva, no se captura ───────────────────────────────── */

/** Los tipos de logotipo del ERP que cambian los umbrales.
 *  Confirmados: 3=Impreso, 8=Vinil. Los bordados son 1, 2, 5 y 7
 *  (`EditorPedido.cs:3049`). 4=Parche, 5=Gorra, 6=Pin. */
export type TipoLogotipo = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** `IdTamaño` tal como lo maneja el ERP. El número NO sigue el orden natural:
 *  4 es el más chico y 1 el más grande. */
export type IdTamano = 1 | 2 | 3 | 4;

export const NOMBRE_ID_TAMANO: Record<IdTamano, string> = {
  4: "Chico",
  3: "Mediano",
  2: "Grande",
  1: "Extra Grande",
};

const ES_BORDADO = (t: TipoLogotipo): boolean => t === 1 || t === 2 || t === 5 || t === 7;

/** `CalculaTamanoLogotipo` · `ManualMedidasEditor.cs:1828-1899`.
 *
 * Trabaja sobre `max(ancho, alto)` y cambia de umbral según el tipo. Devuelve
 * null cuando la combinación no cae en ningún rango del ERP — que es un caso
 * real, no un error nuestro: el código del ERP tampoco asigna nada ahí.
 *
 * Los rangos coinciden clavo con clavo con las descripciones del catálogo real
 * (`VINRCH … 13X13`, `VINR0G … 27X22`, `LG006B … 38X58`), que es una fuente
 * independiente y por eso da confianza. */
export function derivarTamano(
  anchoCm: number,
  altoCm: number,
  tipo: TipoLogotipo,
): IdTamano | null {
  const mayor = Math.max(anchoCm, altoCm);
  if (!(mayor > 0)) return null;

  if (ES_BORDADO(tipo)) {
    // Tres `if` encadenados en el ERP, no `else if`: el último que cumple gana.
    // El resultado neto es equivalente a mayor <= 13 → Chico.
    if (mayor <= 13) return 4;
    if (mayor <= 20) return 3;
    return 2;
  }

  if (tipo === 3) {
    if (mayor <= 13) return 4;
    if (mayor <= 20) return 3;
    if (
      (anchoCm > 20 && anchoCm <= 36 && mayor <= 36) ||
      (altoCm > 20 && altoCm <= 38 && mayor <= 38)
    )
      return 2;
    if (
      (anchoCm > 36 && anchoCm <= 38 && mayor <= 38) ||
      (altoCm > 38 && altoCm <= 58 && mayor <= 58)
    )
      return 1;
    return null;
  }

  if (tipo === 8) {
    if (mayor <= 13) return 4;
    if (mayor <= 20) return 3;
    if (
      (anchoCm > 20 && anchoCm <= 27 && mayor <= 27) ||
      (altoCm > 20 && altoCm <= 22 && mayor <= 22)
    )
      return 2;
    /* El Extra Grande de vinil está COMENTADO en `CalculaTamanoLogotipo`
     * (`:1884`) pero sí se valida a mano en la pantalla
     * (`AccionesLogotipos.cs:2982-3005` y `:3092-3115`): ancho > 27 y <= 60,
     * alto > 0 y <= 2.54. El 2.54 es una pulgada, y la clave real lo confirma:
     * `VINIREG — VINIL REFLEJANTE EXTRA GRANDE 1 PULG X 60CM MAX`. */
    if (anchoCm > 27 && anchoCm <= 60 && altoCm > 0 && altoCm <= 2.54) return 1;
    return null;
  }

  /* Tipos fuera de {1,2,3,5,7,8}: el ERP NO deriva, el tamaño se captura
   * (`AccionesLogotipos.cs:3037-3073`). Devolver un tamaño aquí sería inventar
   * una decisión que allá toma una persona. */
  return null;
}

/* ── 2. El contorno ──────────────────────────────────────────────────────── */

export type Punto = { x: number; y: number };

/** Un segmento del contorno, tal como el ERP lo guarda: cada clic añade uno.
 *  `ManualMedidasEditor.cs:2193-2229`. */
export type Segmento = { ini: Punto; fin: Punto };

/** Convierte una lista de vértices en la lista de segmentos que espera el ERP.
 *
 * El polígono se CIERRA: el último segmento vuelve al primer vértice. En el ERP
 * el cierre lo detecta la cercanía al primer punto (±8 px); aquí, como lo
 * generamos nosotros, se cierra de oficio y no se deja a la suerte del pulso. */
export function segmentosDe(vertices: readonly Punto[]): Segmento[] {
  if (vertices.length < 3) return [];
  const out: Segmento[] = [];
  for (let i = 0; i < vertices.length; i += 1) {
    const ini = vertices[i]!;
    const fin = vertices[(i + 1) % vertices.length]!;
    out.push({ ini, fin });
  }
  return out;
}

/** La caja que encierra el contorno. Es lo que el botón *Recortar* del ERP
 *  aplica a la imagen (`ManualMedidasEditor.cs:2495-2522`): el polígono se marca
 *  con precisión y la imagen se recorta al rectángulo. */
export function cajaDe(vertices: readonly Punto[]): {
  x: number;
  y: number;
  ancho: number;
  alto: number;
} | null {
  if (vertices.length === 0) return null;
  const xs = vertices.map((p) => p.x);
  const ys = vertices.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, ancho: Math.max(...xs) - x, alto: Math.max(...ys) - y };
}

/** Ancho y alto en centímetros, con la fórmula del ERP.
 *
 * `medida = (coordenada final − coordenada inicial) / holgura(aro)`, **truncado**
 * a un decimal, no redondeado (`ManualMedidasEditor.cs:1335-1347`, `:1760-1779`).
 * Devuelve null si el aro no es uno de los cinco: allá eso da holgura 0 y una
 * división entre cero; aquí se dice que no se puede calcular. */
export function medidasDe(
  vertices: readonly Punto[],
  aro: Aro,
): { anchoCm: number; altoCm: number } | null {
  const caja = cajaDe(vertices);
  const holgura = holguraDeAro(aro);
  if (!caja || !holgura) return null;
  return {
    anchoCm: truncarUnDecimal(caja.ancho / holgura),
    altoCm: truncarUnDecimal(caja.alto / holgura),
  };
}

/** El diámetro del círculo del aro, en píxeles del lienzo.
 *
 * ESTE ES EL DATO QUE DISUELVE EL PROBLEMA DEL LIENZO. El ERP dibuja el aro con
 * `aro × holgura` píxeles, así que el límite geométrico se calcula solo y no
 * hace falta saber de qué tamaño es la ventana del ERP. */
export function diametroDelAroPx(aro: Aro): number | null {
  const holgura = holguraDeAro(aro);
  return holgura ? aro * holgura : null;
}

/** El área útil del aro, en píxeles.
 *
 * CUATRO SON CÍRCULOS Y UNO NO. El de 28 el ERP no lo dibuja redondo: usa un
 * rectángulo redondeado de `aro × holgura` de ancho por `(aro − 1) × holgura`
 * de alto (`ManualMedidasEditor.cs:1424-1429`). Es el bastidor de gorra, que es
 * alargado. Tratarlo como círculo rechazaría logotipos que allá sí caben. */
export function areaDelAro(aro: Aro): { ancho: number; alto: number; redondo: boolean } | null {
  const holgura = holguraDeAro(aro);
  if (!holgura) return null;
  if (aro === 28) return { ancho: aro * holgura, alto: (aro - 1) * holgura, redondo: false };
  return { ancho: aro * holgura, alto: aro * holgura, redondo: true };
}

/** ¿Cabe este contorno dentro del aro? El ERP valida cada vértice contra el
 *  contorno del aro y un solo punto fuera bloquea el guardado. */
export function cabeEnElAro(vertices: readonly Punto[], aro: Aro): boolean {
  const caja = cajaDe(vertices);
  const area = areaDelAro(aro);
  if (!caja || !area) return false;
  // En un círculo lo que tiene que caber es la DIAGONAL de la caja; en el
  // rectángulo redondeado, cada lado por separado.
  if (area.redondo) return Math.hypot(caja.ancho, caja.alto) <= area.ancho;
  return caja.ancho <= area.ancho && caja.alto <= area.alto;
}

/** LA INVERSA, y es la razón por la que generamos en vez de interpretar.
 *
 * Dada una medida en centímetros y un aro, cuántos píxeles hay que separar los
 * puntos. Con esto emitimos coordenadas que producen EXACTAMENTE la medida que
 * queremos, en vez de medir lo que salga. */
export function pixelesParaCm(cm: number, aro: Aro): number | null {
  const holgura = holguraDeAro(aro);
  return holgura ? Math.round(cm * holgura) : null;
}

/** El aro más chico en el que cabe una medida. Devuelve null si no cabe en
 *  ninguno: el tope real es 28. */
export function aroMinimoPara(anchoCm: number, altoCm: number, aros: readonly Aro[]): Aro | null {
  const diagonal = Math.hypot(anchoCm, altoCm);
  const ordenados = [...aros].sort((a, b) => a - b);
  return ordenados.find((a) => a >= diagonal) ?? null;
}

/* ── 3. El XML del contorno ──────────────────────────────────────────────── */

/** `spu_pvuPuntContornoImgLogo_Ins(pPartidas, pCveLogotipo)`.
 *
 * Un `<Partida>` POR SEGMENTO, con siete atributos. Las coordenadas son enteros.
 * Cada vértice viaja dos veces (como fin de un segmento y como inicio del
 * siguiente): así está hecho allá y así se manda.
 *
 * El procedimiento BORRA el contorno anterior antes de insertar, así que esto
 * reemplaza, no acumula. */
export function xmlDeContorno(
  segmentos: readonly Segmento[],
  logotipo: string,
  aro: Aro,
  usuario: string,
): string {
  const partidas = segmentos
    .map(
      (s) =>
        `<Partida LinIniX="${Math.round(s.ini.x)}" LinIniY="${Math.round(s.ini.y)}"` +
        ` LinFinX="${Math.round(s.fin.x)}" LinFinY="${Math.round(s.fin.y)}"` +
        ` Aro="${aro}" Logotipo="${escapar(logotipo)}" Usuario="${escapar(usuario)}"/>`,
    )
    .join("");
  return `<Partidas>${partidas}</Partidas>`;
}

const escapar = (v: string): string =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ── 4. Colores de hilo ──────────────────────────────────────────────────── */

export type Rgb = { r: number; g: number; b: number };

export type Hilo = { clave: string; nombre: string; rgb: string };

/** El ERP guarda el color como la cadena CSS `rgb(R, G, B)` decimal
 *  (`UscHilosEdit.cs:31`, parseo en `Hilos.cs:17-19`). Revienta con hexadecimal,
 *  así que aquí se devuelve null en vez de adivinar. */
export function leerRgb(css: string): Rgb | null {
  const m = /^\s*rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)\s*$/i.exec(css);
  if (!m) return null;
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (r > 255 || g > 255 || b > 255) return null;
  return { r, g, b };
}

/** `ColorHilo.RGBDistance` · distancia euclidiana en RGB CRUDO.
 *
 * No es un espacio perceptual y no debería serlo: la gracia es dar el mismo
 * resultado que el ERP, no uno mejor. Si algún día se quiere mejorar, se cambia
 * a sabiendas y se declara que ya no coincide. */
export const distanciaRgb = (a: Rgb, b: Rgb): number =>
  Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);

/** `ColorHilo.FindClosestColorByRGB` · el hilo más cercano del catálogo.
 *
 * Con el catálogo vacío devuelve null y quien llama tiene que decirlo en voz
 * alta. Nunca se inventa un hilo. */
export function hiloMasCercano(color: Rgb, catalogo: readonly Hilo[]): Hilo | null {
  let mejor: Hilo | null = null;
  let mejorD = Infinity;
  for (const h of catalogo) {
    const rgb = leerRgb(h.rgb);
    if (!rgb) continue;
    const d = distanciaRgb(color, rgb);
    if (d < mejorD) {
      mejorD = d;
      mejor = h;
    }
  }
  return mejor;
}

/** El tope real del ERP para la detección automática: entre 1 y 12, con 5 por
 *  omisión (`AccionesLogotipos.cs:3484`). */
export const HILOS_SUGERIDOS_POR_OMISION = 5;
export const HILOS_SUGERIDOS_MAX = 12;

/** `ImageColorDetector.GetColorPalette` · la paleta ya resuelta a hilos.
 *
 * Recibe la paleta YA extraída (por ColorThief, con `colorCount 255`,
 * `quality 10`, `ignoreWhite false`), la recorta a N, mapea cada color al hilo
 * más cercano y **quita los hilos repetidos** — dos colores distintos del arte
 * pueden caer en el mismo hilo, y eso es un hilo, no dos. */
export function hilosDePaleta(
  paleta: readonly Rgb[],
  cuantos: number,
  catalogo: readonly Hilo[],
): Hilo[] {
  const n = Math.min(Math.max(1, Math.trunc(cuantos)), HILOS_SUGERIDOS_MAX);
  const vistos = new Set<string>();
  const out: Hilo[] = [];
  for (const color of paleta.slice(0, n)) {
    const h = hiloMasCercano(color, catalogo);
    if (!h || vistos.has(h.rgb)) continue;
    vistos.add(h.rgb);
    out.push(h);
  }
  return out;
}

/* ── 5. El resultado, y qué tan seguros estamos ──────────────────────────── */

export type MotivoDeDuda = { id: string; que: string };

export type Compilacion = {
  /** Lo que se le manda al ERP. null en lo que no se pudo determinar: ningún
   *  campo sale con un valor plausible puesto por nosotros. */
  anchoCm: number | null;
  altoCm: number | null;
  idTamano: IdTamano | null;
  aro: Aro | null;
  segmentos: Segmento[];
  hilos: Hilo[];
  /** 0 a 1. Cuando baja del umbral, se pide ajuste manual. */
  confianza: number;
  dudas: MotivoDeDuda[];
};

/** Debajo de esto no se presenta como resuelto: se ofrece ajustar a mano. */
export const CONFIANZA_MINIMA = 0.6;

export const necesitaAjusteManual = (c: Compilacion): boolean => c.confianza < CONFIANZA_MINIMA;

/** Lo que se le dice a quien atiende, en una línea. */
export function veredicto(c: Compilacion): string {
  if (necesitaAjusteManual(c))
    return c.dudas[0]?.que ?? "No se pudo determinar el área del logotipo con seguridad.";
  if (c.anchoCm == null || c.altoCm == null) return "Falta la medida del logotipo.";
  return `Logotipo de ${c.anchoCm} × ${c.altoCm} cm${
    c.idTamano ? ` · ${NOMBRE_ID_TAMANO[c.idTamano]}` : ""
  }.`;
}
