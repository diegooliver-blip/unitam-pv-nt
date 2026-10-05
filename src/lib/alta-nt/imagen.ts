import { aArchivoDelErp, CALIDAD_JPEG, MIME_DEL_ERP } from "@/lib/formato-para-el-erp";
import type { ImagenDelAlta } from "@/lib/alta-nt/contrato";
import type { Fidelidad } from "@/lib/arte-vectorial";
import type { ImagenRgba } from "@/lib/paquete-arte/lienzo";

/* LA PARTE 3 DEL ALTA · el arte trabajado, como JPG de 350 px.
 *
 * DOS FUENTES, Y SE DICE CUÁL. Si el vector pasó la compuerta de fidelidad
 * (`fuenteDelArte`, `paquete-arte/salidas.ts`), los 350 px se pintan DESDE LAS
 * CURVAS con `rgbaDelErpDesdeVector`: opaco, sobre blanco, sin el halo que
 * arrastra un recorte de foto reducido. Si no, sale como antes: del PNG
 * trabajado vía `aArchivoDelErp` (`formato-para-el-erp.ts`, «QUÉ SALE»), que
 * aplana sobre blanco, reduce sin ampliar nunca y codifica con `CALIDAD_JPEG`.
 * `fuenteDelJpg` guarda cuál de las dos fue y por qué.
 *
 * EL ORIGEN. `validarAlta` compara el JPG contra `medidaParaElErp(origen)`. El
 * vector no tiene tamaño en px: su origen es su propia medida a 350 px de lado
 * mayor, que `medidaParaElErp` deja igual (nunca amplía, ya cabe).
 *
 * El camino del vector es puro salvo el codificador: se le inyecta, y así el
 * eval lo corre en Node con sharp. En el navegador, canvas a `CALIDAD_JPEG`. */

function medir(src: string): Promise<{ anchoPx: number; altoPx: number }> {
  return new Promise((bien, mal) => {
    const img = new Image();
    img.onload = () => bien({ anchoPx: img.naturalWidth, altoPx: img.naturalHeight });
    img.onerror = () => mal(new Error("No se pudo abrir el arte trabajado."));
    img.src = src;
  });
}

/** Del PNG trabajado (recortado al contorno, sin fondo) al JPG del NT. */
export async function imagenParaElNT(pngTrabajado: string): Promise<ImagenDelAlta> {
  const origen = await medir(pngTrabajado);
  const archivo = await aArchivoDelErp(pngTrabajado);
  return {
    mime: MIME_DEL_ERP,
    base64: archivo.jpg.slice(archivo.jpg.indexOf(",") + 1),
    anchoPx: archivo.ancho,
    altoPx: archivo.alto,
    origen,
  };
}

/** RGBA opaco → bytes JPG en base64, sin prefijo `data:`. */
export type CodificarJpg = (rgba: ImagenRgba) => Promise<string>;

/** El codificador del navegador: el mismo `toDataURL` de `aArchivoDelErp`. */
export const jpgDelNavegador: CodificarJpg = async (rgba) => {
  const lienzo = document.createElement("canvas");
  lienzo.width = rgba.width;
  lienzo.height = rgba.height;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("El navegador no dio un lienzo para convertir el vector.");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba.data), rgba.width, rgba.height), 0, 0);
  const url = lienzo.toDataURL(MIME_DEL_ERP, CALIDAD_JPEG);
  return url.slice(url.indexOf(",") + 1);
};

/** Acepta el SVG como texto o como data URL (`svgUrl` del pipeline). */
function textoDelSvg(svg: string): string {
  if (!svg.startsWith("data:")) return svg;
  const coma = svg.indexOf(",");
  const cuerpo = svg.slice(coma + 1);
  if (!/;base64/i.test(svg.slice(0, coma))) return decodeURIComponent(cuerpo);
  return new TextDecoder().decode(Uint8Array.from(atob(cuerpo), (c) => c.charCodeAt(0)));
}

export type ArteParaElNT = {
  /** El PNG trabajado: el camino de siempre y el respaldo. */
  png: string | null;
  /** El SVG limpio, texto o data URL. */
  svg?: string | null;
  /** El veredicto de `compuerta-fidelidad.ts` sobre ESE svg. */
  fidelidad?: Fidelidad | null;
};

/** El JPG desde el vector, o `null` con el porqué si no se puede. Puro salvo
 *  `codificar`. */
export async function imagenDesdeElVector(
  svg: string | null | undefined,
  fidelidad: Fidelidad | null | undefined,
  codificar: CodificarJpg,
): Promise<{ img: ImagenDelAlta | null; motivo: string }> {
  const { fuenteDelArte, rgbaDelErpDesdeVector } = await import("@/lib/paquete-arte/salidas");
  const f = fuenteDelArte(fidelidad);
  if (!svg) return { img: null, motivo: "No llegó vector: el JPG sale del recorte de la foto." };
  if (f.fuente !== "vector") return { img: null, motivo: f.motivo };
  const r = rgbaDelErpDesdeVector(textoDelSvg(svg));
  if (!r) return { img: null, motivo: "El vector no trae tinta que pintar." };
  const { width, height } = r.imagen;
  return {
    img: {
      mime: MIME_DEL_ERP,
      base64: await codificar(r.imagen),
      anchoPx: width,
      altoPx: height,
      origen: { anchoPx: width, altoPx: height },
      fuenteDelJpg: {
        fuente: "vector",
        motivo: `Pintado desde las curvas del vector, que pasó la compuerta (${fidelidad?.veredicto}): ${f.motivo}`,
      },
    },
    motivo: f.motivo,
  };
}

/** LA ENTRADA DE LOS DOS ARMADORES (/logotipo y el cierre). Vector si la
 *  compuerta lo deja; si no, la foto, y el objeto dice por qué. */
export async function imagenParaElNTDesde(
  arte: ArteParaElNT,
  codificar: CodificarJpg = jpgDelNavegador,
): Promise<ImagenDelAlta> {
  /* EL JPG DEL NT SALE SIEMPRE DE LA FOTO TRABAJADA, nunca del vector (Diego,
   * 2026-10-04: el vector automático no les sirve; un vector «fiel» todavía
   * puede traer escalones que el NT imprimiría). `codificar` y el vector se
   * conservan en la firma para no romper a quien los pasa. */
  void codificar;
  void imagenDesdeElVector;
  if (!arte.png) throw new Error("No hay arte del que sacar el JPG.");
  const img = await imagenParaElNT(arte.png);
  return {
    ...img,
    fuenteDelJpg: { fuente: "foto", motivo: "El JPG sale del arte de la foto, no del vector." },
  };
}
