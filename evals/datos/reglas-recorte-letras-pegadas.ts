/* C36 · Huecos de letra que la ronda 1 del barrido (2026-11-17) dejó blancos.
 *
 *   npx tsx evals/datos/reglas-recorte-letras-pegadas.ts
 *
 * Orden de Diego: «que recorte correctamente todos los logotipos: identificar
 * los bordes del logotipo y sólo recortar lo que está afuera del borde». Tres
 * casos del banco de 50 de la carpeta demo, en sintético (renglón de «o»
 * oscuras de trazo grueso sobre blanco):
 *   (a) «CO» de logoejemplo: letras que se TOCAN forman un componente más
 *       ancho que 2.5 × su alto; no contaba como letra y el hueco se quedaba
 *       blanco. Tres «o» pegadas + tres sueltas de la misma altura.
 *   (b) «A» de NAME (logoejemplo): la marca de agua cruza el hueco; sus
 *       píxeles grises, sueltos dentro del hueco, «votaban» como otra letra y
 *       el hueco no pasaba la prueba de rodeo. El hueco y la raya gris se van.
 *   (c) «e» de pepsi: la parte baja del ojo de la «e» sale al exterior por una
 *       boca angosta que la separación cerró a medias; quedaba tinta blanca
 *       pegada al fondo de afuera. Lo conectado al exterior es fondo.
 * Y lo que no cambia:
 *   (d) el contorno blanco de cada letra (banda del color del fondo que toca
 *       el fondo de afuera por todo su borde) se queda opaco;
 *   (e) un punto del COLOR DE LA LETRA dentro del hueco se queda. */
import { conContraformasDeLetrasAbiertas, conInteriorLleno } from "@/lib/vector/interior-lleno";

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle: string) => {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que} — ${detalle}`);
  if (!ok) fallas++;
};
const R = 15;
const GRUESO = 4;
const TINTA = 30;

/** Lienzo blanco con anillos («o») en (cx, 40). */
function lienzo(W: number, H: number, centros: number[]) {
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  const tinta = new Array<boolean>(W * H).fill(false);
  const hueco: number[][] = centros.map(() => []);
  /** Todo el interior de cada «o» (para simular lo que la separación tragó). */
  const dentro: number[][] = centros.map(() => []);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      centros.forEach((cx, k) => {
        const d = Math.hypot(x - cx + 0.5, y - 40 + 0.5);
        if (d <= R && d > R - GRUESO) {
          tinta[i] = true;
          data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = TINTA;
        } else if (d <= R - GRUESO) {
          dentro[k]!.push(i);
          if (d <= R - GRUESO - 1) hueco[k]!.push(i);
        }
      });
    }
  return { data, tinta, hueco, dentro, W, H };
}
const opaco = (m: boolean[], px: number[]) => px.filter((i) => m[i]).length / px.length;
const abrir = (t: boolean[], W: number, H: number, data: Uint8ClampedArray) =>
  conContraformasDeLetrasAbiertas(
    t,
    conInteriorLleno(t, W, H, () => true, undefined, true),
    {
      data,
      width: W,
      height: H,
    },
  ).mascara;

/* (a) Tres «o» pegadas (caja 87 × 30) y tres sueltas. */
{
  const L = lienzo(240, 80, [30, 59, 88, 128, 162, 196]);
  const m = abrir(L.tinta, L.W, L.H, L.data);
  const p = Math.max(opaco(m, L.hueco[0]!), opaco(m, L.hueco[1]!), opaco(m, L.hueco[2]!));
  comprobar(
    "(a) huecos de letras pegadas (componente ancho) transparentes",
    p <= 0.05,
    `${(p * 100).toFixed(1)} % opaco el peor`,
  );
}

/* (b) Raya gris de marca de agua dentro del hueco (tragado), sin tocar la letra. */
{
  const L = lienzo(240, 80, [30, 75, 120, 165]);
  const t = L.tinta.slice();
  const raya: number[] = [];
  for (const i of L.dentro[2]!) {
    t[i] = true; // tragado por la separación
    const x = i % L.W;
    const y = (i - x) / L.W;
    if (y === 40 && Math.abs(x - 120) <= 7) {
      raya.push(i);
      L.data[i * 4] = L.data[i * 4 + 1] = L.data[i * 4 + 2] = 200;
    }
  }
  const m = abrir(t, L.W, L.H, L.data);
  const p = opaco(m, L.hueco[2]!);
  comprobar(
    "(b) hueco cruzado por marca de agua transparente (y la raya)",
    p <= 0.05,
    `${(p * 100).toFixed(1)} % opaco`,
  );
}

/* (c) Boca angosta: el hueco de la tercera «o» sale a la derecha por una boca
 *     de 5 px; la separación dejó como tinta el hueco y media boca. */
{
  const L = lienzo(240, 80, [30, 75, 120, 165]);
  const t = L.tinta.slice();
  const boca: number[] = [];
  for (let y = 38; y <= 42; y++)
    for (let x = 120; x <= 120 + R + 1; x++) {
      const i = y * L.W + x;
      L.data[i * 4] = L.data[i * 4 + 1] = L.data[i * 4 + 2] = 255;
      t[i] = x <= 120 + R - 2; // la mitad de afuera de la boca ya es fondo
      if (t[i] && x >= 120 + R - GRUESO) boca.push(i);
    }
  for (const i of L.dentro[2]!) t[i] = true;
  const m = abrir(t, L.W, L.H, L.data);
  const p = opaco(m, [...L.hueco[2]!, ...boca]);
  comprobar(
    "(c) hueco con boca angosta al exterior transparente",
    p <= 0.05,
    `${(p * 100).toFixed(1)} % opaco`,
  );
}

/* (d) Contorno blanco: banda de 2 px del color del fondo alrededor de cada letra. */
{
  const L = lienzo(240, 80, [30, 75, 120, 165]);
  const t = L.tinta.slice();
  const banda: number[] = [];
  for (let y = 0; y < L.H; y++)
    for (let x = 0; x < L.W; x++) {
      const i = y * L.W + x;
      for (const cx of [30, 75, 120, 165]) {
        const d = Math.hypot(x - cx + 0.5, y - 40 + 0.5);
        if (d > R && d <= R + 2) {
          t[i] = true;
          banda.push(i);
        }
      }
    }
  const m = abrir(t, L.W, L.H, L.data);
  const p = opaco(m, banda);
  comprobar(
    "(d) contorno blanco de las letras opaco",
    p >= 0.99,
    `${(p * 100).toFixed(1)} % opaco`,
  );
}

/* (e) Punto del color de la letra dentro del hueco (tragado): se queda. */
{
  const L = lienzo(240, 80, [30, 75, 120, 165]);
  const t = L.tinta.slice();
  const punto: number[] = [];
  for (const i of L.dentro[2]!) {
    t[i] = true;
    const x = i % L.W;
    const y = (i - x) / L.W;
    if (Math.abs(x - 120) <= 1 && Math.abs(y - 40) <= 1) {
      punto.push(i);
      L.data[i * 4] = L.data[i * 4 + 1] = L.data[i * 4 + 2] = TINTA;
    }
  }
  const m = abrir(t, L.W, L.H, L.data);
  const p = opaco(m, punto);
  comprobar(
    "(e) punto del color de la letra en el hueco opaco",
    p >= 0.99,
    `${(p * 100).toFixed(1)} % opaco`,
  );
}

if (fallas) {
  console.log(`\n${fallas} falla(s).`);
  process.exit(1);
}
console.log("\nC36: letras pegadas, marca de agua y boca angosta: el hueco es fondo.");
