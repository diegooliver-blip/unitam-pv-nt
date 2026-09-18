import { aroConocido, motivoAroDesconocido, truncarUnDecimal } from "@/lib/medidas-aro";

/* EL ESLABÓN QUE FALTABA · confirmar cómo queda el logo dentro del bastidor.
 *
 * `logo-imagen.ts` ya entrega el arte RECORTADO (`Resultado.lista.png`, fondo
 * transparente, margen cero) y su medida real en centímetros
 * (`Resultado.anchoCm` / `Resultado.altoCm`), calculada con `holguraDeAro`
 * sobre el contorno ya encajado. Lo que no existía era el paso donde una
 * persona decide, a ojo y con el dedo, CÓMO queda ese arte dentro del círculo
 * del bastidor antes de mandarlo a bordar: cuánto zoom, en qué posición, y un
 * gesto explícito que diga "así se corta, ya está".
 *
 * ESTE MÓDULO NO MIDE DESDE PÍXELES CRUDOS. La conversión px→cm real ya la
 * hizo `medidasDe` (que usa `holguraDeAro`) adentro de `ajustarLogotipo`, y
 * viaja en `Resultado.anchoCm`/`altoCm`. Repetirla aquí sobre los píxeles del
 * PNG de salida (`lista.ancho`/`lista.alto`) sería el mismo error que ya
 * quedó documentado en `logo-imagen.ts`: ese PNG NO vive en el lienzo de
 * medición de 350 px (`LADO_DEL_ERP`), vive en su resolución de salida
 * (`LADO_MAXIMO_DEL_ARTE`, hasta 4000 px) — convertirlo con la holgura del aro
 * inventaría una medida falsa. Por eso este módulo recibe la medida YA
 * calculada, a escala 1, y de ahí en adelante solo multiplica y compara.
 *
 * MÓDULO PURO. Sin React, sin DOM, sin canvas: solo aritmética. El componente
 * `CorteEnElAro.tsx` es el único que sabe de punteros, pellizcos y pantalla;
 * aquí vive la regla de negocio, para poder probarla con números en Node.
 */

/* ── 1. El encuadre: lo único que el usuario decide ──────────────────────── */

/** Tamaño real del arte a escala 1 — el que ya midió el pipeline. */
export type TamanoArte = {
  anchoCm: number;
  altoCm: number;
};

/** Cuánto se agrandó (o achicó) el arte, y a dónde se corrió su centro
 *  respecto del centro del aro. Los dos en las mismas unidades que el arte:
 *  centímetros reales, NUNCA píxeles de pantalla — así la regla de si cabe no
 *  depende de a qué tamaño esté dibujado el aro en este momento en la
 *  tablet. El componente es quien convierte de píxeles de dedo a
 *  centímetros, con `pxPorCm` de este mismo módulo. */
export type Encuadre = {
  /** 1 = el tamaño con el que llegó, ya encajado por el pipeline. */
  escala: number;
  desplazamientoXCm: number;
  desplazamientoYCm: number;
};

/** Nunca se puede achicar hasta desaparecer: por debajo de este piso el
 *  logotipo deja de ser un logotipo y se vuelve un punto. No es una regla del
 *  ERP —es cordura de interfaz—, así que se queda separada de los mínimos de
 *  legibilidad de bordado que sí son del ERP (`minimoCm` en `encajar.ts`). */
export const ESCALA_MINIMA = 0.1;

/** El encuadre con el que arranca esta pantalla: el arte tal como lo dejó el
 *  pipeline, sin tocar. */
export function encuadreInicial(): Encuadre {
  return { escala: 1, desplazamientoXCm: 0, desplazamientoYCm: 0 };
}

/** El piso de la escala, para que ni el pellizco ni los botones manden el
 *  arte a un tamaño absurdo. No hay techo: agrandar de más es exactamente lo
 *  que hay que poder ver para entender que ya no cabe (regla 3 del encargo). */
export function clampEscala(escala: number): number {
  if (!Number.isFinite(escala) || escala < ESCALA_MINIMA) return ESCALA_MINIMA;
  return escala;
}

/** Aplica un factor de zoom (>1 agranda, <1 achica) al encuadre actual, sin
 *  tocar el desplazamiento. Es la única función que el componente llama
 *  desde los botones +/− y desde el pellizco: así la cuenta nunca se repite
 *  en dos lugares con dos redondeos distintos. */
export function aplicarZoom(encuadre: Encuadre, factor: number): Encuadre {
  if (!Number.isFinite(factor) || factor <= 0) return encuadre;
  return { ...encuadre, escala: clampEscala(encuadre.escala * factor) };
}

/** Corre el centro del arte dentro del aro. El desplazamiento es LIBRE: el
 *  aro no frena el dedo, solo dice después si lo que quedó se puede bordar
 *  (regla 3 del encargo: "se ve que se sale y se dice", no "no se deja
 *  mover"). */
export function aplicarArrastre(encuadre: Encuadre, deltaXCm: number, deltaYCm: number): Encuadre {
  return {
    ...encuadre,
    desplazamientoXCm: encuadre.desplazamientoXCm + deltaXCm,
    desplazamientoYCm: encuadre.desplazamientoYCm + deltaYCm,
  };
}

/* ── 2. La medida, recalculada al vuelo ───────────────────────────────────── */

/** El ancho y el alto que resultarían de este encuadre, en centímetros.
 *
 * TRUNCADO, NO REDONDEADO (`truncarUnDecimal`, la misma regla que usa todo el
 * resto del ERP): redondear hacia arriba le regalaría al logotipo una décima
 * que nadie pellizcó, y esa décima es justo la que después no entra en el
 * aro. El truncado es el ÚLTIMO paso, sobre el tamaño ya escalado — nunca se
 * trunca antes y se sigue calculando con el número cortado. */
export function medidaDelEncuadre(
  arte: TamanoArte,
  encuadre: Encuadre,
): { anchoCm: number; altoCm: number } {
  return {
    anchoCm: truncarUnDecimal(arte.anchoCm * encuadre.escala),
    altoCm: truncarUnDecimal(arte.altoCm * encuadre.escala),
  };
}

/* ── 3. El aro manda: cabe o no cabe ─────────────────────────────────────── */

/** La distancia del centro del aro a la esquina de la caja del arte que
 *  queda MÁS LEJOS. Es la generalización correcta de "la diagonal contra el
 *  diámetro" cuando el arte, además de escalarse, se corrió del centro: con
 *  el arte centrado (desplazamiento 0,0) esta cuenta da exactamente la mitad
 *  de la diagonal, que es la regla de siempre. Corrido, la esquina más lejana
 *  ya no es necesariamente la misma para las cuatro, así que se calcula
 *  directo en vez de asumir cuál es. */
function distanciaEsquinaMasLejana(arte: TamanoArte, encuadre: Encuadre): number {
  const mitadAncho = (arte.anchoCm * encuadre.escala) / 2;
  const mitadAlto = (arte.altoCm * encuadre.escala) / 2;
  return Math.hypot(
    Math.abs(encuadre.desplazamientoXCm) + mitadAncho,
    Math.abs(encuadre.desplazamientoYCm) + mitadAlto,
  );
}

/** ¿El encuadre actual cabe dentro del círculo del aro? El aro redondo exige
 *  que quepa la CAJA COMPLETA, no solo el centro: por eso se compara la
 *  esquina más lejana contra el radio, no el ancho o el alto sueltos. */
export function cabeEnElAro(arte: TamanoArte, aroCm: number, encuadre: Encuadre): boolean {
  if (!aroConocido(aroCm)) return false;
  if (arte.anchoCm <= 0 || arte.altoCm <= 0) return false;
  // Épsilon para que un encuadre que cae EXACTO en el borde, por ruido
  // binario, no se declare "no cabe" por una diezmillonésima de centímetro.
  return distanciaEsquinaMasLejana(arte, encuadre) <= aroCm / 2 + 1e-9;
}

/** La escala más grande que, con el desplazamiento ACTUAL, todavía cabe en el
 *  aro. Sirve para que la interfaz pueda decir "hasta aquí llega" sin tener
 *  que ir probando factores a tientas.
 *
 * LA CUENTA. La esquina más lejana, en función de la escala `s`, es
 * `hipot(|dx| + anchoCm·s/2, |dy| + altoCm·s/2)`. Igualarla al radio y
 * despejar `s` es una ecuación de segundo grado:
 *
 *   (anchoCm²/4 + altoCm²/4)·s² + (|dx|·anchoCm + |dy|·altoCm)·s
 *     + (dx² + dy² − radio²) = 0
 *
 * y la escala máxima es la raíz positiva. Con el arte centrado (dx = dy = 0)
 * esto se reduce a `radio / (diagonal/2)` = `aroCm / diagonalDelArte`, que es
 * la misma regla de siempre escrita distinto. */
export function escalaMaximaQueCabe(
  arte: TamanoArte,
  aroCm: number,
  encuadre: Pick<Encuadre, "desplazamientoXCm" | "desplazamientoYCm">,
): number {
  if (!aroConocido(aroCm) || arte.anchoCm <= 0 || arte.altoCm <= 0) return 0;

  const mitadAnchoBase = arte.anchoCm / 2;
  const mitadAltoBase = arte.altoCm / 2;
  const dx = Math.abs(encuadre.desplazamientoXCm);
  const dy = Math.abs(encuadre.desplazamientoYCm);
  const radio = aroCm / 2;

  const a = mitadAnchoBase * mitadAnchoBase + mitadAltoBase * mitadAltoBase;
  const b = 2 * (dx * mitadAnchoBase + dy * mitadAltoBase);
  const c = dx * dx + dy * dy - radio * radio;

  const discriminante = b * b - 4 * a * c;
  // Discriminante negativo: ni con el arte reducido a un punto cabe el
  // desplazamiento actual. No hay escala positiva que sirva.
  if (discriminante < 0) return 0;

  const raiz = Math.sqrt(discriminante);
  const escala = (-b + raiz) / (2 * a);
  return Math.max(0, escala);
}

/** Por qué NO cabe, en el idioma del mostrador — o `null` si sí cabe. Es el
 *  placeholder honesto: nunca se deja un "no se puede" en silencio. */
export function motivoNoCabe(arte: TamanoArte, aroCm: number, encuadre: Encuadre): string | null {
  if (!aroConocido(aroCm)) return motivoAroDesconocido(aroCm);
  if (arte.anchoCm <= 0 || arte.altoCm <= 0) {
    return "El arte no tiene una medida válida: no hay nada que encuadrar en el aro.";
  }
  if (cabeEnElAro(arte, aroCm, encuadre)) return null;

  const medida = medidaDelEncuadre(arte, encuadre);
  const excesoCm = distanciaEsquinaMasLejana(arte, encuadre) - aroCm / 2;
  return (
    `El logotipo se sale del aro de ${aroCm} cm: a ${medida.anchoCm} × ${medida.altoCm} cm y en esta ` +
    `posición se pasa del borde del bastidor por unos ${truncarUnDecimal(Math.max(excesoCm, 0))} cm. ` +
    `Hay que achicarlo o volver a centrarlo antes de confirmar el corte.`
  );
}

/* ── 4. El gesto explícito de confirmación ───────────────────────────────── */

/** El contrato con lo que sigue: qué escala, qué desplazamiento y qué medida
 *  quedaron. A partir de aquí, esta es la imagen recortada por los puntos
 *  delimitados que recibe el estilo de bordado y la previsualización en la
 *  prenda. */
export type EncuadreConfirmado = {
  escala: number;
  desplazamientoXCm: number;
  desplazamientoYCm: number;
  anchoCm: number;
  altoCm: number;
};

export type ResultadoDelCorte =
  | { readonly ok: true; readonly encuadre: EncuadreConfirmado }
  | { readonly ok: false; readonly motivo: string };

/** Confirma el corte, o dice por qué no se puede. Nunca entrega un encuadre
 *  que no se pueda bordar en silencio (regla 3 y placeholder honesto): si el
 *  arte se sale del aro, `ok` es `false` y el motivo trae cifras reales, no
 *  una negativa genérica. */
export function confirmarCorte(
  arte: TamanoArte,
  aroCm: number,
  encuadre: Encuadre,
): ResultadoDelCorte {
  if (!Number.isFinite(encuadre.escala) || encuadre.escala <= 0) {
    return { ok: false, motivo: "La escala del encuadre no es válida." };
  }
  const motivo = motivoNoCabe(arte, aroCm, encuadre);
  if (motivo) return { ok: false, motivo };

  const medida = medidaDelEncuadre(arte, encuadre);
  return {
    ok: true,
    encuadre: {
      escala: encuadre.escala,
      desplazamientoXCm: encuadre.desplazamientoXCm,
      desplazamientoYCm: encuadre.desplazamientoYCm,
      anchoCm: medida.anchoCm,
      altoCm: medida.altoCm,
    },
  };
}

/* ── 5. El puente a píxeles, para quien dibuja ───────────────────────────── */

/** Cuántos píxeles de pantalla vale un centímetro, dado el lado del lienzo
 *  cuadrado donde se dibuja el aro y qué fracción de ese lienzo debe ocupar
 *  el diámetro del aro (con margen alrededor, para que el círculo no toque el
 *  borde). Es la misma idea que ya usa `PreviaDelAro` (`pxPorCm = (LADO *
 *  0.86) / mayor`), aquí aislada y con nombre propio para que el componente
 *  de corte no reinvente su propia conversión — y para que se pueda probar
 *  sin levantar un DOM. */
export function pxPorCm(aroCm: number, ladoLienzoPx: number, margen = 0.88): number {
  if (aroCm <= 0 || ladoLienzoPx <= 0) return 0;
  return (ladoLienzoPx * margen) / aroCm;
}
