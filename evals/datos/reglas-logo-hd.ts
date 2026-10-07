import { readFileSync } from "node:fs";

import sharpReal from "sharp";

import {
  EntradaDeLogotipoHD,
  MAX_BYTES_DE_RECORTE,
  MENSAJE_IA,
  MENSAJE_RAPIDA,
} from "@/server/logotipos/hd-contrato";
import {
  atenderLogotipoHD,
  blobPermitido,
  clienteReplicate,
  configHDDelEntorno,
  descargaPermitida,
  leerSchema,
  medirBlancoInterno,
  vaciarCacheDeModelos,
  type ClienteReplicate,
  type ConfigHD,
  type DepsHD,
  type Prediccion,
  type SharpMinimo,
} from "@/server/logotipos/hd-servicio";

/* EL LOGOTIPO EN HD · `hd-servicio.ts` con el cliente de Replicate simulado
 * y sharp real. Cubre los 3 niveles: IA (escala anime6B → fondo), delegar a
 * la vía local (fallo, 60 s con reloj falso + cancelación, sin token) y la
 * versión rápida con sharp lanczos3. `--vivo` corre UNA vez contra Replicate
 * si hay REPLICATE_API_TOKEN. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const sharp = sharpReal as unknown as SharpMinimo;
const TOKEN = "r8_ESTO_ES_UN_TOKEN_DE_PRUEBA_123456";
const V_ESCALA = "e".repeat(64);
const V_FONDO = "f".repeat(64);
const LOGO = readFileSync("e2e/fixtures/formatos/logo.png");
const b64 = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;

/** Schema como lo publica Replicate (enum por $ref). */
const SCHEMA_ESCALA = {
  components: {
    schemas: {
      Input: {
        properties: {
          img: { type: "string", format: "uri" },
          version: { allOf: [{ $ref: "#/components/schemas/version" }] },
          scale: { type: "number" },
          face_enhance: { type: "boolean" },
        },
      },
      version: {
        enum: ["General - RealESRGANplus", "General - v3", "Anime - anime6B", "AnimeVideo - v3"],
      },
    },
  },
};
const SCHEMA_FONDO = {
  components: {
    schemas: {
      Input: {
        properties: {
          image: { type: "string" },
          model: { enum: ["u2net", "isnet-general-use", "silueta"] },
        },
      },
    },
  },
};

// Las "salidas" del modelo: la escalada ×4 y una con alfa (círculo blanco interno respetado).
const meta = await sharpReal(LOGO).metadata();
const ESCALADA = await sharpReal(LOGO)
  .resize(meta.width! * 4, meta.height! * 4)
  .removeAlpha()
  .png()
  .toBuffer();
const SIN_FONDO = await sharpReal(LOGO).ensureAlpha().png().toBuffer();

type Escenario = {
  estados?: string[]; // secuencia de estados del sondeo
  error?: string;
  salidaEscala?: unknown;
  schemaEscala?: unknown;
  lanzar?: Error;
};

function simulado(e: Escenario, reloj: { t: number }) {
  const creadas: { version: string; input: Record<string, unknown> }[] = [];
  const canceladas: string[] = [];
  const estados = new Map<string, string[]>();
  const descargas: string[] = [];
  const salidaDe = (version: string) =>
    version === V_ESCALA
      ? (e.salidaEscala ?? "https://replicate.delivery/x/hd.png")
      : ["https://replicate.delivery/x/fondo.png"];
  const pred = (id: string, version: string, status: string): Prediccion => ({
    id,
    status,
    output: status === "succeeded" ? salidaDe(version) : undefined,
    error: status === "failed" ? (e.error ?? "falló") : undefined,
  });
  const cliente: ClienteReplicate = {
    models: {
      get: async (owner, name) => {
        const m = `${owner}/${name}`;
        if (m === "xinntao/realesrgan")
          return {
            latest_version: { id: V_ESCALA, openapi_schema: e.schemaEscala ?? SCHEMA_ESCALA },
          };
        return { latest_version: { id: V_FONDO, openapi_schema: SCHEMA_FONDO } };
      },
    },
    predictions: {
      create: async ({ version, input }) => {
        if (e.lanzar) throw e.lanzar;
        creadas.push({ version, input });
        const id = `p${creadas.length}`;
        const sec = [...(e.estados ?? ["succeeded"])];
        estados.set(id, sec);
        return pred(id, version, sec.shift()!);
      },
      get: async (id) => {
        const sec = estados.get(id)!;
        const st = sec.length > 1 ? sec.shift()! : sec[0]!;
        return pred(id, creadas[Number(id.slice(1)) - 1]!.version, st);
      },
      cancel: async (id) => {
        canceladas.push(id);
        return {};
      },
    },
  };
  const f: typeof fetch = async (input) => {
    const url = String(input);
    descargas.push(url);
    if (url.endsWith("/hd.png")) return new Response(new Uint8Array(ESCALADA));
    if (url.endsWith("/fondo.png")) return new Response(new Uint8Array(SIN_FONDO));
    return new Response("no", { status: 404 });
  };
  return { cliente, f, creadas, canceladas, descargas, reloj };
}

const CONFIG: ConfigHD = {
  proveedor: "replicate",
  token: TOKEN,
  modeloEscala: "xinntao/realesrgan",
  modeloFondo: "cjwbw/rembg",
  timeoutMs: 60_000,
  hayBlob: false,
};
const logs: string[] = [];

async function correr(
  e: Escenario,
  entrada: EntradaDeLogotipoHD = { imagenBase64: b64(LOGO) },
  config = CONFIG,
) {
  vaciarCacheDeModelos();
  const reloj = { t: 0 };
  const s = simulado(e, reloj);
  const deps: DepsHD = {
    cliente: config.token ? s.cliente : null,
    fetch: s.f,
    ahora: () => reloj.t,
    dormir: async (ms) => {
      reloj.t += ms;
    },
    sharp,
    log: (l) => logs.push(l),
  };
  const r = await atenderLogotipoHD(entrada, { config, requestId: "req-1", deps });
  return { r, ...s };
}

console.log("\nNIVEL 1 · escala anime6B → fondo isnet → PNG RGBA");
{
  const { r, creadas, descargas } = await correr({
    estados: ["starting", "processing", "succeeded"],
  });
  comprobar(
    "listo · ia_premium",
    r.estado === "listo" && r.tipoProcesamiento === "ia_premium",
    JSON.stringify(r).slice(0, 200),
  );
  if (r.estado === "listo") {
    comprobar(`mensaje exacto «${MENSAJE_IA}»`, r.mensaje === MENSAJE_IA);
    comprobar(
      "escala primero, fondo después",
      r.pasos.map((p) => `${p.paso}:${p.estado}`).join(",") === "escala:ok,fondo:ok",
    );
    comprobar(
      "medidas ×4",
      r.imagen.ancho === meta.width! * 4 && r.imagen.alto === meta.height! * 4,
      `${r.imagen.ancho}x${r.imagen.alto}`,
    );
    const png = Buffer.from(r.imagen.png.split(",")[1]!, "base64");
    const m = await sharpReal(png).metadata();
    comprobar("PNG RGBA", m.format === "png" && m.channels === 4 && m.hasAlpha === true);
    comprobar(
      "declara el blanco interno",
      r.blancoInterno !== null && typeof r.blancoInterno.fraccion === "number",
      JSON.stringify(r.blancoInterno),
    );
  }
  const ie = creadas[0]?.input ?? {};
  comprobar(
    "escala pide «Anime - anime6B», scale 4, face_enhance false",
    ie["version"] === "Anime - anime6B" &&
      ie["scale"] === 4 &&
      ie["face_enhance"] === false &&
      String(ie["img"]).startsWith("data:image/png"),
  );
  const iff = creadas[1]?.input ?? {};
  comprobar(
    "fondo pide isnet-general-use sobre la escalada",
    iff["model"] === "isnet-general-use" &&
      String(iff["image"]).startsWith("data:image/png") &&
      creadas[1]?.version === V_FONDO,
  );
  comprobar("sólo se descargó de replicate.delivery", descargas.every(descargaPermitida));
}

console.log("\nNIVEL 1 · FileOutput (SDK) en vez de URL");
{
  const fo = {
    url: () => new URL("https://replicate.delivery/x/hd.png"),
    blob: async () => new Blob([new Uint8Array(ESCALADA)]),
  };
  const { r } = await correr({ salidaEscala: [fo] });
  comprobar(
    "lee FileOutput dentro de un arreglo",
    r.estado === "listo",
    JSON.stringify(r).slice(0, 160),
  );
}

console.log("\nNIVEL 2 · delegar-local");
{
  const { r, canceladas, reloj } = await correr({ estados: ["starting"] });
  comprobar(
    "60 s sin arrancar → delegar-local TIEMPO_AGOTADO",
    r.estado === "delegar-local" && r.motivo === "TIEMPO_AGOTADO",
    JSON.stringify(r).slice(0, 200),
  );
  comprobar("se canceló la predicción viva", canceladas.includes("p1"));
  comprobar("no pasó de 60 s de reloj", reloj.t <= 60_000, `${reloj.t} ms`);
  comprobar("el paso queda «cancelado»", r.pasos[0]?.estado === "cancelado");
  if (r.estado === "delegar-local")
    comprobar(
      "mensaje «La IA en la nube no respondió»",
      r.mensaje === "La IA en la nube no respondió",
    );

  const f = (await correr({ estados: ["failed"], error: `CUDA OOM ${TOKEN}` })).r;
  comprobar(
    "predicción fallida → delegar-local",
    f.estado === "delegar-local" && f.motivo === "PREDICCION_FALLIDA",
  );
  comprobar("el detalle no trae el token", !JSON.stringify(f).includes(TOKEN));

  const x = (
    await correr({
      lanzar: Object.assign(new Error(`boom ${TOKEN}`), { response: { status: 503 } }),
    })
  ).r;
  comprobar(
    "SDK lanza 503 → delegar-local PROVEEDOR_CAIDO",
    x.estado === "delegar-local" &&
      x.motivo === "PROVEEDOR_CAIDO" &&
      !JSON.stringify(x).includes(TOKEN),
  );

  const d = (await correr({ salidaEscala: "https://evil.example.com/hd.png" })).r;
  comprobar(
    "dominio ajeno → delegar-local DESCARGA_NO_PERMITIDA",
    d.estado === "delegar-local" && d.motivo === "DESCARGA_NO_PERMITIDA",
  );

  const sv = (
    await correr({
      schemaEscala: { components: { schemas: { Input: { properties: { img: {} } } } } },
    })
  ).r;
  comprobar(
    "modelo sin anime6B → delegar-local MODELO_SIN_VARIANTE",
    sv.estado === "delegar-local" && sv.motivo === "MODELO_SIN_VARIANTE",
  );

  const st = (await correr({}, { imagenBase64: b64(LOGO) }, configHDDelEntorno({}))).r;
  comprobar(
    "sin token → delegar-local SIN_PROVEEDOR",
    st.estado === "delegar-local" && st.motivo === "SIN_PROVEEDOR",
  );
  const ap = configHDDelEntorno({ REPLICATE_API_TOKEN: TOKEN, LOGO_HD_PROVEEDOR: "apagado" });
  comprobar("LOGO_HD_PROVEEDOR=apagado gana al token", ap.proveedor === "apagado");
}

console.log("\nNIVEL 3 · versión rápida (sharp lanczos3)");
{
  const { r, creadas } = await correr(
    {},
    { imagenBase64: b64(LOGO), opciones: { forzarServidor: true } },
  );
  comprobar(
    "listo · version_rapida_sin_ia",
    r.estado === "listo" && r.tipoProcesamiento === "version_rapida_sin_ia",
  );
  if (r.estado === "listo") {
    comprobar(`mensaje exacto «${MENSAJE_RAPIDA}»`, r.mensaje === MENSAJE_RAPIDA);
    comprobar(
      "paso sharp-lanczos3",
      r.pasos[0]?.proveedor === "sharp" && r.pasos[0]?.modelo === "sharp-lanczos3",
    );
    comprobar("×4", r.imagen.ancho === meta.width! * 4);
  }
  comprobar("no tocó Replicate", creadas.length === 0);
}

console.log("\nEntrada");
{
  const grande = Buffer.alloc(MAX_BYTES_DE_RECORTE + 10);
  LOGO.copy(grande, 0, 0, 64);
  comprobar(
    "zod rechaza > 4 MB",
    !EntradaDeLogotipoHD.safeParse({ imagenBase64: b64(grande) }).success,
  );
  const r = (await correr({}, { imagenBase64: grande.toString("base64") })).r;
  comprobar(
    "el servicio rechaza > 4 MB",
    r.estado === "error" && r.codigo === "IMAGEN_DEMASIADO_GRANDE",
  );
  comprobar(
    "zod exige exactamente una entrada",
    !EntradaDeLogotipoHD.safeParse({}).success &&
      !EntradaDeLogotipoHD.safeParse({
        imagenBase64: b64(LOGO),
        blobUrl: "https://a.blob.vercel-storage.com/x.png",
      }).success,
  );
  comprobar(
    "zod acepta blobUrl sola",
    EntradaDeLogotipoHD.safeParse({ blobUrl: "https://abc.private.blob.vercel-storage.com/x.png" })
      .success,
  );
  comprobar(
    "blob ajeno no",
    !blobPermitido("https://evil.com/x.png") &&
      !blobPermitido("http://a.blob.vercel-storage.com/x"),
  );
  const rb = (await correr({}, { blobUrl: "https://evil.example.com/x.png" })).r;
  comprobar(
    "blobUrl ajena → BLOB_NO_PERMITIDO",
    rb.estado === "error" && rb.codigo === "BLOB_NO_PERMITIDO",
  );
  comprobar(
    "http plano de replicate no",
    !descargaPermitida("http://replicate.delivery/a.png") &&
      !descargaPermitida("https://replicate.delivery.evil.com/a"),
  );
}

console.log("\nBlanco interno y schema");
{
  // 5×5: borde blanco (fondo), anillo negro, centro blanco (interno).
  const w = 5;
  const rgb = new Uint8Array(w * w * 3).fill(255);
  for (const [x, y] of [
    [1, 1],
    [2, 1],
    [3, 1],
    [1, 2],
    [3, 2],
    [1, 3],
    [2, 3],
    [3, 3],
  ] as const)
    rgb.fill(0, (y * w + x) * 3, (y * w + x) * 3 + 3);
  const alfa = new Uint8Array(w * w).fill(255);
  alfa[2 * w + 2] = 0;
  const b = medirBlancoInterno(rgb, alfa, w, w);
  comprobar(
    "centro blanco borrado = 1 de 1 interno",
    b.pxBlancoInterno === 1 && b.pxEliminados === 1 && b.fraccion === 1,
    JSON.stringify(b),
  );
  const s = leerSchema(SCHEMA_ESCALA, /anime.*6b/i);
  comprobar(
    "schema: img + version=Anime - anime6B",
    s.imagen === "img" && s.eleccion?.prop === "version" && s.eleccion.valor === "Anime - anime6B",
  );
}

console.log("\nEl token nunca sale");
comprobar(
  "ningún log trae el token",
  logs.every((l) => !l.includes(TOKEN)),
  `${logs.length} líneas`,
);
comprobar(
  "ningún log trae la imagen",
  logs.every((l) => !l.includes("base64")),
);

if (process.argv.includes("--vivo")) {
  const config = configHDDelEntorno();
  if (!config.token) console.log("\n(vivo) sin REPLICATE_API_TOKEN: no se corre");
  else {
    const r = await atenderLogotipoHD(
      { imagenBase64: b64(LOGO) },
      {
        config,
        requestId: "vivo",
        deps: {
          cliente: await clienteReplicate(config.token),
          fetch,
          ahora: Date.now,
          dormir: (ms) => new Promise((ok) => setTimeout(ok, ms)),
          sharp,
          log: console.log,
        },
      },
    );
    console.log(
      "\n(vivo)",
      r.estado === "listo"
        ? {
            pasos: r.pasos,
            ...r.imagen,
            png: `${Math.round((r.imagen.png.length * 3) / 4 / 1024)} KB`,
            blancoInterno: r.blancoInterno,
            avisos: r.avisos,
          }
        : r,
    );
  }
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
