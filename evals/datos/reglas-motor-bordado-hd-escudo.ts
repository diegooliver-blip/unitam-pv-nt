/* Motor de bordado HD · caso real del 2026-11-16 (C36): escudo con flama,
 * rociador con gotas AZULES y texto rojo/negro, JPG sobre blanco
 * (evals/logos-de-prueba/casos-reales/escudo-flama-rociador.jpeg), recortado
 * como lo deja el pipeline (fixture: evals/motor-bordado-hd/fixture-escudo.ts).
 * Regla: src/lib/bordado/motor-hd/nucleo.ts.
 *   1. Contraformas transparentes de las letras: sin bordar.
 *   2. Manchas de papel que el recorte dejó en los rincones de las letras: tela.
 *   3. Gotas azules con un mapa de hilos sin azul: salen AZULES (color del arte).
 *   4. (pendiente de métrica) A 60 px en pantalla la puntada y la sombra se notan. */
import { cargarEscudoRecortado } from "../motor-bordado-hd/fixture-escudo";
import { renderBordadoHDNucleo } from "../../src/lib/bordado/motor-hd/nucleo";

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

// 4. A 60 px (relieve y sombra con `ladoPantalla`): juzgado a ojo el 2026-11-16;
// falta una métrica que no confunda la orilla de color con la puntada.

console.log(
  fallas ? `\nmotor HD, caso escudo: ${fallas} FALLA(S)` : "\nmotor HD, caso escudo: todo ok",
);
process.exit(fallas ? 1 : 0);
