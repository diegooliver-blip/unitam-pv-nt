import { crearProbador } from "../../src/lib/probador-telas/render/index";
import { mapasDeEjemplo } from "../../src/lib/probador-telas/render/ejemplo";
import type { MapasDelBordado, Tejido } from "../../src/lib/probador-telas/tipos";
import { mapasDelBordado } from "../../src/lib/probador-telas/mapas";
const c = document.getElementById("c") as HTMLCanvasElement;
const p = crearProbador(c);
let mapas: MapasDelBordado = mapasDeEjemplo();
const w = window as unknown as Record<string, unknown>;
w.pintar = (
  tejido: Tejido,
  colorHex: string,
  zoom: number,
  cx = 0.5,
  cy = 0.5,
  az = -Math.PI / 4,
  el = Math.PI / 4,
) => {
  p.dibujar({
    mapas,
    tela: { tejido, colorHex },
    luz: { azimut: az, elevacion: el },
    zoom,
    centro: { x: cx, y: cy },
  });
};
w.fps = (n: number) => {
  const g = c.getContext("webgl2") as WebGL2RenderingContext;
  const px = new Uint8Array(4);
  const t = performance.now();
  for (let i = 0; i < n; i++) {
    (w.pintar as (t: Tejido, c: string, z: number) => void)("pique", "#1b2a4a", 1);
    g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  }
  return (performance.now() - t) / n;
};
w.listo = p.soportado;

w.cargarLogo = async (dataUrl: string, anchoCm: number) => {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const cv = document.createElement("canvas");
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const cx = cv.getContext("2d")!;
  cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, cv.width, cv.height);
  const t0 = performance.now();
  mapas = mapasDelBordado(
    { ancho: cv.width, alto: cv.height, rgba: d.data },
    { anchoCm, altoCm: (anchoCm * cv.height) / cv.width },
  );
  return {
    ms: performance.now() - t0,
    ancho: mapas.ancho,
    alto: mapas.alto,
    hilos: mapas.hilos.length,
  };
};
