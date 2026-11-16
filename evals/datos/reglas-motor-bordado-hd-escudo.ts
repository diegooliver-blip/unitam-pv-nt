/* Motor de bordado HD · caso real del 2026-11-16 (C36): escudo con flama,
 * rociador con gotas AZULES y texto rojo/negro, JPG sobre blanco
 * (evals/logos-de-prueba/casos-reales/escudo-flama-rociador.jpeg), recortado
 * como lo deja el pipeline (fixture: evals/motor-bordado-hd/fixture-escudo.ts).
 * Regla: src/lib/bordado/motor-hd/nucleo.ts.
 *   1. Contraformas transparentes de las letras: sin bordar.
 *   2. Manchas de papel que el recorte dejó en los rincones de las letras: tela.
 *   3. Gotas azules con un mapa de hilos sin azul: salen AZULES (color del arte).
 *   4. A 60 y 300 px en pantalla el relieve (lomo vs. orilla hundida) es ≥ 70 %
 *      del de la vista del 28-oct (BordadoRealista). */
import { cargarEscudoRecortado } from "../motor-bordado-hd/fixture-escudo";
import { renderBordadoHDNucleo } from "../../src/lib/bordado/motor-hd/nucleo";
import { bordadoRealista } from "../../src/components/erp/bordado/portal/realista/bordado-realista";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

const f = await cargarEscudoRecortado();
const HILOS_SIN_AZUL = ["#c0301e", "#111111", "#ffffff"];
const { imagen, diag } = renderBordadoHDNucleo(f.arte, {
  ladoMayor: 512,
  anchoMm: 90,
  hilos: HILOS_SIN_AZUL,
});
const W = imagen.width,
  H = imagen.height,
  sw = f.arte.width,
  sh = f.arte.height;
let cOn = 0,
  cTot = 0,
  mOn = 0,
  mTot = 0,
  gn = 0;
const g = [0, 0, 0];
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const q =
      Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / H)) * sw +
      Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / W));
    const p = y * W + x;
    const bordado = diag.region[p]! > 0 && imagen.data[p * 4 + 3]! > 128;
    if (f.contraforma[q]) {
      cTot++;
      if (bordado) cOn++;
    }
    if (f.mancha[q]) {
      mTot++;
      if (bordado) mOn++;
    }
    if (f.gotaAzul[q] && bordado) {
      for (let i = 0; i < 3; i++) g[i]! += imagen.data[p * 4 + i]!;
      gn++;
    }
  }
comprobar(
  `contraformas transparentes sin bordar: ${cOn} de ${cTot} px (≤ 2 %)`,
  cTot > 0 && cOn <= 0.02 * cTot,
);
comprobar(
  `manchas de papel en los rincones de las letras: bordadas ${((100 * mOn) / mTot).toFixed(1)} % (≤ 25 %; antes 91 %)`,
  mTot > 0 && mOn <= 0.25 * mTot,
);
const [gr, gg, gb] = g.map((v) => v / Math.max(1, gn));
comprobar(
  `gotas azules con hilos sin azul salen azules: ${gr!.toFixed(0)},${gg!.toFixed(0)},${gb!.toFixed(0)} (azul > rojo + 25); hilos ${diag.hilos.join(",")}`,
  gn > 0 && gb! > gr! + 25,
);
comprobar(
  `no se inventan hilos: sólo se agrega el azul del arte (${diag.hilos.length - HILOS_SIN_AZUL.length} extra)`,
  diag.hilos.length === HILOS_SIN_AZUL.length + 1,
);

// 4. RELIEVE A TAMAÑO DE PRENDA (Diego, 13-nov: «como el 3D del logotipo» de
// PB534). La capa de 512 px se ve a 60 y a 300 px: se reduce por área (lo que
// hace el navegador) y se mide el perfil a lo ancho de una barra de un solo
// hilo, promediado a lo largo (eso borra la puntada y no confunde la orilla de
// color con ella): (lomo − hundimiento) / lomo. Meta: ≥ 70 % del que da la
// vista del 28-oct (BordadoRealista) con el mismo arte, en hilo rojo, azul y
// blanco, trazo de 6 mm (satín) y de 15 mm (tatami). Antes: blanco 15 mm 61 %
// a 60 px y 34 % a 300 px (se veía plano).
{
  const A = 512,
    MM = 90,
    MARINA = [28, 36, 62];
  const reducir = (f: Float32Array, w: number) => {
    const out = new Float32Array(w * w * 3),
      n = new Float32Array(w * w);
    for (let y = 0; y < A; y++)
      for (let x = 0; x < A; x++) {
        const q = Math.floor((y * w) / A) * w + Math.floor((x * w) / A);
        n[q]!++;
        for (let c = 0; c < 3; c++) out[q * 3 + c]! += f[(y * A + x) * 3 + c]!;
      }
    for (let q = 0; q < w * w; q++) for (let c = 0; c < 3; c++) out[q * 3 + c]! /= n[q]!;
    return out;
  };
  const sobre = (f: Float32Array, capa: Uint8ClampedArray, cw: number, ch: number, o: number) => {
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const X = x + o,
          Y = y + o;
        if (X < 0 || Y < 0 || X >= A || Y >= A) continue;
        const i = (y * cw + x) * 4,
          a = capa[i + 3]! / 255,
          q = (Y * A + X) * 3;
        for (let c = 0; c < 3; c++) f[q + c] = f[q + c]! * (1 - a) + capa[i + c]! * a;
      }
  };
  for (const mm of [6, 15])
    for (const col of [
      [200, 30, 40],
      [20, 60, 160],
      [240, 240, 240],
    ]) {
      const d = new Uint8ClampedArray(A * A * 4);
      const x0 = Math.round(A / 2 - (mm * A) / MM / 2),
        x1 = Math.round(A / 2 + (mm * A) / MM / 2);
      for (let y = 68; y < 444; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * A + x) * 4;
          d.set([col[0]!, col[1]!, col[2]!, 255], i);
        }
      const arte = { width: A, height: A, data: d };
      const br = bordadoRealista(arte, { mmPorPx: MM / A });
      for (const vista of [60, 300]) {
        const hd = renderBordadoHDNucleo(arte, { ladoMayor: A, anchoMm: MM, ladoPantalla: vista });
        const relieve = (capas: [Uint8ClampedArray, number, number, number][]) => {
          const f = new Float32Array(A * A * 3);
          for (let p = 0; p < A * A; p++) f.set(MARINA, p * 3);
          for (const [c, cw, ch, o] of capas) sobre(f, c, cw, ch, o);
          const g = reducir(f, vista),
            k = vista / A;
          const ry0 = Math.ceil(125 * k),
            ry1 = Math.floor(387 * k);
          const perfil: number[] = [];
          for (let x = Math.ceil(x0 * k); x < Math.floor(x1 * k); x++) {
            let t = 0;
            for (let y = ry0; y < ry1; y++) {
              const q = (y * vista + x) * 3;
              t += 0.299 * g[q]! + 0.587 * g[q + 1]! + 0.114 * g[q + 2]!;
            }
            perfil.push(t / (ry1 - ry0));
          }
          return (Math.max(...perfil) - Math.min(...perfil)) / Math.max(...perfil);
        };
        const rHd = relieve([[hd.imagen.data, A, A, 0]]);
        const rBr = relieve([
          [br.entorno, br.anchoEntorno, br.altoEntorno, -br.margen],
          [br.hilo, A, A, 0],
        ]);
        comprobar(
          `relieve a ${vista} px, hilo ${col.join(",")} ${mm} mm: HD ${(100 * rHd).toFixed(1)} % vs vista 28-oct ${(100 * rBr).toFixed(1)} % → ${((100 * rHd) / rBr).toFixed(0)} % (≥ 70 %)`,
          rHd >= 0.7 * rBr,
        );
      }
    }
}

console.log(
  fallas ? `\nmotor HD, caso escudo: ${fallas} FALLA(S)` : "\nmotor HD, caso escudo: todo ok",
);
process.exit(fallas ? 1 : 0);
