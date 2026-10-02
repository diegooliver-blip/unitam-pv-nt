/* Determinismo de la lógica de fotos (C18) · misma foto + misma versión = mismo resultado.
 *
 *   npx tsx evals/datos/reglas-determinismo-fotos.ts
 *
 * Corre la MISMA orquestación del navegador (`prepararLogotipoCon`) en Node, con
 * `sharp` en vez de canvas, 10 veces sobre la misma foto, y exige UN SOLO sha256
 * de `comoComparable(resultado)` (JSON canónico sin fecha ni tiempos medidos;
 * ver `conocimiento/logotipo/10-…` §5.1). Los PNG intermedios se escriben de
 * verdad (bytes), así que el hash cubre los píxeles, no sólo la forma.
 *
 * En Node no hay detector de red: la ruta es `clasico:sin-navegador`, la misma
 * que declara el navegador cuando no puede cargar la red. Lo que se prueba aquí
 * es que, fijada la ruta, el resultado no cambia de corrida a corrida. */

import { createHash } from "node:crypto";
import sharp from "sharp";
import { prepararLogotipoCon, type EntornoDePreparacion } from "@/lib/vector/preparar-logotipo";
import type { FotoPreparada } from "@/lib/vector/pre-analisis-navegador";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararTrazador } from "@/lib/vector/compilar";
import { comoComparable, LOGICA_DE_FOTOS_VERSION } from "@/lib/vector/logica-de-fotos";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import { CASOS, cargarLogos, sintetizar } from "../logos-de-prueba/fotos-malas/sintetizar";

const CORRIDAS = 10;
const sha = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");

const aPngBytes = (img: ImagenRgba) =>
  sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .png()
    .toBuffer();

let fallas = 0;
const logos = await cargarLogos();
await prepararTrazador();
/* Dos casos del banco: uno limpio y uno de los difíciles. */
const casos = [CASOS[0]!, CASOS[Math.min(5, CASOS.length - 1)]!];

for (const caso of casos) {
  const { foto } = await sintetizar(caso, logos);
  const bytesDeEntrada = await aPngBytes(foto);
  const src = `data:image/png;base64,${bytesDeEntrada.toString("base64")}`;
  const huellaDeEntrada = sha(src);
  const hashes: string[] = [];

  for (let i = 0; i < CORRIDAS; i++) {
    /* aPng es síncrono en el entorno: se codifica después y se sustituye. */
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
    const pngs: Record<string, string> = {};
    for (const [k, p] of pendientes) pngs[k] = sha(await p);
    /* El resultado completo, menos `imagenes.original` (es la entrada misma, ya
     * en `logica.huellaDeEntrada`), más el sha256 de cada PNG intermedio. */
    const { imagenes, ...resto } = r;
    const comparable = comoComparable({
      ...resto,
      imagenes: { ...imagenes, original: null },
      pngs,
    });
    hashes.push(sha(comparable));
    if (i === 0 && r.logica.version !== LOGICA_DE_FOTOS_VERSION) {
      fallas += 1;
      console.log(` FALLA  el resultado no lleva la versión ${LOGICA_DE_FOTOS_VERSION}`);
    }
    if (i === 0) console.log(`${caso.id}: ruta ${r.logica.ruta} · versión ${r.logica.version}`);
  }

  const distintos = new Set(hashes);
  for (const [i, h] of hashes.entries())
    console.log(`  corrida ${String(i + 1).padStart(2)}  ${h}`);
  if (distintos.size !== 1) {
    fallas += 1;
    console.log(` FALLA  ${caso.id}: ${distintos.size} sha256 distintos en ${CORRIDAS} corridas`);
  } else console.log(`  ok    ${caso.id}: 1 sha256 en ${CORRIDAS} corridas`);
}

/* El comparable deja fuera fecha y tiempos, y nada más. */
const a = comoComparable({ en: "2026-10-02T00:00:00Z", ms: 1, x: { msTotal: 3, y: [1, 2] } });
const b = comoComparable({ x: { y: [1, 2], msTotal: 9 }, en: "2030-01-01T00:00:00Z", ms: 7 });
if (a !== b) {
  fallas += 1;
  console.log(" FALLA  comoComparable no ignora fecha/tiempos o depende del orden de llaves");
}
if (comoComparable({ x: 1 }) === comoComparable({ x: 2 })) {
  fallas += 1;
  console.log(" FALLA  comoComparable ignora un dato que sí es del resultado");
}

console.log(fallas ? `\n${fallas} falla(s).` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
