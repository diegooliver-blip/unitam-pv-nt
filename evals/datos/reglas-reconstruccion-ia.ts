/* La reconstrucción del logotipo por IA · sólo tras «volver a tomar», nunca
 * un logotipo ajeno, y siempre dicha.
 *
 *   npx tsx evals/datos/reglas-reconstruccion-ia.ts   (npm run datos:probar:reconstruccion)
 *
 * Sin red: el proveedor es el simulado (o un `fetch` falso para los adaptadores
 * reales). Las fotos son las del banco sintético de fotos malas sobre dos
 * logotipos reales del repo (`public/logo-unitam.png` y el escudo de
 * `evals/logos-de-prueba/01-recorte.png`). Si existe la carpeta de logotipos
 * reales del blob en el scratchpad (`IMAGEN_IA_LOGOS_REALES`), la compuerta se
 * corre también contra todos sus pares distintos.
 *
 * Exige:
 *  · Sólo se intenta tras `volver-a-tomar`: con la foto buena NO se llama al
 *    servidor.
 *  · Apagado → «no disponible», y la pantalla sigue como antes.
 *  · Simulado con el mismo logotipo limpio → pasa la compuerta, vuelve a
 *    correr EL MISMO pipeline, y la procedencia queda completa (origen,
 *    proveedor, modelo, dos SHA-256, fidelidad) y llega a la ficha y al alta.
 *  · La compuerta RECHAZA otro logotipo y ACEPTA la versión limpia del mismo.
 *  · La llave nunca sale: ni en la respuesta, ni en el log, ni en la consola.
 *  · Un reintento en 5xx/429, ninguno en 4xx; el tope de tiempo se respeta.
 *  · zod rechaza una imagen por encima del tope del relevo, un motivo raro y
 *    un campo de más.
 *  · El tope de frecuencia está declarado. */

import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

import {
  CASOS,
  cargarLogos,
  sintetizar,
  leerImagen,
} from "../logos-de-prueba/fotos-malas/sintetizar";
import { localizarYPreAnalizar } from "@/lib/vector/localizar-logotipo";
import { prepararDesdeLaLocalizacion } from "@/lib/vector/pipeline-logotipo";
import type { ImagenRgba } from "@/lib/vector/ajuste-al-contorno";
import {
  medirReconstruccion,
  UMBRALES_DE_RECONSTRUCCION,
} from "@/lib/vector/reconstruccion-fidelidad";
import {
  ETIQUETA_RECONSTRUIDO,
  NOTA_DE_RECHAZO,
  notaDeReconstruccion,
  reconstruirSiHaceFalta,
  type DependenciasDeReconstruccion,
} from "@/lib/vector/reconstruir-logotipo";
import {
  atenderReconstruccion,
  imagenDeLaInteraccion,
  INSTRUCCIONES_DE_RECONSTRUCCION,
  MODELO_GEMINI_POR_OMISION,
  MODELO_OPENAI_POR_OMISION,
  ProveedorGemini,
  ProveedorOpenAI,
  ProveedorSimulado,
  proveedorDelEntorno,
  type LineaDeLog,
} from "@/server/logotipos/reconstruir-servicio";
import { EntradaDeReconstruccion } from "@/server/logotipos/reconstruir-contrato";
import { validarCon, ErrorDePlataforma } from "@/server/plataforma/errores";
import { LIMITES } from "@/server/plataforma/limites";
import { leerConfigDeImagenIA, type ConfigDeImagenIA } from "@/lib/entorno-servidor";
import { MAX_DATA_URL_DEL_RELEVO } from "@/lib/relay-logo";
import { armarFicha } from "@/lib/ficha-logotipo";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── utilidades de Node: PNG ↔ píxeles ─────────────────────────────────── */

async function aDataUrl(img: ImagenRgba): Promise<string> {
  const b = await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${b.toString("base64")}`;
}
async function dePng(bytes: Uint8Array): Promise<ImagenRgba> {
  const { data, info } = await sharp(Buffer.from(bytes))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
}
const deDataUrl = (d: string) =>
  dePng(new Uint8Array(Buffer.from(d.slice(d.indexOf(",") + 1), "base64")));
/** El logotipo limpio sobre blanco puro, como lo pide el prompt. */
async function sobreBlanco(img: ImagenRgba, margen = 40): Promise<Uint8Array> {
  const b = await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .extend({ top: margen, bottom: margen, left: margen, right: margen, background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer();
  return new Uint8Array(b);
}
const sha = async (d: string) =>
  createHash("sha256")
    .update(Buffer.from(d.slice(d.indexOf(",") + 1), "base64"))
    .digest("hex");

const APAGADO: ConfigDeImagenIA = {
  proveedor: "apagado",
  gemini: null,
  openai: null,
  timeoutMs: 90_000,
  simuladoDir: undefined,
};
const SIMULADO: ConfigDeImagenIA = { ...APAGADO, proveedor: "simulado" };

/* ── el caso: una foto que no alcanza ──────────────────────────────────── */

const logos = await cargarLogos();
/* La misma foto que usa la prueba de interfaz: el escudo desenfocado. */
const caso = { id: "reconstruccion-foto-borrosa" };
const foto = await leerImagen("e2e/fixtures/reconstruccion-foto-borrosa.png");
const loc = localizarYPreAnalizar(foto, null, "sin-modelo");
const enPixeles = prepararDesdeLaLocalizacion(loc);
if (enPixeles.estado !== "volver-a-tomar")
  console.log(
    `  AVISO  «${caso.id}» ya no sale volver-a-tomar (${enPixeles.estado}); se prueba con su recorte igual.`,
  );
const original = {
  estado: "volver-a-tomar" as const,
  recorte: enPixeles.recorte,
  motivoVolverATomar: enPixeles.motivoVolverATomar ?? "borrosa",
};
const fotoUrl = await aDataUrl(foto);
const mismoLimpio = await sobreBlanco(logos.escudo.imagen);
const otroLimpio = await sobreBlanco(logos.unitam.imagen);

/** El pipeline en Node, sobre lo que regresó: la misma implementación. */
const prepararEnNode = async (src: string) => {
  const img = await deDataUrl(src);
  const l = prepararDesdeLaLocalizacion(localizarYPreAnalizar(img, null, "sin-modelo"));
  return { aceptado: l.estado !== "volver-a-tomar", valor: l };
};

function dependencias(
  proveedor: ProveedorSimulado | null,
  cuenta: { pedidas: number; preparadas: number },
  log: LineaDeLog[],
): DependenciasDeReconstruccion<ReturnType<typeof prepararDesdeLaLocalizacion>> {
  return {
    pedir: async (e) => {
      cuenta.pedidas++;
      const entrada = validarCon(EntradaDeReconstruccion)(e);
      return atenderReconstruccion(entrada, {
        config: proveedor ? SIMULADO : APAGADO,
        requestId: "eval-0001",
        proveedor,
        registrar: (l) => log.push(l),
      });
    },
    aEnviar: async (f) => f,
    normalizar: async (d) => d,
    decodificar: deDataUrl,
    preparar: async (s) => {
      cuenta.preparadas++;
      return prepararEnNode(s);
    },
    sha256: sha,
    ahora: () => new Date("2026-09-28T12:00:00Z"),
  };
}

console.log("\n— Sólo tras «volver a tomar» —");
{
  const cuenta = { pedidas: 0, preparadas: 0 };
  for (const estado of ["listo", "sin-vector"] as const) {
    const d = await reconstruirSiHaceFalta(
      { ...original, estado },
      fotoUrl,
      dependencias(new ProveedorSimulado(mismoLimpio), cuenta, []),
    );
    comprobar(`con la foto en «${estado}» no aplica`, d.tipo === "no-aplica");
  }
  comprobar(
    "y no se llamó al servidor ni al pipeline",
    cuenta.pedidas === 0 && cuenta.preparadas === 0,
  );
}

console.log("\n— Apagado: todo como antes —");
{
  const cuenta = { pedidas: 0, preparadas: 0 };
  const log: LineaDeLog[] = [];
  const d = await reconstruirSiHaceFalta(original, fotoUrl, dependencias(null, cuenta, log));
  comprobar(
    "apagado → no-disponible",
    d.tipo === "no-disponible" && d.motivo === "apagado",
    JSON.stringify(d),
  );
  comprobar("apagado: no corre el pipeline otra vez", cuenta.preparadas === 0);
  comprobar(
    "apagado: se registra con costo cero",
    log[0]?.resultado === "no-disponible" && log[0]?.costoEstimadoUsd === 0,
  );
  const c = leerConfigDeImagenIA({});
  comprobar("sin IMAGEN_IA_PROVEEDOR el entorno dice «apagado»", c.proveedor === "apagado");
  comprobar(
    "un valor raro también apaga",
    leerConfigDeImagenIA({ IMAGEN_IA_PROVEEDOR: "dalle" }).proveedor === "apagado",
  );
  const g = proveedorDelEntorno(leerConfigDeImagenIA({ IMAGEN_IA_PROVEEDOR: "gemini" }));
  comprobar("gemini sin GEMINI_API_KEY no arma proveedor", "sinProveedor" in g);
  const o = proveedorDelEntorno(
    leerConfigDeImagenIA({ IMAGEN_IA_PROVEEDOR: "openai", OPENAI_API_KEY: "sk-x" }),
  );
  comprobar(
    `openai con llave usa ${MODELO_OPENAI_POR_OMISION} por omisión`,
    "proveedor" in o && o.proveedor.modelo === MODELO_OPENAI_POR_OMISION,
  );
  comprobar(
    "el tope de tiempo se acota",
    leerConfigDeImagenIA({ IMAGEN_IA_TIMEOUT_MS: "999999" }).timeoutMs === 280_000,
  );
}

console.log("\n— Simulado, mismo logotipo limpio: se acepta y queda dicho —");
{
  const cuenta = { pedidas: 0, preparadas: 0 };
  const log: LineaDeLog[] = [];
  const d = await reconstruirSiHaceFalta(
    original,
    fotoUrl,
    dependencias(new ProveedorSimulado(mismoLimpio), cuenta, log),
  );
  comprobar(
    "aceptada",
    d.tipo === "aceptada",
    d.tipo === "rechazada" ? d.fidelidad.motivos.join(" ") : d.tipo,
  );
  comprobar("volvió a correr EL MISMO pipeline, una vez", cuenta.preparadas === 1);
  if (d.tipo === "aceptada") {
    const p = d.procedencia;
    comprobar(
      "el pipeline aceptó la reconstrucción",
      d.preparado.estado !== "volver-a-tomar",
      d.preparado.estado,
    );
    comprobar("procedencia: origen reconstruido-ia", p.origen === "reconstruido-ia");
    comprobar(
      "procedencia: proveedor y modelo",
      p.proveedor === "simulado" && p.modelo === "simulado-fixture",
    );
    comprobar(
      "procedencia: dos SHA-256 distintos",
      /^[0-9a-f]{64}$/.test(p.sha256Original) &&
        /^[0-9a-f]{64}$/.test(p.sha256Reconstruida) &&
        p.sha256Original !== p.sha256Reconstruida,
    );
    comprobar(
      "procedencia: el SHA de la foto es el de lo que se mandó",
      p.sha256Original === (await sha(fotoUrl)),
    );
    comprobar(
      "procedencia: fidelidad con calibración pendiente",
      p.fidelidad.calibracion === "pendiente" &&
        p.fidelidad.iou >= UMBRALES_DE_RECONSTRUCCION.iouMinimo,
    );
    comprobar("procedencia: el motivo del pipeline", p.motivo === original.motivoVolverATomar);
    const nota = notaDeReconstruccion(p);
    comprobar(
      "la nota lo declara",
      /RECONSTRUIDO POR IA/.test(nota) && nota.includes(p.modelo) && nota.includes("Usar este"),
      nota,
    );
    comprobar("la nota cabe en observacion (varchar 8000)", nota.length < 8000);
    const ficha = armarFicha({
      codigo: null,
      tecnica: "Bordado",
      imagen: { original: "x" },
      reconstruccion: p,
    });
    comprobar(
      "la ficha levanta el pendiente «arte-reconstruido-por-ia»",
      ficha.pendientes[0]?.id === "arte-reconstruido-por-ia" && ficha.reconstruccion === p,
    );
  }
  comprobar(
    "el log dice proveedor, modelo, ms e intentos",
    log.length === 1 &&
      log[0]!.proveedor === "simulado" &&
      log[0]!.intentos === 1 &&
      typeof log[0]!.ms === "number",
  );
  comprobar(
    "la leyenda de pantalla es la acordada",
    ETIQUETA_RECONSTRUIDO ===
      "Reconstruido por IA a partir de tu foto — revisa que sea tu logotipo",
  );
}

console.log("\n— La compuerta: otro logotipo NO, el mismo limpio SÍ —");
{
  const cuenta = { pedidas: 0, preparadas: 0 };
  const d = await reconstruirSiHaceFalta(
    original,
    fotoUrl,
    dependencias(new ProveedorSimulado(otroLimpio), cuenta, []),
  );
  comprobar(
    "otro logotipo → rechazada por la compuerta",
    d.tipo === "rechazada" && d.por === "compuerta" && d.nota === NOTA_DE_RECHAZO,
  );
  comprobar("y no se corrió el pipeline sobre un arte ajeno", cuenta.preparadas === 0);
  const mismo = medirReconstruccion(original.recorte, await dePng(mismoLimpio));
  const otro = medirReconstruccion(original.recorte, await dePng(otroLimpio));
  comprobar("mismo logotipo limpio: acepta", mismo.veredicto === "acepta", JSON.stringify(mismo));
  comprobar("otro logotipo: rechaza", otro.veredicto === "rechaza", otro.motivos.join(" "));
  const blanco = new Uint8ClampedArray(64 * 64 * 4).fill(255);
  comprobar(
    "una imagen en blanco: rechaza",
    medirReconstruccion(original.recorte, { data: blanco, width: 64, height: 64 }).veredicto ===
      "rechaza",
  );
  /* Con cualquier foto mala del banco que sí dejó recorte útil: el logotipo
   * contrario nunca pasa. */
  let ajenos = 0;
  for (const c of CASOS) {
    const s = await sintetizar(c, logos);
    const rec = localizarYPreAnalizar(s.foto, null, "sin-modelo").preAnalisis.imagen;
    const ajeno = c.logo === "unitam" ? logos.escudo.imagen : logos.unitam.imagen;
    if (medirReconstruccion(rec, ajeno).veredicto === "acepta") ajenos++;
  }
  comprobar(
    `en ${CASOS.length} fotos del banco, el logotipo ajeno nunca pasa`,
    ajenos === 0,
    `${ajenos} pasaron`,
  );

  const dir = process.env["IMAGEN_IA_LOGOS_REALES"];
  if (dir && existsSync(dir)) {
    const reales = readdirSync(dir)
      .filter((f) => f.endsWith(".png"))
      .slice(0, 30);
    const imgs = await Promise.all(reales.map((f) => leerImagen(join(dir, f))));
    let pasaron = 0;
    let pares = 0;
    for (let i = 0; i < imgs.length; i++)
      for (let j = 0; j < imgs.length; j++)
        if (i !== j) {
          pares++;
          if (medirReconstruccion(imgs[i]!, imgs[j]!).veredicto === "acepta") pasaron++;
        }
    comprobar(
      `logotipos reales distintos (${pares} pares): ninguno pasa`,
      pasaron === 0,
      `${pasaron} pasaron`,
    );
  } else {
    console.log(
      "  AVISO  sin IMAGEN_IA_LOGOS_REALES: se salta el cruce con los logotipos reales del blob.",
    );
  }
}

console.log("\n— La llave nunca sale; reintentos y tope de tiempo —");
{
  const LLAVE = "sk-secreta-de-prueba-1234567890";
  const salida: string[] = [];
  const [log0, err0, warn0] = [console.log, console.error, console.warn];
  const capturar = (...a: unknown[]) => salida.push(a.map(String).join(" "));
  const entrada = validarCon(EntradaDeReconstruccion)({
    imagen: fotoUrl.length < MAX_DATA_URL_DEL_RELEVO ? fotoUrl : "data:image/png;base64,AAAA",
    motivo: "borrosa",
  });

  let llamadas = 0;
  let cuerpoGemini: Record<string, unknown> | null = null;
  let urlGemini = "";
  let cabeceraLlave = "";
  const png1 = Buffer.from(mismoLimpio).toString("base64");
  const fetch500: typeof fetch = async (url, init) => {
    llamadas++;
    urlGemini = String(url);
    cabeceraLlave = String((init?.headers as Record<string, string>)["x-goog-api-key"] ?? "");
    cuerpoGemini = JSON.parse(String(init?.body));
    return llamadas === 1
      ? new Response(`{"error":{"message":"interno, llave ${LLAVE}"}}`, { status: 503 })
      : new Response(
          JSON.stringify({
            steps: [
              { type: "thought", content: [{ type: "image", data: "AAAA" }] },
              {
                type: "model_output",
                content: [
                  { type: "image", data: "BBBB", mime_type: "image/png" },
                  { type: "image", data: png1, mime_type: "image/png" },
                ],
              },
            ],
          }),
          { status: 200, headers: { "x-request-id": "req-gemini-1" } },
        );
  };
  console.log = capturar;
  console.error = capturar;
  console.warn = capturar;
  let r1;
  try {
    r1 = await atenderReconstruccion(entrada, {
      config: SIMULADO,
      requestId: "eval-llave",
      proveedor: new ProveedorGemini(LLAVE, undefined, 5_000, fetch500),
      esperar: async () => {},
    });
  } finally {
    console.log = log0;
    console.error = err0;
    console.warn = warn0;
  }
  comprobar(
    "gemini: un 503 se reintenta una vez y luego sale",
    llamadas === 2 && r1.tipo === "reconstruida",
    `${llamadas} ${r1.tipo}`,
  );
  comprobar("gemini: la llave va en x-goog-api-key", cabeceraLlave === LLAVE);
  comprobar(
    "gemini: Interactions API",
    urlGemini === "https://generativelanguage.googleapis.com/v1beta/interactions",
  );
  const cg = (cuerpoGemini ?? {}) as {
    model?: string;
    input?: { type: string }[];
    response_format?: { type?: string; image_size?: string };
  };
  comprobar(
    `gemini: modelo ${MODELO_GEMINI_POR_OMISION}, imagen + texto, salida imagen 1K`,
    cg.model === MODELO_GEMINI_POR_OMISION &&
      cg.input?.[0]?.type === "image" &&
      cg.input?.[1]?.type === "text" &&
      cg.response_format?.type === "image" &&
      cg.response_format.image_size === "1K",
  );
  comprobar(
    "gemini: se toma la ÚLTIMA imagen del model_output, nunca la del pensamiento",
    r1.tipo === "reconstruida" && r1.imagen.endsWith(png1) && r1.marcaDeAgua === "SynthID",
  );
  comprobar(
    "gemini: el atajo output_image también se lee",
    imagenDeLaInteraccion({ output_image: { data: "CCCC" } }) === "CCCC",
  );
  const todo = JSON.stringify(r1) + salida.join("\n");
  comprobar("la llave no aparece en la respuesta ni en la consola", !todo.includes(LLAVE));
  const lineas = salida.filter((l) => l.includes("reconstruccion-ia"));
  comprobar(
    "la línea de log no lleva la imagen",
    lineas.length === 1 &&
      !lineas[0]!.includes(png1.slice(0, 40)) &&
      lineas[0]!.includes("req-gemini-1") &&
      lineas[0]!.includes("costoEstimadoUsd"),
  );

  let llamadas400 = 0;
  const fetch400: typeof fetch = async () => {
    llamadas400++;
    return new Response(`{"error":{"code":"moderation_blocked","message":"${LLAVE}"}}`, {
      status: 400,
    });
  };
  console.log = capturar;
  let r2;
  try {
    r2 = await atenderReconstruccion(entrada, {
      config: SIMULADO,
      requestId: "eval-400",
      proveedor: new ProveedorOpenAI(LLAVE, undefined, 5_000, fetch400),
      esperar: async () => {},
    });
  } finally {
    console.log = log0;
  }
  comprobar("openai: un 400 no se reintenta", llamadas400 === 1);
  comprobar(
    "openai: moderación → rechazado-por-el-proveedor",
    r2.tipo === "fallo" && r2.codigo === "rechazado-por-el-proveedor",
  );
  comprobar(
    "openai: la llave tampoco sale en la falla",
    !(JSON.stringify(r2) + salida.join("\n")).includes(LLAVE),
  );

  let llamadas429 = 0;
  const fetchSinSaldo: typeof fetch = async () => {
    llamadas429++;
    return new Response(
      '{"error":{"type":"insufficient_quota","code":"credit_balance_exhausted"}}',
      { status: 429 },
    );
  };
  const r5 = await atenderReconstruccion(entrada, {
    config: SIMULADO,
    requestId: "eval-429",
    proveedor: new ProveedorOpenAI(LLAVE, undefined, 5_000, fetchSinSaldo),
    registrar: () => {},
    esperar: async () => {},
  });
  comprobar(
    "openai: sin saldo (429 insufficient_quota) → «sin-saldo», sin reintento",
    r5.tipo === "fallo" && r5.codigo === "sin-saldo" && llamadas429 === 1,
  );

  let camposOpenAI: string[] = [];
  const fetchOk: typeof fetch = async (_u, init) => {
    camposOpenAI = [...(init?.body as FormData).keys()];
    return new Response(
      JSON.stringify({
        data: [{ b64_json: png1 }],
        usage: { input_tokens: 10, output_tokens: 20, total_tokens: 30 },
      }),
      { status: 200 },
    );
  };
  const lineasOk: LineaDeLog[] = [];
  const r3 = await atenderReconstruccion(entrada, {
    config: SIMULADO,
    requestId: "eval-ok",
    proveedor: new ProveedorOpenAI(LLAVE, undefined, 5_000, fetchOk),
    registrar: (l) => lineasOk.push(l),
  });
  comprobar(
    "openai: multipart con model, image[], prompt, quality, background, output_format",
    ["model", "image[]", "prompt", "quality", "background", "output_format"].every((k) =>
      camposOpenAI.includes(k),
    ),
    camposOpenAI.join(","),
  );
  comprobar(
    "openai: el uso de tokens va al log",
    r3.tipo === "reconstruida" && lineasOk[0]?.uso?.total === 30,
  );

  const fetchColgado: typeof fetch = (_u, init) =>
    new Promise((_r, falla) =>
      init?.signal?.addEventListener("abort", () => falla(new Error("abort"))),
    );
  const t0 = Date.now();
  const r4 = await atenderReconstruccion(entrada, {
    config: SIMULADO,
    requestId: "eval-t",
    proveedor: new ProveedorGemini(LLAVE, undefined, 60, fetchColgado),
    registrar: () => {},
  });
  comprobar(
    "un proveedor colgado se corta con «tiempo-agotado»",
    r4.tipo === "fallo" && r4.codigo === "tiempo-agotado" && Date.now() - t0 < 2_000,
  );
  comprobar(
    "las instrucciones piden el mismo texto letra por letra y fondo blanco",
    /letter by letter/.test(INSTRUCCIONES_DE_RECONSTRUCCION) &&
      /white/.test(INSTRUCCIONES_DE_RECONSTRUCCION),
  );
}

console.log("\n— La entrada (zod) y el tope de frecuencia —");
{
  const v = validarCon(EntradaDeReconstruccion);
  const rechaza = (e: unknown) => {
    try {
      v(e as never);
      return false;
    } catch (x) {
      return x instanceof ErrorDePlataforma && x.codigo === "ENTRADA_INVALIDA";
    }
  };
  const grande = `data:image/png;base64,${"A".repeat(MAX_DATA_URL_DEL_RELEVO)}`;
  comprobar(
    "una imagen por encima del tope del relevo se rechaza",
    rechaza({ imagen: grande, motivo: "borrosa" }),
  );
  comprobar(
    "algo que no es data URL de imagen se rechaza",
    rechaza({ imagen: "https://x.y/z.png", motivo: "borrosa" }),
  );
  comprobar(
    "un motivo con caracteres raros se rechaza",
    rechaza({ imagen: "data:image/png;base64,AAAA", motivo: "../etc" }),
  );
  comprobar(
    "un campo de más se rechaza (strict)",
    rechaza({ imagen: "data:image/png;base64,AAAA", motivo: "borrosa", proveedor: "openai" }),
  );
  comprobar(
    "lo sano pasa",
    !rechaza({
      imagen: "data:image/png;base64,AAAA",
      motivo: "borrosa",
      pistas: { colores: ["#112233"] },
    }),
  );
  comprobar(
    "reconstruirLogotipo tiene tope propio: 6/min",
    LIMITES["reconstruirLogotipo"]?.maximo === 6 &&
      LIMITES["reconstruirLogotipo"]?.ventanaMs === 60_000,
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
