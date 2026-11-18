/* prepararLogotipo · el progreso es real y la puntada sale del recorte.
 *
 *   npx tsx evals/datos/reglas-vector-preparar-logotipo.ts
 *
 * Corre la MISMA orquestación del navegador (`prepararLogotipoCon`) en Node,
 * con el entorno cambiado: `sharp` en vez de canvas, y cada llamada al entorno
 * anotada en una sola bitácora junto con los avisos de `onEtapa`. Sobre esa
 * bitácora se exige, caso por caso del banco de fotos malas:
 *
 *   · Las siete etapas llegan EN ORDEN y cada una se cierra una sola vez:
 *     pre-análisis → identificar → recortar → quitar-fondo → centrar →
 *     vectorizar → bordar. También cuando la foto no alcanza.
 *   · Entre aviso y aviso se cede el hilo (la animación alcanza a pintar).
 *   · Es progreso de verdad: «quitar-fondo» y «centrar» se avisan ANTES de que
 *     la compuerta rasterice el vector, y «bordar» empieza después.
 *   · `identificar` trae la caja 0..1 sobre la foto original, y coincide con la
 *     verdad de la escena.
 *   · `conPuntada` se calcula sobre `alContorno.imagen` —el logotipo recortado
 *     y sin fondo, esquinas transparentes—, nunca sobre la foto cruda.
 *   · El vector sólo se enseña si pasó la compuerta.
 *   · Todo `que` cabe en una línea (≤ 70). */

import sharp from "sharp";
import {
  prepararLogotipoCon,
  LARGO_MAXIMO_DE_QUE,
  QUE_AL_EMPEZAR,
  type AvisoDeEtapa,
  type EntornoDePreparacion,
} from "@/lib/vector/preparar-logotipo";
import type { FotoPreparada } from "@/lib/vector/pre-analisis-navegador";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararTrazador } from "@/lib/vector/compilar";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import { texturaDePuntada } from "@/lib/bordado-render";
import { CASOS, cargarLogos, sintetizar } from "../logos-de-prueba/fotos-malas/sintetizar";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) console.log(` FALLA  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const ORDEN = [
  "pre-analisis",
  "identificar",
  "recortar",
  "quitar-fondo",
  "centrar",
  "vectorizar",
  "bordar",
] as const;

type Anotacion =
  | { tipo: "aviso"; a: AvisoDeEtapa }
  | { tipo: "ceder" }
  | { tipo: "rasterizar" }
  | { tipo: "puntada"; img: ImagenRgba };

const iou = (
  a: { x: number; y: number; ancho: number; alto: number },
  b: { x: number; y: number; ancho: number; alto: number },
) => {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.ancho, b.x + b.ancho);
  const y2 = Math.min(a.y + a.alto, b.y + b.alto);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i / (a.ancho * a.alto + b.ancho * b.alto - i);
};

let ofrecibles = 0;
let conLogo = 0;
const logos = await cargarLogos();
await prepararTrazador();
console.log(
  "caso                 estado          etapas avisos cede  caja-IoU  puntada(px)   compuerta   ms",
);

for (const caso of CASOS) {
  const { foto, verdad } = await sintetizar(caso, logos);
  const src = `foto:${caso.id}`;
  const bitacora: Anotacion[] = [];
  const pngs = new Map<string, ImagenRgba>();
  let n = 0;

  const entorno: EntornoDePreparacion = {
    prepararFoto: async (s): Promise<FotoPreparada> => {
      const loc = localizarYPreAnalizar(foto, null, "sin-modelo");
      return {
        src: loc.preAnalisis.aplicado ? `recorte:${caso.id}` : s,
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
      };
    },
    prepararTrazador,
    aPng: (img) => {
      const clave = `png:${n++}`;
      pngs.set(clave, img);
      return clave;
    },
    conPuntada: async (img) => {
      bitacora.push({ tipo: "puntada", img });
      const conTextura = { data: texturaDePuntada(img), width: img.width, height: img.height };
      const clave = `puntada:${n++}`;
      pngs.set(clave, conTextura);
      return clave;
    },
    rasterizar: async (svg, ancho, alto) => {
      bitacora.push({ tipo: "rasterizar" });
      const { data, info } = await sharp(Buffer.from(svg))
        .resize(ancho, alto, { fit: "fill" })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
    },
    ceder: async () => {
      bitacora.push({ tipo: "ceder" });
      await new Promise((r) => setImmediate(r));
    },
    ahora: () => performance.now(),
  };

  const t0 = performance.now();
  const r = await prepararLogotipoCon(
    src,
    { onEtapa: (a) => bitacora.push({ tipo: "aviso", a }) },
    entorno,
  );
  const ms = performance.now() - t0;
  const id = caso.id;

  const avisos = bitacora
    .filter((x): x is Extract<Anotacion, { tipo: "aviso" }> => x.tipo === "aviso")
    .map((x) => x.a);
  const cierres = avisos.filter((a) => a.estado !== "empieza");

  /* 1. Orden y un solo cierre por etapa. */
  comprobar(
    `${id}: las siete etapas se cierran en orden, una vez cada una`,
    cierres.map((a) => a.id).join(",") === ORDEN.join(","),
    cierres.map((a) => a.id).join(","),
  );
  for (const a of avisos.filter((x) => x.estado === "empieza")) {
    const iE = avisos.indexOf(a);
    const iC = avisos.findIndex((x) => x.id === a.id && x.estado !== "empieza");
    comprobar(`${id}: «${a.id}» empieza antes de cerrarse`, iC > iE);
    comprobar(`${id}: «${a.id}» empieza con su frase`, a.que === QUE_AL_EMPEZAR[a.id]);
  }

  /* 2. Se cede el hilo después de CADA aviso. */
  let sinCeder = 0;
  bitacora.forEach((x, i) => {
    if (x.tipo === "aviso" && bitacora[i + 1]?.tipo !== "ceder") sinCeder++;
  });
  comprobar(
    `${id}: se cede el hilo después de cada aviso`,
    sinCeder === 0,
    `${sinCeder} sin ceder`,
  );

  /* 3. Progreso real: las etapas se avisan conforme terminan. */
  const pos = (pred: (x: Anotacion) => boolean) => bitacora.findIndex(pred);
  const iRaster = pos((x) => x.tipo === "rasterizar");
  const iPuntada = pos((x) => x.tipo === "puntada");
  const iCentrar = pos(
    (x) => x.tipo === "aviso" && x.a.id === "centrar" && x.a.estado !== "empieza",
  );
  const iFondo = pos(
    (x) => x.tipo === "aviso" && x.a.id === "quitar-fondo" && x.a.estado !== "empieza",
  );
  const iBordarEmpieza = pos(
    (x) => x.tipo === "aviso" && x.a.id === "bordar" && x.a.estado === "empieza",
  );
  if (iRaster >= 0) {
    comprobar(
      `${id}: «quitar-fondo» y «centrar» se avisan antes de revisar el vector`,
      iFondo < iRaster && iCentrar < iRaster,
    );
  }
  if (iPuntada >= 0) {
    comprobar(
      `${id}: la puntada se calcula después de «bordar · empieza»`,
      iBordarEmpieza < iPuntada,
    );
  }

  /* 4. `que` corto, en avisos y en etapas. */
  const largos = [...avisos.map((a) => a.que), ...r.etapas.map((e) => e.que)].filter(
    (q) => q.length > LARGO_MAXIMO_DE_QUE || q.length === 0,
  );
  comprobar(
    `${id}: todo «que» cabe en ${LARGO_MAXIMO_DE_QUE} caracteres`,
    largos.length === 0,
    largos.join(" | "),
  );

  /* 5. La caja de identificar, normalizada y sobre la verdad. */
  const ident = cierres.find((a) => a.id === "identificar")!;
  let iouCaja: number | null = null;
  if (ident.caja) {
    const c = ident.caja;
    comprobar(
      `${id}: la caja de «identificar» está en 0..1`,
      [c.x, c.y, c.w, c.h, c.x + c.w, c.y + c.h].every((v) => v >= 0 && v <= 1) &&
        c.w > 0 &&
        c.h > 0,
    );
    iouCaja = iou(
      {
        x: c.x * foto.width,
        y: c.y * foto.height,
        ancho: c.w * foto.width,
        alto: c.h * foto.height,
      },
      verdad,
    );
    if (caso.esperado === "recupera")
      comprobar(
        `${id}: la caja coincide con el logotipo (IoU ≥ 0.7)`,
        iouCaja >= 0.7,
        iouCaja.toFixed(2),
      );
  }

  /* 6. La puntada sale del recorte sin fondo, nunca de la foto cruda. */
  const puntadas = bitacora.filter(
    (x): x is Extract<Anotacion, { tipo: "puntada" }> => x.tipo === "puntada",
  );
  const bordar = cierres.find((a) => a.id === "bordar")!;
  if (r.alContorno) {
    const img = puntadas[0]?.img;
    comprobar(`${id}: la puntada se calcula una sola vez`, puntadas.length === 1);
    comprobar(`${id}: la puntada se calcula sobre alContorno.imagen`, img === r.alContorno.imagen);
    comprobar(
      `${id}: la puntada NO es la foto cruda`,
      !!img && img.data !== foto.data && (img.width !== foto.width || img.height !== foto.height),
    );
    const a0 = img ? img.data[3] : 255;
    comprobar(
      `${id}: la puntada parte de un PNG sin fondo (esquina transparente)`,
      a0 === 0,
      `alfa ${a0}`,
    );
    comprobar(
      `${id}: imagenes.conPuntada es la que se avisó en «bordar»`,
      !!r.imagenes.conPuntada && bordar.imagen === r.imagenes.conPuntada,
    );
    comprobar(
      `${id}: «centrar» avisa la misma imagen que imagenes.final`,
      cierres.find((a) => a.id === "centrar")?.imagen === r.imagenes.final &&
        /* 2026-11-16: el PNG que se enseña es el de orilla suave cuando lo
         * hay (`imagenConOrilla`); se traza y se borda la binaria. */
        pngs.get(r.imagenes.final!) === (r.alContorno.imagenConOrilla ?? r.alContorno.imagen),
    );
  } else {
    comprobar(
      `${id}: sin logotipo no hay puntada ni final`,
      puntadas.length === 0 && r.imagenes.conPuntada === null && r.imagenes.final === null,
    );
    comprobar(
      `${id}: «bordar» se cierra en falla, sin imagen`,
      bordar.estado === "fallo" && !bordar.imagen,
    );
  }

  /* 7. El vector sólo se enseña si pasó la compuerta. */
  const vec = cierres.find((a) => a.id === "vectorizar")!;
  comprobar(
    `${id}: el vector sólo se enseña si pasó la compuerta`,
    r.vectorOfrecible
      ? vec.imagen === r.imagenes.vector && !!r.imagenes.vector
      : !vec.imagen && r.imagenes.vector === null,
  );
  if (caso.esperado === "rechaza")
    comprobar(`${id}: la foto que no alcanza sale «volver a tomar»`, r.estado === "volver-a-tomar");

  /* 8. La compuerta compara el SVG contra la tinta, no contra la imagen con
   * margen: un PNG de computadora sobre blanco tiene que salir «fiel». */
  if (caso.esperado === "intacta")
    comprobar(
      `${id}: arte digital limpio → vector «fiel»`,
      r.fidelidad?.veredicto === "fiel",
      r.fidelidad?.motivo ?? "",
    );
  if (r.vectorOfrecible) ofrecibles++;
  if (r.alContorno) conLogo++;
  const pz = puntadas[0]?.img;
  console.log(
    `${id.padEnd(20)} ${r.estado.padEnd(15)} ${String(r.etapas.length).padEnd(6)} ${String(avisos.length).padEnd(6)} ${String(bitacora.filter((x) => x.tipo === "ceder").length).padEnd(5)} ${(iouCaja === null ? "—" : iouCaja.toFixed(2)).padEnd(9)} ${(pz ? `${pz.width}×${pz.height}` : "—").padEnd(13)} ${(r.fidelidad?.veredicto ?? "—").padEnd(11)} ${ms.toFixed(0)}`,
  );
}

console.log(`
Vector ofrecible (pasó la compuerta): ${ofrecibles} de ${conLogo} recuperados.`);
console.log(
  fallas ? `\n${fallas} FALLA(S)` : "\nTodo en verde. Costo: 0 dólares por imagen (todo local).",
);
process.exit(fallas ? 1 : 0);
