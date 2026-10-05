/* La carpeta cuando NO hay vector.
 *
 * En la parada 3 del portal una persona rechazó el vector —o el trazo no
 * salió— y eligió un ráster (`eleccion-del-arte.ts`). Diseño igual necesita
 * una carpeta: sin ella, el archivo se pasaba a mano y sin medida. Pero esta
 * carpeta NO se parece a la del vector a propósito:
 *
 *   · el nombre termina en `_NO-VECTORIAL`, para que se note en el explorador;
 *   · no hay `logo.svg` ni `logo.pdf`: no se envuelve un ráster en un SVG para
 *     que parezca vector;
 *   · el PNG se llama `logo-escalado-NO-VECTORIAL.png`, y la declaración del
 *     portal va la primera de los pendientes, en rojo.
 *
 * LA FICHA SIGUE SIENDO LA ÚNICA FUENTE: la medida sale de `ficha.tamano`, la
 * elección sale tal cual del portal, y nada se recalcula aquí. */

import type { EleccionDelArte } from "@/lib/eleccion-del-arte";
import { fichaParaImprimir, type FichaLogotipo } from "@/lib/ficha-logotipo";
import { carpetaDelPaquete } from "@/lib/paquete-de-arte";
import type { EntregablesDelPaquete } from "@/lib/paquete-arte/entregable";
import {
  CLIENTE_PENDIENTE,
  MOTIVO_SIN_BORRADOR,
  TECNICA_PENDIENTE,
  type ArchivoEscrito,
} from "@/lib/paquete-arte/armar";
import {
  ARCHIVO_PNG_RASTER,
  DECLARACION_NO_VECTORIAL,
  escalarLanczosPorPasos,
  pngDesdeRaster,
} from "@/lib/paquete-arte/escalado";
import { hojaSinVectorPdf, LO_QUE_NO_AUTOMATIZA } from "@/lib/paquete-arte/hoja";
import { bytesDeDataUrl, decodificarPng } from "@/lib/paquete-arte/png";

export const SUFIJO_NO_VECTORIAL = "_NO-VECTORIAL";

/** Otro tipo, a propósito: sin `arte` vectorial que fingir, con la elección
 *  del portal y su declaración, y con el PNG marcado «no vectorial, escalado». */
export type PaqueteSinVector = {
  codigoLogotipo: string;
  carpeta: string;
  archivos: readonly string[];
  ficha: FichaLogotipo;
  eleccion: EleccionDelArte;
  pendientes: readonly string[];
  entregables: EntregablesDelPaquete;
};

export type EntradaSinVector = {
  ficha: FichaLogotipo;
  eleccion: EleccionDelArte;
  cliente?: string | null;
  original?: { nombre: string; bytes: Uint8Array } | null;
};

export type PaqueteSinVectorListo = {
  paquete: PaqueteSinVector;
  contenidos: readonly ArchivoEscrito[];
  msPng?: number;
};

const texto = (s: string): Uint8Array => new TextEncoder().encode(s);

/** La medida del arte según la ficha: su `tamano`, y si viene vacío, la
 *  `medidaFinal` que el ajuste dejó en las posiciones. Las dos son de la ficha;
 *  no se inventa una tercera. Si las posiciones no coinciden entre sí, se usa
 *  la primera y se dice. */
export function medidaDeLaFicha(
  ficha: FichaLogotipo,
): { anchoMm: number; altoMm: number; fuente: string; aviso: string | null } | null {
  const ok = (m: { ancho: number | null; alto: number | null } | null | undefined) =>
    m != null && m.ancho != null && m.alto != null && m.ancho > 0 && m.alto > 0;
  if (ok(ficha.tamano)) {
    return {
      anchoMm: (ficha.tamano.ancho ?? 0) * 10,
      altoMm: (ficha.tamano.alto ?? 0) * 10,
      fuente: "tamaño de la ficha",
      aviso: null,
    };
  }
  const conMedida = ficha.posiciones.filter((p) => ok(p.medidaFinal));
  const primera = conMedida[0]?.medidaFinal;
  if (!primera || primera.ancho == null || primera.alto == null) return null;
  const distintas = new Set(conMedida.map((p) => `${p.medidaFinal?.ancho}x${p.medidaFinal?.alto}`));
  return {
    anchoMm: primera.ancho * 10,
    altoMm: primera.alto * 10,
    fuente: `medida final de ${conMedida[0]?.posicion ?? "la primera posición"}`,
    aviso:
      distintas.size > 1
        ? `Las posiciones de la ficha piden ${distintas.size} medidas distintas; el PNG se escaló a la de ${conMedida[0]?.posicion ?? "la primera"} (${primera.ancho} × ${primera.alto} cm).`
        : null,
  };
}

/** SIN VECTOR YA NO ES UN CASO ESPECIAL (2026-10-04): el arte para Diseño es
 *  el recorte siempre, haya vector o no. Misma carpeta que `prepararPaquete`,
 *  sin `_NO-VECTORIAL` y sin agrandar con Lanczos (`diseno.ts`). */
export async function prepararPaqueteSinVector(
  e: EntradaSinVector & { recorte?: string | null; limpio?: string | null },
): Promise<PaqueteSinVectorListo> {
  const { prepararPaqueteDeDiseno } = await import("@/lib/paquete-arte/diseno");
  const { ficha, eleccion } = e;
  /* El ráster que eligió la parada 3: si es el recorte original, ES el recorte;
   * si es el logotipo del paso 2 o el recorte plano, es la versión sin fondo. */
  const esRecorte = eleccion.arte === "recorte-original";
  const listo = await prepararPaqueteDeDiseno({
    ficha,
    eleccion,
    cliente: e.cliente ?? null,
    original: e.original ?? null,
    recorte: e.recorte ?? (esRecorte ? eleccion.png : null),
    limpio:
      e.limpio ??
      (!esRecorte ? eleccion.png : null) ??
      (ficha.imagen.original?.startsWith("data:image/") ? ficha.imagen.original : null),
  });
  return {
    paquete: {
      codigoLogotipo: listo.paquete.codigoLogotipo,
      carpeta: listo.paquete.carpeta,
      archivos: listo.paquete.archivos,
      ficha,
      eleccion,
      pendientes: listo.paquete.pendientes,
      entregables: { svg: null, png: null },
    },
    contenidos: listo.contenidos,
  };
}

/** LA CARPETA VIEJA SIN VECTOR: el ráster agrandado con Lanczos a ≥ 1200 ppp.
 *  Ya no sale a Diseño (agrandar no agrega información); queda para las evals
 *  del escalado. */
export async function prepararPaqueteSinVectorEscalado(
  e: EntradaSinVector,
): Promise<PaqueteSinVectorListo> {
  const { ficha, eleccion } = e;
  const cliente = e.cliente?.trim() || CLIENTE_PENDIENTE;
  const medida = medidaDeLaFicha(ficha);
  const medidaMm = medida ? { anchoMm: medida.anchoMm, altoMm: medida.altoMm } : null;

  const codigo = ficha.codigo ?? "SIN-CODIGO";
  const carpeta =
    carpetaDelPaquete({
      codigoLogotipo: codigo,
      cliente,
      tecnica: ficha.tecnica ?? TECNICA_PENDIENTE,
      anchoMm: medidaMm?.anchoMm ?? 0,
      altoMm: medidaMm?.altoMm ?? 0,
    }) + SUFIJO_NO_VECTORIAL;

  /* PRIMERO LO QUE NO ES. La declaración del portal —con su confianza— y la
   * del escalado van antes que cualquier otra cosa. */
  const pendientes: string[] = [];
  if (eleccion.declaracion) pendientes.push(eleccion.declaracion);
  pendientes.push(DECLARACION_NO_VECTORIAL);
  pendientes.push(...ficha.pendientes.map((p) => p.que));
  if (medida?.aviso) pendientes.push(medida.aviso);
  if (!medidaMm) {
    pendientes.push(
      "La ficha no trae medida: el PNG no declara ppp ni milímetros, sólo píxeles. La medida la decide Diseño.",
    );
  }
  if (cliente === CLIENTE_PENDIENTE) {
    pendientes.push(
      "El paquete se armó sin nombre de cliente: la carpeta queda como CLIENTE-PENDIENTE y hay que renombrarla al entregarla.",
    );
  }

  const contenidos: ArchivoEscrito[] = [];
  let entregables: EntregablesDelPaquete = { svg: null, png: null };
  let vista: { data: Uint8ClampedArray; width: number; height: number } | null = null;
  let msPng: number | undefined;

  const crudo = eleccion.png ? bytesDeDataUrl(eleccion.png) : null;
  if (!crudo) {
    pendientes.push(
      `${ARCHIVO_PNG_RASTER}: el portal no dejó el ráster elegido en la elección, así que no hay arte que escalar. Pasar el archivo a mano.`,
    );
  } else {
    try {
      const r = await pngDesdeRaster({ png: crudo, medidaMm });
      contenidos.push({ nombre: ARCHIVO_PNG_RASTER, mime: "image/png", bytes: r.bytes });
      const { ms, ...info } = r.info;
      msPng = ms;
      entregables = { svg: null, png: info };
      if (!r.recortado) {
        pendientes.push(
          "El ráster elegido no tiene transparencia: no se recortó a la tinta y el margen parejo rodea el recorte completo, fondo incluido.",
        );
      }
      if (info.topeAplicado) {
        pendientes.push(
          `El PNG escalado se topó en ${info.anchoPx} × ${info.altoPx} px para no agotar la memoria del iPad: quedó a ${info.ppp ?? "?"} ppp, menos de lo que pide la regla.`,
        );
      }
      const fuente = await decodificarPng(crudo);
      const k = Math.min(1, 600 / Math.max(fuente.width, fuente.height));
      vista =
        k < 1
          ? escalarLanczosPorPasos(
              fuente,
              Math.max(1, Math.round(fuente.width * k)),
              Math.max(1, Math.round(fuente.height * k)),
            )
          : fuente;
    } catch (err: unknown) {
      /* NO SE FINGE: si no se pudo escalar, el ráster va tal cual, con otro
       * nombre, y se dice por qué. */
      const tipo = eleccion.png?.slice(5, eleccion.png.indexOf(";")) ?? "";
      const ext = tipo.split("/")[1]?.replace("jpeg", "jpg") || "bin";
      contenidos.push({
        nombre: `arte-elegido-SIN-ESCALAR.${ext}`,
        mime: tipo || "application/octet-stream",
        bytes: crudo,
      });
      pendientes.push(
        `${ARCHIVO_PNG_RASTER}: no se pudo escalar el ráster elegido (${err instanceof Error ? err.message : "sin motivo"}). Va tal cual como arte-elegido-SIN-ESCALAR.${ext}.`,
      );
    }
  }

  if (e.original) {
    contenidos.push({
      nombre: e.original.nombre,
      mime: "application/octet-stream",
      bytes: e.original.bytes,
    });
  } else {
    pendientes.push(
      "El paquete va sin el archivo original del cliente: si algo no cuadra, no hay contra qué compararlo.",
    );
  }
  pendientes.push(MOTIVO_SIN_BORRADOR);
  const unicos = [...new Set(pendientes)];

  const impresa = fichaParaImprimir(ficha);
  const identificacion = [
    `Carpeta: ${carpeta}`,
    ...impresa.encabezado.map((r) => `${r.etiqueta}: ${r.valor}`),
    ...impresa.posiciones.map((r) => `${r.etiqueta}: ${r.valor}`),
  ];

  const nombres = [...contenidos.map((c) => c.nombre), "ficha-logotipo.json", "hoja-de-arte.pdf"];
  const paquete: PaqueteSinVector = {
    codigoLogotipo: codigo,
    carpeta,
    archivos: nombres,
    ficha,
    eleccion,
    pendientes: unicos,
    entregables,
  };

  contenidos.push({
    nombre: "ficha-logotipo.json",
    mime: "application/json",
    bytes: texto(
      JSON.stringify(
        {
          carpeta,
          codigoLogotipo: codigo,
          vectorial: false,
          archivos: nombres,
          pendientes: unicos,
          ficha,
          /* El PNG ya va como archivo: no se duplica en base64. */
          eleccion: { ...eleccion, png: entregables.png ? ARCHIVO_PNG_RASTER : null },
          entregables,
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
      entregables,
      vista,
    }),
  });

  return { paquete, contenidos, ...(msPng === undefined ? {} : { msPng }) };
}
