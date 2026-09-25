/* La confianza del vectorizado · que suba cuando el vector está bien y que
 * BAJE DE VERDAD cuando está mal.
 *
 *   npx tsx evals/datos/reglas-vector-confianza.ts
 *
 * Dos bancos:
 *   · Los buenos: los logotipos de prueba del repo en digital, y los recortes
 *     que el pre-análisis sacó del banco de fotos malas, compilados con la ruta
 *     real (`compilarVector`, fondo quitado). A éstos se les pide ≥ 0.80.
 *   · Los rotos, fabricados a propósito sobre los buenos: una capa de color
 *     perdida, una letra borrada, la orilla corrida 4 px, un vector vacío, y el
 *     trazo de una foto borrosa que el pre-análisis rechazó. A éstos se les pide
 *     que caigan, y por debajo del peor de los buenos.
 *
 * El SVG se rasteriza sin navegador con `rasterizarSvgPlano` (paquete-arte),
 * a la caja del arte (`tamanoDeComparacion`). */

import sharp from "sharp";
import { compilarVector, type Compilado } from "@/lib/vector/compilar";
import {
  medirConfianzaDelVectorizado,
  tamanoDeComparacion,
  CONFIANZA_ALTA,
  CONFIANZA_MEDIA,
  type ConfianzaDelVectorizado,
} from "@/lib/vector/confianza";
import { rasterizarSvgPlano } from "@/lib/paquete-arte/raster";
import { preAnalizar, type ImagenRgba } from "@/lib/vector/pre-analisis";
import {
  CASOS,
  cargarLogos,
  sintetizar,
  leerImagen,
} from "../logos-de-prueba/fotos-malas/sintetizar";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/** El recorte que le llega a `compilarVector` en el portal, a un lado fijo. */
async function aLado(img: ImagenRgba, lado: number): Promise<ImagenRgba> {
  const f = Math.min(1, lado / Math.max(img.width, img.height));
  if (f === 1) return img;
  const { data, info } = await sharp(
    Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length),
    { raw: { width: img.width, height: img.height, channels: 4 } },
  )
    .resize(Math.round(img.width * f), Math.round(img.height * f), { kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
}

function rasterDe(c: Compilado, svg?: string): ImagenRgba {
  const { ancho } = tamanoDeComparacion(c.encaje!);
  const r = rasterizarSvgPlano(svg ?? c.resultado!.svg, { pxPorMm: ancho / c.resultado!.anchoMm });
  return { data: new Uint8ClampedArray(r.data), width: r.width, height: r.height };
}

const medir = (original: ImagenRgba, c: Compilado, salida?: ImagenRgba): ConfianzaDelVectorizado =>
  medirConfianzaDelVectorizado({ original, salida: salida ?? rasterDe(c), compilado: c });

const LADO = 600;
const fila = (id: string, r: ConfianzaDelVectorizado) =>
  `${id.padEnd(32)} ${(r.confianza * 100).toFixed(0).padStart(4)} %  ${r.veredicto.padEnd(5)}  ` +
  (["color", "pixeles", "contorno", "colores", "piezas", "nodos"] as const)
    .map((k) => `${k} ${r.desglose[k].toFixed(2)}`)
    .join("  ") +
  `  | p95 ${r.medidas.chamferP95Px?.toFixed(1)} px, piezas ${r.medidas.piezasConservadas}/${r.medidas.piezasOriginal}, colores ${r.medidas.coloresConservados}/${r.medidas.coloresEsperados}, nodos ${r.medidas.nodos}`;

/* ── 1. Los buenos ──────────────────────────────────────────────────────── */

console.log("\nLos buenos (se les pide ≥ 0.80)\n");
const logos = await cargarLogos();
const buenos: { id: string; original: ImagenRgba; c: Compilado; r: ConfianzaDelVectorizado }[] = [];

const entradas: { id: string; img: ImagenRgba }[] = [
  {
    id: "escudo-con-polvo (01-recorte)",
    img: await leerImagen("evals/logos-de-prueba/01-recorte.png"),
  },
];
for (const nombre of ["unitam", "escudo"] as const) {
  const { foto } = await sintetizar(
    { id: `digital-${nombre}`, logo: nombre, esperado: "intacta", que: "", soporte: "digital" },
    logos,
  );
  entradas.push({ id: `digital-${nombre}`, img: foto });
}
for (const caso of CASOS.filter(
  (c) => c.esperado === "recupera" || c.esperado === "con-reservas",
)) {
  const { foto } = await sintetizar(caso, logos);
  const pre = preAnalizar(foto);
  if (pre.aplicado) entradas.push({ id: `foto:${caso.id}`, img: pre.imagen });
}

for (const { id, img } of entradas) {
  const original = await aLado(img, LADO);
  const c = compilarVector(original, { posicion: null, quitarFondo: true });
  if (!c.resultado) {
    comprobar(`${id}: compila`, false, c.motivo);
    continue;
  }
  const r = medir(original, c);
  buenos.push({ id, original, c, r });
  console.log(`${r.confianza >= 0.8 ? "  ok " : "FALLA"} ${fila(id, r)}`);
  if (r.confianza < 0.8) {
    fallas += 1;
    for (const m of r.motivos) console.log(`         · ${m}`);
  }
}

/* ── 2. Los rotos ───────────────────────────────────────────────────────── */

console.log("\nLos rotos (se les pide que caigan)\n");
const peorBueno = Math.min(...buenos.map((b) => b.r.confianza));
const rotos: { id: string; r: ConfianzaDelVectorizado; techo: number }[] = [];

{
  // Una capa de color perdida: el escudo trazado a un solo color.
  const b = buenos.find((x) => x.id === "digital-escudo")!;
  const c = compilarVector(b.original, { posicion: null, quitarFondo: true, k: 1 });
  rotos.push({ id: "escudo a un solo color", r: medir(b.original, c), techo: CONFIANZA_MEDIA });
}
{
  // Una letra borrada del SVG de «unitam»: el tercer anillo más largo.
  const b = buenos.find((x) => x.id === "digital-unitam")!;
  const svg = b.c.resultado!.svg.replace(/ d="([^"]*)"/, (_m, d: string) => {
    const anillos = d.split(/(?=M )/);
    const orden = anillos.map((a, i) => ({ i, n: a.length })).sort((x, y) => y.n - x.n);
    const quitar = orden[2]!.i;
    return ` d="${anillos.filter((_a, i) => i !== quitar).join("")}"`;
  });
  rotos.push({
    id: "unitam sin una letra",
    r: medir(b.original, b.c, rasterDe(b.c, svg)),
    techo: CONFIANZA_ALTA - 0.1,
  });
}
{
  // La orilla corrida 4 px: el mismo raster, desplazado.
  const b = buenos.find((x) => x.id === "digital-escudo")!;
  const r0 = rasterDe(b.c);
  const d = new Uint8ClampedArray(r0.data.length);
  for (let y = 0; y < r0.height; y += 1)
    for (let x = 4; x < r0.width; x += 1)
      d.set(
        r0.data.subarray((y * r0.width + x - 4) * 4, (y * r0.width + x - 3) * 4),
        (y * r0.width + x) * 4,
      );
  rotos.push({
    id: "escudo corrido 4 px",
    r: medir(b.original, b.c, { data: d, width: r0.width, height: r0.height }),
    techo: CONFIANZA_ALTA - 0.1,
  });
}
{
  // Vector vacío.
  const b = buenos.find((x) => x.id === "digital-unitam")!;
  const r0 = rasterDe(b.c);
  rotos.push({
    id: "raster vacío",
    r: medir(b.original, b.c, {
      data: new Uint8ClampedArray(r0.data.length),
      width: r0.width,
      height: r0.height,
    }),
    techo: 0.2,
  });
}
{
  // El trazo de una foto que el pre-análisis rechazó: se compila igual.
  const { foto } = await sintetizar(
    CASOS.find((c) => c.id === "muy-borrosa")!,
    logos,
  );
  const original = await aLado(foto, LADO);
  const c = compilarVector(original, { posicion: null, quitarFondo: true });
  if (c.resultado)
    rotos.push({
      id: "foto muy borrosa, sin pre-análisis",
      r: medir(original, c),
      techo: CONFIANZA_MEDIA,
    });
}

for (const { id, r, techo } of rotos) {
  const ok = r.confianza < techo && r.confianza < peorBueno;
  console.log(`${ok ? "  ok " : "FALLA"} ${fila(id, r)}`);
  for (const m of r.motivos) console.log(`         · ${m}`);
  if (!ok) fallas += 1;
}

/* ── 3. La distribución ─────────────────────────────────────────────────── */

const cs = buenos.map((b) => b.r.confianza).sort((a, b) => a - b);
const q = (p: number) => cs[Math.min(cs.length - 1, Math.floor(p * cs.length))]!;
const maxRoto = Math.max(...rotos.map((r) => r.r.confianza));
console.log(`
Distribución medida
  Buenos (${cs.length}): mín ${(cs[0]! * 100).toFixed(0)} %, p25 ${(q(0.25) * 100).toFixed(0)} %, mediana ${(q(0.5) * 100).toFixed(0)} %, máx ${(cs[cs.length - 1]! * 100).toFixed(0)} %; ${buenos.filter((b) => b.r.veredicto === "alta").length} alta, ${buenos.filter((b) => b.r.veredicto === "media").length} media, ${buenos.filter((b) => b.r.veredicto === "baja").length} baja.
  Rotos (${rotos.length}): ${rotos.map((r) => `${(r.r.confianza * 100).toFixed(0)} %`).join(", ")}; el más alto queda ${((peorBueno - maxRoto) * 100).toFixed(0)} puntos debajo del peor de los buenos.`);

comprobar("un vector bueno nunca queda debajo de un vector roto", maxRoto < peorBueno);
console.log(fallas === 0 ? "\nTodo en verde.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
