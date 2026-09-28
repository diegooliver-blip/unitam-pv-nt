/* El detector de logotipos · ¿la red ayuda al pre-análisis, o por lo menos no
 * lo empeora? Y cuando no hay red, ¿cae limpio al clásico y lo dice?
 *
 *   npx tsx evals/datos/reglas-detector-logotipo.ts
 *
 * Tres rutas sobre el MISMO banco sintético (`evals/logos-de-prueba/fotos-malas/`),
 * cada una con IoU de caja contra la verdad de la escena y tasa de acierto:
 *   · sin red    — el localizador clásico de siempre.
 *   · oráculo    — una «red» que devuelve la caja verdadera un poco movida, en el
 *                  formato del contrato. Prueba la costura entera (tensor →
 *                  adaptación → fusión → pista → refinamiento) sin modelo, y es
 *                  el techo de lo que una red puede aportar aquí.
 *   · red        — el .onnx de `public/modelos/detector-logotipo.onnx` con
 *                  onnxruntime-node. Si no existe, se salta con aviso.
 * Y una red MENTIROSA (caja con score alto donde no hay logotipo) que tiene que
 * dejar al clásico como estaba: una caja de la red nunca sale como recorte.
 *
 * Acierto: si el caso se rechaza, que diga «volver a tomar»; si es arte digital,
 * que no se toque; si se recupera, que entregue recorte con IoU ≥ 0.5. */

import { existsSync } from "node:fs";
import sharp from "sharp";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Caja, ImagenRgba, PreAnalisis } from "@/lib/vector/pre-analisis";
import {
  CONTRATO_DEL_DETECTOR,
  SCORE_PARA_GUIAR,
  aTensor,
  adaptarSalida,
  calcularLetterbox,
  depurar,
  detectarLogotipos,
  fusionar,
  iou,
  suprimir,
  absorberPedazos,
  type ContratoDelDetector,
  type Deteccion,
  type Ejecutor,
  type SalidaCruda,
} from "@/lib/vector/detector-logotipo";
import { localizarYPreAnalizar, type Localizacion } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import {
  CASOS,
  cargarLogos,
  sintetizar,
  type Caso,
} from "../logos-de-prueba/fotos-malas/sintetizar";

const AQUI = dirname(fileURLToPath(import.meta.url));
const MODELO = join(AQUI, "..", "..", "public", "modelos", "detector-logotipo.onnx");

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const IOU_DE_ACIERTO = 0.5;

/** Una salida cruda en el formato del contrato, a partir de cajas en px de la
 *  foto: exactamente lo que devolvería la red. */
function salidaDelContrato(
  cajas: { caja: Caja; score: number; etiqueta?: number }[],
  foto: { width: number; height: number },
  contrato: ContratoDelDetector = CONTRATO_DEL_DETECTOR,
  lote = false,
): SalidaCruda {
  const lb = calcularLetterbox(foto.width, foto.height, contrato);
  const k = contrato.formatoDeCaja === "xyxy-normalizado" ? lb.lado : 1;
  const boxes = new Float32Array(cajas.length * 4);
  cajas.forEach(({ caja: c }, i) => {
    boxes[i * 4] = (c.x * lb.escalaX + lb.padX) / k;
    boxes[i * 4 + 1] = (c.y * lb.escalaY + lb.padY) / k;
    boxes[i * 4 + 2] = ((c.x + c.ancho) * lb.escalaX + lb.padX) / k;
    boxes[i * 4 + 3] = ((c.y + c.alto) * lb.escalaY + lb.padY) / k;
  });
  const n = cajas.length;
  return {
    [contrato.salidas.cajas]: { data: boxes, dims: lote ? [1, n, 4] : [n, 4] },
    [contrato.salidas.scores]: {
      data: Float32Array.from(cajas.map((c) => c.score)),
      dims: lote ? [1, n] : [n],
    },
    ...(contrato.salidas.etiquetas
      ? {
          [contrato.salidas.etiquetas]: {
            data: BigInt64Array.from(cajas.map((c) => BigInt(c.etiqueta ?? 1))),
            dims: lote ? [1, n] : [n],
          },
        }
      : {}),
  };
}

const casi = (a: Caja, b: Caja, tol = 0.51) =>
  Math.abs(a.x - b.x) <= tol &&
  Math.abs(a.y - b.y) <= tol &&
  Math.abs(a.ancho - b.ancho) <= tol &&
  Math.abs(a.alto - b.alto) <= tol;

/* ── 1. Las piezas puras ────────────────────────────────────────────────── */

console.log("\nPiezas del detector\n");
{
  const foto = { width: 1400, height: 1050 };
  const caja: Caja = { x: 300, y: 200, ancho: 640, alto: 380 };
  for (const relleno of ["letterbox", "estirar"] as const) {
    const contrato = { ...CONTRATO_DEL_DETECTOR, relleno };
    const lb = calcularLetterbox(foto.width, foto.height, contrato);
    const [d] = adaptarSalida(
      salidaDelContrato([{ caja, score: 0.9 }], foto, contrato),
      lb,
      contrato,
    );
    comprobar(
      `${relleno}: una caja ida y vuelta por el contrato regresa a su lugar en la foto`,
      d !== undefined && casi(d.caja, caja, 1e-3),
      d ? JSON.stringify(d.caja) : "sin caja",
    );
  }
  const conLetterbox = { ...CONTRATO_DEL_DETECTOR, relleno: "letterbox" as const };
  const lb = calcularLetterbox(foto.width, foto.height, conLetterbox);
  comprobar(
    "el letterbox conserva la proporción y centra el relleno",
    lb.escalaX === lb.escalaY &&
      lb.padX === 0 &&
      Math.abs(lb.padY - (320 - 1050 * lb.escalaY) / 2) < 1e-9,
    `escala ${lb.escalaX.toFixed(4)}, relleno ${lb.padX}×${lb.padY.toFixed(1)}`,
  );
  const lbReal = calcularLetterbox(foto.width, foto.height);
  const [d] = adaptarSalida(
    salidaDelContrato([{ caja, score: 0.8 }], foto, undefined, true),
    lbReal,
  );
  comprobar(
    "el contrato real: estira a 320 × 320, lote [1,N,4], sin etiquetas, y la caja vuelve a la foto",
    CONTRATO_DEL_DETECTOR.relleno === "estirar" &&
      CONTRATO_DEL_DETECTOR.salidas.etiquetas === null &&
      d !== undefined &&
      casi(d.caja, caja, 1e-3),
  );
  const conClase = {
    ...conLetterbox,
    claseLogotipo: 1,
    salidas: { ...CONTRATO_DEL_DETECTOR.salidas, etiquetas: "labels" },
  };
  const filtradas = adaptarSalida(
    salidaDelContrato(
      [
        { caja, score: 0.9, etiqueta: 1 },
        { caja: { x: 0, y: 0, ancho: 50, alto: 50 }, score: 0.95, etiqueta: 0 },
      ],
      foto,
      conClase,
    ),
    lb,
    conClase,
  );
  comprobar(
    "con etiquetas int64 y clase declarada, sólo cuenta la del logotipo",
    filtradas.length === 1,
  );
  const fuera = adaptarSalida(
    salidaDelContrato([{ caja: { x: -100, y: 900, ancho: 400, alto: 400 }, score: 0.9 }], foto),
    lbReal,
  );
  comprobar(
    "una caja que se sale de la foto se recorta a la foto",
    fuera.length === 1 &&
      fuera[0]!.caja.x === 0 &&
      fuera[0]!.caja.y + fuera[0]!.caja.alto <= 1050 + 1e-6,
  );
  let lanzo = false;
  try {
    adaptarSalida({ otra: { data: [1], dims: [1] } }, lb);
  } catch {
    lanzo = true;
  }
  comprobar("si el modelo no trae las salidas del contrato, lo dice (no inventa cajas)", lanzo);
}
{
  const foto: ImagenRgba = {
    data: new Uint8ClampedArray(200 * 100 * 4).fill(255),
    width: 200,
    height: 100,
  };
  // Mitad izquierda roja, mitad derecha azul.
  for (let p = 0; p < 200 * 100; p += 1)
    if (p % 200 < 100) foto.data.set([255, 0, 0, 255], p * 4);
    else foto.data.set([0, 0, 255, 255], p * 4);
  const L = CONTRATO_DEL_DETECTOR.lado;
  const conLetterbox = {
    ...CONTRATO_DEL_DETECTOR,
    relleno: "letterbox" as const,
    valorDeRelleno: 114 / 255,
  };
  const t = aTensor(foto, conLetterbox);
  const arriba = t.datos[5 * L + 160]!; // franja de relleno
  const centro = t.datos[160 * L + 40]!;
  comprobar(
    "letterbox: tensor NCHW 1×3×320×320, RGB 0..1, con la franja de relleno",
    t.forma.join("×") === `1×3×${L}×${L}` &&
      t.datos.length === 3 * L * L &&
      Math.abs(centro - 1) < 1e-6 &&
      Math.abs(arriba - 114 / 255) < 1e-6,
    `centro ${centro.toFixed(3)}, relleno ${arriba.toFixed(3)}`,
  );
  const e = aTensor(foto);
  const P = L * L;
  comprobar(
    "estirar (el contrato): la foto llena el cuadrado, canal R primero, sin relleno",
    Math.abs(e.datos[5 * L + 5]! - 1) < 1e-6 &&
      Math.abs(e.datos[2 * P + 5 * L + 5]!) < 1e-6 &&
      Math.abs(e.datos[2 * P + 314 * L + 314]! - 1) < 1e-6 &&
      Math.abs(e.datos[314 * L + 314]!) < 1e-6,
  );
}
{
  const a: Deteccion = { caja: { x: 100, y: 100, ancho: 200, alto: 100 }, score: 0.9, etiqueta: 1 };
  const b: Deteccion = { caja: { x: 110, y: 104, ancho: 200, alto: 100 }, score: 0.6, etiqueta: 1 };
  const lejos: Deteccion = {
    caja: { x: 700, y: 500, ancho: 150, alto: 150 },
    score: 0.7,
    etiqueta: 1,
  };
  const pedazo: Deteccion = {
    caja: { x: 120, y: 110, ancho: 60, alto: 60 },
    score: 0.5,
    etiqueta: 1,
  };
  const ruido: Deteccion = { caja: { x: 0, y: 0, ancho: 20, alto: 20 }, score: 0.03, etiqueta: 1 };
  comprobar(
    "NMS: dos cajas del mismo logotipo dejan una",
    suprimir([b, a]).length === 1 && suprimir([b, a])[0] === a,
  );
  const f = fusionar([a], [a, b]);
  comprobar(
    "fusión: las cajas casi iguales se promedian pesadas por score",
    f.length === 1 && f[0]!.caja.x > 100 && f[0]!.caja.x < 105 && f[0]!.score === 0.9,
    `x ${f[0]?.caja.x.toFixed(2)}`,
  );
  comprobar(
    "un pedazo dentro de un logotipo con más score se absorbe",
    absorberPedazos([pedazo, a]).length === 1,
  );
  const dep = depurar([ruido, pedazo, lejos, b, a]);
  comprobar(
    "varios logotipos: se exponen todos, ordenados por score, sin ruido ni pedazos",
    dep.length === 2 && dep[0]!.score === 0.9 && dep[1]!.score === lejos.score,
    dep.map((d) => d.score).join(", "),
  );
}

/* ── 2. Sin red, cae limpio y lo dice ───────────────────────────────────── */

console.log("\nSin red\n");
const logos = await cargarLogos();
{
  const caso = CASOS.find((c) => c.id === "reflejo")!;
  const { foto } = await sintetizar(caso, logos);
  const sin = localizarYPreAnalizar(foto, null, "sin-modelo");
  comprobar(
    "sin modelo: manda el clásico, y lo declara",
    sin.deteccion.detector === "clasico" &&
      sin.deteccion.motivo === "sin-modelo" &&
      sin.deteccion.score === null &&
      /clásico/.test(sin.deteccion.resumen),
    sin.deteccion.resumen,
  );
  const debil = localizarYPreAnalizar(
    foto,
    [
      {
        caja: { x: 10, y: 10, ancho: 100, alto: 100 },
        score: SCORE_PARA_GUIAR - 0.01,
        etiqueta: 1,
      },
    ],
    null,
  );
  comprobar(
    "una red sin confianza no guía: clásico, «sin detecciones», y las cajas quedan expuestas",
    debil.deteccion.detector === "clasico" &&
      debil.deteccion.motivo === "sin-detecciones" &&
      debil.deteccion.cajas.length === 1,
  );
  let lanzo = false;
  try {
    await detectarLogotipos(foto, async () => {
      throw new Error("wasm no cargó");
    });
  } catch {
    lanzo = true;
  }
  comprobar("si la red revienta, la etapa lanza para que quien llama caiga al clásico", lanzo);
}

/* ── 3. El banco: sin red, con oráculo, con red mentirosa, con red ──────── */

type Medida = { iou: number; acierto: boolean; veredicto: string; detector: string; ms: number };

function medir(caso: Caso, verdad: Caja, loc: Localizacion, ms: number): Medida {
  const p: PreAnalisis = loc.preAnalisis;
  const caja = p.diagnostico.logo.caja;
  const v = caja ? iou(caja, verdad) : 0;
  const acierto =
    caso.esperado === "rechaza"
      ? p.veredicto === "volver-a-tomar"
      : caso.esperado === "intacta"
        ? !p.aplicado && p.veredicto !== "volver-a-tomar"
        : p.aplicado && p.veredicto !== "volver-a-tomar" && v >= IOU_DE_ACIERTO;
  return { iou: v, acierto, veredicto: p.veredicto, detector: loc.deteccion.detector, ms };
}

async function correrConEjecutor(foto: ImagenRgba, ejecutar: Ejecutor): Promise<Localizacion> {
  const dets = await detectarLogotipos(foto, ejecutar);
  return localizarYPreAnalizar(foto, dets, null);
}

let ejecutorReal: Ejecutor | null = null;
let msCargaReal = 0;
if (existsSync(MODELO)) {
  const t0 = performance.now();
  const ort = await import("onnxruntime-node");
  const sesion = await ort.InferenceSession.create(MODELO);
  const nombre = CONTRATO_DEL_DETECTOR.entrada ?? sesion.inputNames[0]!;
  ejecutorReal = async (entrada, forma) =>
    (await sesion.run({
      [nombre]: new ort.Tensor("float32", entrada, forma as number[]),
    })) as unknown as SalidaCruda;
  msCargaReal = performance.now() - t0;
}

console.log("\nBanco de fotos malas (sintético, verdad conocida)\n");
console.log(
  "caso                 esperado      | sin red: IoU  acierto | oráculo: IoU  acierto det   | mentirosa | red: IoU-red IoU  acierto det    ms",
);

type Fila = {
  sin: Medida;
  ora: Medida;
  red: Medida | null;
  iouRedCruda: number | null;
  mentira: boolean;
};
const filas: Fila[] = [];

for (const caso of CASOS) {
  const { foto, verdad } = await sintetizar(caso, logos);

  let t0 = performance.now();
  const sin = medir(
    caso,
    verdad,
    localizarYPreAnalizar(foto, null, "sin-modelo"),
    performance.now() - t0,
  );

  /* Oráculo: la verdad inflada 6 % (3 % por lado) y corrida 3 % a la derecha y
   * 2 % hacia arriba, más un duplicado y una propuesta débil: lo que haría una
   * red buena, no una perfecta. */
  const jit: Caja = {
    x: verdad.x,
    y: verdad.y - 0.05 * verdad.alto,
    ancho: verdad.ancho * 1.06,
    alto: verdad.alto * 1.06,
  };
  const ejecutarOraculo: Ejecutor = async () =>
    salidaDelContrato(
      [
        { caja: jit, score: 0.92 },
        { caja: { ...jit, x: jit.x + 4, y: jit.y - 3 }, score: 0.8 },
        { caja: { x: 5, y: 5, ancho: 40, alto: 40 }, score: 0.2 },
      ],
      foto,
    );
  t0 = performance.now();
  const ora = medir(
    caso,
    verdad,
    await correrConEjecutor(foto, ejecutarOraculo),
    performance.now() - t0,
  );

  /* La mentirosa: una caja segura de sí misma en una esquina donde no hay
   * logotipo. El resultado no puede ser un recorte de esa esquina. Se corre en
   * los casos donde el clásico sí lo encuentra. */
  /* La mentirosa: una caja segura de sí misma (0.97) en una esquina donde no
   * hay logotipo, en TODOS los casos, también en los que el clásico no
   * encuentra nada. El resultado nunca puede ser un recorte de esa esquina, y
   * lo que se rechazaba se sigue rechazando. */
  const falsa: Caja = {
    x: foto.width * 0.02,
    y: foto.height * 0.02,
    ancho: foto.width * 0.12,
    alto: foto.height * 0.12,
  };
  const locM = await correrConEjecutor(foto, async () =>
    salidaDelContrato([{ caja: falsa, score: 0.97 }], foto),
  );
  const cajaM = locM.preAnalisis.diagnostico.logo.caja;
  const mentira =
    !(locM.preAnalisis.aplicado && cajaM && iou(cajaM, falsa) > 0.3) &&
    (caso.esperado !== "rechaza" || locM.preAnalisis.veredicto === "volver-a-tomar") &&
    (sin.acierto ? medir(caso, verdad, locM, 0).acierto : true);

  let red: Medida | null = null;
  let iouRedCruda: number | null = null;
  if (ejecutorReal) {
    t0 = performance.now();
    const dets = await detectarLogotipos(foto, ejecutorReal);
    const msRed = performance.now() - t0;
    iouRedCruda = dets[0] ? iou(dets[0].caja, verdad) : 0;
    const loc = localizarYPreAnalizar(foto, dets, null);
    red = medir(caso, verdad, loc, msRed);
  }

  filas.push({ sin, ora, red, iouRedCruda, mentira });
  const s = (m: Medida) => `${m.iou.toFixed(2).padStart(5)}  ${m.acierto ? "sí" : "NO"}`;
  console.log(
    `  ${caso.id.padEnd(19)} ${caso.esperado.padEnd(13)} |    ${s(sin)}     |     ${s(ora)}    ${ora.detector.padEnd(7)} |    ${mentira ? "ok" : "CAE"}    | ${
      red
        ? `${(iouRedCruda ?? 0).toFixed(2).padStart(7)} ${s(red)}  ${red.detector.padEnd(7)} ${red.ms.toFixed(0).padStart(4)}`
        : "   —"
    }`,
  );
}

const tasa = (xs: Medida[]) => xs.filter((m) => m.acierto).length;
const media = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);
const recuperables = CASOS.map((c, i) => ({ c, f: filas[i]! })).filter(
  ({ c }) => c.esperado === "recupera" || c.esperado === "con-reservas",
);
const n = CASOS.length;
const aciertoSin = tasa(filas.map((f) => f.sin));
const aciertoOra = tasa(filas.map((f) => f.ora));
const iouSin = media(recuperables.map(({ f }) => f.sin.iou));
const iouOra = media(recuperables.map(({ f }) => f.ora.iou));
console.log(
  `\n  Sin red: ${aciertoSin}/${n} aciertos, IoU medio ${iouSin.toFixed(3)} en ${recuperables.length} recuperables.` +
    `\n  Oráculo: ${aciertoOra}/${n} aciertos, IoU medio ${iouOra.toFixed(3)}; guió la red en ${filas.filter((f) => f.ora.detector === "red").length}/${n}.`,
);

comprobar(
  "sin red, el clásico sigue acertando el banco como siempre (≥ 15/16)",
  aciertoSin >= n - 1,
  `${aciertoSin}/${n}`,
);
comprobar(
  "con una red que acierta, no se pierde ningún caso que el clásico ya resolvía",
  filas.every((f) => !f.sin.acierto || f.ora.acierto),
);
comprobar(
  "con una red que acierta, el IoU medio no baja",
  iouOra >= iouSin - 0.01,
  `${iouOra.toFixed(3)} vs ${iouSin.toFixed(3)}`,
);
comprobar(
  "las fotos que no alcanzan se siguen rechazando aunque la red las vea",
  CASOS.every((c, i) => c.esperado !== "rechaza" || filas[i]!.ora.veredicto === "volver-a-tomar"),
);
comprobar(
  "una red mentirosa nunca produce un recorte donde no hay logotipo",
  filas.every((f) => f.mentira),
  `${filas.filter((f) => !f.mentira).length} caída(s)`,
);

/* ── 4. Varios logotipos en la misma foto ───────────────────────────────── */
{
  const a = await sintetizar(
    CASOS.find((c) => c.id === "reflejo")!,
    logos,
  );
  const b = await sintetizar(
    CASOS.find((c) => c.id === "hoja-girada-pared")!,
    logos,
  );
  // Las dos escenas lado a lado: dos logotipos, dos verdades.
  const W = a.foto.width + b.foto.width;
  const H = Math.max(a.foto.height, b.foto.height);
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < a.foto.height; y += 1)
    data.set(a.foto.data.subarray(y * a.foto.width * 4, (y + 1) * a.foto.width * 4), y * W * 4);
  for (let y = 0; y < b.foto.height; y += 1)
    data.set(
      b.foto.data.subarray(y * b.foto.width * 4, (y + 1) * b.foto.width * 4),
      (y * W + a.foto.width) * 4,
    );
  const foto = { data, width: W, height: H };
  const vB = { ...b.verdad, x: b.verdad.x + a.foto.width };
  const loc = await correrConEjecutor(foto, async () =>
    salidaDelContrato(
      [
        { caja: a.verdad, score: 0.71 },
        { caja: vB, score: 0.9 },
      ],
      foto,
    ),
  );
  const caja = loc.preAnalisis.diagnostico.logo.caja;
  comprobar(
    "dos logotipos: se exponen las dos cajas por score y se refina la mejor",
    loc.deteccion.cajas.length === 2 &&
      Math.abs(loc.deteccion.cajas[0]!.score - 0.9) < 1e-6 &&
      loc.deteccion.detector === "red" &&
      caja !== null &&
      iou(caja, vB) >= IOU_DE_ACIERTO,
    `IoU con el de más score ${caja ? iou(caja, vB).toFixed(2) : "—"}, con el otro ${caja ? iou(caja, a.verdad).toFixed(2) : "—"}`,
  );
}

/* ── 5. La red de verdad ────────────────────────────────────────────────── */

console.log("");
if (!ejecutorReal) {
  console.log(
    `  AVISO  no hay modelo en ${MODELO}: la comparación con la red se saltó (no es falla). Cuando exista, este eval la corre con onnxruntime-node.`,
  );
} else {
  const reds = filas.map((f) => f.red!);
  const aciertoRed = tasa(reds);
  const iouRed = media(recuperables.map(({ f }) => f.red!.iou));
  const cruda = filas.map((f) => f.iouRedCruda ?? 0);
  const encontradas = CASOS.filter(
    (c, i) => c.soporte !== "digital" && cruda[i]! >= IOU_DE_ACIERTO,
  ).length;
  console.log(
    `  Red (${CONTRATO_DEL_DETECTOR.version}): carga ${msCargaReal.toFixed(0)} ms, inferencia media ${media(reds.map((r) => r.ms)).toFixed(0)} ms.` +
      `\n  Caja cruda de la red con IoU ≥ ${IOU_DE_ACIERTO}: ${encontradas}/${CASOS.filter((c) => c.soporte !== "digital").length} fotos.` +
      `\n  Red + clásico: ${aciertoRed}/${n} aciertos (sin red ${aciertoSin}/${n}), IoU medio ${iouRed.toFixed(3)} (sin red ${iouSin.toFixed(3)}); guió en ${reds.filter((r) => r.detector === "red").length}/${n}.`,
  );
  comprobar(
    "con la red de verdad, no se pierde ningún caso que el clásico resolvía",
    filas.every((f) => !f.sin.acierto || f.red!.acierto),
  );

  /* FOTOS NATURALES: el logotipo directo sobre pared o tela, sin rectángulo
   * alrededor. Es donde la red tiene que ganar algo o no vale su carga. */
  const naturales = CASOS.map((c, i) => ({ c, f: filas[i]! })).filter(
    ({ c }) => c.soporte === "natural",
  );
  const sinN = naturales.filter(({ f }) => f.sin.acierto).length;
  const redN = naturales.filter(({ f }) => f.red!.acierto).length;
  console.log(
    `
  Fotos naturales (${naturales.length}): sin red ${sinN}/${naturales.length} aciertos, IoU medio ${media(naturales.map(({ f }) => f.sin.iou)).toFixed(3)}; con red ${redN}/${naturales.length}, IoU medio ${media(naturales.map(({ f }) => f.red!.iou)).toFixed(3)}.`,
  );
  for (const { c, f } of naturales)
    console.log(
      `    ${c.id.padEnd(19)} sin red IoU ${f.sin.iou.toFixed(2)} ${f.sin.veredicto.padEnd(15)} | con red IoU ${f.red!.iou.toFixed(2)} ${f.red!.veredicto}`,
    );
  comprobar(
    "hay al menos 3 fotos naturales en el banco (sin rectángulo alrededor)",
    naturales.length >= 3,
    String(naturales.length),
  );
  comprobar(
    "con la red, todas las fotos naturales salen recortadas y con reservas declaradas",
    naturales.every(({ f }) => f.red!.acierto && f.red!.veredicto === "con-reservas"),
  );
  /* CAMBIO INTENCIONAL (2026-09-28). Antes, sin red, el ladrillo se rechazaba
   * y la red era la única que lo ubicaba. Desde el respaldo «por contraste»
   * (`localizar-logotipo.ts`, paso 6) el fondo se aprende de la orilla de la
   * foto y la textura también se resuelve sin red. Lo que se exige ahora es
   * que ese recorte sea BUENO (acierto de IoU) y que se declare con reservas,
   * no que se rechace; y que la red no pierda ninguna foto natural. */
  comprobar(
    "lo que antes sólo la red ubicaba, sin red sale bien recortado y con reservas (o se rechaza honesto; nunca un recorte malo)",
    naturales
      .filter(({ c }) => c.requiereRed)
      .every(
        ({ f }) =>
          f.sin.veredicto === "volver-a-tomar" ||
          (f.sin.acierto && f.sin.veredicto === "con-reservas"),
      ),
  );
  comprobar(
    "la red no pierde ninguna foto natural que el clásico (con el respaldo por contraste) resuelve",
    redN >= sinN,
    `${redN} vs ${sinN}`,
  );
}

/* FOTO REAL (2026-09-28): caja de cartón en la mano, logotipo de ~8 % del
 * cuadro, dedos alrededor, reflejo sobre «NOLOGY» y una figura gris al lado.
 * Antes se recortaba sólo el ícono (86 × 118 px) y salía «borrosa»; y con la
 * palabra junta, la orilla de la superficie lo acostaba 36°. Tiene que salir
 * «listo» con el ícono, la palabra y la línea de abajo en la caja.
 * La foto NO se versiona (fotos-reales/.gitignore: dato de un tercero); sin
 * ella el bloque se omite y lo dice. */
const FOTO_REAL = join(AQUI, "..", "logos-de-prueba", "fotos-reales", "caja-en-la-mano.jpeg");
if (!existsSync(FOTO_REAL)) {
  console.log("\nFoto real: caja en la mano — omitida (la foto no está en esta máquina)\n");
} else {
  console.log("\nFoto real: caja en la mano\n");
  const ruta = FOTO_REAL;
  const { data, info } = await sharp(ruta)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const foto: ImagenRgba = {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
  const loc = ejecutorReal
    ? await correrConEjecutor(foto, ejecutorReal)
    : localizarYPreAnalizar(foto, null, "sin-red");
  const r = prepararDesdeLaLocalizacion(loc);
  const caja = loc.preAnalisis.diagnostico.logo.caja;
  const verdad: Caja = { x: 580, y: 565, ancho: 580, alto: 115 };
  const i = caja ? iou(caja, verdad) : 0;
  comprobar("la foto real de la caja en la mano sale «listo»", r.estado === "listo", r.estado);
  comprobar("y el recorte abarca el logotipo entero (IoU ≥ 0.7)", i >= 0.7, i.toFixed(2));
  /* Ninguna letra cortada: en la máscara final, ni un píxel de tinta a
   * menos de 2 px de la orilla (antes la «n» final y el ® quedaban cortados). */
  let tocaOrilla = -1;
  if (r.alContorno) {
    const m = r.alContorno.imagen;
    tocaOrilla = 0;
    for (let y = 0; y < m.height; y += 1)
      for (let x = 0; x < m.width; x += 1) {
        const orilla = x < 2 || y < 2 || x >= m.width - 2 || y >= m.height - 2;
        if (orilla && m.data[(y * m.width + x) * 4 + 3]! > 128) tocaOrilla += 1;
      }
  }
  comprobar(
    "y ninguna tinta toca la orilla del recorte (≥ 2 px de aire)",
    tocaOrilla === 0,
    String(tocaOrilla),
  );
  comprobar(
    "y no se acuesta: el giro aplicado es chico",
    Math.abs(loc.preAnalisis.diagnostico.giroGrados ?? 0) <= 10,
    String(loc.preAnalisis.diagnostico.giroGrados?.toFixed(1)),
  );
}

console.log(fallas === 0 ? "\nTodo en verde.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
