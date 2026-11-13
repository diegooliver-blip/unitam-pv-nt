import { existsSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { claseDeArte, type ClaseDeArte } from "@/lib/bordado/clase-de-arte";
import { quitarTela } from "@/lib/bordado/quitar-tela";

/* 2026-11-13 · Censo del efecto Wilcom (conocimiento/logotipo/12-efecto-wilcom.md).
 * 1) clase-de-arte contra la verdad etiquetada a ojo (solo clave→clase).
 *    Las imágenes son de clientes reales: NO están en el repo; se leen de
 *    CENSO_WILCOM_DIR (o del scratchpad del censo). Sin ellas, se salta con aviso.
 * 2) quitar-tela: casos sintéticos con máscara conocida (IoU), ® / grapa, y
 *    renders reales: 15 que deben separarse enteros y 9 que deben decir «no». */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
let fallas = 0;
const ok = (q: string, b: boolean, d = "") => {
  console.log(`${b ? "  ok  " : " FALLA"}  ${q}${d ? " — " + d : ""}`);
  if (!b) fallas++;
};

/* ── quitar-tela, sintético ─────────────────────────────────────────── */
{
  const w = 240,
    h = 160;
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const data = new Uint8ClampedArray(w * h * 4);
  const verdad = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = y * w + x,
        i = j * 4;
      const dentro = (x - 120) ** 2 / 70 ** 2 + (y - 80) ** 2 / 45 ** 2 <= 1;
      const sombra = !dentro && (x - 123) ** 2 / 70 ** 2 + (y - 84) ** 2 / 45 ** 2 <= 1;
      const g = (azar() - 0.5) * 6;
      if (dentro) {
        /* satín: franjas de luz cada 3 px */
        const f = 20 * Math.sin((x + y) * 2.1);
        data[i] = 30 + f;
        data[i + 1] = 130 + f;
        data[i + 2] = 50 + f;
        verdad[j] = 1;
      } else {
        const s = sombra ? 40 : 0;
        data[i] = 245 + g - s;
        data[i + 1] = 244 + g - s;
        data[i + 2] = 240 + g - s;
      }
      data[i + 3] = 255;
    }
  const r = quitarTela({ data, width: w, height: h });
  let inter = 0,
    union = 0,
    sombraOk = 0,
    sombraN = 0;
  for (let j = 0; j < w * h; j++) {
    const a = r.data[j * 4 + 3]! >= 128 ? 1 : 0;
    if (a && verdad[j]) inter++;
    if (a || verdad[j]) union++;
    if (!verdad[j] && r.data[j * 4 + 3]! > 0 && r.data[j * 4 + 3]! < 255) {
      sombraN++;
      if (r.data[j * 4]! === 0) sombraOk++;
    }
  }
  const iou = inter / union;
  ok("sintético: IoU bordado (alfa ≥ 128) vs verdad ≥ 0,97", iou >= 0.97, iou.toFixed(4));
  /* Restaurada (2026-11-13, 3.ª ola): ≥ 90 % de TODOS los parciales fuera
   * del bordado son negros. Había bajado a «> 300 px» porque el borde
   * exterior de la sombra se colaba como hilo plateado (gris, alfa 0,35);
   * con la puntada medida en 3×3 y sin tocar tela, vuelve a pasar. */
  ok(
    "sintético: la sombra sobrevive como negro semitransparente (≥ 90 % de los parciales)",
    sombraN > 300 && sombraOk / sombraN >= 0.9,
    `${sombraOk} px negros de ${sombraN} parciales`,
  );
  ok(
    "sintético: la tela de la orilla queda transparente",
    r.data[3] === 0 && r.data[(w * h - 1) * 4 + 3] === 0,
  );
}

/* ── quitar-tela, hilo plateado sobre tela blanca + grapa suelta ─────
 * El hilo gris claro (luz ~195 sobre 250) oscurece menos que el tope de
 * sombra; se rescata por su puntada. La grapa lejana se descarta. Canto de
 * hilo negro: sin halo (alfa parcial en la orilla). */
{
  const w = 260,
    h = 160;
  let semilla = 11;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const data = new Uint8ClampedArray(w * h * 4);
  const verdad = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = y * w + x,
        i = j * 4;
      const plata = (x - 140) ** 2 / 60 ** 2 + (y - 90) ** 2 / 40 ** 2 <= 1;
      const grapa = y >= 12 && y <= 14 && x >= 10 && x <= 40;
      const sombra = !plata && (x - 143) ** 2 / 60 ** 2 + (y - 94) ** 2 / 40 ** 2 <= 1;
      const g = (azar() - 0.5) * 6;
      let v = 250 + g - (sombra ? 35 : 0);
      if (plata) v = 195 + 16 * Math.sin((x + y) * 2.1);
      if (grapa) v = 120;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
      if (plata) verdad[j] = 1;
    }
  const r = quitarTela({ data, width: w, height: h });
  let inter = 0,
    union = 0,
    grapaViva = 0;
  for (let j = 0; j < w * h; j++) {
    const a = r.data[j * 4 + 3]! >= 128 ? 1 : 0;
    if (a && verdad[j]) inter++;
    if (a || verdad[j]) union++;
    const x = j % w,
      y = (j - x) / w;
    if (y < 30 && x < 60 && r.data[j * 4 + 3]! > 0) grapaViva++;
  }
  ok("plateado: IoU del hilo gris claro ≥ 0,9", inter / union >= 0.9, (inter / union).toFixed(4));
  ok("grapa suelta lejos del bordado: descartada", grapaViva === 0, `${grapaViva} px`);
  ok("tela blanca pareja: separable", r.separable, r.motivo);
}

/* ── componentes chicos legítimos vs grapa lisa ───────────────────────
 * Un ® y un punto bordados (satín, con puntada) lejos del cuerpo del
 * logotipo se quedan; una grapa lisa (metal, sin puntada) del mismo tamaño
 * se va. */
{
  const w = 300,
    h = 180;
  let semilla = 23;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const cuerpo = (x - 130) ** 2 / 70 ** 2 + (y - 95) ** 2 / 45 ** 2 <= 1;
      const registrado = (x - 255) ** 2 + (y - 40) ** 2 <= 36;
      const punto = (x - 255) ** 2 + (y - 150) ** 2 <= 25;
      const grapa = y >= 12 && y <= 17 && x >= 20 && x <= 34;
      const satin = 30 * Math.sin((x + y) * 2.1);
      let v = 248 + (azar() - 0.5) * 6;
      if (cuerpo || registrado || punto) v = 60 + satin;
      if (grapa) v = 110;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  const r = quitarTela({ data, width: w, height: h });
  const a = (x: number, y: number) => r.data[(y * w + x) * 4 + 3]!;
  ok("® chico con puntada lejos del cuerpo: se queda", a(255, 40) === 255, String(a(255, 40)));
  ok("punto chico con puntada: se queda", a(255, 150) === 255, String(a(255, 150)));
  ok("grapa lisa del mismo tamaño: se descarta", a(27, 14) === 0, String(a(27, 14)));
}

/* ── clase-de-arte y quitar-tela, sobre el censo real ──────────────── */
/* Respaldo: el censo vive en <tmp>/claude/<proyecto>/<sesión>/scratchpad/censo-wilcom;
 * se busca dos niveles abajo de <tmp>/claude (antes se miraba sólo <tmp>/claude y
 * nunca se hallaba). */
function candidatos(): string[] {
  const c: string[] = [];
  if (process.env.CENSO_WILCOM_DIR) c.push(process.env.CENSO_WILCOM_DIR);
  const base = path.join(os.tmpdir(), "claude");
  const hijos = (d: string) => {
    try {
      return readdirSync(d).map((x) => path.join(d, x));
    } catch {
      return [];
    }
  };
  for (const a of hijos(base))
    for (const b of hijos(a)) c.push(path.join(b, "scratchpad", "censo-wilcom"));
  return c;
}
function dirCenso(): string | null {
  for (const c of candidatos()) {
    if (existsSync(path.join(c, "img"))) return c;
  }
  return null;
}
const verdad = JSON.parse(
  readFileSync(`${RAIZ}/evals/datos/verdad-clase-de-arte.json`, "utf8"),
) as {
  clases: Record<string, ClaseDeArte>;
};
const dir = dirCenso();
if (!dir) {
  console.log("  aviso  sin imágenes del censo (CENSO_WILCOM_DIR); se salta la parte real");
} else {
  const leer = async (k: string) => {
    const p = path.join(dir, "img", `${k}.jpg`);
    if (!existsSync(p)) return null;
    const { data, info } = await sharp(readFileSync(p))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  };
  const clases: ClaseDeArte[] = ["wilcom", "plano", "foto", "vacia"];
  const m: Record<string, Record<string, number>> = {};
  for (const a of clases) m[a] = Object.fromEntries(clases.map((b) => [b, 0]));
  let n = 0;
  const errores: string[] = [];
  for (const [k, real] of Object.entries(verdad.clases)) {
    const img = await leer(k);
    if (!img) continue;
    const v = claseDeArte(img);
    m[real]![v.clase]!++;
    n++;
    if (v.clase !== real) errores.push(`${k}: ${real}→${v.clase}`);
  }
  let aciertos = 0;
  for (const c of clases) aciertos += m[c]![c]!;
  for (const c of clases) {
    const tp = m[c]![c]!;
    const fp = clases.reduce((s, o) => s + (o === c ? 0 : m[o]![c]!), 0);
    const fn = clases.reduce((s, o) => s + (o === c ? 0 : m[c]![o]!), 0);
    if (tp + fn === 0 && fp === 0) continue;
    console.log(
      `        ${c.padEnd(7)} precisión ${(tp / Math.max(1, tp + fp)).toFixed(3)}  recall ${(tp / Math.max(1, tp + fn)).toFixed(3)}  (n=${tp + fn})`,
    );
  }
  const exactitud = aciertos / Math.max(1, n);
  ok(
    `clase-de-arte: exactitud ≥ 0,93 sobre ${n} etiquetadas a ojo`,
    n >= 60 && exactitud >= 0.93,
    `${exactitud.toFixed(3)}${errores.length ? " · " + errores.join(", ") : ""}`,
  );
  const tp = m.wilcom!.wilcom!;
  const fp = clases.reduce((s, o) => s + (o === "wilcom" ? 0 : m[o]!.wilcom!), 0);
  ok("clase-de-arte: precisión de «wilcom» ≥ 0,95", tp / Math.max(1, tp + fp) >= 0.95);

  /* quitar-tela sobre 9 renders reales en tela clara y 9 de tela de color
   * que salen bien (vistos a ojo): separable, tela fuera, bordado entero
   * (el corte no pierde > 15 % de la figura estimada). */
  const BIEN = [
    "PB534",
    "LA9761",
    "LZ19464",
    "LP21695",
    "XQ1168",
    "ZC3656",
    "VE482",
    "OL6539",
    "XD1895",
    "MO2182",
    "XJ929",
    "XI817",
    "XQ356",
    "TA2334",
    "DL6909A",
  ];
  let probados = 0;
  for (const k of BIEN) {
    const img = await leer(k);
    if (!img) continue;
    const r = quitarTela(img);
    const w = r.width,
      h = r.height;
    let orillaOpaca = 0,
      orilla = 0;
    for (let x = 0; x < w; x++)
      for (const y of [0, h - 1]) {
        orilla++;
        if (r.data[(y * w + x) * 4 + 3]! > 40) orillaOpaca++;
      }
    const perdido = r.diagnostico.fPerdido!;
    ok(
      `quitar-tela ${k}: separable, tela fuera, bordado entero`,
      r.separable && orillaOpaca / orilla <= 0.02 && r.fraccionBordado >= 0.01 && perdido <= 0.15,
      `${r.motivo} · bordado ${(r.fraccionBordado * 100).toFixed(1)} % · sombra ${(r.fraccionSombra * 100).toFixed(1)} % · pierde ${(perdido * 100).toFixed(1)} %`,
    );
    probados++;
  }
  ok(
    `quitar-tela: ${BIEN.length} renders reales que deben separarse, probados`,
    probados === BIEN.length,
    String(probados),
  );

  /* Los que salían mal y deben decir «no» (plan B: el escaneo en su recuadro). */
  const NO: Record<string, string> = {
    VM224: "hilo blanco sobre tela amarilla clara",
    LC12550A: "raya recta del escáner que cruza la imagen",
    MO2570: "engrane verde oscuro sobre tela casi negra",
    LN21407A: "hilo blanco sobre tela blanca: sólo queda el sombreado",
    XR909A: "letras gris perla sobre tela blanca: se pierden",
    UL3191: "orilla con bordado",
    SL7561: "poco contraste",
    LN20282A: "sin figura separable",
    LN12240: "sin figura separable",
    XT3520: "café sobre vino",
  };
  let negados = 0;
  for (const [k, por] of Object.entries(NO)) {
    const img = await leer(k);
    if (!img) continue;
    const r = quitarTela(img);
    ok(`quitar-tela ${k} debe decir «no» (${por})`, !r.separable, r.motivo);
    negados++;
  }
  ok(
    "quitar-tela: casos «debe decir no» probados",
    negados === Object.keys(NO).length,
    String(negados),
  );
}
console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
