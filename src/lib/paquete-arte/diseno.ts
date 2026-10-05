/* EL PAQUETE PARA DISEÑO · el arte es el RECORTE, no el vector.
 *
 * DECISIÓN DE DIEGO (2026-10-04): «el vectorizado no nos sirve». Lo que el
 * digitalizador traza en Wilcom es la foto recortada y enderezada, puesta de
 * fondo (backdrop) a tamaño real. Un vector trazado solo, desde una foto de
 * celular, trae letras mordidas, halos y blancos perdidos: limpiarlo cuesta más
 * que redibujar. Así que la carpeta gira alrededor del ráster:
 *
 *   1. el original del cliente, intacto. Si es AI/EPS/PDF/SVG/CDR se marca
 *      «vector de origen · usar este»: vale más que todo lo demás junto;
 *   2. `logo-recorte.png` — EL ARTE. A la resolución NATIVA de la foto, sin
 *      agrandar (ni Lanczos ni 8000 px: agrandar no agrega información). Los
 *      milímetros van en `pHYs`, así Wilcom lo abre a tamaño real;
 *   3. `logo-limpio.png` — el fondo quitado. Con aviso: puede comerse blancos
 *      internos (contornos, brillos, separadores entre letras);
 *   4. `logo-colores-planos.png` — el limpio reducido a la paleta de hilos
 *      propuesta, del RÁSTER. Es la entrada que pide el auto-digitize;
 *   5. la tira, la ficha JSON y la hoja de una página;
 *   6. el vector SÓLO si la compuerta lo declaró «fiel», dentro de
 *      `borrador-vectorial-opcional/`. Nunca como pieza central.
 *
 * NADA SE RECALCULA. La medida sale del ajuste por posición (`medidaDeLaFicha`),
 * los hilos de `ficha.mapaHilos`, el veredicto del vector de `arte.fidelidad`.
 * Lo único que se produce aquí son píxeles del mismo dato en otro formato. */

import type { ArteVectorial } from "@/lib/arte-vectorial";
import type { EleccionDelArte } from "@/lib/eleccion-del-arte";
import { fichaParaImprimir, type FichaLogotipo } from "@/lib/ficha-logotipo";
import { carpetaDelPaquete } from "@/lib/paquete-de-arte";
import {
  CLIENTE_PENDIENTE,
  MOTIVO_SIN_BORRADOR,
  TECNICA_PENDIENTE,
  type ArchivoEscrito,
} from "@/lib/paquete-arte/armar";
import { generarDerivados } from "@/lib/paquete-arte/derivados";
import { hojaSinVectorPdf, LO_QUE_NO_AUTOMATIZA } from "@/lib/paquete-arte/hoja";
import {
  bytesDeDataUrl,
  codificarPng,
  decodificarPng,
  type ImagenRgba,
} from "@/lib/paquete-arte/png";
import { medidaDeLaFicha } from "@/lib/paquete-arte/sin-vector";
import { tiraDeLaTransformacion, type ImagenesDeLaTira } from "@/lib/paquete-arte/transformacion";

export const ARCHIVO_RECORTE = "logo-recorte.png";
export const ARCHIVO_LIMPIO = "logo-limpio.png";
export const ARCHIVO_COLORES_PLANOS = "logo-colores-planos.png";
export const CARPETA_BORRADOR_VECTORIAL = "borrador-vectorial-opcional";

export const INSTRUCCION_WILCOM =
  "Arte para trazar en Wilcom: logo-recorte.png. El vector, si viene, es solo un borrador.";
export const INSTRUCCION_VECTOR_DE_ORIGEN =
  "El cliente mandó un VECTOR DE ORIGEN: usar ese archivo (original…) antes que cualquier otro de esta carpeta.";
export const AVISO_LIMPIO =
  "logo-limpio.png · revisar: el fondo quitado puede comerse blancos internos (contornos, brillos, separadores entre letras). Compárelo contra logo-recorte.png antes de usarlo.";
export const AVISO_COLORES_PLANOS =
  "logo-colores-planos.png · cada pixel del limpio se llevó al hilo propuesto más cercano: un color que no está en la paleta (un blanco, un crema) se pierde ahí. Revisar contra logo-recorte.png.";

const EXT_VECTOR_DE_ORIGEN = /\.(ai|eps|pdf|svg|cdr)$/i;
export const esVectorDeOrigen = (nombre: string | null | undefined): boolean =>
  !!nombre && EXT_VECTOR_DE_ORIGEN.test(nombre);

/** El nombre del original en la carpeta. Si es vector de origen, el nombre lo
 *  dice: es lo primero que se ve en el explorador. */
export function nombreDelOriginal(nombre: string): string {
  if (!esVectorDeOrigen(nombre)) return nombre;
  const punto = nombre.lastIndexOf(".");
  return `${nombre.slice(0, punto)}_VECTOR-DE-ORIGEN_usar-este${nombre.slice(punto)}`;
}

export type EntradaDeDiseno = {
  /** La ÚNICA fuente de lo que se sabe del pedido. */
  ficha: FichaLogotipo;
  cliente?: string | null;
  original?: { nombre: string; bytes: Uint8Array } | null;
  /** Data URL: el recorte rectificado, CON fondo, a resolución nativa. */
  recorte?: string | null;
  /** Data URL: el mismo recorte con el fondo quitado. */
  limpio?: string | null;
  /** El vector, si lo hubo. Sólo entra a la carpeta si es «fiel». */
  arte?: ArteVectorial | null;
  eleccion?: EleccionDelArte | null;
  imagenesDeLaTira?: ImagenesDeLaTira;
};

export type InfoDeRaster = {
  archivo: string;
  anchoPx: number;
  altoPx: number;
  /** `null` cuando la ficha no trae medida: el PNG va sin `pHYs`. */
  ppp: number | null;
};

export type PaqueteDeDiseno = {
  codigoLogotipo: string;
  carpeta: string;
  /** Lo que de verdad está en la carpeta, en el orden en que le sirve a Diseño. */
  archivos: readonly string[];
  /** Qué archivo abrir. */
  arteParaTrazar: string | null;
  vectorDeOrigen: boolean;
  borradorVectorial: { incluido: boolean; veredicto: string | null; motivo: string };
  rasteres: readonly InfoDeRaster[];
  pendientes: readonly string[];
  ficha: FichaLogotipo;
};

export type PaqueteDeDisenoListo = {
  paquete: PaqueteDeDiseno;
  contenidos: readonly ArchivoEscrito[];
};

const texto = (s: string): Uint8Array => new TextEncoder().encode(s);
const FIRMA_PNG = [0x89, 0x50, 0x4e, 0x47];

/** Data URL (PNG o JPG) a RGBA, sin escalar. PNG con el lector propio; lo
 *  demás, con el decodificador del navegador. */
export async function rgbaDeDataUrl(url: string): Promise<ImagenRgba> {
  const bytes = bytesDeDataUrl(url);
  if (!bytes || bytes.byteLength === 0) throw new Error("la imagen viene vacía");
  if (FIRMA_PNG.every((b, i) => bytes[i] === b)) {
    try {
      return await decodificarPng(bytes);
    } catch (e) {
      if (typeof createImageBitmap !== "function") throw e;
    }
  }
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") {
    throw new Error("este entorno no sabe leer ese formato de imagen");
  }
  const mime = url.slice(5, url.indexOf(";")) || "image/png";
  const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: mime }));
  const lienzo = document.createElement("canvas");
  lienzo.width = bmp.width;
  lienzo.height = bmp.height;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("el navegador no dio un lienzo");
  ctx.drawImage(bmp, 0, 0);
  const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
  return { data: d.data, width: d.width, height: d.height };
}

/** `#RRGGBB` o `R,G,B` a tripleta. `null` si no se entiende. */
export function rgbDeHilo(s: string | null | undefined): [number, number, number] | null {
  if (!s) return null;
  const hex = /^#?([0-9a-f]{6})$/i.exec(s.trim());
  if (hex?.[1]) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = /(\d{1,3})\D+(\d{1,3})\D+(\d{1,3})/.exec(s);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])].map((v) => Math.min(255, v)) as [
    number,
    number,
    number,
  ];
}

/** El limpio llevado a la paleta: cada pixel visible al hilo más cercano y
 *  opaco; lo transparente se queda transparente. Mismo tamaño, sin agrandar. */
export function aColoresPlanos(
  img: ImagenRgba,
  paleta: readonly (readonly [number, number, number])[],
): ImagenRgba {
  const data = new Uint8ClampedArray(img.data.length);
  for (let i = 0; i < img.data.length; i += 4) {
    if ((img.data[i + 3] ?? 0) < 128) continue;
    const r = img.data[i] ?? 0;
    const g = img.data[i + 1] ?? 0;
    const b = img.data[i + 2] ?? 0;
    let mejor = paleta[0];
    let dist = Infinity;
    for (const c of paleta) {
      const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2;
      if (d < dist) {
        dist = d;
        mejor = c;
      }
    }
    if (!mejor) continue;
    data[i] = mejor[0];
    data[i + 1] = mejor[1];
    data[i + 2] = mejor[2];
    data[i + 3] = 255;
  }
  return { data, width: img.width, height: img.height };
}

/** Reducción SÓLO para la vista de la hoja (vecino más cercano). El archivo de
 *  la carpeta nunca se reduce ni se agranda. */
function vistaChica(img: ImagenRgba, lado = 600): ImagenRgba {
  const k = Math.min(1, lado / Math.max(img.width, img.height));
  if (k >= 1) return img;
  const w = Math.max(1, Math.round(img.width * k));
  const h = Math.max(1, Math.round(img.height * k));
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const sy = Math.min(img.height - 1, Math.floor(y / k));
    for (let x = 0; x < w; x += 1) {
      const sx = Math.min(img.width - 1, Math.floor(x / k));
      const o = (sy * img.width + sx) * 4;
      data.set(img.data.subarray(o, o + 4), (y * w + x) * 4);
    }
  }
  return { data, width: w, height: h };
}

export async function prepararPaqueteDeDiseno(e: EntradaDeDiseno): Promise<PaqueteDeDisenoListo> {
  const { ficha } = e;
  const arte = e.arte ?? null;
  const cliente = e.cliente?.trim() || CLIENTE_PENDIENTE;
  const codigo = ficha.codigo ?? arte?.codigoLogotipo ?? "SIN-CODIGO";

  /* LA MEDIDA DEL NOMBRE SALE DEL AJUSTE POR POSICIÓN, no del vector. */
  const medida = medidaDeLaFicha(ficha);
  const carpeta = carpetaDelPaquete({
    codigoLogotipo: codigo,
    cliente,
    tecnica: ficha.tecnica ?? TECNICA_PENDIENTE,
    anchoMm: medida?.anchoMm ?? 0,
    altoMm: medida?.altoMm ?? 0,
  });

  const pendientes: string[] = [];
  const avisos: string[] = [];
  const contenidos: ArchivoEscrito[] = [];
  const rasteres: InfoDeRaster[] = [];
  const pxPorMmDe = (img: ImagenRgba) => (medida ? img.width / medida.anchoMm : undefined);

  /* ── 1 · El original, intacto ── */
  const vectorDeOrigen = esVectorDeOrigen(e.original?.nombre);
  if (e.original) {
    contenidos.push({
      nombre: nombreDelOriginal(e.original.nombre),
      mime: "application/octet-stream",
      bytes: e.original.bytes,
    });
  } else {
    pendientes.push(
      "El paquete va sin el archivo original del cliente: si algo no cuadra, no hay contra qué compararlo.",
    );
  }

  /* ── 2 · El recorte: EL ARTE, a resolución nativa ── */
  let vista: ImagenRgba | null = null;
  const escribir = async (archivo: string, img: ImagenRgba) => {
    const pxPorMm = pxPorMmDe(img);
    const bytes = await codificarPng(img, {
      ...(pxPorMm ? { pxPorMm } : {}),
      textos: { Title: archivo, Software: "UNITAM PV-NT" },
    });
    contenidos.push({ nombre: archivo, mime: "image/png", bytes });
    rasteres.push({
      archivo,
      anchoPx: img.width,
      altoPx: img.height,
      ppp: pxPorMm ? Math.round(pxPorMm * 25.4) : null,
    });
  };

  let arteParaTrazar: string | null = null;
  if (e.recorte) {
    try {
      const img = await rgbaDeDataUrl(e.recorte);
      await escribir(ARCHIVO_RECORTE, img);
      arteParaTrazar = ARCHIVO_RECORTE;
      vista = vistaChica(img);
      const ppp = rasteres.at(-1)?.ppp;
      if (ppp != null && ppp < 150) {
        avisos.push(
          `${ARCHIVO_RECORTE} queda a ${ppp} ppp al tamaño de bordado: sirve de fondo para trazar a mano, no para auto-digitize. No se agrandó: agrandar no agrega información.`,
        );
      }
    } catch (err) {
      pendientes.push(
        `${ARCHIVO_RECORTE}: no se pudo leer el recorte (${err instanceof Error ? err.message : "sin motivo"}). Trazar sobre el original.`,
      );
    }
  } else {
    pendientes.push(
      `${ARCHIVO_RECORTE}: el pedido no trae el recorte enderezado (logotipo del catálogo o pedido retomado del borrador). Trazar sobre el original.`,
    );
  }

  /* ── 3 · El limpio, con su aviso ── */
  let limpio: ImagenRgba | null = null;
  if (e.limpio) {
    try {
      limpio = await rgbaDeDataUrl(e.limpio);
      await escribir(ARCHIVO_LIMPIO, limpio);
      avisos.push(AVISO_LIMPIO);
      if (!vista) vista = vistaChica(limpio);
      if (!arteParaTrazar) arteParaTrazar = ARCHIVO_LIMPIO;
    } catch (err) {
      pendientes.push(
        `${ARCHIVO_LIMPIO}: no se pudo leer (${err instanceof Error ? err.message : "sin motivo"}).`,
      );
    }
  } else {
    pendientes.push(`${ARCHIVO_LIMPIO}: no llegó la versión sin fondo; no hay versión limpia.`);
  }

  /* ── 4 · Colores planos, del RÁSTER y con la paleta de hilos propuesta ── */
  const paleta = ficha.mapaHilos
    .map((r) => rgbDeHilo(r.hiloRgb))
    .filter((c): c is [number, number, number] => c !== null);
  if (limpio && paleta.length > 0) {
    await escribir(ARCHIVO_COLORES_PLANOS, aColoresPlanos(limpio, paleta));
    avisos.push(AVISO_COLORES_PLANOS);
  } else if (limpio) {
    pendientes.push(
      `${ARCHIVO_COLORES_PLANOS}: la ficha no trae hilos con color, así que no hay paleta a la que reducir. La reducción la hace Diseño en Wilcom (Prepare Bitmap Colors).`,
    );
  }

  /* ── 5 · La tira ── */
  if (arte) {
    try {
      const tira = await tiraDeLaTransformacion(arte, e.imagenesDeLaTira ?? {});
      const b = bytesDeDataUrl(tira.png);
      if (b) contenidos.push({ nombre: "transformacion.png", mime: "image/png", bytes: b });
    } catch {
      /* La tira es de auditoría; su falta no frena la carpeta, pero se dice. */
      avisos.push("No se pudo armar transformacion.png (la tira de qué se le hizo a la foto).");
    }
  }

  /* ── 6 · El vector, sólo si es fiel, y aparte ── */
  const veredicto = arte?.fidelidad.veredicto ?? null;
  let borrador: PaqueteDeDiseno["borradorVectorial"];
  if (arte && veredicto === "fiel") {
    const { derivados, encuadrado } = await generarDerivados(arte.vector, { conPng: false });
    const svg = encuadrado?.svg ?? arte.vector.svg;
    contenidos.push({
      nombre: `${CARPETA_BORRADOR_VECTORIAL}/logo.svg`,
      mime: "image/svg+xml",
      bytes: texto(svg),
    });
    const pdf = derivados.pdf ? bytesDeDataUrl(derivados.pdf) : null;
    if (pdf) {
      contenidos.push({
        nombre: `${CARPETA_BORRADOR_VECTORIAL}/logo.pdf`,
        mime: "application/pdf",
        bytes: pdf,
      });
    }
    borrador = {
      incluido: true,
      veredicto,
      motivo: `Borrador automático, verificar contra ${ARCHIVO_RECORTE}: ${arte.fidelidad.motivo}`,
    };
  } else {
    borrador = {
      incluido: false,
      veredicto,
      motivo: arte
        ? `El vector no va: su veredicto es «${veredicto}», no «fiel». ${arte.fidelidad.motivo}`
        : "No hubo vector. No hace falta: el arte para trazar es el recorte.",
    };
    if (arte) avisos.push(borrador.motivo);
  }

  /* ── Pendientes: lo que la ficha ya sabía, luego lo que le faltó al paquete ── */
  const todos = [
    ...ficha.pendientes.map((p) => p.que),
    ...(medida?.aviso ? [medida.aviso] : []),
    ...(medida
      ? []
      : [
          "La ficha no trae medida por posición: los PNG van sin ppp ni milímetros y la carpeta dice 0x0mm. La medida la decide Diseño.",
        ]),
    ...(cliente === CLIENTE_PENDIENTE
      ? [
          "El paquete se armó sin nombre de cliente: la carpeta queda como CLIENTE-PENDIENTE y hay que renombrarla al entregarla.",
        ]
      : []),
    ...pendientes,
    ...avisos,
    ...(arte?.advertencias.filter((a) => a.severidad === "rojo").map((a) => a.mensaje) ?? []),
    MOTIVO_SIN_BORRADOR,
  ];
  const unicos = [...new Set(todos)];

  const archivos = [...contenidos.map((c) => c.nombre), "ficha-logotipo.json", "hoja-de-arte.pdf"];
  const paquete: PaqueteDeDiseno = {
    codigoLogotipo: codigo,
    carpeta,
    archivos,
    arteParaTrazar,
    vectorDeOrigen,
    borradorVectorial: borrador,
    rasteres,
    pendientes: unicos,
    ficha,
  };

  const impresa = fichaParaImprimir(ficha);
  const identificacion = [
    `Carpeta: ${carpeta}`,
    ...impresa.encabezado.map((r) => `${r.etiqueta}: ${r.valor}`),
    ...impresa.posiciones.map((r) => `Medida · ${r.etiqueta}: ${r.valor}`),
    ...impresa.hilos.map((r) => `Hilo · ${r.etiqueta}: ${r.valor}`),
  ];
  const renglonesDeArchivos = [
    ...(e.original
      ? [
          `${nombreDelOriginal(e.original.nombre)} · ${vectorDeOrigen ? "VECTOR DE ORIGEN · usar este" : "el archivo del cliente, intacto"}`,
        ]
      : []),
    ...rasteres.map(
      (r) =>
        `${r.archivo} · ${r.anchoPx} × ${r.altoPx} px nativos${r.ppp ? ` · ${r.ppp} ppp al tamaño de bordado` : " · sin medida"}` +
        (r.archivo === ARCHIVO_RECORTE ? " · EL ARTE" : ""),
    ),
    borrador.incluido
      ? `${CARPETA_BORRADOR_VECTORIAL}/ · logo.svg y logo.pdf: borrador automático, opcional`
      : `Sin borrador vectorial: ${borrador.motivo}`,
  ];

  contenidos.push({
    nombre: "ficha-logotipo.json",
    mime: "application/json",
    bytes: texto(
      JSON.stringify(
        {
          carpeta,
          codigoLogotipo: codigo,
          instruccion: INSTRUCCION_WILCOM,
          arteParaTrazar,
          vectorDeOrigen,
          archivos,
          rasteres,
          borradorVectorial: borrador,
          pendientes: unicos,
          ficha,
          eleccion: e.eleccion ? { ...e.eleccion, png: e.eleccion.png ? "(ráster)" : null } : null,
          loQueNoAutomatiza: LO_QUE_NO_AUTOMATIZA,
        },
        null,
        2,
      ),
    ),
  });
  contenidos.push({
    nombre: "hoja-de-arte.pdf",
    mime: "application/pdf",
    bytes: await hojaSinVectorPdf({
      carpeta,
      pendientes: unicos,
      identificacion,
      entregables: { svg: null, png: null },
      vista,
      titulo: "HOJA DE ARTE",
      instruccion: vectorDeOrigen
        ? `${INSTRUCCION_VECTOR_DE_ORIGEN} ${INSTRUCCION_WILCOM}`
        : INSTRUCCION_WILCOM,
      tituloVista: `EL ARTE · ${arteParaTrazar ?? "sin recorte"} (vista reducida, NO a tamaño real)`,
      archivos: renglonesDeArchivos,
    }),
  });

  return { paquete, contenidos };
}
