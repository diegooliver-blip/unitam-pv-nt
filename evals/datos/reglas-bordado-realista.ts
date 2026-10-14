import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as m from "@/components/erp/bordado/portal/realista/bordado-realista";

/* 2026-10-14 · Punto 10: el bordado realista conserva la forma del logotipo
 * (IoU de máscaras ≥ 0.98), mantiene el color dentro de su margen y es rápido. */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { bordadoRealista, iouDeMascaras, iluminarBordado, MODULACION_MAXIMA } = m;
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
      `${ruta} ${tecnica} ${info.width}x${info.height}: IoU ≥ 0.98`,
      iou >= 0.98,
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
console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
