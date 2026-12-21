/* BARANDAL DE LAS FOTOS SIN FONDO del carrusel (comentario 25, tanda 2 de
 * sucursal, 2026-12-21).
 *
 *  1. El carrusel sólo usa la versión sin fondo de un modelo APROBADO
 *     (`fotos-sin-fondo-aprobadas.json`); con la lista vacía nada cambia.
 *  2. Las originales de `public/prendas/` no se modificaron (hash contra HEAD).
 *  3. El control de calidad marca `revisar` un recorte con halo y uno con
 *     hueco (sintéticos hechos con sharp en memoria), y deja pasar uno limpio.
 *
 * Uso: `npx tsx evals/datos/reglas-fotos-sin-fondo.ts`. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import aprobadasJson from "../../datos-reales/derivados/fotos-sin-fondo-aprobadas.json";
import { FOTOS_SIN_FONDO_APROBADAS, fotoSinFondoDe } from "../../src/lib/fotos-sin-fondo";
// @ts-expect-error — módulo .mjs sin tipos
import { controlar } from "../../scripts/fotos-sin-fondo-control.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
let fallas = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "✔" : "✘"} ${m}`);
  if (!c) fallas += 1;
};

// 1. Sólo aprobadas.
const aprobadas = (aprobadasJson as { aprobadas: string[] }).aprobadas;
ok(
  FOTOS_SIN_FONDO_APROBADAS.size === aprobadas.length,
  `el conjunto de aprobadas sale del JSON (${aprobadas.length})`,
);
ok(fotoSinFondoDe("BAISTCBA6840U", new Set()) === null, "con la lista vacía no hay versión sin fondo");
ok(fotoSinFondoDe(null) === null && fotoSinFondoDe(undefined) === null, "sin modelo, sin versión");
const una = fotoSinFondoDe("BAISTCBA6840U", new Set(["BAISTCBA6840U"]));
ok(
  una?.principal === "/prendas/sin-fondo/BAISTCBA6840U-frente.webp" &&
    una?.mini === "/prendas/sin-fondo/BAISTCBA6840U-mini.webp",
  "aprobada → sus dos archivos de public/prendas/sin-fondo/",
);
for (const m of aprobadas)
  ok(
    fs.existsSync(path.join(RAIZ, "public", "prendas", "sin-fondo", `${m}-frente.webp`)),
    `la aprobada ${m} tiene su archivo`,
  );
const carrusel = fs.readFileSync(
  path.join(RAIZ, "src", "components", "flujo", "catalogo", "CarruselDePrendas.tsx"),
  "utf8",
);
ok(
  /fotoSinFondoDe\(/.test(carrusel) && !/sin-fondo\//.test(carrusel),
  "el carrusel pasa por fotoSinFondoDe y no arma rutas sin fondo a mano",
);
const css = fs.readFileSync(
  path.join(RAIZ, "src", "components", "flujo", "catalogo", "carrusel-de-prendas.css"),
  "utf8",
);
ok(
  /\.carrusel__lamina > img \{[^}]*mix-blend-mode: multiply/.test(css),
  "sin aprobación la foto sigue con multiply (idéntico a hoy)",
);
ok(/prefers-reduced-motion[^{]*\{[^@]*data-sin-fondo[^}]*animation: none/.test(css), "movimiento reducido → quieta");

// 2. Originales intactas (3 frentes del lote contra el blob de HEAD).
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
for (const m of ["BAISTCBA6840U", "BAISTCBA6830U", "BAISMC0C4202U"]) {
  const rel = `public/prendas/${m}-frente.webp`;
  const enHead = execFileSync("git", ["show", `HEAD:${rel}`], { cwd: RAIZ, maxBuffer: 1 << 26 });
  ok(sha(fs.readFileSync(path.join(RAIZ, rel))) === sha(enHead), `original intacta: ${rel}`);
}

// 3. Control de calidad sobre sintéticos.
const W = 200, H = 260;
const navy = [8, 29, 62];
async function crudo(svg: string) {
  const { data } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data);
}
const rect = (x: number, y: number, w: number, h: number, fill: string, op = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" fill-opacity="${op}"/>`;
const svg = (body: string, fondo: string | null) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${fondo ? rect(0, 0, W, H, fondo) : ""}${body}</svg>`;
const prenda = rect(40, 40, 120, 180, `rgb(${navy.join(",")})`);
const orig = await crudo(svg(prenda, "#ffffff"));

const limpio = await crudo(svg(prenda, null));
const rLimpio = controlar({ orig, rec: limpio, W, H });
ok(rLimpio.resultado === "pasa", `recorte limpio pasa (${rLimpio.motivos.join(" · ") || "sin motivos"})`);

// Halo: 3 px de blanco opaco alrededor de la prenda.
const halo = await crudo(svg(rect(37, 37, 126, 186, "#fdfdfd") + prenda, null));
const rHalo = controlar({ orig, rec: halo, W, H });
ok(
  rHalo.resultado === "revisar" && rHalo.motivos.some((m: string) => m.startsWith("halo")),
  `halo → revisar (${rHalo.motivos.join(" · ")})`,
);

// Hueco: 30×30 transparentes en medio de la prenda.
const conHueco = new Uint8Array(limpio);
for (let y = 110; y < 140; y += 1)
  for (let x = 85; x < 115; x += 1) conHueco[(y * W + x) * 4 + 3] = 0;
const rHueco = controlar({ orig, rec: conHueco, W, H });
ok(
  rHueco.resultado === "revisar" && rHueco.motivos.some((m: string) => m.startsWith("hueco")),
  `hueco → revisar (${rHueco.motivos.join(" · ")})`,
);

// Cortada: falta la franja de arriba (cuello).
const cortado = await crudo(svg(rect(40, 60, 120, 160, `rgb(${navy.join(",")})`), null));
const rCorte = controlar({ orig, rec: cortado, W, H });
ok(
  rCorte.resultado === "revisar" && rCorte.motivos.some((m: string) => m.startsWith("cortada")),
  `parte cortada → revisar (${rCorte.motivos.join(" · ")})`,
);

console.log(fallas ? `\n${fallas} falla(s)` : "\ntodo verde");
process.exit(fallas ? 1 : 0);
