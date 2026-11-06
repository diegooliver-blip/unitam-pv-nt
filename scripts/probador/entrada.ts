import { crearProbador } from "../../src/lib/probador-telas/render/index";
import { mapasDeEjemplo } from "../../src/lib/probador-telas/render/ejemplo";
import type { Tejido } from "../../src/lib/probador-telas/tipos";
const c = document.getElementById("c") as HTMLCanvasElement;
const p = crearProbador(c);
const mapas = mapasDeEjemplo();
const w = window as unknown as Record<string, unknown>;
w.pintar = (tejido: Tejido, colorHex: string, zoom: number, cx = 0.5, cy = 0.5, az = -2.3, el = 0.75) => {
  p.dibujar({ mapas, tela: { tejido, colorHex }, luz: { azimut: az, elevacion: el }, zoom, centro: { x: cx, y: cy } });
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
