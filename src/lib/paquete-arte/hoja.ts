/* La hoja de arte: UNA página que un digitalizador puede leer sin abrir nada.
 *
 * EL ORDEN DE ESTA HOJA ES LA REGLA, no una decisión de maquetación. Lo primero
 * que se ve son los PENDIENTES, en rojo, ANTES del logotipo. Quien va a bordar
 * tiene derecho a saber qué no está validado antes de mirar nada: si los hilos
 * salieron de un catálogo de prueba o la medida no se comprobó contra el ERP,
 * enterarse después de montar el aro es enterarse tarde. Una hoja que calla lo
 * que no sabe es peor que no tener hoja, porque se le cree.
 *
 * DESPUÉS, EL ARTE A TAMAÑO REAL, con regla en milímetros al lado: se puede
 * medir con un escalímetro sobre el papel y comprobar la medida declarada. Si
 * no cabe a tamaño real, la hoja lo dice con letras grandes en vez de encoger
 * el logotipo en silencio.
 *
 * Y AL FINAL, LO QUE ESTO NO HACE. Underlay, compensación de tirón, secuencia,
 * trims, texto chico, gorras. Va impreso en la hoja, no sólo en la
 * documentación, porque la hoja es lo único que llega hasta la máquina. */

import { fichaParaImprimir } from "@/lib/ficha-logotipo";
import type { PaqueteArte } from "@/lib/paquete-de-arte";
import type { EntregablesDelPaquete } from "@/lib/paquete-arte/entregable";
import { bytesDeDataUrl, decodificarPng } from "@/lib/paquete-arte/png";
import { DocumentoPdf, anchoDeTextoMm, type PaginaPdf } from "@/lib/paquete-arte/pdf";
import { leerSvg } from "@/lib/paquete-arte/raster";

export const ROJO = "#b11d1d";
export const GRIS = "#6b6b6b";
export const TINTA = "#111111";
export const LINEA = "#d9d9d9";

export const LO_QUE_NO_AUTOMATIZA = [
  "Underlay: no se genera. Lo decide el digitalizador según tela y densidad.",
  "Compensación de tirón: no se aplica. Depende de tela, entretela y máquina.",
  "Secuencia de bordado y trims: el orden de las capas del SVG es por área, NO es una secuencia de producción.",
  "Texto chico: las letras por debajo del mínimo se advierten, no se arreglan.",
  "Gorras: la lógica de gorra (dirección, arranque del centro, límites del campo) no está contemplada.",
  "Este paquete NO es un archivo de bordado terminado. Es el punto de partida que hoy se redibuja a mano.",
] as const;

export type TipoDeBloque =
  | "pendientes"
  | "identificacion"
  | "logotipo"
  | "entregables"
  | "hilos"
  | "advertencias"
  | "transformacion"
  | "no-automatiza";

export type BloqueDeLaHoja = {
  id: TipoDeBloque;
  titulo: string;
  severidad: "rojo" | "normal";
  renglones: readonly string[];
};

export type RenglonDeHilo = {
  capa: string;
  hex: string;
  areaMm2: number;
  /** `null` es el hueco declarado: el catálogo real de hilos no trae color
   *  medible, así que el sistema NO propone clave. La columna no se deja vacía
   *  como si nadie hubiera decidido; dice PENDIENTE y por qué. */
  hiloClave: string | null;
  hiloNombre: string | null;
  origen: string;
  nota: string;
};

export const NOTA_HILO_PENDIENTE =
  "PENDIENTE · lo elige Diseño (el catálogo de hilos no trae color medible)";

/** La tabla de hilos, del vector y de la ficha. Si la ficha ya trae un hilo
 *  confirmado para esa área, manda la ficha: es la única fuente. */
export function renglonesDeHilos(p: PaqueteArte): RenglonDeHilo[] {
  return p.arte.vector.capas.map((c, i) => {
    const deLaFicha = p.ficha.mapaHilos[i];
    const clave = deLaFicha?.hiloClave ?? c.hiloClave;
    const nombre = deLaFicha?.hiloNombre ?? c.hiloNombre;
    const origen = deLaFicha?.origen ?? c.origen;
    return {
      capa: c.id,
      hex: c.hex,
      areaMm2: c.areaMm2,
      hiloClave: clave,
      hiloNombre: nombre,
      origen,
      nota: clave
        ? `${origen === "manual" ? "elegido a mano" : "propuesto por el sistema"}`
        : NOTA_HILO_PENDIENTE,
    };
  });
}

/** Los bloques de la hoja, en el orden en que se imprimen. Es pura a propósito:
 *  el orden —pendientes primero— se puede probar sin leer un PDF. */
const mm = (n: number) => n.toFixed(2);

/** Lo que el digitalizador necesita saber de los archivos antes de abrirlos:
 *  el marco, el margen, los píxeles y los ppp reales. Sale del manifiesto, no
 *  se recalcula aquí. */
export function renglonesDeEntregables(e: EntregablesDelPaquete | undefined): string[] {
  if (!e) return [];
  const r: string[] = [];
  if (e.fuente?.fuente === "original") {
    r.push(
      "FUENTE PARA DISEÑO: EL ORIGINAL. El vector no pasó la compuerta de fidelidad; va como referencia técnica.",
    );
  } else if (e.fuente?.fuente === "vector") {
    r.push(
      "Fuente para zoom extremo: logo.svg (se vuelve a pintar a cualquier escala). El PNG es su render.",
    );
  }
  if (e.svg) {
    r.push(
      `logo.svg · ${mm(e.svg.anchoMm)} × ${mm(e.svg.altoMm)} mm: arte de ${mm(e.svg.arteAnchoMm)} × ${mm(e.svg.arteAltoMm)} mm, ` +
        `centrado, margen de ${e.svg.margenMm} mm en las cuatro orillas · ${e.svg.cubicas} curvas, ${e.svg.rectas} rectas`,
    );
  } else {
    r.push("Sin logo.svg: el arte de esta carpeta NO es vectorial.");
  }
  if (e.png) {
    const ppp =
      e.png.ppp === null
        ? "sin ppp: la ficha no trae medida"
        : `${e.png.ppp.toFixed(0)} ppp al tamaño real`;
    r.push(
      `${e.png.archivo} · ${e.png.anchoPx} × ${e.png.altoPx} px · ${ppp} · fondo transparente · ` +
        (e.png.origen === "vector"
          ? "renderizado desde el vector"
          : `NO VECTORIAL, ESCALADO (${e.png.escalado})`) +
        (e.png.topeAplicado
          ? " · la regla pedía más resolución y se aplicó el tope de memoria"
          : ""),
    );
  }
  return r;
}

export function bloquesDeLaHoja(p: PaqueteArte): BloqueDeLaHoja[] {
  const impresa = fichaParaImprimir(p.ficha);
  const bloques: BloqueDeLaHoja[] = [];

  if (p.pendientes.length > 0) {
    bloques.push({
      id: "pendientes",
      titulo: `PENDIENTES · LEER ANTES DE BORDAR (${p.pendientes.length})`,
      severidad: "rojo",
      renglones: p.pendientes,
    });
  }

  bloques.push({
    id: "identificacion",
    titulo: "Identificación",
    severidad: "normal",
    renglones: [
      `Carpeta: ${p.carpeta}`,
      ...impresa.encabezado.map((r) => `${r.etiqueta}: ${r.valor}`),
      `Medida del vector: ${p.arte.vector.anchoMm.toFixed(1)} × ${p.arte.vector.altoMm.toFixed(1)} mm`,
      `Posición: ${p.arte.lienzo.posicion}${p.arte.lienzo.validado ? "" : " (SIN máximo capturado)"}`,
      ...impresa.posiciones.map((r) => `${r.etiqueta}: ${r.valor}`),
      `Archivos en la carpeta: ${p.archivos.join(", ")}`,
    ],
  });

  bloques.push({
    id: "logotipo",
    titulo: "El logotipo, a tamaño real",
    severidad: "normal",
    renglones: [
      `${p.arte.vector.anchoMm.toFixed(1)} × ${p.arte.vector.altoMm.toFixed(1)} mm · ${p.arte.vector.capas.length} color(es) · ${p.arte.vector.nodos} nodos`,
    ],
  });

  const entregables = renglonesDeEntregables(p.entregables);
  if (entregables.length > 0) {
    bloques.push({
      id: "entregables",
      titulo: "Los archivos, para abrirlos a 3000 %",
      severidad: "normal",
      renglones: entregables,
    });
  }

  bloques.push({
    id: "hilos",
    titulo: "Hilos por capa",
    severidad: "normal",
    renglones: renglonesDeHilos(p).map(
      (r) =>
        `${r.capa} · ${r.hex} · ${r.areaMm2.toFixed(1)} mm² · ${r.hiloClave ?? "sin clave"} ${r.hiloNombre ?? ""} · ${r.nota}`,
    ),
  });

  bloques.push({
    id: "advertencias",
    titulo: "Bordabilidad",
    severidad: "normal",
    renglones:
      p.arte.advertencias.length > 0
        ? p.arte.advertencias.map(
            (a) =>
              `[${a.severidad}] ${a.mensaje}${a.medidaMm === undefined ? "" : ` (${a.medidaMm.toFixed(2)} mm)`}`,
          )
        : ["Sin advertencias de bordabilidad."],
  });

  bloques.push({
    id: "transformacion",
    titulo: "De dónde salió este vector",
    severidad: "normal",
    renglones: ["original → recorte → fondo elegido → vector (ver transformacion.png)"],
  });

  bloques.push({
    id: "no-automatiza",
    titulo: "Lo que este paquete NO hace",
    severidad: "normal",
    renglones: [...LO_QUE_NO_AUTOMATIZA],
  });

  return bloques;
}

/* ── El dibujo ───────────────────────────────────────────────────────────── */

const MARGEN = 12;
const ANCHO = 210;
const ALTO = 297;

function envolver(texto: string, anchoMm: number, tamPt: number, negrita = false): string[] {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of palabras) {
    const intento = actual ? `${actual} ${palabra}` : palabra;
    if (anchoDeTextoMm(intento, tamPt, negrita) > anchoMm && actual) {
      lineas.push(actual);
      actual = palabra;
    } else actual = intento;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

function parrafo(
  pg: PaginaPdf,
  texto: string,
  x: number,
  y: number,
  ancho: number,
  o: { tamPt?: number; color?: string; negrita?: boolean } = {},
): number {
  const tam = o.tamPt ?? 7.5;
  const alto = tam * 0.42;
  let cursor = y;
  for (const linea of envolver(texto, ancho, tam, o.negrita)) {
    pg.texto(x, cursor, linea, {
      tamPt: tam,
      ...(o.color ? { color: o.color } : {}),
      ...(o.negrita ? { negrita: true } : {}),
    });
    cursor += alto;
  }
  return cursor;
}

/** La regla en milímetros. Si el arte se imprimió reducido, la regla se reduce
 *  con él y sigue midiendo milímetros del ARTE: los números no mienten aunque
 *  el papel no dé. */
function regla(pg: PaginaPdf, x: number, y: number, mmDeArte: number, escala: number): void {
  pg.linea(x, y, x + mmDeArte * escala, y, { color: TINTA, grosorMm: 0.25 });
  for (let mm = 0; mm <= Math.floor(mmDeArte); mm += 5) {
    const px = x + mm * escala;
    const alto = mm % 10 === 0 ? 2.4 : 1.4;
    pg.linea(px, y, px, y - alto, { color: TINTA, grosorMm: 0.2 });
    if (mm % 10 === 0) {
      pg.texto(px, y + 2.6, String(mm), { tamPt: 5.5, color: GRIS, alinear: "centro" });
    }
  }
}

export type OpcionesDeHoja = {
  /** `transformacion.png` como data URL, para reimprimirla aquí. */
  tira?: string | null;
  carpeta?: string;
};

export async function hojaDeArtePdf(p: PaqueteArte, o: OpcionesDeHoja = {}): Promise<Uint8Array> {
  const doc = new DocumentoPdf({
    titulo: `Hoja de arte · ${p.carpeta}`,
    autor: "UNITAM PV-NT",
    asunto: "Arte vectorial para digitalización de bordado",
  });
  const pg = doc.pagina(ANCHO, ALTO);
  const ancho = ANCHO - MARGEN * 2;
  let y = MARGEN;

  /* Encabezado mínimo: el nombre de la carpeta y nada más. Lo que sigue son los
   * pendientes, porque van ANTES del logotipo. */
  pg.texto(MARGEN, y + 3, "HOJA DE ARTE", { tamPt: 8, negrita: true, color: GRIS });
  pg.texto(ANCHO - MARGEN, y + 3, o.carpeta ?? p.carpeta, {
    tamPt: 8,
    color: GRIS,
    alinear: "derecha",
    maxMm: ancho - 30,
  });
  y += 5.5;
  pg.linea(MARGEN, y, ANCHO - MARGEN, y, { color: LINEA, grosorMm: 0.3 });
  y += 4;

  /* ── 1 · LOS PENDIENTES, EN ROJO, ANTES DEL LOGOTIPO ── */
  const bloques = bloquesDeLaHoja(p);
  const pendientes = bloques.find((b) => b.id === "pendientes");
  if (pendientes) {
    const lineas = pendientes.renglones.flatMap((r) => envolver(`• ${r}`, ancho - 6, 7));
    const altoCaja = 7 + lineas.length * 2.95 + 2;
    pg.rect(MARGEN, y, ancho, altoCaja, { relleno: "#fdf0f0", borde: ROJO, grosorMm: 0.5 });
    pg.texto(MARGEN + 3, y + 5, pendientes.titulo, { tamPt: 9.5, negrita: true, color: ROJO });
    let cursor = y + 9.5;
    for (const linea of lineas) {
      pg.texto(MARGEN + 3, cursor, linea, { tamPt: 7, color: ROJO });
      cursor += 2.95;
    }
    y += altoCaja + 4;
  } else {
    pg.texto(MARGEN, y + 3, "Sin pendientes declarados.", { tamPt: 8, color: GRIS });
    y += 6;
  }

  /* ── 2 · DOS COLUMNAS: el arte a la izquierda, los datos a la derecha ── */
  const colIzq = 88;
  const xDer = MARGEN + colIzq + 6;
  const colDer = ANCHO - MARGEN - xDer;
  const yColumnas = y;

  const lectura = leerSvg(p.arte.vector.svg);
  const altoDisponible = Math.max(40, 196 - y);
  const escala = Math.min(
    1,
    colIzq / Math.max(1, lectura.anchoMm),
    altoDisponible / Math.max(1, lectura.altoMm),
  );

  pg.texto(MARGEN, y + 3, "EL LOGOTIPO", { tamPt: 8, negrita: true });
  y += 5;
  pg.texto(
    MARGEN,
    y + 2.5,
    escala >= 0.999
      ? "A TAMAÑO REAL (100 %) · se puede medir sobre el papel"
      : `REDUCIDO AL ${(escala * 100).toFixed(0)} % · NO medir sobre el papel`,
    { tamPt: 7, negrita: true, color: escala >= 0.999 ? "#1b7a3d" : ROJO },
  );
  y += 4.5;

  const cajaAlto = lectura.altoMm * escala;
  pg.rect(MARGEN, y, lectura.anchoMm * escala, cajaAlto, { borde: LINEA, grosorMm: 0.2 });
  pg.figuras(lectura, MARGEN, y, escala);
  y += cajaAlto + 5;
  regla(pg, MARGEN, y, lectura.anchoMm, escala);
  y += 6;
  pg.texto(
    MARGEN,
    y,
    `${p.arte.vector.anchoMm.toFixed(1)} × ${p.arte.vector.altoMm.toFixed(1)} mm · ${p.arte.vector.nodos} nodos · ${p.arte.vector.capas.length} color(es)`,
    { tamPt: 7, color: GRIS },
  );
  y += 4;
  for (const renglon of renglonesDeEntregables(p.entregables)) {
    y = parrafo(pg, renglon, MARGEN, y, colIzq, { tamPt: 6.5, color: TINTA }) + 0.6;
  }

  /* Columna derecha: identificación y hilos. */
  let yd = yColumnas;
  const identificacion = bloques.find((b) => b.id === "identificacion");
  pg.texto(xDer, yd + 3, "IDENTIFICACIÓN", { tamPt: 8, negrita: true });
  yd += 6;
  for (const renglon of identificacion?.renglones ?? []) {
    yd = parrafo(pg, renglon, xDer, yd, colDer, { tamPt: 7, color: TINTA }) + 0.6;
  }

  yd += 2.5;
  pg.texto(xDer, yd, "HILOS POR CAPA", { tamPt: 8, negrita: true });
  yd += 4;
  pg.texto(xDer + 6, yd, "capa / área", { tamPt: 6, color: GRIS });
  pg.texto(xDer + 30, yd, "hilo", { tamPt: 6, color: GRIS });
  yd += 1.5;
  pg.linea(xDer, yd, ANCHO - MARGEN, yd, { color: LINEA, grosorMm: 0.2 });
  yd += 3;
  for (const r of renglonesDeHilos(p)) {
    pg.rect(xDer, yd - 2.6, 4, 3.4, { relleno: r.hex, borde: "#999999", grosorMm: 0.1 });
    pg.texto(xDer + 6, yd, `${r.capa} · ${r.areaMm2.toFixed(1)} mm²`, { tamPt: 6.5 });
    const y0 = yd;
    yd =
      parrafo(
        pg,
        r.hiloClave ? `${r.hiloClave} ${r.hiloNombre ?? ""} · ${r.nota}` : r.nota,
        xDer + 30,
        y0,
        colDer - 30,
        { tamPt: 6.5, color: r.hiloClave ? TINTA : ROJO },
      ) + 0.8;
    yd = Math.max(yd, y0 + 3.4);
  }

  y = Math.max(y, yd) + 3;

  /* ── 3 · Bordabilidad, con la medida real ── */
  pg.linea(MARGEN, y, ANCHO - MARGEN, y, { color: LINEA, grosorMm: 0.3 });
  y += 4;
  pg.texto(MARGEN, y, "BORDABILIDAD", { tamPt: 8, negrita: true });
  y += 4;
  for (const a of p.arte.advertencias) {
    y =
      parrafo(
        pg,
        `${a.severidad === "rojo" ? "ROJO ·" : "ÁMBAR ·"} ${a.mensaje}${a.medidaMm === undefined ? "" : ` (${a.medidaMm.toFixed(2)} mm)`}`,
        MARGEN,
        y,
        ancho,
        { tamPt: 7, color: a.severidad === "rojo" ? ROJO : TINTA },
      ) + 0.5;
  }
  if (p.arte.advertencias.length === 0) {
    pg.texto(MARGEN, y, "Sin advertencias de bordabilidad.", { tamPt: 7, color: GRIS });
    y += 3.5;
  }

  /* ── 4 · La tira de la transformación ── */
  const bytesTira = o.tira ? bytesDeDataUrl(o.tira) : null;
  if (bytesTira) {
    try {
      const img = await decodificarPng(bytesTira);
      const altoTira = Math.min(26, (ancho * img.height) / img.width);
      y += 2;
      pg.texto(MARGEN, y, "DE DÓNDE SALIÓ ESTE VECTOR", { tamPt: 8, negrita: true });
      y += 2;
      pg.imagen(img, MARGEN, y, (altoTira * img.width) / img.height, altoTira);
      y += altoTira + 3;
    } catch {
      pg.texto(MARGEN, y, "La tira de la transformación no se pudo reimprimir aquí.", {
        tamPt: 7,
        color: ROJO,
      });
      y += 4;
    }
  }

  /* ── 5 · Lo que esto NO hace ── */
  pg.rect(MARGEN, y, ancho, 4 + LO_QUE_NO_AUTOMATIZA.length * 3.1, {
    relleno: "#f6f6f6",
    borde: LINEA,
    grosorMm: 0.2,
  });
  y += 3.4;
  pg.texto(MARGEN + 2.5, y, "LO QUE ESTE PAQUETE NO HACE", { tamPt: 7.5, negrita: true });
  y += 3.2;
  for (const linea of LO_QUE_NO_AUTOMATIZA) {
    pg.texto(MARGEN + 2.5, y, `· ${linea}`, { tamPt: 6.5, color: TINTA, maxMm: ancho - 5 });
    y += 3.1;
  }

  pg.texto(
    MARGEN,
    ALTO - 6,
    "Umbrales de bordabilidad: fuente externa publicada, SIN confirmar con UNITAM. Hilos: el catálogo real no trae color medible.",
    { tamPt: 6, color: GRIS },
  );
  pg.texto(ANCHO - MARGEN, ALTO - 6, `compilador ${p.arte.version}`, {
    tamPt: 6,
    color: GRIS,
    alinear: "derecha",
  });

  return doc.bytes();
}

/* ── La hoja de la carpeta SIN vector ─────────────────────────────────────── */

export type HojaSinVector = {
  carpeta: string;
  pendientes: readonly string[];
  identificacion: readonly string[];
  entregables: EntregablesDelPaquete;
  /** El ráster elegido, chico, para enseñarlo. `null` si no se pudo leer. */
  vista: { data: Uint8ClampedArray; width: number; height: number } | null;
  /** EL PAQUETE DE DISEÑO (2026-10-04): el arte es el recorte, no el vector.
   *  Con esto la hoja dice qué archivo abrir y qué es cada uno. Sin esto, la
   *  hoja de siempre «NO VECTORIAL». */
  titulo?: string;
  instruccion?: string;
  tituloVista?: string;
  archivos?: readonly string[];
};

/** La misma hoja, con el mismo orden: primero lo que NO es —«no vectorial,
 *  escalado»— en rojo, luego el arte, luego los datos. Sin regla de medir: un
 *  ráster agrandado no se mide sobre el papel. */
export async function hojaSinVectorPdf(h: HojaSinVector): Promise<Uint8Array> {
  const doc = new DocumentoPdf({
    titulo: `Hoja de arte · ${h.carpeta}`,
    autor: "UNITAM PV-NT",
    asunto: "Arte NO vectorial para digitalización de bordado",
  });
  const pg = doc.pagina(ANCHO, ALTO);
  const ancho = ANCHO - MARGEN * 2;
  let y = MARGEN;

  pg.texto(MARGEN, y + 3, h.titulo ?? "HOJA DE ARTE · NO VECTORIAL", {
    tamPt: 8,
    negrita: true,
    color: h.titulo ? TINTA : ROJO,
  });
  pg.texto(ANCHO - MARGEN, y + 3, h.carpeta, {
    tamPt: 8,
    color: GRIS,
    alinear: "derecha",
    maxMm: ancho - 50,
  });
  y += 5.5;
  pg.linea(MARGEN, y, ANCHO - MARGEN, y, { color: LINEA, grosorMm: 0.3 });
  y += 4;
  if (h.instruccion) {
    y = parrafo(pg, h.instruccion, MARGEN, y + 1, ancho, { tamPt: 9, negrita: true }) + 2;
  }

  const lineas = h.pendientes.flatMap((r) => envolver(`• ${r}`, ancho - 6, 7));
  const altoCaja = 7 + lineas.length * 2.95 + 2;
  pg.rect(MARGEN, y, ancho, altoCaja, { relleno: "#fdf0f0", borde: ROJO, grosorMm: 0.5 });
  pg.texto(MARGEN + 3, y + 5, `PENDIENTES · LEER ANTES DE BORDAR (${h.pendientes.length})`, {
    tamPt: 9.5,
    negrita: true,
    color: ROJO,
  });
  let cursor = y + 9.5;
  for (const linea of lineas) {
    pg.texto(MARGEN + 3, cursor, linea, { tamPt: 7, color: ROJO });
    cursor += 2.95;
  }
  y += altoCaja + 4;

  pg.texto(MARGEN, y + 3, h.tituloVista ?? "EL ARTE ELEGIDO (ráster, NO a tamaño real)", {
    tamPt: 8,
    negrita: true,
  });
  y += 6;
  if (h.vista) {
    const escala = Math.min(90 / h.vista.width, 70 / h.vista.height);
    const w = h.vista.width * escala;
    const alto = h.vista.height * escala;
    pg.rect(MARGEN, y, w, alto, { borde: LINEA, grosorMm: 0.2 });
    pg.imagen(h.vista, MARGEN, y, w, alto);
    y += alto + 4;
  } else {
    pg.texto(MARGEN, y, "El ráster elegido no se pudo leer para enseñarlo aquí.", {
      tamPt: 7,
      color: ROJO,
    });
    y += 5;
  }

  pg.texto(MARGEN, y, "LOS ARCHIVOS", { tamPt: 8, negrita: true });
  y += 4;
  for (const r of h.archivos ?? renglonesDeEntregables(h.entregables)) {
    y = parrafo(pg, r, MARGEN, y, ancho, { tamPt: 7, color: TINTA }) + 0.6;
  }
  y += 2;
  pg.texto(MARGEN, y, "IDENTIFICACIÓN", { tamPt: 8, negrita: true });
  y += 4;
  for (const r of h.identificacion) y = parrafo(pg, r, MARGEN, y, ancho, { tamPt: 7 }) + 0.6;
  y += 3;

  pg.rect(MARGEN, y, ancho, 4 + LO_QUE_NO_AUTOMATIZA.length * 3.1, {
    relleno: "#f6f6f6",
    borde: LINEA,
    grosorMm: 0.2,
  });
  y += 3.4;
  pg.texto(MARGEN + 2.5, y, "LO QUE ESTE PAQUETE NO HACE", { tamPt: 7.5, negrita: true });
  y += 3.2;
  for (const linea of LO_QUE_NO_AUTOMATIZA) {
    pg.texto(MARGEN + 2.5, y, `· ${linea}`, { tamPt: 6.5, color: TINTA, maxMm: ancho - 5 });
    y += 3.1;
  }
  return doc.bytes();
}
