/* C36 · En una imagen CHICA, el fondo entre letras pegadas también es fondo.
 *
 *   npx tsx evals/datos/reglas-recorte-imagen-chica.ts
 *
 * Barrido de los 50 logotipos de la carpeta de entrenamiento (2026-11-17):
 * ANGELA (types-of-logo, 104 × 113 px) salía con el crema del fondo pegado
 * entre la «G», la «E» y la «L» y en «EST. 1980». La razón no es de color: a
 * ese tamaño el hueco entre dos letras mide uno o dos píxeles, TODOS tocan
 * tinta, y la inundación desde la orilla no pisa un píxel que esté sobre un
 * filo (`estaEnUnBorde` en mascara.ts). El hueco queda encerrado por píxeles
 * bloqueados y sale como tinta, aunque esté conectado al exterior.
 *
 * Sintético: un renglón de barras (palos de letra) color arena sobre crema,
 * con antialias, separadas por huecos de 1.6 a 2.6 px, en una imagen de
 * 120 × 40. Lo que se pide:
 *   · el crema puro entre barras (cobertura 0) es fondo (≥ 95 %);
 *   · la tinta llena (cobertura 1) sigue siendo tinta (≥ 99 %);
 *   · en grande (la misma figura ×4) no cambia nada: control. */
import { separarDelFondoAunChica } from "@/lib/vector/contraformas";

const FONDO = [247, 243, 236];
const TINTA = [163, 132, 96];

function renglon(escala: number) {
  const W = 120 * escala;
  const H = 40 * escala;
  const data = new Uint8ClampedArray(W * H * 4);
  const cobertura = new Float32Array(W * H);
  /* Barras en coordenadas de la imagen chica: [x0, x1). */
  const barras: [number, number][] = [];
  let x = 10.3;
  const huecos = [1.6, 2.2, 2.6, 1.8, 2.4, 2.0, 1.7, 2.5, 2.1, 1.9, 2.3, 2.0, 1.6, 2.4];
  for (const h of huecos) {
    barras.push([x, x + 3.4]);
    x += 3.4 + h;
  }
  barras.push([x, x + 3.4]);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const y0 = py / escala;
      const dentroY = y0 >= 8 && y0 < 32;
      let c = 0;
      if (dentroY) {
        const a = px / escala;
        const b = (px + 1) / escala;
        for (const [x0, x1] of barras) c += Math.max(0, Math.min(b, x1) - Math.max(a, x0));
        c = Math.min(1, c * escala);
      }
      cobertura[i] = c;
      for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(FONDO[k]! * (1 - c) + TINTA[k]! * c);
      data[i * 4 + 3] = 255;
    }
  return { img: { data, width: W, height: H }, cobertura, W, H, escala };
}

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle: string) => {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que} — ${detalle}`);
  if (!ok) fallas++;
};

for (const escala of [1, 4]) {
  const { img, cobertura, W, H } = renglon(escala);
  const m = separarDelFondoAunChica(img).mascara;
  let hueco = 0;
  let huecoFondo = 0;
  let llena = 0;
  let llenaTinta = 0;
  for (let y = 10 * escala; y < 30 * escala; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (cobertura[i] === 0 && x > 10 * escala && x < 95 * escala) {
        hueco++;
        if (!m[i]) huecoFondo++;
      }
      if (cobertura[i] === 1) {
        llena++;
        if (m[i]) llenaTinta++;
      }
    }
  void H;
  const pf = huecoFondo / hueco;
  const pt = llenaTinta / llena;
  const nombre = escala === 1 ? "chica 120 × 40" : "control ×4";
  comprobar(
    `${nombre}: el crema entre letras es fondo`,
    pf >= 0.95,
    `${(pf * 100).toFixed(1)} % de ${hueco} px`,
  );
  comprobar(
    `${nombre}: la tinta llena sigue siendo tinta`,
    pt >= 0.99,
    `${(pt * 100).toFixed(1)} % de ${llena} px`,
  );
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
