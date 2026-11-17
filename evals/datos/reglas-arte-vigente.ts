/* EL ARTE DEL PEDIDO ES SIEMPRE EL MISMO (2026-11-17, orden de Diego: «necesito
 * que SIEMPRE funcione»).
 *
 *   npx tsx evals/datos/reglas-arte-vigente.ts
 *
 * Dos mitades:
 *
 * 1. EL PIPELINE. La orquestación del navegador (`prepararLogotipoCon`) corre
 *    10 veces en Node sobre `evals/logos-de-prueba/escudo-flama-rociador.jpeg`
 *    y sobre el logotipo sintético de v77 (placa roja 300 × 200 con emblema y
 *    «OKAPU» calados, `e2e/logo-de-prueba.ts`), y exige UN sha256 del arte
 *    final (`imagenes.final`, los bytes del PNG).
 *
 * 2. EL PEDIDO. v77 fallaba ~1 de cada 5 porque la HD sólo sustituía el arte
 *    rápido en las elecciones que ya existían cuando llegaba; una posición
 *    asignada después nacía con el arte rápido. Con `arte-vigente.ts` la
 *    sustitución es una regla: se prueban TODOS los órdenes de llegada (HD
 *    antes/después de cada posición nueva) y se exige un solo sha256 del arte
 *    final de cada elección, la HD. Una elección generada no se toca. */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { prepararLogotipoCon, type EntornoDePreparacion } from "@/lib/vector/preparar-logotipo";
import type { FotoPreparada } from "@/lib/vector/pre-analisis-navegador";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararTrazador } from "@/lib/vector/compilar";
import { LOGICA_DE_FOTOS_VERSION } from "@/lib/vector/logica-de-fotos";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import { conArteVigente, registrarSustitucion, type Sustituciones } from "@/lib/arte-vigente";
import { esperaPorSaturacion } from "@/lib/logo-hd";
import { ELECCION_INICIAL, type Eleccion, type Partida } from "@/lib/calculo";

const CORRIDAS = 10;
const sha = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");
let fallas = 0;
const ok = (c: boolean, que: string) => {
  console.log(`${c ? "  ok   " : " FALLA "} ${que}`);
  if (!c) fallas += 1;
};

const aPngBytes = (img: ImagenRgba) =>
  sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .png()
    .toBuffer();

/* ── 1. El pipeline ── */

/** El logotipo de v77 (`pngDeLogo` con 600 × 600, placa 300 × 200 en 150,200, #c0392b). */
function logoDeV77(): ImagenRgba {
  const W = 600,
    H = 600;
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  const pinta = (x: number, y: number, w: number, h: number, c: [number, number, number]) => {
    for (let j = Math.max(0, y); j < Math.min(H, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) {
        const o = (j * W + i) * 4;
        data[o] = c[0];
        data[o + 1] = c[1];
        data[o + 2] = c[2];
        data[o + 3] = 255;
      }
  };
  const rojo: [number, number, number] = [0xc0, 0x39, 0x2b];
  const blanco: [number, number, number] = [255, 255, 255];
  const v = { x: 150, y: 200, w: 300, h: 200 };
  const r = (x: number, y: number, w: number, h: number, c: [number, number, number]) =>
    pinta(Math.round(x), Math.round(y), Math.round(w), Math.round(h), c);
  pinta(v.x, v.y, v.w, v.h, rojo);
  const m = Math.min(v.w, v.h);
  const lado = m * 0.5;
  const ex = v.x + (v.w - lado) / 2;
  const ey = v.y + v.h * 0.1;
  r(ex, ey, lado, lado, blanco);
  r(ex + lado * 0.18, ey + lado * 0.18, lado * 0.64, lado * 0.64, rojo);
  r(ex + lado * 0.38, ey + lado * 0.38, lado * 0.24, lado * 0.24, blanco);
  const celda = Math.floor(m * 0.04);
  const letras = [
    ["111", "101", "101", "101", "111"],
    ["101", "101", "110", "101", "101"],
    ["010", "101", "111", "101", "101"],
    ["110", "101", "110", "100", "100"],
    ["101", "101", "101", "101", "111"],
  ];
  const ancho = (letras.length * 4 - 1) * celda;
  const lx = Math.round(v.x + (v.w - ancho) / 2);
  const ly = Math.round(v.y + v.h * 0.72);
  letras.forEach((filas, k) =>
    filas.forEach((fila, f) =>
      [...fila].forEach((b, col) => {
        if (b === "1") pinta(lx + (k * 4 + col) * celda, ly + f * celda, celda, celda, blanco);
      }),
    ),
  );
  return { data, width: W, height: H };
}

async function escudo(): Promise<ImagenRgba> {
  const ruta = join("evals", "logos-de-prueba", "escudo-flama-rociador.jpeg");
  const { data, info } = await sharp(readFileSync(ruta))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

/** Una corrida del pipeline → sha256 de los bytes del PNG final. */
async function shaDelFinal(foto: ImagenRgba): Promise<string> {
  const bytes = await aPngBytes(foto);
  const src = `data:image/png;base64,${bytes.toString("base64")}`;
  const huellaDeEntrada = sha(src);
  const pendientes = new Map<string, Promise<Buffer>>();
  let n = 0;
  const entorno: EntornoDePreparacion = {
    prepararFoto: async (s): Promise<FotoPreparada> => {
      const loc = localizarYPreAnalizar(
        { data: new Uint8ClampedArray(foto.data), width: foto.width, height: foto.height },
        null,
        "sin-navegador",
      );
      return {
        src: s,
        preAnalisis: loc.preAnalisis,
        deteccion: loc.deteccion,
        medicion: { proveedor: "pre-analisis-local", ms: 0, creditos: 0, dolares: 0 },
        medicionDelDetector: {
          proveedor: "detector-logotipo-local",
          msCarga: 0,
          msInferencia: 0,
          creditos: 0,
          dolares: 0,
        },
        logica: {
          version: LOGICA_DE_FOTOS_VERSION,
          huellaDeEntrada,
          ruta: "clasico:sin-navegador",
        },
      };
    },
    prepararTrazador,
    aPng: (img) => {
      const clave = `png:${n++}`;
      pendientes.set(clave, aPngBytes(img));
      return clave;
    },
    conPuntada: async () => null,
    rasterizar: async (svg, ancho, alto) => {
      const { data, info } = await sharp(Buffer.from(svg))
        .resize(ancho, alto, { fit: "fill" })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
    },
    ceder: async () => {},
    ahora: () => performance.now(),
  };
  const r = await prepararLogotipoCon(src, {}, entorno);
  const final = r.imagenes.final;
  const p = final ? pendientes.get(final) : undefined;
  return p ? sha(await p) : `sin-final:${r.estado}`;
}

await prepararTrazador();
for (const [nombre, foto] of [
  ["escudo-flama-rociador.jpeg", await escudo()],
  ["logotipo de v77", logoDeV77()],
] as const) {
  const hashes: string[] = [];
  for (let i = 0; i < CORRIDAS; i++) hashes.push(await shaDelFinal(foto));
  const distintos = new Set(hashes);
  ok(
    distintos.size === 1 && !hashes[0]!.startsWith("sin-final"),
    `${nombre}: ${distintos.size} sha256 del arte final en ${CORRIDAS} corridas (${hashes[0]!.slice(0, 16)}…)`,
  );
}

/* ── 2. El pedido: el mismo arte en cualquier orden de llegada ── */

const RAPIDO = "data:image/png;base64,RAPIDO-AL-RAS";
const HD = "data:image/png;base64,HD-X4-CON-ALFA";
const OTRO = "data:image/png;base64,OTRO-LOGOTIPO";
const conArte = (logoNombre: string, extra: Partial<Eleccion> = {}): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "imagen",
  logo: "ARTE-CLIENTE",
  logoNombre,
  arteDelCliente: true,
  ...extra,
});
const partidaCon = (elecciones: Record<string, Eleccion>): Partida =>
  ({ id: "p1", renglones: [{ sku: "CH", cantidad: 2, elecciones }] }) as unknown as Partida;

type Evento = "hd" | "pecho" | "manga";
/** Las elecciones del pedido tras los eventos en ese orden. `pecho` y `manga`
 *  copian el arte RÁPIDO de un render viejo (lo que hacía el estudio). */
function correr(orden: Evento[], comoAntes = false): Record<string, Eleccion> {
  const m: Sustituciones = new Map();
  let ps: Partida[] = [partidaCon({ estacionada: conArte(RAPIDO), ajeno: conArte(OTRO) })];
  for (const ev of orden) {
    if (ev === "hd") registrarSustitucion(m, RAPIDO, { logoNombre: HD });
    else {
      const r = ps[0]!.renglones[0]!;
      ps = [partidaCon({ ...r.elecciones, [ev]: conArte(RAPIDO) })];
    }
    /* El proveedor aplica la regla tras cada cambio de partidas. Antes del
     * 17-nov se aplicaba UNA vez, al llegar la HD (`quitarArteDelPedido`). */
    if (!comoAntes || ev === "hd") ps = conArteVigente(ps, m);
  }
  return ps[0]!.renglones[0]!.elecciones;
}
const ordenes: Evento[][] = [
  ["hd", "pecho", "manga"],
  ["pecho", "hd", "manga"],
  ["pecho", "manga", "hd"],
  ["hd", "manga", "pecho"],
  ["manga", "hd", "pecho"],
  ["manga", "pecho", "hd"],
];
const huellaDe = (e: Record<string, Eleccion>) =>
  sha(JSON.stringify(["estacionada", "pecho", "manga", "ajeno"].map((k) => e[k]?.logoNombre)));
const huellas = ordenes.map((o) => huellaDe(correr(o)));
ok(
  new Set(huellas).size === 1,
  `el pedido: 1 sha256 del arte en ${ordenes.length} órdenes de llegada`,
);
/* La prueba sí distingue el defecto: con la regla de antes (sólo al llegar la
 * HD) el arte dependía del orden. */
const antes = new Set(ordenes.map((o) => huellaDe(correr(o, true)))).size;
ok(antes > 1, `con la regla de antes salían ${antes} artes distintos (el defecto de v77)`);
{
  const e = correr(["pecho", "hd", "manga"]);
  ok(
    ["estacionada", "pecho", "manga"].every((k) => e[k]!.logoNombre === HD),
    "toda elección con el arte rápido termina con la HD",
  );
  ok(e["ajeno"]!.logoNombre === OTRO, "otro logotipo no se toca");
}
{
  const m: Sustituciones = new Map();
  registrarSustitucion(m, RAPIDO, { logoNombre: HD });
  const ps = [partidaCon({ hecha: conArte(RAPIDO, { generado: true }) })];
  ok(conArteVigente(ps, m) === ps, "una elección generada no se toca (tiraría la firma)");
  const sin = [partidaCon({ x: conArte(HD) })];
  ok(conArteVigente(sin, m) === sin, "sin nada que cambiar devuelve el mismo arreglo");
}
{
  /* Cadenas y regresos: A→B, B→C, C→B no dejan ciclos ni arte viejo. */
  const m: Sustituciones = new Map();
  registrarSustitucion(m, "A", { logoNombre: "B" });
  registrarSustitucion(m, "B", { logoNombre: "C" });
  registrarSustitucion(m, "C", { logoNombre: "B" });
  ok(
    m.get("A")?.logoNombre === "B" && m.get("C")?.logoNombre === "B" && !m.has("B"),
    "las cadenas se colapsan y la vigente nunca es llave",
  );
}

/* ── 3. La HD con el servidor ocupado: se espera y se reintenta (v77) ── */
ok(
  esperaPorSaturacion(
    "Se hicieron demasiadas consultas seguidas. Espera 24 s y vuelve a intentar. [DEMASIADAS_PETICIONES · ref x]",
  ) === 24,
  "DEMASIADAS_PETICIONES con «Espera 24 s» espera 24 s",
);
ok(esperaPorSaturacion("[DEMASIADAS_PETICIONES] Espera 900 s") === 60, "la espera se topa en 60 s");
ok(esperaPorSaturacion("Failed to fetch") === null, "otro fallo no se reintenta");

console.log(fallas ? `\n${fallas} falla(s).` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
