import { paletaColorThief, tamanoParaDetectar } from "@/lib/colorthief";
import { colorDeEsquinas, mascaraDeImagen } from "@/lib/logo-imagen";
import { mascaraDe, type Mascara } from "@/lib/logo-trazo";
import {
  agruparEnClusters,
  agruparTonos,
  fundirMezclas,
  mapaDesdeSugerencias,
  sugerirHilos,
  tonosQueImportan,
  sinElFondo,
  type MapaDeHilos,
  aLab,
  type TonoDelArte,
} from "@/lib/hilos-mapa";
import { CATALOGO_SUGERENCIA, SE_PUEDE_EMPAREJAR } from "@/lib/catalogo-hilos";

/* Leer los colores del arte, en un solo lugar.
 *
 * ANTES ESTO ERA UN BOTÓN. La colaboradora subía el logotipo, entraba al panel
 * de hilos y tenía que tocar "leer los colores" para que el sistema hiciera lo
 * único que sabe hacer solo. Nadie le iba a decir que no lo leyera: el paso
 * existía nada más porque el código estaba de ese lado.
 *
 * Ahora corre en cuanto entra el arte, y lo que queda para la persona es lo
 * único que de verdad es suyo: confirmar que esos son los hilos, o corregirlos.
 */
export async function leerColoresDelArte(src: string): Promise<MapaDeHilos | null> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    /* Un arte que el navegador no puede decodificar no es un error del flujo:
     * es un archivo que no sirve, y quien llama lo dice en pantalla. */
    return null;
  }
  if (img.naturalWidth === 0 || img.naturalHeight === 0) return null;
  /* Se lee al MISMO tamaño que el ERP: arriba de 1200 px encoge para caber en
   * 700 (`ImageColorDetector.cs:29-32`, `tamanoParaDetectar`). Leer a tamaño
   * completo cambia el muestreo de `quality` y con él la paleta, y además deja
   * más franjas de antialiasing enteras de las que el ERP ve. El bicúbico de
   * GDI+ no es el del navegador (pendiente declarado en `colorthief.ts`); lo más
   * cercano que ofrece un canvas es el suavizado de calidad alta. */
  const { ancho, alto } = tamanoParaDetectar(img.naturalWidth, img.naturalHeight);
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  if (c.width === 0 || c.height === 0) return null;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, ancho, alto);
  return leerColoresDeDatos(ctx.getImageData(0, 0, c.width, c.height));
}

/** La lectura de colores sobre píxeles ya decodificados y escalados al tamaño
 *  del ERP (`tamanoParaDetectar`). Separada del lienzo para que las evals de
 *  Node lean los hilos con la MISMA lógica que la pantalla. */
export function leerColoresDeDatos(datos: ImageData): MapaDeHilos | null {
  const c = { width: datos.width, height: datos.height };
  /* El fondo no es un hilo. La máscara del compilador ya sabe distinguir la
   * tinta del papel, y sin ella el blanco de alrededor competía como color del
   * logotipo. El ERP no la usa —le pasa el bitmap entero— y por eso propone
   * cosas que nadie va a bordar. */
  const { mascara: cruda, usoAlfa } = mascaraDeImagen(datos);
  /* Se encoge el contorno antes de leer los colores. El borde de un dibujo NO
   * es un color del dibujo: es donde la tinta se degrada hacia el papel, y esos
   * píxeles a medio camino son los que hacían aparecer un hilo blanco que nadie
   * pidió. Quitar un anillo de píxeles cuesta nada y quita el problema de raíz,
   * sin tocar ningún umbral de color. */
  const mascara = encogida(cruda, RADIO_DE_BORDE);
  const paleta = paletaColorThief(datos.data, c.width, c.height, { soloLogotipo: mascara });
  /* Con transparencia el alfa ya separó el logotipo del papel y no hay halo que
   * quitar. Sin ella, el fondo es el color de las esquinas, y lo que se le
   * parezca es borde, no hilo. */
  const fondo = usoAlfa ? null : colorDeEsquinas(datos.data, c.width, c.height);
  /* El antialiasing entre dos colores se suma a uno de ellos ANTES de decidir
   * qué tonos importan: si no, la franja pedía su propio hilo. */
  const tonos = tonosQueImportan(
    agruparEnClusters(tonosQueImportan(fundirMezclas(sinElFondo(agruparTonos(paleta), fondo)))),
  );
  /* v16: el número de hilos lo decide el logotipo (clusters a ΔE00 20), no la
   * frontera entre dos hilos vecinos del catálogo (`agruparEnClusters`). */
  /* 2026-10-14 · EL COLOR DE CADA TONO SE RELEE DE LOS PÍXELES. La paleta de
   * ColorThief da el promedio de cada caja de la cuantización, no un color que
   * esté en el arte: un logotipo de colores planos salía «Cercano» (ΔE 2–3) a
   * un hilo que le queda exacto. Ahora cada tono toma el color más poblado de
   * los píxeles que le tocan. */
  const afinados = afinarConPixeles(tonos, datos.data, mascara);
  const sugerencias = sugerirHilos(afinados, CATALOGO_SUGERENCIA);
  const mapa = mapaDesdeSugerencias(sugerencias, !SE_PUEDE_EMPAREJAR);
  /* Lo que mide la ficha para avisar sin adivinar (`portal/hilos/ficha.ts`):
   * cuántos colores tiene el arte antes del tope del ERP, y cuántos tonos
   * distintos caen en cada área (muchos = degradado o foto). */
  const distintos = tonosPorArea(mapa, datos.data, mascara);
  return {
    ...mapa,
    coloresDelArte: tonos.length,
    areas: mapa.areas.map((a, i) => ({ ...a, tonosDistintos: distintos[i] ?? 1 })),
  } as MapaDeHilos;
}

/** Bin de 6 bits por canal: agrupa el ruido de compresión sin juntar colores. */
const binDe = (r: number, g: number, b: number) => ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
/* 2026-10-26 · CADA PÍXEL SE ASIGNA AL TONO MÁS CERCANO EN LAB, NO EN RGB. En
 * RGB el gris de la sombra (105,103,104) queda más cerca del rojo oscuro de la
 * estrella de Heineken que del negro, así que el tono rojo se llenaba de gris,
 * su bin más poblado era gris y el rojo se perdía. En Lab el gris va al negro.
 * El Lab se cachea por bin de 6 bits: el mismo bin que ya agrupa el ruido. */
type Lab3 = readonly [number, number, number];
const labDeBin = new Map<number, Lab3>();
function labDe(r: number, g: number, b: number): Lab3 {
  const k = binDe(r, g, b);
  let v = labDeBin.get(k);
  if (!v) {
    v = aLab({ r: (r & ~3) | 2, g: (g & ~3) | 2, b: (b & ~3) | 2 }) as unknown as Lab3;
    labDeBin.set(k, v);
  }
  return v;
}
const distancia2Lab = (a: Lab3, q: Lab3) =>
  (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2;
/** El índice del tono más cercano (ΔE76) a un píxel. */
function masCercano(labs: readonly Lab3[], r: number, g: number, b: number): number {
  const p = labDe(r, g, b);
  let k = 0;
  for (let t = 1; t < labs.length; t += 1)
    if (distancia2Lab(labs[t]!, p) < distancia2Lab(labs[k]!, p)) k = t;
  return k;
}

/** Cada tono toma el color del bin más poblado de los píxeles que le son más
 *  cercanos (promedio dentro de ese bin). Sin píxeles, se queda como estaba. */
export function afinarConPixeles(
  tonos: readonly TonoDelArte[],
  px: Uint8ClampedArray,
  mascara: Mascara,
): TonoDelArte[] {
  if (tonos.length === 0) return [...tonos];
  const bins = tonos.map(() => new Map<number, [number, number, number, number]>());
  const labs = tonos.map((t) => aLab(t.color) as unknown as Lab3);
  const total = mascara.ancho * mascara.alto;
  for (let i = 0; i < total; i += 1) {
    if (!mascara.tinta(i) || px[i * 4 + 3]! < 128) continue;
    const r = px[i * 4]!;
    const g = px[i * 4 + 1]!;
    const b = px[i * 4 + 2]!;
    const k = masCercano(labs, r, g, b);
    const llave = binDe(r, g, b);
    const acc = bins[k]!.get(llave) ?? [0, 0, 0, 0];
    acc[0] += 1;
    acc[1] += r;
    acc[2] += g;
    acc[3] += b;
    bins[k]!.set(llave, acc);
  }
  return tonos.map((t, k) => {
    let mejor: [number, number, number, number] | null = null;
    for (const v of bins[k]!.values()) if (!mejor || v[0] > mejor[0]) mejor = v;
    if (!mejor) return t;
    return {
      ...t,
      color: {
        r: Math.round(mejor[1] / mejor[0]),
        g: Math.round(mejor[2] / mejor[0]),
        b: Math.round(mejor[3] / mejor[0]),
      },
    };
  });
}

/** Tonos distintos (bins con ≥ 2 % de sus píxeles) por área del mapa. */
function tonosPorArea(mapa: MapaDeHilos, px: Uint8ClampedArray, mascara: Mascara): number[] {
  const areas = mapa.areas;
  if (areas.length === 0) return [];
  const bins = areas.map(() => new Map<number, number>());
  const labs = areas.map((a) => aLab(a.color) as unknown as Lab3);
  const cuenta = areas.map(() => 0);
  const total = mascara.ancho * mascara.alto;
  for (let i = 0; i < total; i += 1) {
    if (!mascara.tinta(i) || px[i * 4 + 3]! < 128) continue;
    const r = px[i * 4]!;
    const g = px[i * 4 + 1]!;
    const b = px[i * 4 + 2]!;
    const k = masCercano(labs, r, g, b);
    const llave = binDe(r, g, b);
    bins[k]!.set(llave, (bins[k]!.get(llave) ?? 0) + 1);
    cuenta[k]! += 1;
  }
  return bins.map(
    (m, k) => [...m.values()].filter((v) => v / Math.max(1, cuenta[k]!) >= 0.02).length || 1,
  );
}

/** Cuántos píxeles de orilla se descartan al leer color. Dos alcanzan para el
 *  antialiasing de una letra; más empezaría a comerse los detalles finos. */
export const RADIO_DE_BORDE = 2;

/** La misma máscara, sin su orilla: un píxel solo cuenta si TODOS los que lo
 *  rodean dentro del radio también son tinta. */
function encogida(m: Mascara, radio: number): Mascara {
  const { ancho, alto } = m;
  const puntos: boolean[] = new Array(ancho * alto).fill(false);
  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) {
      const i = y * ancho + x;
      if (!m.tinta(i)) continue;
      let adentro = true;
      for (let dy = -radio; dy <= radio && adentro; dy += 1) {
        for (let dx = -radio; dx <= radio; dx += 1) {
          const vx = x + dx;
          const vy = y + dy;
          if (vx < 0 || vy < 0 || vx >= ancho || vy >= alto || !m.tinta(vy * ancho + vx)) {
            adentro = false;
            break;
          }
        }
      }
      puntos[i] = adentro;
    }
  }
  /* Si de tanto encoger no queda nada —un trazo de dos píxeles de grueso—, se
   * lee la original: mejor un color de más que ningún color. */
  return puntos.some(Boolean) ? mascaraDe(ancho, alto, puntos) : m;
}
