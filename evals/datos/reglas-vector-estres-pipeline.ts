/* EL PIPELINE DEL LOGOTIPO BAJO ESTRÉS · cualquier imagen que suba, de punta a punta.
 *
 *   npx tsx evals/datos/reglas-vector-estres-pipeline.ts            # 14 casos + reglas
 *   npx tsx evals/datos/reglas-vector-estres-pipeline.ts --guardar  # y escribe los PNG
 *                         finales en evals/logos-de-prueba/estres-pipeline/salida/
 *
 * El mandato (Diego, 2026-10-05): recibir → analizar → identificar → recortar →
 * editar (centrar, resolución, brillo, fondo) → recortar bordes → entregar. El
 * producto es el RECORTE LIMPIO (`alContorno.imagen`), no el vector.
 *
 * Todo es SINTÉTICO, hecho aquí con sharp: ninguna foto de terceros y ninguna de
 * las 7 fotos reales de validación (no se calibra con ellas). La entrada se lee
 * como la lee el navegador (`pre-analisis-navegador.ts`): EXIF aplicado y lado
 * mayor topado a `LADO_MAXIMO_DE_ENTRADA`.
 *
 * Por CADA caso se exige:
 *   · no lanza y no se cuelga (tope `MS_MAXIMOS_POR_CASO`);
 *   · el estado es el esperado: con logotipo, «listo» o «sin-vector» con recorte;
 *     sin logotipo (ruido, un solo color, diminuta), «volver-a-tomar» con su
 *     motivo y SIN recorte — nunca basura presentada como lista;
 *   · el recorte final cumple el contrato del arte:
 *       – PNG RGBA de 8 bits con canal alfa (`07-formato-del-arte.md` §2:
 *         «Formato: 100 % PNG con canal alfa», 210 de 210 archivos);
 *       – fondo transparente: alfa binario y las cuatro esquinas en 0
 *         (`ajuste-al-contorno.ts`, «SIN HALOS»);
 *       – recortado al contenido con margen PAREJO: los cuatro márgenes valen
 *         `margenPx` ± 1 px (la tolerancia de 1 px es la de `07` §2) —eso es
 *         también «centrado»—;
 *       – lado mayor ≤ `LADO_MAXIMO_DE_SALIDA` (2 400, `pre-analisis.ts:192`) y
 *         lado mayor de la tinta ≥ `LADO_DEL_ERP` (350, `UscManualMedidas.cs:202`
 *         vía `07` §3.1: el ERP guarda el arte a ~350 px; menos no alcanza su lienzo);
 *       – el PNG pesa menos que `MAX_BYTES_DE_ENTRADA` (25 MB,
 *         `entrada-de-imagen.ts:49`): lo que sale tiene que poder volver a entrar;
 *       – la proporción de la tinta es la del logotipo (± 6 %): no se entregó
 *         un pedazo, ni el fondo, ni el logotipo acostado (EXIF). */

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import {
  prepararDesdeLaLocalizacion,
  type LogotipoEnPixeles,
} from "@/lib/vector/pipeline-logotipo";
import { margenesDe, type ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import { LADO_MAXIMO_DE_SALIDA } from "@/lib/vector/pre-analisis";
import { LADO_MAXIMO_DE_ENTRADA } from "@/lib/vector/pre-analisis-navegador";
import { MAX_BYTES_DE_ENTRADA } from "@/lib/entrada-de-imagen";
import { LADO_DEL_ERP } from "@/lib/logo-imagen";
import { prepararTrazador } from "@/lib/vector/compilar";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SALIDA = join(AQUI, "..", "logos-de-prueba", "estres-pipeline", "salida");
const GUARDAR = process.argv.includes("--guardar");

/** Una tablet de mostrador no espera más que esto por un logotipo. */
const MS_MAXIMOS_POR_CASO = 30_000;
/** Proporción de la tinta contra la del logotipo dibujado. */
const TOLERANCIA_DE_PROPORCION = 0.06;

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── El logotipo sintético ──────────────────────────────────────────────── */

/** Un escudo con texto: círculo rojo, barra azul y la palabra en negro. Caja
 *  de la tinta: 600 × 240 en su propio lienzo (proporción 2.5). */
function svgDelLogo(o: { tinta?: string; acento?: string; barra?: string; fino?: boolean } = {}) {
  const tinta = o.tinta ?? "#111111";
  const acento = o.acento ?? "#C8102E";
  const barra = o.barra ?? "#1F3A93";
  if (o.fino)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240">
      <rect x="0" y="0" width="600" height="240" fill="none" stroke="${tinta}" stroke-width="3"/>
      <text x="300" y="105" font-family="Arial" font-size="58" font-weight="300" text-anchor="middle" fill="${tinta}">Uniformes</text>
      <text x="300" y="185" font-family="Arial" font-size="40" font-weight="300" text-anchor="middle" fill="${tinta}">de Tampico</text>
    </svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240">
    <circle cx="120" cy="120" r="120" fill="${acento}"/>
    <rect x="60" y="100" width="120" height="40" fill="${barra}"/>
    <text x="260" y="150" font-family="Arial" font-size="96" font-weight="bold" fill="${tinta}">UNIT</text>
    <rect x="260" y="180" width="340" height="24" fill="${barra}"/>
  </svg>`;
}
const PROPORCION_DEL_LOGO = 600 / 240;

async function logoPng(ancho: number, opciones: Parameters<typeof svgDelLogo>[0] = {}) {
  return sharp(Buffer.from(svgDelLogo(opciones)))
    .resize(ancho, Math.round(ancho / PROPORCION_DEL_LOGO))
    .png()
    .toBuffer();
}

/** El logotipo puesto sobre un fondo liso, centrado o en (x, y). */
async function escena(
  W: number,
  H: number,
  fondo: { r: number; g: number; b: number; alpha?: number },
  logo: Buffer,
  pos?: { left: number; top: number },
) {
  return sharp({ create: { width: W, height: H, channels: 4, background: { alpha: 1, ...fondo } } })
    .composite([{ input: logo, ...(pos ?? { gravity: "center" }) }])
    .png()
    .toBuffer();
}

type Esperado = "con-logo" | "sin-logo";
type Caso = { id: string; esperado: Esperado; bytes: () => Promise<Buffer> };

const BLANCO = { r: 255, g: 255, b: 255 };

const CASOS: Caso[] = [
  {
    id: "png-transparente",
    esperado: "con-logo",
    bytes: async () => escena(900, 500, { r: 0, g: 0, b: 0, alpha: 0 }, await logoPng(700)),
  },
  {
    id: "jpg-fondo-blanco",
    esperado: "con-logo",
    bytes: async () =>
      sharp(await escena(1200, 900, BLANCO, await logoPng(700)))
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 85 })
        .toBuffer(),
  },
  {
    id: "blanco-sobre-oscuro",
    esperado: "con-logo",
    bytes: async () =>
      sharp(
        await escena(
          1200,
          900,
          { r: 18, g: 24, b: 48 },
          await logoPng(700, { tinta: "#FFFFFF", acento: "#F2F2F2", barra: "#FFFFFF" }),
        ),
      )
        .jpeg({ quality: 88 })
        .toBuffer(),
  },
  {
    id: "foto-oscura",
    esperado: "con-logo",
    bytes: async () =>
      sharp(await escena(1200, 900, { r: 235, g: 232, b: 225 }, await logoPng(700)))
        .linear(0.22, 4)
        .jpeg({ quality: 85 })
        .toBuffer(),
  },
  {
    id: "foto-lavada",
    esperado: "con-logo",
    bytes: async () =>
      sharp(await escena(1200, 900, BLANCO, await logoPng(700)))
        .flatten({ background: "#ffffff" })
        .linear(0.35, 160)
        .jpeg({ quality: 85 })
        .toBuffer(),
  },
  {
    id: "logo-en-esquina",
    esperado: "con-logo",
    bytes: async () =>
      sharp(await escena(4000, 3000, BLANCO, await logoPng(600), { left: 120, top: 140 }))
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 85 })
        .toBuffer(),
  },
  {
    id: "enorme-6400",
    esperado: "con-logo",
    bytes: async () =>
      sharp(await escena(6400, 4800, BLANCO, await logoPng(3600)))
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 85 })
        .toBuffer(),
  },
  {
    id: "diminuta-48",
    esperado: "sin-logo",
    bytes: async () =>
      sharp(await escena(48, 32, BLANCO, await logoPng(40)))
        .png()
        .toBuffer(),
  },
  {
    id: "escala-de-grises",
    esperado: "con-logo",
    bytes: async () =>
      sharp(await escena(1200, 900, BLANCO, await logoPng(700)))
        .flatten({ background: "#ffffff" })
        .grayscale()
        .jpeg({ quality: 85 })
        .toBuffer(),
  },
  {
    id: "exif-rotado",
    esperado: "con-logo",
    /* Los píxeles guardados van acostados (−90°) y el EXIF 6 dice «gíralo 90°
     * a la derecha»: así manda el celular la foto tomada en vertical. */
    bytes: async () => {
      const derecho = await sharp(await escena(1200, 900, BLANCO, await logoPng(700)))
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer();
      return sharp(derecho)
        .rotate(-90)
        .jpeg({ quality: 88 })
        .withMetadata({ orientation: 6 })
        .toBuffer();
    },
  },
  {
    id: "un-solo-color",
    esperado: "sin-logo",
    bytes: async () =>
      sharp({
        create: { width: 1000, height: 800, channels: 3, background: { r: 196, g: 180, b: 150 } },
      })
        .jpeg({ quality: 90 })
        .toBuffer(),
  },
  {
    id: "puro-ruido",
    esperado: "sin-logo",
    bytes: async () => {
      const W = 900;
      const H = 700;
      const raw = Buffer.alloc(W * H * 3);
      let s = 12345;
      for (let i = 0; i < raw.length; i += 1) {
        s = (s * 1103515245 + 12345) >>> 0;
        raw[i] = s >>> 24;
      }
      return sharp(raw, { raw: { width: W, height: H, channels: 3 } })
        .png()
        .toBuffer();
    },
  },
  {
    id: "texto-fino",
    esperado: "con-logo",
    bytes: async () =>
      sharp(await escena(1200, 900, BLANCO, await logoPng(800, { fino: true })))
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 90 })
        .toBuffer(),
  },
  {
    id: "webp",
    esperado: "con-logo",
    bytes: async () =>
      sharp(await escena(1200, 900, { r: 238, g: 238, b: 238 }, await logoPng(700)))
        .webp({ quality: 85 })
        .toBuffer(),
  },
];

/** Lee la entrada como el navegador: EXIF aplicado, lado mayor topado. */
async function leer(b: Buffer): Promise<ImagenRgba> {
  const { data, info } = await sharp(b)
    .rotate()
    .resize(LADO_MAXIMO_DE_ENTRADA, LADO_MAXIMO_DE_ENTRADA, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

await prepararTrazador();
if (GUARDAR) mkdirSync(SALIDA, { recursive: true });

console.log(
  "\ncaso                 estado          motivo               salida(px)   tinta(px)  margen  prop   ms",
);
const filas: string[] = [];
for (const caso of CASOS) {
  console.log(`\n${caso.id}`);
  let r: LogotipoEnPixeles | null = null;
  let error: string | null = null;
  const t0 = performance.now();
  try {
    const foto = await leer(await caso.bytes());
    r = prepararDesdeLaLocalizacion(localizarYPreAnalizar(foto, null, "sin-modelo"));
  } catch (e) {
    error = e instanceof Error ? (e.stack ?? e.message) : String(e);
  }
  const ms = performance.now() - t0;
  comprobar("no lanza", error === null, error ?? "");
  comprobar("no se cuelga", ms < MS_MAXIMOS_POR_CASO, `${ms.toFixed(0)} ms`);
  if (!r) continue;

  const img = r.alContorno?.imagen ?? null;
  if (caso.esperado === "sin-logo") {
    comprobar(
      "sin logotipo: «volver a tomar», con motivo y sin recorte",
      r.estado === "volver-a-tomar" &&
        r.motivoVolverATomar !== null &&
        img === null &&
        r.svg === null,
      `${r.estado} · ${r.motivoVolverATomar ?? "—"}`,
    );
    comprobar("y dice qué volver a tomar", r.volverATomar.length > 0);
  } else {
    comprobar(
      "con logotipo: sale el recorte",
      (r.estado === "listo" || r.estado === "sin-vector") && img !== null,
      `${r.estado}${r.motivoVolverATomar ? ` · ${r.motivoVolverATomar}` : ""}`,
    );
  }

  let fila = `${caso.id.padEnd(20)} ${r.estado.padEnd(15)} ${(r.motivoVolverATomar ?? "—").padEnd(20)}`;
  if (img && r.alContorno) {
    const { width: W, height: H, data } = img;
    comprobar("RGBA con alfa", data.length === W * H * 4);
    let alfaBinario = true;
    for (let p = 3; p < data.length; p += 4)
      if (data[p] !== 0 && data[p] !== 255) {
        alfaBinario = false;
        break;
      }
    const esquinas = [0, W - 1, (H - 1) * W, H * W - 1].every((p) => data[p * 4 + 3] === 0);
    comprobar("fondo transparente: alfa binario y esquinas vacías", alfaBinario && esquinas);
    const m = margenesDe(img);
    const mp = r.alContorno.margenPx;
    const parejo =
      m !== null && [m.izq, m.der, m.arriba, m.abajo].every((v) => Math.abs(v - mp) <= 1);
    comprobar(
      "recortado al contenido, margen parejo (centrado)",
      parejo,
      m ? `${m.izq}/${m.der}/${m.arriba}/${m.abajo} contra ${mp}` : "sin tinta",
    );
    const lado = Math.max(W, H);
    comprobar(
      `lado mayor ≤ ${LADO_MAXIMO_DE_SALIDA}`,
      lado <= LADO_MAXIMO_DE_SALIDA,
      `${W} × ${H}`,
    );
    const c = r.alContorno.cajaEnSalida;
    const ladoTinta = Math.max(c.ancho, c.alto);
    comprobar(
      `tinta ≥ ${LADO_DEL_ERP} px de lado mayor`,
      ladoTinta >= LADO_DEL_ERP,
      `${ladoTinta}`,
    );
    const png = await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
      raw: { width: W, height: H, channels: 4 },
    })
      .png()
      .toBuffer();
    const meta = await sharp(png).metadata();
    comprobar(
      "PNG de 8 bits con alfa y menos de 25 MB",
      meta.format === "png" &&
        meta.hasAlpha === true &&
        meta.depth === "uchar" &&
        png.length < MAX_BYTES_DE_ENTRADA,
      `${(png.length / 1024).toFixed(0)} KB`,
    );
    const prop = c.ancho / c.alto;
    comprobar(
      "la proporción es la del logotipo (no un pedazo, no acostado)",
      Math.abs(prop / PROPORCION_DEL_LOGO - 1) <= TOLERANCIA_DE_PROPORCION,
      `${prop.toFixed(2)} contra ${PROPORCION_DEL_LOGO.toFixed(2)}`,
    );
    if (GUARDAR) await sharp(png).toFile(join(SALIDA, `${caso.id}.png`));
    fila += ` ${`${W}×${H}`.padEnd(12)} ${`${c.ancho}×${c.alto}`.padEnd(10)} ${String(mp).padEnd(7)} ${prop.toFixed(2)}`;
  } else fila += ` ${"—".padEnd(12)} ${"—".padEnd(10)} ${"—".padEnd(7)} —   `;
  filas.push(`${fila}  ${ms.toFixed(0)}`);
}

console.log(
  "\ncaso                 estado          motivo               salida(px)   tinta(px)  margen  prop   ms",
);
for (const f of filas) console.log(f);
console.log(`\nCosto: 0 dólares por imagen (todo local, sin red ni proveedor).`);
console.log(fallas ? `\n${fallas} falla(s).` : "\nTodo en verde.");
process.exit(fallas ? 1 : 0);
