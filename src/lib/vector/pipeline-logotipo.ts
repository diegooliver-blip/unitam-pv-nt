/* El pipeline de la foto del logotipo, en una sola pieza · la parte pura.
 *
 *   recibir → pre-análisis → identificar (red + clásico) → recortar →
 *   quitar el fondo → recortar al contorno con margen parejo y centrar →
 *   vectorizar SIEMPRE → (exportar: PNG transparente + SVG, en el navegador)
 *
 * POR QUÉ EXISTE. Hasta el 2026-09-25 cada pantalla armaba su propio camino:
 * `ajustarLogotipo` (logo-imagen.ts) sí pasaba por el pre-análisis y el
 * detector, pero el portal del logotipo recibía la FOTO CRUDA y le proponía
 * como recorte la foto entera (medido: «1400 × 1050 px, el logotipo ocupa
 * casi toda la foto») con su propia máscara, sin enderezar ni ubicar nada.
 * Una sola entrada es la única manera de que dos pantallas no den dos recortes
 * distintos del mismo logotipo.
 *
 * MÓDULO PURO: recibe la localización ya hecha (`localizarYPreAnalizar`) y
 * píxeles; no toca canvas ni runtime. Lo usan igual el navegador
 * (`preparar-logotipo.ts`) y los evals. Costo: cero dólares; se mide el
 * tiempo de cada etapa.
 *
 * NUNCA INVENTA. Si la foto no alcanza, sale `volver-a-tomar` con lo que hay
 * que volver a tomar y NINGÚN arte. Si el trazo falla, sale `sin-vector` con
 * el motivo y el PNG recortado, marcado: el vector no se finge. */

import { separarDelFondo } from "@/lib/mascara";
import { compilarVector, sinHalo, type Compilado } from "@/lib/vector/compilar";
import type { Localizacion } from "@/lib/vector/localizar-logotipo";
import type { PreAnalisis } from "@/lib/vector/pre-analisis";
import type { DeteccionDeclarada } from "@/lib/vector/detector-logotipo";
import {
  ajustarAlContorno,
  MARGEN_PAREJO,
  type ArteAlContorno,
  type ImagenRgba,
} from "@/lib/vector/ajuste-al-contorno";

export type IdEtapa =
  "pre-analisis" | "identificar" | "recortar" | "quitar-fondo" | "centrar" | "vectorizar";

export type Etapa = {
  id: IdEtapa;
  estado: "hecha" | "sin-cambios" | "fallo" | "no-corrio";
  /** En palabras de mostrador. */
  que: string;
  ms: number;
};

export type EstadoDelLogotipo = "listo" | "sin-vector" | "volver-a-tomar";

export type LogotipoEnPixeles = {
  estado: EstadoDelLogotipo;
  preAnalisis: PreAnalisis;
  deteccion: DeteccionDeclarada;
  /** Lo que sale del pre-análisis: enderezado y recortado con fondo. */
  recorte: ImagenRgba;
  /** El logotipo solo, fondo transparente, margen parejo. `null` si no hubo
   *  tinta o la foto no alcanzó. */
  alContorno: ArteAlContorno | null;
  compilado: Compilado | null;
  svg: string | null;
  anchoMm: number | null;
  altoMm: number | null;
  /** Por qué no hay vector, si no lo hay. */
  motivoSinVector: string | null;
  /** Qué volver a tomar, en palabras para el cliente. Vacío si alcanzó. */
  volverATomar: string[];
  etapas: Etapa[];
};

export type OpcionesDelPipeline = {
  posicion?: string | null;
  /** La decisión del fondo es de una persona; por omisión se propone quitarlo
   *  (`FONDO_POR_OMISION` del portal). `false` conserva el recorte con fondo. */
  quitarFondo?: boolean;
  margen?: number;
};

const ahora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Qué volver a tomar, sacado de los problemas del pre-análisis. */
export function queVolverATomar(p: PreAnalisis): string[] {
  const lista = p.problemas.map((x) => x.volverATomar).filter((x): x is string => Boolean(x));
  if (p.veredicto === "volver-a-tomar" && lista.length === 0) {
    lista.push(
      "Vuelve a tomar la foto del logotipo, de frente, con luz pareja y que se vea completo.",
    );
  }
  return [...new Set(lista)];
}

export function prepararDesdeLaLocalizacion(
  loc: Localizacion,
  opciones: OpcionesDelPipeline = {},
): LogotipoEnPixeles {
  const { preAnalisis, deteccion } = loc;
  const etapas: Etapa[] = [];
  const quitar = opciones.quitarFondo ?? true;

  etapas.push({
    id: "pre-analisis",
    estado: preAnalisis.veredicto === "volver-a-tomar" ? "fallo" : "hecha",
    que: preAnalisis.resumen || `Foto ${preAnalisis.veredicto}.`,
    ms: 0,
  });
  etapas.push({
    id: "identificar",
    estado: preAnalisis.diagnostico.logo.caja ? "hecha" : "fallo",
    que: deteccion.resumen,
    ms: 0,
  });

  const base = {
    preAnalisis,
    deteccion,
    recorte: preAnalisis.imagen,
    volverATomar: queVolverATomar(preAnalisis),
  };

  if (preAnalisis.veredicto === "volver-a-tomar") {
    for (const id of ["recortar", "quitar-fondo", "centrar", "vectorizar"] as const)
      etapas.push({
        id,
        estado: "no-corrio",
        que: "La foto no alcanza: no se inventa un recorte.",
        ms: 0,
      });
    return {
      ...base,
      estado: "volver-a-tomar",
      alContorno: null,
      compilado: null,
      svg: null,
      anchoMm: null,
      altoMm: null,
      motivoSinVector: "La foto no alcanza para sacar el logotipo.",
      etapas,
    };
  }

  etapas.push({
    id: "recortar",
    estado: preAnalisis.aplicado ? "hecha" : "sin-cambios",
    que: preAnalisis.aplicado
      ? `Recortado y enderezado: ${preAnalisis.imagen.width} × ${preAnalisis.imagen.height} px.`
      : "Ya venía recortado: no se tocó.",
    ms: 0,
  });

  let t = ahora();
  const recorte = preAnalisis.imagen;
  const separacion = separarDelFondo(recorte);
  const mascara = quitar
    ? sinHalo(recorte, separacion.mascara)
    : new Array<boolean>(recorte.width * recorte.height).fill(true);
  etapas.push({
    id: "quitar-fondo",
    estado: quitar ? "hecha" : "sin-cambios",
    que: quitar
      ? separacion.metodo === "alfa"
        ? "Ya venía sin fondo."
        : "Se quitó el fondo siguiéndolo desde las orillas, sin tocar los claros de adentro, y sin el anillo del antialias."
      : "Se conservó el fondo: así lo decidió una persona.",
    ms: ahora() - t,
  });

  t = ahora();
  const alContorno = ajustarAlContorno(recorte, mascara, opciones.margen ?? MARGEN_PAREJO);
  etapas.push({
    id: "centrar",
    estado: alContorno ? "hecha" : "fallo",
    que: alContorno
      ? `Recortado al contorno y centrado, ${alContorno.margenPx} px de margen por lado${
          alContorno.fragmentosQuitados
            ? `; se quitaron ${alContorno.fragmentosQuitados} fragmento(s) de 1–2 px`
            : ""
        }.`
      : "Después de quitar el fondo no quedó tinta: no hay logotipo que recortar.",
    ms: ahora() - t,
  });

  if (!alContorno) {
    etapas.push({
      id: "vectorizar",
      estado: "no-corrio",
      que: "Sin tinta no hay qué trazar.",
      ms: 0,
    });
    return {
      ...base,
      estado: "volver-a-tomar",
      volverATomar: base.volverATomar.length
        ? base.volverATomar
        : ["No se distingue el logotipo del fondo. Vuelve a tomar la foto con más contraste."],
      alContorno: null,
      compilado: null,
      svg: null,
      anchoMm: null,
      altoMm: null,
      motivoSinVector: "Después de quitar el fondo no quedó tinta.",
      etapas,
    };
  }

  /* VECTORIZAR SIEMPRE. Si el trazo revienta o sale vacío, se DECLARA: el
   * PNG recortado sigue, marcado sin vector, y el motivo viaja. */
  t = ahora();
  let compilado: Compilado | null = null;
  let motivoSinVector: string | null = null;
  try {
    compilado = compilarVector(alContorno.imagen, {
      posicion: opciones.posicion ?? null,
      quitarFondo: true,
    });
    if (!compilado.resultado) motivoSinVector = compilado.motivo;
  } catch (e) {
    motivoSinVector = `El trazo falló: ${e instanceof Error ? e.message : String(e)}. El arte viaja marcado sin vectorizar.`;
  }
  const r = compilado?.resultado ?? null;
  etapas.push({
    id: "vectorizar",
    estado: r ? "hecha" : "fallo",
    que: r ? compilado!.motivo : (motivoSinVector ?? "No se pudo vectorizar."),
    ms: ahora() - t,
  });

  return {
    ...base,
    estado: r ? "listo" : "sin-vector",
    alContorno,
    compilado,
    svg: r?.svg ?? null,
    anchoMm: r?.anchoMm ?? null,
    altoMm: r?.altoMm ?? null,
    motivoSinVector,
    etapas,
  };
}
