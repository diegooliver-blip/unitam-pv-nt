import { useEffect, useState } from "react";

import {
  MAX_LARGO_BASE64_DE_RECORTE,
  MENSAJE_IA,
  MENSAJE_RAPIDA,
  type EntradaDeLogotipoHD,
  type RespuestaDeLogotipoHD,
} from "@/server/logotipos/hd-contrato";

/* LA VÍA HD DEL LOGOTIPO, DEL LADO DE LA PANTALLA (Diego, 2026-10-07).
 *
 * Diseño recibe SIEMPRE la mejor calidad y resolución. Tras «Marca tu
 * logotipo» el pipeline de siempre corre sobre el recorte y, EN PARALELO, esta
 * cascada sube ese mismo recorte a HD:
 *   (a) servidor `procesarLogotipoHD` (Replicate ×4 + fondo);
 *   (b) si responde `delegar-local` y la tablet tiene WebGPU, el modelo
 *       abierto en el navegador (`mejorarLogotipoLocal`);
 *   (c) sin WebGPU, o si la local falla: `procesarLogotipoHD` con
 *       `forzarServidor` (sharp lanczos3, «versión rápida»).
 * Sin WebGPU NUNCA se corre el modelo local pesado en CPU: sobrecalienta la
 * tablet. Nada de esto bloquea: el resultado del pipeline se enseña en cuanto
 * está; la HD llega después.
 *
 * LA COMPUERTA decide si la HD pasa a ser «Así lo dejamos»: blanco interno
 * eliminado ≤ 2 % del logotipo y silueta HD (alfa reducida al tamaño de la
 * máscara del pipeline) con IoU ≥ 0.90. Si no pasa, el recorte del pipeline
 * se queda y la HD se ofrece aparte como «Versión HD (revisar)». La elección
 * (circulito) y `arteAlNtDe` siguen siendo la única fuente: la HD sólo cambia
 * QUÉ PNG es «Así lo dejamos».
 *
 * Depurar: `window.__logoHd` guarda la última corrida (pasos, compuerta). */

export const UMBRAL_BLANCO_INTERNO = 0.02;
export const UMBRAL_IOU = 0.9;
/** Lado mayor al que se reduce un recorte que no cabe en el cuerpo. */
export const LADO_REDUCIDO = 2048;
export const MENSAJE_HD_IA = MENSAJE_IA;
export const MENSAJE_HD_RAPIDA = MENSAJE_RAPIDA;
export const ETIQUETA_REVISAR = "Versión HD (revisar)";
/** La cascada entera falló: se sigue con el recorte del pipeline, y se dice. */
export const MENSAJE_HD_NO_DISPONIBLE = "Sin versión HD: Diseño recibe este recorte";

export type ProveedorHD = "replicate" | "webgpu" | "wasm" | "sharp";
export type TipoProcesamientoHD = "ia_premium" | "version_rapida_sin_ia";

export type ResultadoCascadaHD =
  | {
      ok: true;
      /** dataURL PNG (o URL de Blob privado si el servidor la entregó así). */
      png: string;
      entrega: "data-url" | "blob-privado";
      ancho: number;
      alto: number;
      proveedor: ProveedorHD;
      tipoProcesamiento: TipoProcesamientoHD;
      /** ms por paso, en orden. */
      pasos: { paso: string; ms: number }[];
      /** Píxeles de blanco interno que la IA borró (null si no aplica). */
      blancoEliminado: number | null;
      /** Rastro de la cascada: «servidor:delegar-local», «local:fallo»… */
      rastro: string[];
    }
  | { ok: false; motivo: string; rastro: string[] };

export type DepsCascadaHD = {
  servidor: (e: EntradaDeLogotipoHD) => Promise<RespuestaDeLogotipoHD>;
  hayWebGPU: () => Promise<boolean>;
  local: (
    recorte: string,
    onProgreso: (p: { paso: string; avance: number }) => void,
  ) => Promise<
    | {
        ok: true;
        png: string;
        ancho: number;
        alto: number;
        pasos: { paso: string; ms: number }[];
        blancoEliminado: number | null;
        proveedor: "webgpu" | "wasm";
      }
    | { ok: false; motivo: string }
  >;
  /** Reduce un dataURL a ≤ `lado` px de lado mayor. */
  reducir: (dataUrl: string, lado: number) => Promise<string>;
  onEstado?: (e: EstadoHD) => void;
};

export type EstadoHD =
  | { fase: "inactiva" }
  | { fase: "corriendo"; mensaje: string; paso?: string; avance?: number }
  | { fase: "lista"; resultado: Extract<ResultadoCascadaHD, { ok: true }>; mensaje: string }
  | { fase: "fallo"; motivo: string };

const desdeServidor = (
  r: Extract<RespuestaDeLogotipoHD, { estado: "listo" }>,
  rastro: string[],
): ResultadoCascadaHD => ({
  ok: true,
  png: r.imagen.png,
  entrega: r.imagen.entrega,
  ancho: r.imagen.ancho,
  alto: r.imagen.alto,
  proveedor: r.tipoProcesamiento === "ia_premium" ? "replicate" : "sharp",
  tipoProcesamiento: r.tipoProcesamiento,
  pasos: r.pasos.map((p) => ({ paso: p.paso, ms: p.ms })),
  blancoEliminado: r.blancoInterno ? r.blancoInterno.pxEliminados : null,
  rastro,
});

/** La cascada (a)→(b)→(c). Pura: todo lo de afuera entra por `deps`. */
export async function correrCascadaHD(
  recorte: string,
  deps: DepsCascadaHD,
): Promise<ResultadoCascadaHD> {
  const rastro: string[] = [];
  const avisar = deps.onEstado ?? (() => {});
  avisar({ fase: "corriendo", mensaje: MENSAJE_HD_IA });
  let imagenBase64 = recorte;
  if (imagenBase64.length > MAX_LARGO_BASE64_DE_RECORTE) {
    imagenBase64 = await deps.reducir(recorte, LADO_REDUCIDO);
    rastro.push(`reducido:${LADO_REDUCIDO}`);
  }
  const rapida = async (): Promise<ResultadoCascadaHD> => {
    avisar({ fase: "corriendo", mensaje: MENSAJE_HD_RAPIDA });
    try {
      const r = await deps.servidor({ imagenBase64, opciones: { forzarServidor: true } });
      rastro.push(`rapida:${r.estado}`);
      if (r.estado === "listo") return desdeServidor(r, rastro);
      return { ok: false, motivo: r.estado === "error" ? r.mensaje : r.detalle, rastro };
    } catch (e) {
      rastro.push("rapida:excepcion");
      return { ok: false, motivo: e instanceof Error ? e.message : String(e), rastro };
    }
  };
  let r: RespuestaDeLogotipoHD;
  try {
    r = await deps.servidor({ imagenBase64 });
  } catch (e) {
    rastro.push("servidor:excepcion");
    return { ok: false, motivo: e instanceof Error ? e.message : String(e), rastro };
  }
  rastro.push(`servidor:${r.estado}`);
  if (r.estado === "listo") return desdeServidor(r, rastro);
  if (r.estado === "error") return { ok: false, motivo: r.mensaje, rastro };
  /* delegar-local */
  if (!(await deps.hayWebGPU())) {
    rastro.push("local:sin-webgpu");
    return rapida();
  }
  const l = await deps
    .local(imagenBase64, (p) =>
      avisar({ fase: "corriendo", mensaje: MENSAJE_HD_IA, paso: p.paso, avance: p.avance }),
    )
    .catch((e: unknown) => ({ ok: false as const, motivo: String(e) }));
  if (!l.ok) {
    rastro.push("local:fallo");
    return rapida();
  }
  rastro.push(`local:${l.proveedor}`);
  return {
    ok: true,
    png: l.png,
    entrega: "data-url",
    ancho: l.ancho,
    alto: l.alto,
    proveedor: l.proveedor,
    tipoProcesamiento: "ia_premium",
    pasos: l.pasos,
    blancoEliminado: l.blancoEliminado,
    rastro,
  };
}

/* ── LA COMPUERTA ─────────────────────────────────────────────────────── */

export type Compuerta = {
  pasa: boolean;
  /** Blanco interno eliminado / píxeles del logotipo del pipeline. */
  blancoInterno: number;
  iou: number;
  motivo: string | null;
};

/** Alfa (0–255) de una imagen, un byte por píxel. */
export type Alfa = { ancho: number; alto: number; a: Uint8Array | Uint8ClampedArray };

/** Reduce un alfa al tamaño pedido por promedio de área (vecino de caja). */
export function reducirAlfa(src: Alfa, ancho: number, alto: number): Uint8Array {
  const out = new Uint8Array(ancho * alto);
  const sx = src.ancho / ancho;
  const sy = src.alto / alto;
  for (let y = 0; y < alto; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let s = 0;
      let n = 0;
      for (let yy = y0; yy < y1 && yy < src.alto; yy++)
        for (let xx = x0; xx < x1 && xx < src.ancho; xx++) {
          s += src.a[yy * src.ancho + xx]!;
          n++;
        }
      out[y * ancho + x] = n ? Math.round(s / n) : 0;
    }
  }
  return out;
}

/** IoU de dos siluetas (alfa ≥ 128) del mismo tamaño. */
export function iouDeSiluetas(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let inter = 0;
  let union = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]! >= 128;
    const y = b[i]! >= 128;
    if (x && y) inter++;
    if (x || y) union++;
  }
  return union === 0 ? 1 : inter / union;
}

/** La compuerta, pura. `mascara` es el alfa del arte del pipeline. */
export function compuertaHD(
  hd: Alfa,
  mascara: Alfa,
  blancoEliminado: number | null,
  /** Píxeles de la HD COMPLETA (si `hd` llega reducida para comparar). */
  pxHdCompleta = hd.ancho * hd.alto,
): Compuerta {
  const reducida = reducirAlfa(hd, mascara.ancho, mascara.alto);
  const iou = iouDeSiluetas(reducida, mascara.a);
  let logo = 0;
  for (let i = 0; i < mascara.a.length; i++) if (mascara.a[i]! >= 128) logo++;
  /* `blancoEliminado` viene en px de la imagen HD; se lleva a px de la máscara. */
  const escala = (mascara.ancho * mascara.alto) / Math.max(1, pxHdCompleta);
  const blancoInterno =
    blancoEliminado == null ? 0 : (blancoEliminado * escala) / Math.max(1, logo);
  const motivos: string[] = [];
  if (blancoInterno > UMBRAL_BLANCO_INTERNO)
    motivos.push(`borró ${(blancoInterno * 100).toFixed(1)} % de blanco interno (tope 2 %)`);
  if (iou < UMBRAL_IOU)
    motivos.push(`la silueta se parece ${(iou * 100).toFixed(0)} % al recorte (mínimo 90 %)`);
  return {
    pasa: motivos.length === 0,
    blancoInterno,
    iou,
    motivo: motivos.length ? `La versión HD ${motivos.join(" y ")}.` : null,
  };
}

/* ── LO QUE SE GUARDA EN EL ARTE ─────────────────────────────────────── */

/** `arte.hd`: sólo números y textos (sobrevive al borrador). La imagen no. */
export type ArteHD = {
  proveedor: ProveedorHD;
  tipoProcesamiento: TipoProcesamientoHD;
  ancho: number;
  alto: number;
  pasos: { paso: string; ms: number }[];
  compuerta: { pasa: boolean; blancoInterno: number; iou: number };
};

export const selloHD = (t: TipoProcesamientoHD, ancho?: number, recorteAncho?: number) => {
  if (t === "version_rapida_sin_ia") return "Versión rápida";
  const f = ancho && recorteAncho ? Math.max(1, Math.round(ancho / recorteAncho)) : 4;
  return `HD ×${f} · IA`;
};

/* ── NAVEGADOR ────────────────────────────────────────────────────────── */

let gpu: Promise<boolean> | null = null;
/** WebGPU de verdad: `navigator.gpu` Y un adaptador que responda. */
export function hayWebGPU(): Promise<boolean> {
  if (gpu) return gpu;
  gpu = (async () => {
    try {
      const n = (typeof navigator !== "undefined" ? navigator : null) as
        (Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }) | null;
      if (!n?.gpu) return false;
      return (await n.gpu.requestAdapter()) != null;
    } catch {
      return false;
    }
  })();
  return gpu;
}

/** Al abrir /logotipo o el paso del logo: precarga la vía local SÓLO con WebGPU. */
export function prepararCapacidadHD(): void {
  void hayWebGPU().then(async (si) => {
    if (!si) return;
    const { precargarHdLocal } = await import("@/lib/vector/hd-local");
    precargarHdLocal();
  });
}

const cargarImagen = (src: string) =>
  new Promise<HTMLImageElement>((ok, mal) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => mal(new Error("no se pudo leer la imagen"));
    i.src = src;
  });

async function reducirDataUrl(dataUrl: string, lado: number): Promise<string> {
  const img = await cargarImagen(dataUrl);
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

/** Alfa de una imagen, reducida a ≤ `lado` px (para la compuerta). */
async function alfaDe(src: string, lado = 512): Promise<Alfa> {
  const img = await cargarImagen(src);
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const ancho = Math.max(1, Math.round(img.naturalWidth * k));
  const alto = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, ancho, alto);
  const d = g.getImageData(0, 0, ancho, alto).data;
  const a = new Uint8Array(ancho * alto);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]!;
  return { ancho, alto, a };
}

const blobADataUrl = (b: Blob) =>
  new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(r.error);
    r.readAsDataURL(b);
  });

function depsDelNavegador(onEstado: (e: EstadoHD) => void): DepsCascadaHD {
  return {
    servidor: async (data) => {
      const { procesarLogotipoHD } = await import("@/server/logotipos/hd");
      return procesarLogotipoHD({ data });
    },
    hayWebGPU,
    local: async (recorte, onProgreso) => {
      const { mejorarLogotipoLocal } = await import("@/lib/vector/hd-local");
      const blob = await (await fetch(recorte)).blob();
      const r = await mejorarLogotipoLocal(blob, { quitarFondo: true, escala: 4, onProgreso });
      if (!r.ok) return { ok: false, motivo: r.motivo };
      return {
        ok: true,
        png: await blobADataUrl(r.png),
        ancho: r.ancho,
        alto: r.alto,
        pasos: r.pasos.map((p) => ({ paso: p.paso, ms: p.ms })),
        blancoEliminado: r.diferencias
          ? r.diferencias.blancoInternoQueLaIaBorraba - r.diferencias.blancoInternoConservado
          : null,
        proveedor: r.proveedor,
      };
    },
    reducir: reducirDataUrl,
    onEstado,
  };
}

/** Lo que la pantalla necesita de la HD. */
export type VistaHD = {
  estado: EstadoHD;
  /** La HD pasó la compuerta: es «Así lo dejamos». */
  aceptada: boolean;
  compuerta: Compuerta | null;
  /** Para guardar en `arte.hd`. */
  arte: ArteHD | null;
};

/**
 * Corre la cascada HD sobre `recorte` (el recorte de «Marca tu logotipo»).
 * `referencia`: el arte del pipeline (con fondo) y su versión sin fondo; la
 * compuerta compara con la sin fondo si la HD trae transparencia, si no con
 * el arte con fondo (la versión rápida no quita el fondo).
 */
export function useLogoHD(
  recorte: string | null | undefined,
  referencia: { conFondo: string | null; sinFondo: string | null } | null,
): VistaHD {
  const [estado, setEstado] = useState<EstadoHD>({ fase: "inactiva" });
  const [compuerta, setCompuerta] = useState<Compuerta | null>(null);

  useEffect(() => {
    if (!recorte || !recorte.startsWith("data:image/")) {
      setEstado({ fase: "inactiva" });
      return;
    }
    let vivo = true;
    setCompuerta(null);
    const avisar = (e: EstadoHD) => vivo && setEstado(e);
    void correrCascadaHD(recorte, depsDelNavegador(avisar)).then((r) => {
      if (!vivo) return;
      (globalThis as { __logoHd?: unknown }).__logoHd = r;
      if (!r.ok) {
        console.warn("[logo-hd]", r.motivo, r.rastro);
        setEstado({ fase: "fallo", motivo: r.motivo });
        return;
      }
      setEstado({
        fase: "lista",
        resultado: r,
        mensaje: r.tipoProcesamiento === "ia_premium" ? MENSAJE_HD_IA : MENSAJE_HD_RAPIDA,
      });
    });
    return () => {
      vivo = false;
    };
  }, [recorte]);

  const lista = estado.fase === "lista" ? estado.resultado : null;
  const conFondo = referencia?.conFondo ?? null;
  const sinFondo = referencia?.sinFondo ?? null;
  useEffect(() => {
    if (!lista || lista.entrega !== "data-url" || !(conFondo || sinFondo)) return;
    let vivo = true;
    void (async () => {
      try {
        const hd = await alfaDe(lista.png);
        let transparente = 0;
        for (let i = 0; i < hd.a.length; i++) if (hd.a[i]! < 128) transparente++;
        const ref =
          transparente / hd.a.length > 0.01 ? (sinFondo ?? conFondo) : (conFondo ?? sinFondo);
        const mascara = await alfaDe(ref!);
        /* El blanco viene en px de la HD completa; la compuerta lo escala con
         * el tamaño real, no con el reducido. */
        const c = compuertaHD(hd, mascara, lista.blancoEliminado, lista.ancho * lista.alto);
        if (vivo) setCompuerta(c);
      } catch (e) {
        if (vivo)
          setCompuerta({
            pasa: false,
            blancoInterno: 0,
            iou: 0,
            motivo: `No se pudo comparar: ${String(e)}`,
          });
      }
    })();
    return () => {
      vivo = false;
    };
  }, [lista, conFondo, sinFondo]);

  const aceptada = !!lista && lista.entrega === "data-url" && !!compuerta?.pasa;
  const arte: ArteHD | null =
    lista && compuerta
      ? {
          proveedor: lista.proveedor,
          tipoProcesamiento: lista.tipoProcesamiento,
          ancho: lista.ancho,
          alto: lista.alto,
          pasos: lista.pasos,
          compuerta: {
            pasa: compuerta.pasa,
            blancoInterno: compuerta.blancoInterno,
            iou: compuerta.iou,
          },
        }
      : null;
  return { estado, aceptada, compuerta, arte };
}

/** Lo que enseñan la estación y el resultado. */
export type HdEnPantalla = {
  /** Estado discreto mientras corre: «Optimizando detalles con IA…» o «Usando la versión rápida». */
  aviso: string | null;
  /** Avance por paso, si lo hay. */
  paso: string | null;
  /** El PNG HD (si llegó como dataURL). */
  png: string | null;
  /** «HD ×4 · IA» o «Versión rápida». */
  sello: string | null;
  /** Pasó la compuerta: es «Así lo dejamos». */
  aceptada: boolean;
  /** Por qué se ofrece aparte. */
  motivo: string | null;
};

export function hdEnPantalla(v: VistaHD): HdEnPantalla {
  const e = v.estado;
  if (e.fase === "corriendo")
    return {
      aviso: e.mensaje,
      paso: e.paso
        ? `${e.paso}${e.avance != null ? ` · ${Math.round(e.avance * 100)} %` : ""}`
        : null,
      png: null,
      sello: null,
      aceptada: false,
      motivo: null,
    };
  if (e.fase === "fallo")
    return {
      aviso: MENSAJE_HD_NO_DISPONIBLE,
      paso: null,
      png: null,
      sello: null,
      aceptada: false,
      motivo: e.motivo,
    };
  if (e.fase !== "lista")
    return { aviso: null, paso: null, png: null, sello: null, aceptada: false, motivo: null };
  const r = e.resultado;
  const rapida = r.tipoProcesamiento === "version_rapida_sin_ia";
  return {
    aviso: rapida ? MENSAJE_HD_RAPIDA : null,
    paso: null,
    png: r.entrega === "data-url" ? r.png : null,
    sello: selloHD(r.tipoProcesamiento),
    aceptada: v.aceptada,
    motivo:
      r.entrega !== "data-url"
        ? "La versión HD pesa demasiado para enseñarse aquí; Diseño la pide aparte."
        : (v.compuerta?.motivo ?? null),
  };
}
