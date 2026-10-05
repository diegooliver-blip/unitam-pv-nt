/* Armar el paquete que recibe Diseño.
 *
 * LA REGLA QUE MANDA SOBRE TODO ESTE ARCHIVO: **nada se recalcula al
 * empaquetar**. La Ficha de Logotipo es la única fuente de lo que se sabe del
 * pedido y el vector es la única fuente de la geometría. Aquí no se vuelve a
 * medir, no se vuelve a emparejar un hilo, no se vuelve a decidir un fondo: se
 * copia y se declara. Recalcular es como se producen dos verdades del mismo
 * pedido, y la segunda siempre aparece cuando ya se bordó con la primera.
 *
 * LO ÚNICO QUE SE PRODUCE AQUÍ son escrituras del mismo dato en otro formato
 * —el PDF del vector, los PNG, la tira, la hoja— y la lista de lo que no se
 * pudo producir. Esa lista sube a `pendientes` y sale en rojo hasta arriba de
 * la hoja de arte.
 *
 * `archivos` ES LA LISTA REAL. Sólo aparece lo que de verdad está en la
 * carpeta. Lo que falta no se disimula dejándolo en la lista: se quita de la
 * lista y se explica en `pendientes`. */

import { fuenteDelArte, pendienteDeFuente } from "@/lib/paquete-arte/salidas";
import type { ArteVectorial } from "@/lib/arte-vectorial";
import type { FichaLogotipo } from "@/lib/ficha-logotipo";
import {
  ARCHIVOS_DEL_PAQUETE,
  carpetaDelPaquete,
  type BorradorDePuntadas,
  type EntregaDelPaquete,
  type PaqueteArte,
} from "@/lib/paquete-de-arte";
import type { EntregablesDelPaquete } from "@/lib/paquete-arte/entregable";
import { generarDerivados, type DerivadoFaltante } from "@/lib/paquete-arte/derivados";
import { hojaDeArtePdf } from "@/lib/paquete-arte/hoja";
import { comoDataUrl, bytesDeDataUrl } from "@/lib/paquete-arte/png";
import { leerSvg } from "@/lib/paquete-arte/raster";
import { tiraDeLaTransformacion, type ImagenesDeLaTira } from "@/lib/paquete-arte/transformacion";

export const MOTIVO_SIN_BORRADOR =
  "No hay borrador de puntadas: este proyecto no tiene motor de digitalización ni licencia de uno, " +
  "y no se inventa un conteo de puntadas ni un DST que nadie generó. El paquete sale sin borrador y lo dice.";

export const MOTIVO_SIN_TRANSFORMACION =
  "No se pudo armar la tira de la transformación: sin ella, Diseño no tiene cómo ver de dónde salió el vector.";

export const CLIENTE_PENDIENTE = "CLIENTE-PENDIENTE";
export const TECNICA_PENDIENTE = "TECNICA-PENDIENTE";

export type EntradaDelPaquete = {
  /** La ÚNICA fuente de lo que se sabe del pedido. */
  ficha: FichaLogotipo;
  arte: ArteVectorial;
  /** Viene del pedido, no de la ficha. Sin él el nombre de la carpeta lo dice. */
  cliente?: string | null;
  /** El archivo del cliente tal como llegó, con su extensión real. */
  archivoOriginal?: string | null;
  /** `transformacion.png` ya generado, como data URL. */
  transformacionPng?: string | null;
  hojaDeArtePdf?: string | null;
  borradorPuntadas?: BorradorDePuntadas | null;
  entrega?: EntregaDelPaquete | null;
  /** Lo que `generarDerivados` no pudo escribir, con su motivo. */
  faltantes?: readonly DerivadoFaltante[];
  /** Marco, margen, píxeles y ppp de lo que se escribió. */
  entregables?: EntregablesDelPaquete;
};

/** Más de una décima de milímetro entre la tinta y lo que declaró el ajuste ya
 *  no es redondeo. */
const TOLERANCIA_DE_MEDIDA_MM = 0.1;

const sinVacios = (xs: readonly (string | null | undefined)[]): string[] =>
  xs.filter((x): x is string => typeof x === "string" && x.length > 0);

/** Los pendientes del paquete, en el orden en que le importan a quien borda.
 *
 *  Primero lo que la Ficha ya sabía —medidas sin validar, hilos de catálogo de
 *  prueba—, porque eso decide si se puede bordar; después lo que le faltó al
 *  paquete. Ninguno se genera dos veces y ninguno se inventa aquí: cada línea
 *  viene de un dato que alguien más ya declaró. */
export function pendientesDelPaquete(e: EntradaDelPaquete): string[] {
  const { ficha, arte } = e;
  const pendientes: string[] = ficha.pendientes.map((p) => p.que);

  if (!sinVacios([e.cliente])[0]) {
    pendientes.push(
      "El paquete se armó sin nombre de cliente: la carpeta queda como CLIENTE-PENDIENTE y hay que renombrarla al entregarla.",
    );
  }
  if (!ficha.tecnica) {
    pendientes.push(
      "La ficha no trae técnica. No es lo mismo bordar que estampar, y el nombre de la carpeta lo declara como pendiente.",
    );
  }

  /* La fidelidad no se presume. «fiel» sólo si la compuerta lo midió y lo dijo.
   * Si el vector no es la fuente, ESO va primero: decide qué archivo abre
   * Diseño, antes que cualquier otra cosa del paquete. */
  const fuente = fuenteDelArte(arte.fidelidad);
  if (fuente.fuente === "original") {
    pendientes.unshift(pendienteDeFuente(fuente, e.archivoOriginal ?? null));
  }
  if (arte.fidelidad.veredicto !== "fiel" && arte.fidelidad.veredicto !== "no-aplica") {
    pendientes.push(
      `La conversión a vector NO está declarada fiel (${arte.fidelidad.veredicto}): ${arte.fidelidad.motivo}`,
    );
  }
  if (arte.geometria === "aproximada") {
    pendientes.push(
      "El logotipo venía sobre tela curva o en ángulo y la corrección de perspectiva es aproximada: las proporciones pueden no ser las del arte original.",
    );
  }
  if (!arte.deteccion.confirmadaPorPersona) {
    pendientes.push("Nadie confirmó en pantalla la caja del logotipo: el recorte puede estar mal.");
  }
  if (arte.deteccion.marcaTerceros) {
    pendientes.push(
      "El detector creyó ver una marca registrada de un tercero en este arte. No bloquea nada; hay que revisarlo antes de producir.",
    );
  }
  if (!arte.lienzo.validado) {
    pendientes.push(
      `La medida NO está validada contra el ERP: la posición «${arte.lienzo.posicion}» no tiene máximo capturado y se usó el lienzo por omisión.`,
    );
  }

  const sinHilo = arte.vector.capas.filter((c) => c.hiloClave === null).length;
  if (sinHilo > 0) {
    pendientes.push(
      `${sinHilo} de ${arte.vector.capas.length} capa(s) de color sin hilo asignado. El catálogo real de hilos no trae color medible, así que el sistema NO propone hilo: lo elige Diseño.`,
    );
  }

  /* Dos medidas del mismo logotipo es el error que este proyecto vino a quitar:
   * si la ficha declara un tamaño y el vector es más grande, se dice. */
  const anchoFicha = ficha.tamano.ancho;
  const altoFicha = ficha.tamano.alto;
  if (
    anchoFicha != null &&
    altoFicha != null &&
    (arte.vector.anchoMm > anchoFicha * 10 + 0.5 || arte.vector.altoMm > altoFicha * 10 + 0.5)
  ) {
    pendientes.push(
      `El vector mide ${arte.vector.anchoMm.toFixed(1)} × ${arte.vector.altoMm.toFixed(1)} mm y la ficha declara ${anchoFicha} × ${altoFicha} cm: no coinciden. Antes de bordar hay que decidir cuál manda.`,
    );
  }

  /* EL MARCO NO CORRIGE LA MEDIDA: si la tinta del vector no mide lo que el
   * ajuste decidió, se dice aquí y el SVG se entrega con la tinta como está. */
  const svg = e.entregables?.svg;
  if (
    svg &&
    (Math.abs(svg.diferenciaConLoDeclarado.anchoMm) > TOLERANCIA_DE_MEDIDA_MM ||
      Math.abs(svg.diferenciaConLoDeclarado.altoMm) > TOLERANCIA_DE_MEDIDA_MM)
  ) {
    pendientes.push(
      `La tinta del vector mide ${svg.arteAnchoMm.toFixed(2)} × ${svg.arteAltoMm.toFixed(2)} mm y el ajuste declaró ` +
        `${arte.vector.anchoMm.toFixed(2)} × ${arte.vector.altoMm.toFixed(2)} mm. No se reescaló al empaquetar: hay que decidir cuál manda.`,
    );
  }
  for (const aviso of leerSvg(arte.vector.svg).avisos) pendientes.push(aviso);

  for (const f of e.faltantes ?? []) pendientes.push(`${f.archivo}: ${f.motivo}`);
  if (!e.transformacionPng) pendientes.push(MOTIVO_SIN_TRANSFORMACION);
  if (!e.archivoOriginal) {
    pendientes.push(
      "El paquete va sin el archivo original del cliente: si algo no cuadra, no hay contra qué compararlo.",
    );
  }
  if (!e.borradorPuntadas) pendientes.push(MOTIVO_SIN_BORRADOR);

  /* Las advertencias rojas de bordabilidad también son pendientes: son las que
   * van a obligar a cambiar algo antes de poder bordar. */
  for (const a of arte.advertencias) {
    if (a.severidad === "rojo") pendientes.push(a.mensaje);
  }

  return [...new Set(pendientes)];
}

/** La lista real de archivos de la carpeta, en el orden del contrato. */
export function archivosDelPaquete(e: EntradaDelPaquete): string[] {
  const d = e.arte.vector.derivados;
  const presente: Readonly<Record<(typeof ARCHIVOS_DEL_PAQUETE)[number], string | null>> = {
    "logo.svg": e.arte.vector.svg ? "logo.svg" : null,
    "logo.pdf": d.pdf ? "logo.pdf" : null,
    "logo.eps": d.eps ? "logo.eps" : null,
    "logo-planos.png": d.planosPng ? "logo-planos.png" : null,
    original: e.archivoOriginal ?? null,
    "transformacion.png": e.transformacionPng ? "transformacion.png" : null,
    "ficha-logotipo.json": "ficha-logotipo.json",
    "hoja-de-arte.pdf": e.hojaDeArtePdf === null ? null : "hoja-de-arte.pdf",
  };
  return sinVacios(ARCHIVOS_DEL_PAQUETE.map((a) => presente[a]));
}

/** El paquete, armado. Puro y determinista: los mismos datos dan el mismo
 *  nombre de carpeta y la misma lista, hoy y en seis meses. */
export function armarPaquete(e: EntradaDelPaquete): PaqueteArte {
  const cliente = sinVacios([e.cliente])[0] ?? CLIENTE_PENDIENTE;
  const carpeta = carpetaDelPaquete({
    codigoLogotipo: e.ficha.codigo ?? e.arte.codigoLogotipo ?? "SIN-CODIGO",
    cliente,
    tecnica: e.ficha.tecnica ?? TECNICA_PENDIENTE,
    /* La medida del nombre es la del VECTOR, que es la que Wilcom va a leer. */
    anchoMm: e.arte.vector.anchoMm,
    altoMm: e.arte.vector.altoMm,
  });

  return {
    codigoLogotipo: e.ficha.codigo ?? e.arte.codigoLogotipo ?? "SIN-CODIGO",
    carpeta,
    archivos: archivosDelPaquete(e),
    ficha: e.ficha,
    arte: e.arte,
    borradorPuntadas: e.borradorPuntadas ?? null,
    pendientes: pendientesDelPaquete(e),
    entrega: e.entrega ?? null,
    ...(e.entregables ? { entregables: e.entregables } : {}),
  };
}

/* ── La puerta de una sola llamada ───────────────────────────────────────── */

export type ArchivoEscrito = { nombre: string; mime: string; bytes: Uint8Array };

export type PaqueteListo = {
  paquete: PaqueteArte;
  /** El contenido real de la carpeta, listo para escribir a disco o a un zip. */
  contenidos: readonly ArchivoEscrito[];
  /** Cuánto tardó el PNG grande, en ms. Diagnóstico; no entra a la carpeta. */
  msPng?: number;
};

const texto = (s: string): Uint8Array => new TextEncoder().encode(s);

/** De la Ficha y del vector a la carpeta completa.
 *
 *  El orden importa y por eso vive en un solo lugar: primero los derivados
 *  —porque lo que no se pudo generar tiene que estar declarado antes de
 *  escribir la hoja—, luego la tira, luego los pendientes, y sólo al final la
 *  hoja de arte, que los imprime. Una hoja que se generara antes saldría
 *  diciendo que no falta nada. */
export async function prepararPaquete(
  e: Omit<EntradaDelPaquete, "faltantes" | "transformacionPng" | "hojaDeArtePdf"> & {
    imagenesDeLaTira?: ImagenesDeLaTira;
    original?: { nombre: string; bytes: Uint8Array } | null;
    /** Data URL del recorte enderezado CON fondo, nativo: EL ARTE. */
    recorte?: string | null;
    /** Data URL del mismo recorte sin fondo. */
    limpio?: string | null;
  },
): Promise<PaqueteListo> {
  /* DESDE EL 2026-10-04 LA CARPETA ES LA DEL RECORTE (`diseno.ts`). El vector
   * sólo entra, aparte, si es «fiel». Esta puerta se queda con su firma para
   * que la pantalla no cambie; lo de abajo (`prepararPaqueteVectorial`) es la
   * carpeta vieja, que ya no sale a Diseño. */
  const { prepararPaqueteDeDiseno } = await import("@/lib/paquete-arte/diseno");
  const listo = await prepararPaqueteDeDiseno({
    ficha: e.ficha,
    cliente: e.cliente ?? null,
    original: e.original ?? null,
    recorte: e.recorte ?? e.ficha.imagen.recortada ?? null,
    /* En el pedido, `ficha.imagen.original` es el PNG trabajado del mostrador
     * (`arteDelLogotipo`): el recorte con el fondo ya decidido. */
    limpio:
      e.limpio ??
      (e.ficha.imagen.original?.startsWith("data:image/") ? e.ficha.imagen.original : null),
    arte: e.arte,
    ...(e.imagenesDeLaTira ? { imagenesDeLaTira: e.imagenesDeLaTira } : {}),
  });
  const paquete: PaqueteArte = {
    codigoLogotipo: listo.paquete.codigoLogotipo,
    carpeta: listo.paquete.carpeta,
    archivos: listo.paquete.archivos,
    ficha: e.ficha,
    arte: e.arte,
    borradorPuntadas: e.borradorPuntadas ?? null,
    pendientes: listo.paquete.pendientes,
    entrega: e.entrega ?? null,
  };
  return { paquete, contenidos: listo.contenidos };
}

/** LA CARPETA VIEJA, centrada en el vector (logo.svg, logo-planos.png a
 *  ≥ 8000 px). Ya no sale a Diseño: «el vectorizado no nos sirve» (Diego,
 *  2026-10-04). Queda para las evals que protegen sus derivados (PDF a tamaño
 *  real, EPS declarado, marco ceñido), que siguen valiendo para el borrador. */
export async function prepararPaqueteVectorial(
  e: Omit<EntradaDelPaquete, "faltantes" | "transformacionPng" | "hojaDeArtePdf"> & {
    imagenesDeLaTira?: ImagenesDeLaTira;
    original?: { nombre: string; bytes: Uint8Array } | null;
  },
): Promise<PaqueteListo> {
  const { derivados, faltantes, encuadrado, png } = await generarDerivados(e.arte.vector);
  /* EL SVG QUE VA EN LA CARPETA ES EL ENCUADRADO: mismos nodos y misma escala,
   * con el marco ceñido a la tinta. La medida declarada (`anchoMm`) no se toca. */
  const arte: ArteVectorial = {
    ...e.arte,
    vector: { ...e.arte.vector, svg: encuadrado?.svg ?? e.arte.vector.svg, derivados },
  };
  const entregables: EntregablesDelPaquete = {
    svg: encuadrado ? { ...sinCampo(encuadrado, "svg"), archivo: "logo.svg" } : null,
    png: png ? sinCampo(png.info, "ms") : null,
    fuente: fuenteDelArte(e.arte.fidelidad),
  };

  let transformacionPng: string | null = null;
  let tiraBytes: Uint8Array | null = null;
  try {
    const tira = await tiraDeLaTransformacion(arte, e.imagenesDeLaTira ?? {});
    transformacionPng = tira.png;
    tiraBytes = bytesDeDataUrl(tira.png);
  } catch {
    transformacionPng = null;
  }

  const base: EntradaDelPaquete = {
    ...e,
    arte,
    archivoOriginal: e.original?.nombre ?? e.archivoOriginal ?? null,
    transformacionPng,
    faltantes,
    entregables,
  };

  /* La hoja se arma con el paquete YA completo de pendientes. */
  const conPendientes = armarPaquete(base);
  const hoja = await hojaDeArtePdf(conPendientes, {
    tira: transformacionPng,
    carpeta: conPendientes.carpeta,
  });
  const paquete = armarPaquete({ ...base, hojaDeArtePdf: comoDataUrl(hoja, "application/pdf") });

  const contenidos: ArchivoEscrito[] = [];
  const agregar = (nombre: string, mime: string, bytes: Uint8Array | null) => {
    if (bytes) contenidos.push({ nombre, mime, bytes });
  };

  agregar("logo.svg", "image/svg+xml", arte.vector.svg ? texto(arte.vector.svg) : null);
  agregar("logo.pdf", "application/pdf", bytesDeDataUrl(derivados.pdf ?? ""));
  agregar("logo.eps", "application/postscript", bytesDeDataUrl(derivados.eps ?? ""));
  agregar("logo-planos.png", "image/png", png?.bytes ?? bytesDeDataUrl(derivados.planosPng ?? ""));
  if (e.original) agregar(e.original.nombre, "application/octet-stream", e.original.bytes);
  agregar("transformacion.png", "image/png", tiraBytes);
  agregar(
    "ficha-logotipo.json",
    "application/json",
    texto(JSON.stringify(fichaParaElArchivo(paquete), null, 2)),
  );
  agregar("hoja-de-arte.pdf", "application/pdf", hoja);

  return { paquete, contenidos, ...(png ? { msPng: png.info.ms } : {}) };
}

function sinCampo<T extends object, K extends keyof T>(o: T, k: K): Omit<T, K> {
  const copia = { ...o };
  delete copia[k];
  return copia;
}

/** Lo que va en `ficha-logotipo.json`. La ficha entera, tal cual, más lo que el
 *  paquete declaró: quien abra el JSON tiene lo mismo que la hoja, sin tener
 *  que confiar en que la hoja se imprimió completa. */
export function fichaParaElArchivo(p: PaqueteArte): Record<string, unknown> {
  return {
    carpeta: p.carpeta,
    codigoLogotipo: p.codigoLogotipo,
    archivos: p.archivos,
    pendientes: p.pendientes,
    ficha: p.ficha,
    arte: {
      ...p.arte,
      /* El SVG ya va como archivo; repetirlo aquí duplicaría el peso y, peor,
       * abriría la puerta a dos versiones del mismo vector. */
      vector: { ...p.arte.vector, svg: "logo.svg", derivados: nombresDeDerivados(p) },
    },
    borradorPuntadas: p.borradorPuntadas,
    entrega: p.entrega,
    /* Lo que el digitalizador necesita antes de abrir: marco, margen, px, ppp. */
    entregables: p.entregables ?? null,
  };
}

const nombresDeDerivados = (p: PaqueteArte) => ({
  pdf: p.archivos.includes("logo.pdf") ? "logo.pdf" : null,
  eps: p.archivos.includes("logo.eps") ? "logo.eps" : null,
  planosPng: p.archivos.includes("logo-planos.png") ? "logo-planos.png" : null,
  previewPng: p.arte.vector.derivados.previewPng ? "(en la hoja de arte)" : null,
});
