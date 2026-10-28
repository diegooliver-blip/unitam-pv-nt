import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { abrirTalla, altaRapida, cruzarElMarcado, entrar } from "./entrar";

/* v73 · LOS LOGOTIPOS SE BORDAN «REALMENTE» SOBRE LA PRENDA AL GENERAR (Diego,
 * 2026-10-28: «sigo viendo los logotipos exactamente igual que antes»; los
 * quiere «PEGADOS o PLASMADOS», como el TrueView de Wilcom).
 *
 * Dos logotipos en la MISMA prenda —la foto de entrenamiento 01 (Kingston,
 * con degradados) en el pecho izquierdo y BIMBO en el pecho derecho—, en una
 * polo oscura y en una clara. Comprueba:
 *  - mientras se posiciona, el TrueView NO corre;
 *  - al generar, cada logotipo es la capa `trueview-puntadas` del worker;
 *  - cubre ≥ 97 % del alfa del arte (contra la capa de hilo de la vista de
 *    antes, que conserva el alfa píxel por píxel) y ≥ 90 % de los bordes del
 *    arte quedan bajo una puntada de contorno;
 *  - el tiempo de la prenda (de «Generar» a todos listos).
 * Deja capturas en `scripts/puntadas/salida/` (fuera de git): la vista
 * completa, antes/ahora del mismo recuadro y de cerca a 2×. Las fotos viven
 * fuera de git: sin ellas, se salta y lo dice. */

test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
test.beforeEach(({ page }) => cruzarElMarcado(page));

/* En un worktree (`.claude/worktrees/<n>`) la foto está en el checkout principal. */
const RELATIVA = "evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/01.jpeg";
const KINGSTON = [resolve(RELATIVA), resolve("../../..", RELATIVA)].find((p) => existsSync(p));
const BIMBO = [
  "C:/Users/SISTEMAS 11/Pictures/IMAGENES ESCANEO DE PRENDAS VERSION DEMO/bimbo_logo.jpg",
].find((p) => existsSync(p));
/* Polo negra de manga corta y polo blanca de manga larga, con foto. */
const POLOS = [
  { nombre: "polo-oscura", sku: "PLCSTPCJ6301C" },
  { nombre: "polo-clara", sku: "PLCSMLCJ6302C" },
];
const SALIDA = resolve("scripts/puntadas/salida");
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

async function subir(page: Page, ruta: string, nombre: string) {
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: nombre,
    mimeType: "image/jpeg",
    buffer: readFileSync(ruta),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

async function alDondeVa(page: Page) {
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
}

/** Cobertura del TrueView sobre la capa de hilo de la vista de antes, y las
 *  dos capas en PNG. */
function medirFidelidad(tv: Locator) {
  return tv.evaluate((el) => {
    const lienzo = el.querySelector<HTMLCanvasElement>('[data-testid="trueview-puntadas-lienzo"]')!;
    const hilo = [...el.querySelectorAll<HTMLCanvasElement>("canvas")].find(
      (c) => c !== lienzo && c.classList.contains("block"),
    );
    if (!hilo || hilo.width < 2) return null;
    const W = hilo.width;
    const H = hilo.height;
    const a = hilo.getContext("2d")!.getImageData(0, 0, W, H).data;
    const t = lienzo.getContext("2d")!.getImageData(0, 0, lienzo.width, lienzo.height).data;
    const pct = (v: string) => parseFloat(v) / 100;
    const [L, T, AW, AH] = [
      pct(lienzo.style.left),
      pct(lienzo.style.top),
      pct(lienzo.style.width),
      pct(lienzo.style.height),
    ];
    let dentro = 0;
    let cubiertos = 0;
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1) {
        if (a[(y * W + x) * 4 + 3]! < 128) continue;
        dentro += 1;
        const tx = Math.floor((((x + 0.5) / W - L) / AW) * lienzo.width);
        const ty = Math.floor((((y + 0.5) / H - T) / AH) * lienzo.height);
        if (tx < 0 || ty < 0 || tx >= lienzo.width || ty >= lienzo.height) continue;
        if (t[(ty * lienzo.width + tx) * 4 + 3]! >= 128) cubiertos += 1;
      }
    return { cobertura: cubiertos / dentro, antes: hilo.toDataURL(), tv: lienzo.toDataURL() };
  });
}

/** Esconde (o devuelve) el TrueView para fotografiar la vista de antes. */
const verAntes = (page: Page, antes: boolean) =>
  page.evaluate((a) => {
    for (const el of document.querySelectorAll<HTMLElement>('[data-testid="trueview-puntadas"]')) {
      const lienzo = el.querySelector<HTMLElement>('[data-testid="trueview-puntadas-lienzo"]');
      if (lienzo) lienzo.style.visibility = a ? "hidden" : "";
      const vista = el.firstElementChild as HTMLElement | null;
      if (vista) vista.style.opacity = a ? "1" : "";
    }
  }, antes);

for (const polo of POLOS)
  test(`al generar, Kingston y BIMBO en ${polo.nombre} se bordan con el TrueView`, async ({
    page,
  }) => {
    test.skip(!KINGSTON || !BIMBO, "faltan las fotos de prueba (fuera de git)");
    test.setTimeout(420_000);
    await entrar(page);
    await altaRapida(page, "CLIENTE TRUEVIEW");
    await page.getByPlaceholder(/Buscar: playera, polo/i).fill(polo.sku);
    await page.locator(`img[src*='/prendas/${polo.sku}']`).first().click();
    await (await abrirTalla(page, "CH")).fill("2");
    await page.getByRole("button", { name: "Bordar", exact: true }).click();

    await subir(page, KINGSTON!, "kingston.jpeg");
    await page.getByTestId("otro-logotipo").getByTestId("agregar-otro-logotipo").click();
    await subir(page, BIMBO!, "bimbo.jpeg");
    await alDondeVa(page);

    const logos = page.getByTestId("logotipo-para-asignar");
    await expect(logos).toHaveCount(2);
    const tomar = async (i: number) => {
      const l = logos.nth(i);
      if ((await l.getAttribute("data-seleccionado")) !== "si") await l.click();
      await expect(l).toHaveAttribute("data-seleccionado", "si");
    };
    await tomar(1);
    await page.getByTestId("parte-Pecho-derecho").click();
    await expect(page.getByTestId("parte-Pecho-derecho")).toHaveAttribute("data-puesta", "si");
    await tomar(0);
    await page.getByTestId("parte-Pecho-izquierdo").click();
    await expect(page.getByTestId("parte-Pecho-izquierdo")).toHaveAttribute("data-puesta", "si");
    await page.getByTestId("continuar-posiciones").click();
    const generar = page.getByRole("button", { name: /generar mi bordado personalizado/i });
    await expect(generar).toBeVisible();

    /* 1 · Mientras se posiciona, el TrueView no corre. */
    await expect(page.getByTestId("trueview-puntadas")).toHaveCount(0);

    /* 2 · Al generar, los dos logotipos se bordan. */
    await generar.click();
    const t0 = Date.now();
    const tvs = page.getByTestId("trueview-puntadas");
    await expect(tvs).toHaveCount(2, { timeout: 30_000 });
    await expect(tvs.nth(0)).toHaveAttribute("data-estado", "listo", { timeout: 20_000 });
    await expect(tvs.nth(1)).toHaveAttribute("data-estado", "listo", { timeout: 20_000 });
    const msPrenda = Date.now() - t0;

    mkdirSync(SALIDA, { recursive: true });
    const base = `${SALIDA}/app-${polo.nombre}`;
    const metricas: string[] = [];
    for (let k = 0; k < 2; k += 1) {
      const tv = tvs.nth(k);
      const clave = await tv.evaluate(
        (el) => el.closest("[data-clave]")?.getAttribute("data-posicion") ?? "",
      );
      const bordes = Number(await tv.getAttribute("data-bordes"));
      const fiel = await medirFidelidad(tv);
      metricas.push(
        `${clave}: ${await tv.getAttribute("data-puntadas")} puntadas, ` +
          `${await tv.getAttribute("data-regiones")} regiones, worker ${await tv.getAttribute("data-ms")} ms, ` +
          `cobertura ${fiel ? (100 * fiel.cobertura).toFixed(1) : "—"} %, bordes ${(100 * bordes).toFixed(1)} %`,
      );
      expect(bordes, `${clave}: bordes del arte bajo puntada`).toBeGreaterThanOrEqual(0.9);
      if (fiel) {
        expect(fiel.cobertura, `${clave}: cobertura del alfa`).toBeGreaterThanOrEqual(0.97);
        const n = clave.replace(/\s+/g, "-").toLowerCase();
        writeFileSync(
          `${base}-${n}-capa-antes.png`,
          Buffer.from(fiel.antes.split(",")[1]!, "base64"),
        );
        writeFileSync(
          `${base}-${n}-capa-trueview.png`,
          Buffer.from(fiel.tv.split(",")[1]!, "base64"),
        );
      }
    }
    console.log(
      `${polo.nombre} (${polo.sku}) · prenda lista en ${msPrenda} ms\n   ${metricas.join("\n   ")}`,
    );
    expect.soft(msPrenda, "tiempo de la prenda (objetivo ≤ 8 s)").toBeLessThanOrEqual(8000);

    /* 3 · Capturas: completa, antes/ahora del mismo recuadro, de cerca a 2×. */
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${base}.png` });
    const a = (await tvs.nth(0).boundingBox())!;
    const b = (await tvs.nth(1).boundingBox())!;
    const x0 = Math.min(a.x, b.x);
    const y0 = Math.min(a.y, b.y);
    const x1 = Math.max(a.x + a.width, b.x + b.width);
    const y1 = Math.max(a.y + a.height, b.y + b.height);
    const m = 0.35 * Math.max(x1 - x0, y1 - y0);
    const clip = { x: x0 - m, y: y0 - m, width: x1 - x0 + 2 * m, height: y1 - y0 + 2 * m };
    await page.screenshot({ path: `${base}-ahora-cerca-2x.png`, clip });
    await verAntes(page, true);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${base}-antes-cerca-2x.png`, clip });
    await verAntes(page, false);
  });
