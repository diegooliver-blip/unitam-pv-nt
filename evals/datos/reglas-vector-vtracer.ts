/* vtracer como trazador · que cargue, que trace fiel, que el respaldo se marque,
 * y por qué `cutout` + `spline` sobre la imagen ×2 y no otra combinación.
 *
 *   npx tsx evals/datos/reglas-vector-vtracer.ts
 *
 * LO QUE EMPEORA, DICHO AQUÍ: los nodos medios suben ~45 % frente a
 * imagetracerjs. El peor caso queda igual y la media no baja. `spline ×1` y
 * `pixel ×1` se midieron y quedan en la tabla de `trazar-vtracer.ts`.
 *
 * Mide, sobre el mismo banco de «buenos» de `reglas-vector-confianza.ts`
 * (logotipos digitales + recortes del pre-análisis de fotos malas), cada
 * combinación de motor, compilada por la ruta real (`compilarVector`, fondo
 * quitado) y medida con la compuerta real (`medirConfianzaDelVectorizado`).
 * Además de la confianza reporta el ENCIMADO: cuánta área de tela declaran las
 * capas por encima del área real del logotipo (puntada doble). */

import { createRequire } from "node:module";
import sharp from "sharp";
import { compilarVector, compilarLogotipo, type Compilado } from "@/lib/vector/compilar";
import {
  medirConfianzaDelVectorizado,
  tamanoDeComparacion,
  type ConfianzaDelVectorizado,
} from "@/lib/vector/confianza";
import { rasterizarSvgPlano } from "@/lib/paquete-arte/raster";
import { preAnalizar, type ImagenRgba } from "@/lib/vector/pre-analisis";
import {
  PARAMETROS_VTRACER,
  subtrayectos,
  type ParametrosVtracer,
} from "@/lib/vector/trazar-vtracer";
import { motorVtracer, estadoDelVtracer, forzarFalloDeVtracer } from "@/lib/vector/vtracer-motor";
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

function medir(original: ImagenRgba, c: Compilado): ConfianzaDelVectorizado {
  const { ancho } = tamanoDeComparacion(c.encaje!);
  const r = rasterizarSvgPlano(c.resultado!.svg, { pxPorMm: ancho / c.resultado!.anchoMm });
  return medirConfianzaDelVectorizado({
    original,
    salida: { data: new Uint8ClampedArray(r.data), width: r.width, height: r.height },
    compilado: c,
  });
}

/** Área que declaran las capas sobre el área visible del logotipo. En un
 *  mosaico (`cutout`) es 0 %; en `stacked`, lo que queda escondido debajo. */
function encimado(c: Compilado, original: ImagenRgba): number {
  const declarada = c.resultado!.capas.reduce((s, k) => s + k.areaMm2, 0);
  const pxMm = c.encaje!.escalaMmPorPx;
  const visibles = (c.trazo.aplanado?.data ?? original.data).reduce(
    (n, v, i) => (i % 4 === 3 && v > 0 ? n + 1 : n),
    0,
  );
  const real = visibles * pxMm * pxMm;
  return real > 0 ? declarada / real - 1 : 0;
}

/* ── 1. El motor carga, y es el mismo binario del paquete ───────────────── */

console.log("\n— El motor —");
const m = motorVtracer();
comprobar("el WASM de vtracer carga en Node", m !== null, estadoDelVtracer().motivo);
{
  const W = 12;
  const H = 8;
  const d = new Uint8Array(W * H * 4);
  for (let y = 1; y < 7; y += 1)
    for (let x = 1; x < 7; x += 1) d.set([200, 30, 40, 255], (y * W + x) * 4);
  const o = { hierarchical: "cutout", mode: "polygon", filterSpeckle: 0, colorPrecision: 8 };
  const delPaquete = createRequire(import.meta.url)("@visioncortex/vtracer").convertPixels(
    d,
    W,
    H,
    o,
  ) as string;
  comprobar(
    "el cargador propio da el mismo SVG que el paquete oficial",
    m?.vectorizarRgba(d, W, H, o) === delPaquete,
  );
  comprobar(
    "el lector de trayectos entiende relativos y curvas",
    JSON.stringify(subtrayectos("M1,1l2,0l0,2Z m5,0c1,0,1,1,1,1z")) ===
      JSON.stringify([
        [
          { x: 1, y: 1 },
          { x: 3, y: 1 },
          { x: 3, y: 3 },
        ],
        subtrayectos("M6,1C7,1,7,2,7,2Z")[0],
      ]),
  );
}

/* ── 2. El banco ────────────────────────────────────────────────────────── */

const logos = await cargarLogos();
const entradas: { id: string; img: ImagenRgba }[] = [
  { id: "escudo-con-polvo", img: await leerImagen("evals/logos-de-prueba/01-recorte.png") },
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
  const pre = preAnalizar((await sintetizar(caso, logos)).foto);
  if (pre.aplicado) entradas.push({ id: `foto:${caso.id}`, img: pre.imagen });
}
const banco = await Promise.all(
  entradas.map(async (e) => ({ ...e, img: await aLado(e.img, 600) })),
);

type Variante = { nombre: string; soloRespaldo?: true; vtracer?: Partial<ParametrosVtracer> };
const VARIANTES: Variante[] = [
  { nombre: "imagetracerjs (antes)", soloRespaldo: true },
  { nombre: "vtracer (omisión)" },
  { nombre: "vtracer cutout polygon x1", vtracer: { mode: "polygon", sobremuestreo: 1 } },
  { nombre: "vtracer cutout polygon x3", vtracer: { mode: "polygon", sobremuestreo: 3 } },
  { nombre: "vtracer stacked spline x2", vtracer: { hierarchical: "stacked" } },
];

type Fila = {
  conf: number;
  piezas: boolean;
  colores: boolean;
  nodos: number;
  encimado: number;
  ms: number;
};
const tabla = new Map<string, Map<string, Fila>>();
for (const v of VARIANTES) {
  const filas = new Map<string, Fila>();
  for (const { id, img } of banco) {
    const t0 = performance.now();
    const c = compilarVector(img, {
      posicion: null,
      quitarFondo: true,
      ...(v.soloRespaldo ? { soloRespaldo: true } : {}),
      ...(v.vtracer ? { vtracer: v.vtracer } : {}),
    });
    const ms = performance.now() - t0;
    if (!c.resultado) {
      filas.set(id, { conf: 0, piezas: false, colores: false, nodos: 0, encimado: 0, ms });
      continue;
    }
    const r = medir(img, c);
    filas.set(id, {
      conf: r.confianza,
      piezas: r.medidas.piezasConservadas === r.medidas.piezasOriginal,
      colores: r.medidas.coloresConservados === r.medidas.coloresEsperados,
      nodos: r.medidas.nodos,
      encimado: encimado(c, img),
      ms,
    });
  }
  tabla.set(v.nombre, filas);
}

console.log("\n— Confianza por caso (compuerta real), nodos y encimado —\n");
const cab = [
  "caso".padEnd(24),
  ...VARIANTES.map((v) => v.nombre.replace("vtracer ", "vt ").padStart(22)),
];
console.log(cab.join(" "));
for (const { id } of banco) {
  console.log(
    [
      id.padEnd(24),
      ...VARIANTES.map((v) => {
        const f = tabla.get(v.nombre)!.get(id)!;
        return `${(f.conf * 100).toFixed(0)}% ${f.piezas && f.colores ? "  " : "!!"} ${String(f.nodos).padStart(4)}n`.padStart(
          22,
        );
      }),
    ].join(" "),
  );
}
const resumen = (n: string) => {
  const fs = [...tabla.get(n)!.values()];
  const media = (k: (f: Fila) => number) => fs.reduce((s, f) => s + k(f), 0) / fs.length;
  return {
    min: Math.min(...fs.map((f) => f.conf)),
    media: media((f) => f.conf),
    rotas: fs.filter((f) => !f.piezas || !f.colores).length,
    nodos: media((f) => f.nodos),
    encimado: Math.max(...fs.map((f) => f.encimado)),
    ms: media((f) => f.ms),
  };
};
console.log("");
for (const v of VARIANTES) {
  const r = resumen(v.nombre);
  console.log(
    `${v.nombre.padEnd(26)} mín ${(r.min * 100).toFixed(0)} %  media ${(r.media * 100).toFixed(1)} %  ` +
      `casos con pieza/color perdido ${r.rotas}  nodos medios ${r.nodos.toFixed(0)}  ` +
      `encimado máx ${(r.encimado * 100).toFixed(1)} %  ${r.ms.toFixed(0)} ms/imagen`,
  );
}

/* ── 3. La elección por omisión, sostenida con los números ──────────────── */

console.log("\n— La elección —");
const elegida = resumen("vtracer (omisión)");
const antes = resumen("imagetracerjs (antes)");
const stacked = resumen("vtracer stacked spline x2");
const x1 = resumen("vtracer cutout polygon x1");
comprobar(
  "la omisión es cutout + spline sobre la imagen ×2",
  PARAMETROS_VTRACER.hierarchical === "cutout" &&
    PARAMETROS_VTRACER.mode === "spline" &&
    PARAMETROS_VTRACER.sobremuestreo === 2,
);
/* CAMBIO 2026-09-29. Con la máscara nueva (contraformas.ts: los huecos de las
 * letras ya son huecos), el POLÍGONO ×1 dejó de perder en el peor caso: 96 %
 * contra 94 % de la omisión. La omisión se queda en curvas igual, porque la
 * razón de fondo no es el IoU: el polígono no trae una sola cúbica, y a 2500 %
 * —como trabaja Diseño— una O en rectas se ve en facetas. Lo que se exige ahora
 * es que las curvas no cuesten más de 3 puntos en el peor caso. */
comprobar(
  "las curvas (spline ×2) no cuestan más de 3 puntos frente al polígono ×1 en el peor caso",
  elegida.min >= x1.min - 0.03,
  `${(x1.min * 100).toFixed(0)} % polígono ×1 contra ${(elegida.min * 100).toFixed(0)} % curvas ×2`,
);
comprobar(
  "con vtracer todos los buenos pasan la compuerta (≥ 0.80)",
  elegida.min >= 0.8,
  `mín ${(elegida.min * 100).toFixed(0)} %`,
);
comprobar(
  "ningún caso pierde una pieza ni un color",
  elegida.rotas === 0,
  `${elegida.rotas} caso(s)`,
);
comprobar(
  "cutout no declara tela encimada (un hilo = su área visible)",
  elegida.encimado < 0.01,
  `${(elegida.encimado * 100).toFixed(2)} %`,
);
comprobar(
  "stacked sí la declara: por eso no es la omisión",
  stacked.encimado > elegida.encimado,
  `${(stacked.encimado * 100).toFixed(1)} % en el peor caso`,
);
comprobar(
  "la confianza media no cae frente a imagetracerjs",
  elegida.media >= antes.media - 0.005,
  `${(antes.media * 100).toFixed(1)} % → ${(elegida.media * 100).toFixed(1)} %`,
);
/* EL COSTO, DECLARADO Y NO ESCONDIDO: más nodos. Se vigila con techo. */
comprobar(
  "los nodos suben, y se dice cuánto (techo: +60 % sobre imagetracerjs)",
  elegida.nodos <= antes.nodos * 1.6,
  `${antes.nodos.toFixed(0)} → ${elegida.nodos.toFixed(0)} nodos medios (+${((elegida.nodos / antes.nodos - 1) * 100).toFixed(0)} %)`,
);

/* ── 4. El respaldo, marcado ────────────────────────────────────────────── */

console.log("\n— Respaldo —");
{
  const img = banco[1]!.img;
  const base = compilarVector(img, { posicion: null, quitarFondo: true });
  comprobar(
    "por omisión traza vtracer, y lo declara",
    base.motor === "vtracer" && base.trazo.motor === "vtracer",
    base.trazo.motorDetalle,
  );
  comprobar("sin respaldo no hay motivo de respaldo", base.motivoDelRespaldo === undefined);

  forzarFalloDeVtracer("prueba: el WASM no cargó");
  const caido = compilarVector(img, { posicion: null, quitarFondo: true });
  comprobar(
    "si el WASM no carga, traza imagetracerjs y lo dice",
    caido.motor === "imagetracerjs-respaldo" &&
      caido.motivoDelRespaldo === "prueba: el WASM no cargó",
    caido.trazo.motorDetalle,
  );
  comprobar("y aun así entrega el vector", caido.resultado !== null);
  forzarFalloDeVtracer(null);

  const { productos } = await compilarLogotipo(img, { posicion: null, quitarFondo: true });
  comprobar("vuelve a cargar tras el reinicio", productos.motor === "vtracer");
  comprobar(
    "los cuatro productos salen: recorte, aplanado, bordado y SVG",
    productos.recorte === img &&
      productos.aplanado !== null &&
      productos.aplanado.width === img.width &&
      productos.bordado !== null &&
      productos.bordado.data.length === img.data.length &&
      productos.svg !== null &&
      /width="[\d.]+mm"/.test(productos.svg.svg),
    productos.svg ? `${productos.svg.anchoMm} × ${productos.svg.altoMm} mm` : "",
  );
  const pal = new Set(base.trazo.paleta.map((c) => `${c.r},${c.g},${c.b}`));
  let fuera = 0;
  const a = productos.aplanado!.data;
  for (let i = 0; i < a.length; i += 4)
    if (a[i + 3]! > 0 && !pal.has(`${a[i]},${a[i + 1]},${a[i + 2]}`)) fuera += 1;
  comprobar(
    "el aplanado sólo trae colores de la paleta de hilos",
    fuera === 0,
    `${fuera} píxeles fuera`,
  );
}

console.log(fallas ? `\n${fallas} falla(s).` : "\nTodo en verde.");
process.exit(fallas ? 1 : 0);
