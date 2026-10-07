import { readFileSync } from "node:fs";

import sharpReal from "sharp";

import {
  EntradaDeLogotipoHD,
  MAX_BYTES_DE_RECORTE,
  MENSAJE_IA,
  MENSAJE_RAPIDA,
} from "@/server/logotipos/hd-contrato";
import {
  ajustarAlTope,
  atenderLogotipoHD,
  blobPermitido,
  escalarConSharp,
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
import {
  AVISO_REUTILIZADO,
  MENSAJE_TOPE_DIARIO,
  MENSAJE_TOPE_MENSUAL,
  Semaforo,
  almacenEnMemoria,
  diaMx,
  resumenDeUso,
  type ControlHD,
  type UsoDelDia,
} from "@/server/logotipos/hd-control";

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
  /* Estos casos usan una entrada OPACA: recorren el camino viejo con fondo,
   * que en v2 sólo existe con LOGO_HD_FONDO_IA=1 y la variante anime6B. */
  varianteEscala: "anime6B",
  fondoIA: true,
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

/* ═══ CONTROL DE USO (hd-control.ts) ═══════════════════════════════════════ */

/** Cliente simulado que además reporta `metrics.predict_time` = 2.5 s. */
function conMetricas(c: ClienteReplicate): ClienteReplicate {
  const m = (p: Prediccion): Prediccion =>
    p.status === "succeeded" ? { ...p, metrics: { predict_time: 2.5 } } : p;
  return {
    models: c.models,
    predictions: {
      create: async (o) => m(await c.predictions.create(o)),
      get: async (id) => m(await c.predictions.get(id)),
      cancel: (id) => c.predictions.cancel(id),
    },
  };
}
const nuevoControl = (o: Partial<ControlHD> = {}): ControlHD => ({
  almacen: almacenEnMemoria(),
  topes: { diario: 40, mensual: 600 },
  semaforo: new Semaforo(2),
  esperaSemaforoMs: 20,
  ...o,
});
async function correrConControl(
  control: ControlHD,
  entrada: EntradaDeLogotipoHD = { imagenBase64: b64(LOGO) },
  config = CONFIG,
) {
  vaciarCacheDeModelos();
  const reloj = { t: 0 };
  const s = simulado({}, reloj);
  const r = await atenderLogotipoHD(entrada, {
    config,
    requestId: "req-c",
    deps: {
      cliente: config.token ? conMetricas(s.cliente) : null,
      fetch: s.f,
      ahora: () => reloj.t,
      dormir: async (ms) => {
        reloj.t += ms;
      },
      sharp,
      log: (l) => logs.push(l),
      control,
    },
  });
  return { r, creadas: s.creadas };
}
const OTRO_LOGO = await sharpReal(LOGO).png({ compressionLevel: 1 }).toBuffer();

console.log("\nCONTROL 1 · caché por huella");
{
  const control = nuevoControl();
  const a = await correrConControl(control);
  const b = await correrConControl(control);
  comprobar("1ª corrida llama a Replicate (2 predicciones)", a.creadas.length === 2);
  comprobar(
    "2ª corrida: CERO llamadas al cliente",
    b.creadas.length === 0,
    `${b.creadas.length} creadas`,
  );
  comprobar(
    `2ª corrida: listo con aviso «${AVISO_REUTILIZADO}»`,
    b.r.estado === "listo" && b.r.avisos[0] === AVISO_REUTILIZADO,
  );
  comprobar(
    "la reutilizada trae la misma imagen",
    a.r.estado === "listo" && b.r.estado === "listo" && a.r.imagen.png === b.r.imagen.png,
  );
  const u = await resumenDeUso(control.almacen, 0, control.topes);
  comprobar(
    "uso: 1 corrida, 1 reutilizada, 5 s, $0.003 (T4 2.5 s + L40S 2.5 s)",
    u.hoy.corridas === 1 &&
      u.hoy.reutilizadas === 1 &&
      u.hoy.segundos === 5 &&
      u.hoy.costoEstimadoUsd === 0.003 &&
      u.mes.corridas === 1,
    JSON.stringify(u.hoy),
  );
}

console.log("\nCONTROL 3 · tope diario y mensual");
{
  const control = nuevoControl({ topes: { diario: 1, mensual: 600 } });
  await correrConControl(control);
  const b = await correrConControl(control, { imagenBase64: b64(OTRO_LOGO) });
  comprobar(
    "tope diario → delegar-local TOPE_DE_USO sin llamar",
    b.r.estado === "delegar-local" && b.r.motivo === "TOPE_DE_USO" && b.creadas.length === 0,
    JSON.stringify(b.r).slice(0, 160),
  );
  comprobar(
    `mensaje exacto «${MENSAJE_TOPE_DIARIO}»`,
    b.r.estado === "delegar-local" && b.r.mensaje === MENSAJE_TOPE_DIARIO,
  );
  const c = await correrConControl(control);
  comprobar("con el tope lleno, lo ya procesado sigue saliendo de caché", c.r.estado === "listo");
  const m = nuevoControl({ topes: { diario: 40, mensual: 0 } });
  const d = await correrConControl(m);
  comprobar(
    "tope mensual → delegar-local sin llamar",
    d.r.estado === "delegar-local" &&
      d.r.mensaje === MENSAJE_TOPE_MENSUAL &&
      d.creadas.length === 0,
  );
  comprobar(
    "el día se cuenta en America/Mexico_City",
    diaMx(Date.UTC(2026, 9, 8, 3)) === "2026-10-07",
  );
}

console.log("\nCONTROL 4 · semáforo de 2");
{
  const sem = new Semaforo(2);
  const s1 = await sem.adquirir(10);
  const s2 = await sem.adquirir(10);
  const s3 = await sem.adquirir(15);
  comprobar("dos entran, la tercera vence su espera", !!s1 && !!s2 && s3 === null);
  const espera = sem.adquirir(1_000);
  s1!();
  comprobar("al soltar uno, el que espera entra", !!(await espera));
  const control = nuevoControl({ semaforo: sem, esperaSemaforoMs: 15 });
  const r = await correrConControl(control);
  comprobar(
    "servicio con 2 ocupados → delegar-local OCUPADO sin llamar",
    r.r.estado === "delegar-local" && r.r.motivo === "OCUPADO" && r.creadas.length === 0,
  );
}

console.log("\nCONTROL 2 · interruptor apagado");
{
  const control = nuevoControl();
  const r = await correrConControl(control, undefined, { ...CONFIG, proveedor: "apagado" });
  const u = await resumenDeUso(control.almacen, 0, control.topes);
  comprobar(
    "apagado → delegar-local, cero llamadas, cero corridas contadas",
    r.r.estado === "delegar-local" && r.creadas.length === 0 && u.hoy.corridas === 0,
  );
}

console.log("\nCONTROL 5 · bitácora sin token ni imagen");
{
  const control = nuevoControl();
  await correrConControl(control);
  const d = await control.almacen.leerJson<UsoDelDia>(`logo-hd/uso/${diaMx(0)}.json`);
  const texto = JSON.stringify(d?.datos ?? {});
  const c = d?.datos.bitacora[0];
  comprobar(
    "una entrada con sha8, tamaño, pasos y predict_time",
    !!c &&
      c.sha8.length === 8 &&
      c.tamañoEntrada === LOGO.length &&
      c.pasos.length === 2 &&
      c.pasos.every((p) => p.segundosDePrediccion === 2.5),
    JSON.stringify(c),
  );
  comprobar(
    "sin token, sin base64, sin URL de imagen",
    !texto.includes(TOKEN) &&
      !texto.includes("base64") &&
      !texto.includes("data:image") &&
      !texto.includes("replicate.delivery"),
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

console.log("\nVERSIÓN RÁPIDA SOBRE EL ARTE LIMPIO (alfa, sin halo)");
{
  /* Arte limpio: cuadro rojo opaco; lo transparente trae RGB blanco (como
   * sale del pipeline). Sin premultiplicar, ese blanco se cuela en el borde. */
  const L = 40;
  const raw = Buffer.alloc(L * L * 4);
  for (let y = 0; y < L; y++)
    for (let x = 0; x < L; x++) {
      const i = (y * L + x) * 4;
      const dentro = x >= 10 && x < 30 && y >= 10 && y < 30;
      raw.set(dentro ? [200, 30, 40, 255] : [255, 255, 255, 0], i);
    }
  const arte = await sharpReal(raw, { raw: { width: L, height: L, channels: 4 } })
    .png()
    .toBuffer();
  const r = await escalarConSharp(sharp, arte, 4);
  const { data, info } = await sharpReal(r.png).raw().toBuffer({ resolveWithObject: true });
  comprobar("×4 y conserva alfa", r.ancho === 160 && info.channels === 4);
  let transparentes = 0;
  let peorVerde = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 8) transparentes++;
    else if (data[i + 3]! < 250 && data[i + 3]! >= 32)
      peorVerde = Math.max(peorVerde, data[i + 1]!);
  }
  comprobar("el fondo sigue transparente", transparentes / (data.length / 4) > 0.5);
  comprobar(
    "sin halo blanco en el contorno (premultiplicado)",
    peorVerde <= 80,
    `G máx ${peorVerde}`,
  );
}

console.log("\nHD QUE NO CABE EN LÍNEA (> 3.5 MB)");
{
  const L = 600;
  const ruido = Buffer.alloc(L * L * 4);
  for (let i = 0; i < ruido.length; i++) {
    ruido[i] = i % 4 === 3 ? 255 : Math.floor(Math.random() * 256);
  }
  const png = await sharpReal(ruido, { raw: { width: L, height: L, channels: 4 } })
    .png({ compressionLevel: 0 })
    .toBuffer();
  const tope = Math.round(png.length * 0.6);
  const avisos: string[] = [];
  const r = await ajustarAlTope(sharp, png, L, L, { ancho: 150, alto: 150 }, avisos, tope);
  comprobar(
    "se reduce en pasos de 10 % hasta caber, y lo declara",
    r.png.length <= tope &&
      r.ancho < L &&
      r.ancho >= 300 &&
      avisos.some((a) => a.startsWith("reducida-para-caber")),
    `${r.ancho}px · ${avisos.join(",")}`,
  );
  const plano = await sharpReal({
    create: { width: L, height: L, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 1 } },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
  const a2: string[] = [];
  const r2 = await ajustarAlTope(sharp, plano, L, L, null, a2, Math.round(plano.length / 4));
  comprobar(
    "basta con PNG optimizado: mismo tamaño",
    r2.ancho === L && a2.some((a) => a.startsWith("png-optimizado")),
  );
  const a3: string[] = [];
  const r3 = await ajustarAlTope(sharp, png, L, L, { ancho: 290, alto: 290 }, a3, 1000);
  comprobar(
    "nunca baja de ×2 del original; si no cabe, lo declara",
    r3.ancho === L && a3.includes("no-cabe-en-linea"),
  );
}

if (process.argv.includes("--vivo")) {
  const config = configHDDelEntorno();
  if (!config.token) console.log("\n(vivo) sin REPLICATE_API_TOKEN: no se corre");
  else {
    // Dos corridas con el MISMO recorte y control en memoria: la 2ª debe salir
    // de la caché (una sola llamada real a Replicate). Salida opcional:
    // `--vivo --salida=<carpeta>` (nunca dentro del repo).
    const control = nuevoControl({ esperaSemaforoMs: 10_000 });
    const cliente = await clienteReplicate(config.token);
    let r!: Awaited<ReturnType<typeof atenderLogotipoHD>>;
    for (const vuelta of [1, 2]) {
      const t0 = Date.now();
      r = await atenderLogotipoHD(
        { imagenBase64: b64(LOGO) },
        {
          config,
          requestId: `vivo-${vuelta}`,
          deps: {
            cliente,
            fetch,
            ahora: Date.now,
            dormir: (ms) => new Promise((ok) => setTimeout(ok, ms)),
            sharp,
            log: console.log,
            control,
          },
        },
      );
      console.log(
        `\n(vivo ${vuelta}) ${Date.now() - t0} ms`,
        r.estado === "listo" ? { avisos: r.avisos, pasos: r.pasos } : r,
      );
    }
    const d = await control.almacen.leerJson<UsoDelDia>(`logo-hd/uso/${diaMx(Date.now())}.json`);
    console.log("\n(vivo) bitácora", JSON.stringify(d?.datos.bitacora, null, 1));
    console.log(
      "(vivo) uso",
      JSON.stringify((await resumenDeUso(control.almacen, Date.now(), control.topes)).hoy),
    );
    const salida = process.argv.find((a) => a.startsWith("--salida="))?.slice(9);
    if (salida && r.estado === "listo" && r.imagen.entrega === "data-url") {
      const { mkdirSync, writeFileSync } = await import("node:fs");
      mkdirSync(salida, { recursive: true });
      const png = Buffer.from(r.imagen.png.split(",")[1]!, "base64");
      writeFileSync(`${salida}/logo-hd.png`, png);
      console.log(`(vivo) guardada ${salida}/logo-hd.png · ${png.length} bytes`);
    }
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
