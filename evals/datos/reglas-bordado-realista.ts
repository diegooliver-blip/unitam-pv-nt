import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as m from "@/components/erp/bordado/portal/realista/bordado-realista";

/* 2026-10-14 · Punto 10: el bordado realista conserva la forma del logotipo,
 * mantiene el color dentro de su margen y es rápido.
 * 2026-10-28 · Vista bordada fiel (Diego: «nunca se re-digitaliza para la
 * vista»): IoU de máscaras = 1 exacto, la luz media de cada región no ensucia
 * el color, y en casos sintéticos el hilo del satín cruza el eje del trazo y
 * la altura máxima cae al centro; lo ancho va en tatami. */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { bordadoRealista, iouDeMascaras, iluminarBordado, prepararBordado, MODULACION_MAXIMA } = m;
let fallas = 0;
const ok = (q: string, b: boolean, d = "") => {
  console.log(`${b ? "  ok  " : " FALLA"}  ${q}${d ? " — " + d : ""}`);
  if (!b) fallas++;
};
const LOGOS = [
  "e2e/fixtures/formatos/logo.png",
  "evals/logos-de-prueba/01-recorte.png",
  "e2e/fixtures/reconstruccion/1203x901.png",
];
for (const ruta of LOGOS) {
  const { data, info } = await sharp(readFileSync(`${RAIZ}/${ruta}`))
    .ensureAlpha()
    .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const img = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  for (const tecnica of ["bordado", "impreso", "vinil", "parche"]) {
    const t0 = performance.now();
    const r = bordadoRealista(img, { tecnica });
    const ms = performance.now() - t0;
    const iou = iouDeMascaras(img.data, r.hilo);
    let peor = 0;
    for (let i = 0; i < r.hilo.length; i += 4)
      if (img.data[i + 3]! > 0)
        for (let c = 0; c < 3; c++)
          peor = Math.max(peor, Math.abs(r.hilo[i + c] - img.data[i + c]!));
    ok(
      `${ruta} ${tecnica} ${info.width}x${info.height}: IoU = 1`,
      iou === 1,
      `IoU ${iou.toFixed(4)}`,
    );
    ok(
      `  render < 2000 ms`,
      ms < 2000,
      `${ms.toFixed(0)} ms, regiones ${r.preparado.regiones}, satín ${r.preparado.enSatin}`,
    );
    ok(
      `  color dentro del margen`,
      peor <= Math.ceil(255 * MODULACION_MAXIMA),
      `desvío máx ${peor}`,
    );
    if (tecnica === "bordado") {
      /* No ensucia: la luminancia media del hilo no baja (gris, sucio) ni se
       * lava; el brillo del satín sí la sube un poco, como en el hilo real. */
      const lum = (d: ArrayLike<number>, i: number) =>
        0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
      let la = 0;
      let lh = 0;
      for (let i = 0; i < r.hilo.length; i += 4)
        if (img.data[i + 3]! >= 128) {
          la += lum(img.data, i);
          lh += lum(r.hilo, i);
        }
      const razon = lh / Math.max(1, la);
      ok(
        `  luz media sin ensuciar (0.95–1.2)`,
        razon >= 0.95 && razon <= 1.2,
        `razón ${razon.toFixed(3)}`,
      );
    }
    const t1 = performance.now();
    iluminarBordado(r.preparado, 30);
    const ml = performance.now() - t1;
    ok(`  mover la luz < 200 ms`, ml < 200, `${ml.toFixed(0)} ms`);
    const r2 = bordadoRealista(img, { tecnica });
    ok(`  determinista`, Buffer.from(r2.hilo).equals(Buffer.from(r.hilo)));
    /* Con BORDADO_REALISTA_SALIDA=<carpeta> deja la imagen para mirarla. */
    if (process.env["BORDADO_REALISTA_SALIDA"]) {
      const nombre = ruta.split("/").pop()!.replace(".png", "");
      const { anchoEntorno: we, altoEntorno: he, margen } = r;
      await sharp({
        create: {
          width: we,
          height: he,
          channels: 4,
          background: { r: 30, g: 50, b: 110, alpha: 1 },
        },
      })
        .composite([
          { input: Buffer.from(r.entorno), raw: { width: we, height: he, channels: 4 } },
          {
            input: Buffer.from(r.hilo),
            raw: { width: info.width, height: info.height, channels: 4 },
            left: margen,
            top: margen,
          },
        ])
        .png()
        .toFile(`${process.env["BORDADO_REALISTA_SALIDA"]}/${nombre}-${tecnica}.png`);
    }
  }
}

/* ── Casos sintéticos: la dirección y el relieve se miden, no se suponen ── */
function lienzo(w: number, h: number, dentro: (x: number, y: number) => boolean) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (dentro(x, y)) {
        const o = (y * w + x) * 4;
        data[o] = 200;
        data[o + 1] = 30;
        data[o + 2] = 40;
        data[o + 3] = 255;
      }
  return { data, width: w, height: h };
}
const MM = 0.2; // 30 px = 6 mm: un trazo de letra que va en satín
{
  /* Barra horizontal (el palo de una «E»): el hilo va vertical. */
  const W = 340;
  const H = 70;
  const img = lienzo(W, H, (x, y) => x >= 20 && x < 320 && y >= 20 && y < 50);
  const p = prepararBordado(img, { mmPorPx: MM });
  let cruza = 0;
  let n = 0;
  const filas = new Float64Array(H);
  for (let y = 23; y < 47; y++)
    for (let x = 60; x < 280; x++) {
      cruza += Math.abs(p.hiloY[y * W + x]!);
      n++;
    }
  for (let y = 20; y < 50; y++)
    for (let x = 60; x < 280; x++) filas[y] = filas[y]! + p.altura[y * W + x]!;
  let arg = 20;
  for (let y = 20; y < 50; y++) if (filas[y]! > filas[arg]!) arg = y;
  ok(`barra 6 mm: va en satín`, p.enSatin === 1, `satín ${p.enSatin}`);
  ok(
    `barra 6 mm: hilo perpendicular al eje`,
    cruza / n > 0.95,
    `|cos| medio ${(cruza / n).toFixed(3)}`,
  );
  ok(`barra 6 mm: altura máxima al centro`, arg >= 33 && arg <= 36, `fila ${arg} (centro 34.5)`);
  ok(
    `barra 6 mm: la orilla más baja que el centro`,
    filas[20]! < 0.5 * filas[arg]! && filas[49]! < 0.5 * filas[arg]!,
  );
}
{
  /* Letra «O» (anillo de 6 mm): el hilo es radial, cruza el trazo en toda la vuelta. */
  const S = 300;
  const c = S / 2;
  const img = lienzo(S, S, (x, y) => {
    const r = Math.hypot(x + 0.5 - c, y + 0.5 - c);
    return r >= 95 && r < 125;
  });
  const p = prepararBordado(img, { mmPorPx: MM });
  let radial = 0;
  let n = 0;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const r = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      if (r < 99 || r > 121) continue;
      radial += Math.abs(
        (p.hiloX[y * S + x]! * (x + 0.5 - c) + p.hiloY[y * S + x]! * (y + 0.5 - c)) / r,
      );
      n++;
    }
  ok(
    `letra O 6 mm: hilo radial (cruza el trazo)`,
    radial / n > 0.9,
    `|cos| medio ${(radial / n).toFixed(3)}`,
  );
}
{
  /* Un cuadro de 60 mm es relleno: tatami, con el hilo a un ángulo fijo. */
  const img = lienzo(320, 320, (x, y) => x >= 10 && x < 310 && y >= 10 && y < 310);
  const p = prepararBordado(img, { mmPorPx: MM });
  const a0 = Math.atan2(p.hiloY[160 * 320 + 160]!, p.hiloX[160 * 320 + 160]!);
  let fijo = true;
  for (let i = 0; i < 320 * 320; i++)
    if (p.region[i]! >= 0 && Math.abs(Math.atan2(p.hiloY[i]!, p.hiloX[i]!) - a0) > 1e-4)
      fijo = false;
  ok(`cuadro 60 mm: tatami con ángulo fijo`, p.enSatin === 0 && fijo, `satín ${p.enSatin}`);
}
console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
