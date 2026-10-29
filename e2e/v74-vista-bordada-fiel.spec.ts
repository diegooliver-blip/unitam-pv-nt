import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { abrirTalla, altaRapida, cruzarElMarcado, entrar } from "./entrar";

/* v74 · LA VISTA BORDADA FIEL (Diego, 2026-10-28): «la vista bordada conserva
 * el logotipo exacto y sintetiza hilo, relieve y luz encima; nunca se
 * re-digitaliza para la vista».
 *
 * Dos logotipos en la MISMA polo —la foto de entrenamiento 01 (Kingston) en el
 * pecho izquierdo y BIMBO en el derecho—, oscura y clara. Al generar:
 *  - los dos logotipos pasan a la vista bordada (`data-realista="si"`);
 *  - la capa del hilo tiene EXACTAMENTE la máscara del arte (IoU = 1);
 *  - la prenda queda lista en ≤ 3 s (objetivo; se reporta);
 *  - el visor de 4 vistas también la enseña, con la MISMA capa (no recalcula);
 *  - la lupa del visor sale sólo sobre el logotipo (Diego, 2026-10-29);
 *  - la hoja del pedido y sus 4 vistas también se ven bordadas, al instante.
 * Deja capturas en VISTA_FIEL_SALIDA (o `scripts/vista-fiel/salida/`, fuera de
 * git): la vista completa, cada logotipo de cerca (3×, la pantalla a
 * densidad 3) con y sin el bordado, y el arte y la capa en PNG. Las fotos
 * viven fuera de git: sin ellas, se salta y lo dice. */

test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 3 });
test.beforeEach(({ page }) => cruzarElMarcado(page));

/* La foto de prueba vive fuera de git: se busca aquí o en la copia principal del repo. */
const RELATIVA = "evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/01.jpeg";
const KINGSTON = [resolve(RELATIVA), resolve("../../..", RELATIVA)].find((p) => existsSync(p));
const BIMBO = [
  "C:/Users/SISTEMAS 11/Pictures/IMAGENES ESCANEO DE PRENDAS VERSION DEMO/bimbo_logo.jpg",
].find((p) => existsSync(p));
const POLOS = [
  { nombre: "polo-oscura", sku: "PLCSTPCJ6301C" },
  { nombre: "polo-clara", sku: "PLCSMLCJ6302C" },
];
const SALIDA = resolve(process.env["VISTA_FIEL_SALIDA"] ?? "scripts/vista-fiel/salida");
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

/** IoU de la máscara de la capa del hilo contra el arte dibujado al mismo
 *  tamaño, y los dos en PNG. */
function medir(vista: Locator, arte: string) {
  return vista.evaluate(async (el, src) => {
    /* La capa del hilo es un <img> (ver `BordadoRealista.tsx`): se lee a su
     * tamaño natural en un canvas. */
    const capaImg = el.querySelector<HTMLImageElement>('img[data-capa="hilo"]')!;
    await capaImg.decode();
    const W = capaImg.naturalWidth;
    const H = capaImg.naturalHeight;
    const hilo = document.createElement("canvas");
    hilo.width = W;
    hilo.height = H;
    hilo.getContext("2d")!.drawImage(capaImg, 0, 0);
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, W, H);
    const a = ctx.getImageData(0, 0, W, H).data;
    const b = hilo.getContext("2d")!.getImageData(0, 0, W, H).data;
    let inter = 0;
    let union = 0;
    for (let i = 3; i < a.length; i += 4) {
      const ea = a[i]! >= 128;
      const eb = b[i]! >= 128;
      if (ea && eb) inter++;
      if (ea || eb) union++;
    }
    return { iou: union ? inter / union : 1, W, H, arte: c.toDataURL(), capa: hilo.toDataURL() };
  }, arte);
}

const guardar = (ruta: string, dataUrl: string) =>
  writeFileSync(ruta, Buffer.from(dataUrl.split(",")[1]!, "base64"));

for (const polo of POLOS)
  test(`al generar, Kingston y BIMBO en ${polo.nombre} se ven bordados sin cambiar de forma`, async ({
    page,
  }) => {
    test.skip(!KINGSTON || !BIMBO, "faltan las fotos de prueba (fuera de git)");
    test.setTimeout(420_000);
    await entrar(page);
    await altaRapida(page, "CLIENTE VISTA FIEL");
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

    await generar.click();
    const t0 = Date.now();
    const prenda = page.getByTestId("render-de-prenda").first();
    const vistas = prenda.locator("[data-realista]");
    await expect(vistas).toHaveCount(2, { timeout: 30_000 });
    await expect(prenda.locator('[data-realista="si"]')).toHaveCount(2, { timeout: 30_000 });
    const msPrenda = Date.now() - t0;

    mkdirSync(SALIDA, { recursive: true });
    const base = `${SALIDA}/${polo.nombre}`;
    const metricas: string[] = [];
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${base}-completa.png` });
    const recuadros: Record<string, { x: number; y: number; width: number; height: number }> = {};
    for (let k = 0; k < 2; k++) {
      const v = vistas.nth(k);
      const pos = await v.evaluate(
        (el) => el.closest("[data-clave]")?.getAttribute("data-posicion") ?? "",
      );
      const n = pos.replace(/\s+/g, "-").toLowerCase();
      /* El arte de origen de esa posición (ver `BordadoRealista.tsx`). */
      const arte = await v.evaluate(
        (el) => (el as HTMLElement & { arteDeOrigen: string }).arteDeOrigen,
      );
      const r = await medir(v, arte);
      metricas.push(
        `${pos}: IoU ${r.iou.toFixed(4)}, ${r.W}×${r.H} px, worker ${await v.getAttribute("data-ms")} ms`,
      );
      guardar(`${base}-${n}-arte.png`, r.arte);
      guardar(`${base}-${n}-capa.png`, r.capa);
      expect(r.iou, `${pos}: la máscara del hilo es la del arte`).toBe(1);
      const bb = (await v.boundingBox())!;
      const m = 0.25 * Math.max(bb.width, bb.height);
      recuadros[n] = {
        x: bb.x - m,
        y: bb.y - m,
        width: bb.width + 2 * m,
        height: bb.height + 2 * m,
      };
      await page.screenshot({ path: `${base}-${n}-cerca-3x.png`, clip: recuadros[n] });
    }
    /* La tela sola en los mismos recuadros (para comparar con la vista de hoy). */
    await page.evaluate(() => {
      for (const el of document.querySelectorAll<HTMLElement>("[data-realista]"))
        el.style.visibility = "hidden";
    });
    for (const [n, clip] of Object.entries(recuadros))
      await page.screenshot({ path: `${base}-${n}-tela-3x.png`, clip });
    await page.evaluate(() => {
      for (const el of document.querySelectorAll<HTMLElement>("[data-realista]"))
        el.style.visibility = "";
    });
    writeFileSync(`${base}-recuadros.json`, JSON.stringify(recuadros, null, 2));

    console.log(
      `${polo.nombre} (${polo.sku}) · prenda lista en ${msPrenda} ms\n   ${metricas.join("\n   ")}`,
    );
    expect.soft(msPrenda, "tiempo de la prenda (objetivo ≤ 3 s)").toBeLessThanOrEqual(3000);

    /* El visor de 4 vistas: la misma vista, a más resolución, y cada
     * logotipo de cerca (doble toque = 2.5×, a densidad 3). */
    await prenda.locator("button").first().click();
    const visor = page.getByTestId("visor-de-vistas");
    /* Sin contar la lupa, que lleva su propia copia de la prenda. */
    const enVisor = visor.locator('.visor-vistas__capa [data-realista="si"]');
    await expect(enVisor).toHaveCount(2, { timeout: 30_000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${base}-visor.png` });
    const res = await enVisor.evaluateAll((els) =>
      els.map((e) => `${e.getAttribute("data-res")} px / ${e.getAttribute("data-ms")} ms`),
    );
    console.log(`   visor: ${res.join(", ")}`);
    /* La lupa sólo sobre el logotipo: en la tela de la esquina no sale. */
    const lupa = visor.getByTestId("lupa-del-visor");
    const escena = (await visor.locator(".visor-vistas__escena").boundingBox())!;
    await page.mouse.move(escena.x + 30, escena.y + 30, { steps: 3 });
    await expect(lupa).toHaveCount(0);
    for (let k = 0; k < 2; k++) {
      const b0 = (await enVisor.nth(k).boundingBox())!;
      await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2, { steps: 4 });
      await expect(lupa).toBeVisible();
      await page.waitForTimeout(400);
      await lupa.screenshot({ path: `${base}-lupa-${k}.png` });
    }
    await visor.getByTestId("visor-lupa").click();
    await expect(lupa).toHaveCount(0);
    const cerca: Record<string, { clip: object; logo: object }> = {};
    for (let k = 0; k < 2; k++) {
      /* Restablecer está apagado cuando ya se ve la prenda completa. */
      const restablecer = visor.getByRole("button", { name: /Restablecer/ });
      if (await restablecer.isEnabled()) await restablecer.click();
      await page.waitForTimeout(300);
      const v = enVisor.nth(k);
      const pos = await v.evaluate(
        (el) => el.closest("[data-clave]")?.getAttribute("data-posicion") ?? "",
      );
      const n = pos.replace(/\s+/g, "-").toLowerCase();
      const b0 = (await v.boundingBox())!;
      const cx = b0.x + b0.width / 2;
      const cy = b0.y + b0.height / 2;
      await page.mouse.click(cx, cy);
      await page.mouse.click(cx, cy);
      await page.waitForTimeout(700);
      const bb = (await v.boundingBox())!;
      const m = 0.2 * Math.max(bb.width, bb.height);
      const x = Math.max(0, bb.x - m);
      const y = Math.max(0, bb.y - m);
      const clip = {
        x,
        y,
        width: Math.min(1920, bb.x + bb.width + m) - x,
        height: Math.min(1080, bb.y + bb.height + m) - y,
      };
      cerca[n] = { clip, logo: bb };
      await page.screenshot({ path: `${base}-${n}-visor-cerca.png`, clip });
      await v.evaluate((el) => ((el as HTMLElement).style.visibility = "hidden"));
      await page.screenshot({ path: `${base}-${n}-visor-tela.png`, clip });
      await v.evaluate((el) => ((el as HTMLElement).style.visibility = ""));
    }
    writeFileSync(`${base}-visor-cerca.json`, JSON.stringify(cerca, null, 2));

    /* LA HOJA DEL PEDIDO, bordada y sin esperar: la capa ya está calculada. */
    await page.keyboard.press("Escape");
    await expect(visor).toHaveCount(0);
    await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
    const hoja = page.getByTestId("cierre-prenda").first();
    await expect(hoja).toBeVisible({ timeout: 20_000 });
    const t1 = Date.now();
    await expect(hoja.locator('[data-realista="si"]')).toHaveCount(2, { timeout: 10_000 });
    const msHoja = Date.now() - t1;
    await page.waitForTimeout(400);
    await hoja.locator(".hoja-imagenes").screenshot({ path: `${base}-hoja.png` });
    await hoja.getByTestId("abrir-cuatro-vistas").click();
    const cuatro = page.getByTestId("cuatro-vistas");
    await expect(cuatro.locator('[data-realista="si"]')).toHaveCount(2, { timeout: 10_000 });
    await page.waitForTimeout(300);
    await cuatro.screenshot({ path: `${base}-hoja-4-vistas.png` });
    console.log(`   hoja del pedido bordada en ${msHoja} ms`);
    expect.soft(msHoja, "la hoja usa la capa ya calculada").toBeLessThanOrEqual(1500);
  });
