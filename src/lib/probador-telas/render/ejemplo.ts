/* PROBADOR DE TELAS · mapas SINTÉTICOS de EJEMPLO para probar el render sin
 * la pieza 1. No es un logotipo real ni sale de un pedido: un aro en satín,
 * un bloque en relleno, letras en satín y un subrayado en corrida, 3 hilos
 * de muestra. */
import { PUNTADA, type MapasDelBordado } from "../tipos";

type Trazo = { x0: number; y0: number; x1: number; y1: number };

// letras «UNI» como trazos rectos (px del mapa)
const LETRAS: Trazo[] = [
  // U
  { x0: 300, y0: 250, x1: 300, y1: 330 },
  { x0: 300, y0: 330, x1: 350, y1: 345 },
  { x0: 350, y0: 345, x1: 360, y1: 250 },
  // N
  { x0: 395, y0: 345, x1: 395, y1: 250 },
  { x0: 395, y0: 250, x1: 455, y1: 345 },
  { x0: 455, y0: 345, x1: 455, y1: 250 },
  // I
  { x0: 495, y0: 250, x1: 495, y1: 345 },
];

export function mapasDeEjemplo(): MapasDelBordado {
  const ancho = 620;
  const alto = 400;
  const n = ancho * alto;
  const color = new Uint8ClampedArray(n * 4);
  const altura = new Float32Array(n);
  const angulo = new Float32Array(n);
  const tipo = new Uint8Array(n);
  const region = new Uint16Array(n);
  const hilos = [
    { hex: "#c9a227", nombre: "Hilo de ejemplo 1" },
    { hex: "#f2f2ee", nombre: "Hilo de ejemplo 2" },
    { hex: "#b3202a", nombre: "Hilo de ejemplo 3" },
  ];
  const rgb = hilos.map((h) => {
    const v = parseInt(h.hex.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  });
  const poner = (i: number, reg: number, t: number, alt: number, ang: number) => {
    const c = rgb[reg - 1] ?? [0, 0, 0];
    color[i * 4] = c[0] ?? 0;
    color[i * 4 + 1] = c[1] ?? 0;
    color[i * 4 + 2] = c[2] ?? 0;
    color[i * 4 + 3] = 255;
    altura[i] = alt;
    angulo[i] = ang;
    tipo[i] = t;
    region[i] = reg;
  };
  const cx = 150;
  const cy = 200;
  const r0 = 92;
  const r1 = 128;
  const media = 9; // media anchura del trazo de letra

  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      // bloque de relleno detrás del aro (región 3)
      const rx = x - 150;
      const ry = y - 200;
      const enBloque = Math.abs(rx) < 70 && Math.abs(ry) < 70;
      if (enBloque) {
        const borde = Math.min(70 - Math.abs(rx), 70 - Math.abs(ry));
        poner(i, 3, PUNTADA.relleno, 0.35 * Math.min(1, borde / 6), 0.6);
      }
      // aro de satín (región 1): el hilo cruza la columna → ángulo radial
      const d = Math.hypot(x - cx, y - cy);
      if (d >= r0 && d <= r1) {
        const f = (d - r0) / (r1 - r0);
        poner(
          i,
          1,
          PUNTADA.satin,
          Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)),
          Math.atan2(y - cy, x - cx),
        );
      }
      // letras en satín (región 2)
      for (const t of LETRAS) {
        const vx = t.x1 - t.x0;
        const vy = t.y1 - t.y0;
        const L2 = vx * vx + vy * vy;
        const k = Math.max(0, Math.min(1, ((x - t.x0) * vx + (y - t.y0) * vy) / L2));
        const dx = x - (t.x0 + k * vx);
        const dy = y - (t.y0 + k * vy);
        const dd = Math.hypot(dx, dy);
        if (dd <= media) {
          const f = dd / media;
          const alt = Math.sqrt(Math.max(0, 1 - f * f)) * 0.8;
          if (alt >= (altura[i] ?? 0) || region[i] !== 2) {
            // satín: perpendicular al trazo
            poner(i, 2, PUNTADA.satin, alt, Math.atan2(vy, vx) + Math.PI / 2);
          }
        }
      }
      // subrayado en corrida (región 1)
      if (y >= 371 && y <= 373 && x >= 295 && x <= 510) {
        poner(i, 1, PUNTADA.corrida, 0.4, 0);
      }
    }
  }
  return { ancho, alto, cmPorPx: 9 / ancho, color, altura, angulo, tipo, region, hilos };
}
