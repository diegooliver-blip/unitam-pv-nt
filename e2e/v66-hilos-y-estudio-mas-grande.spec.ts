import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  abrirZoomYFondo,
  alTamanoEnLaPrenda,
  buscarHilo,
  clienteNuevo,
  cruzarElMarcado,
  logotipoListo,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v66 · HILOS MÁS CHICOS Y ESTUDIO MÁS GRANDE (Diego, 2026-10-24).
 *  - Estudio de hilos del pedido: sin «N de 10 logotipos del pedido» ni la
 *    tira «Arte del cliente»; «Agregar ####», «Siguiente: dónde va» y
 *    «Agregar otro logotipo» en navy liso (sin degradado); «Siguiente» de 56 px.
 *  - Estudio de bordado: al soltar un logotipo en un punto la lente se acerca
 *    a esa posición y regresa sola; «Tamaño y ajustes» sin textos cortados. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));
const CAPTURAS = process.env["CAP_DIR"];

const sinDegradado = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((b) => {
    const s = getComputedStyle(b);
    return { imagen: s.backgroundImage, alto: b.getBoundingClientRect().height };
  });

test("hilos del pedido: sin cuenta ni tira, botones navy lisos y «Siguiente» grande", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 200,
    w: 300,
    h: 200,
    color: "#1438c8",
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] va directo al estudio; los hilos
   * se abren desde [Corregir] → «Hilos y fondo». */
  await page.getByTestId("tarjeta-corregir").click();
  await page.getByTestId("arreglo-hilos-y-fondo").click();
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v66-hilos-arriba.png` });

  await expect(page.getByTestId("cuenta-de-logotipos")).toHaveCount(0);
  await expect(page.getByTestId("tira-de-logotipos")).toHaveCount(0);

  const seguir = await sinDegradado(page, "hilos-continuar");
  expect(seguir.imagen).toBe("none");
  expect(seguir.alto).toBeGreaterThanOrEqual(56);

  await buscarHilo(page, "1145");
  await page.getByTestId("hilos-buscador").getByRole("option").first().click();
  expect((await sinDegradado(page, "hilos-agregar")).imagen).toBe("none");

  /* «Siguiente» se ve entero. Desde el 2026-11-14 el estudio de hilos tiene UN
   * solo regreso (su «Volver»): la barra de «Atrás» del pie ya no se pinta ahí. */
  const c = (await page.getByTestId("hilos-continuar").boundingBox())!;
  await expect(page.getByRole("button", { name: "Atrás", exact: true })).toHaveCount(0);
  expect(c.y + c.height, "Siguiente entero en pantalla").toBeLessThanOrEqual(
    page.viewportSize()!.height,
  );
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v66-hilos-abajo.png` });
});

test("estudio: soltar un logotipo acerca la lente y luego la regresa", async ({ page }) => {
  test.setTimeout(240_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.waitForTimeout(800);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v66-estudio.png` });

  const doc = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(doc, "el estudio cabe sin desplazar la página").toBeLessThanOrEqual(1080);

  const logo = page.getByTestId("logotipo-para-asignar").first();
  const destino = page.getByTestId("posicion-libre-en-la-prenda").first();
  const a = (await logo.boundingBox())!;
  const b = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 15, a.y + a.height / 2 - 15, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 14 });
  await page.mouse.up();
  /* Soltar pregunta la posición exacta (DEFINIDO 2026-12-02): la primera. */
  const menuDelPunto = page.getByTestId("menu-del-punto");
  const pregunta = await menuDelPunto
    .waitFor({ state: "visible", timeout: 1500 })
    .then(() => true)
    .catch(() => false);
  if (pregunta) await menuDelPunto.getByTestId("menu-del-punto-renglon").first().click();

  const lente = page.locator('[data-testid="prenda-activa"] .prenda-lente[data-al-soltar="si"]');
  await expect(lente).toHaveCount(1, { timeout: 2_000 });
  await page.waitForTimeout(500);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v66-acercamiento.png` });
  await expect(lente).toHaveCount(0, { timeout: 4_000 });

  /* «Tamaño y ajustes»: ningún aviso recortado con «…». */
  await page.locator(".estudio-pestana", { hasText: "Tamaño y ajustes" }).click();
  await page.waitForTimeout(800);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v66-tamano.png` });
  const recortados = await page.locator('[data-testid="paso-4"] *').evaluateAll((ns) =>
    ns
      .filter((n) => getComputedStyle(n).textOverflow === "ellipsis")
      .filter((n) => n.scrollWidth > n.clientWidth + 1)
      .map((n) => (n.textContent ?? "").trim()),
  );
  expect(recortados).toEqual([]);
});

/* 2026-10-24 (tarde) · A LA PANTALLA REAL DE DIEGO: su laptop al 125 % le da
 * al navegador ≈ 1536×730 px; con la barra del navegador a 100 %, 1920×950.
 * «Tamaño y ajustes» entra completo (sin desplazar dentro de su hoja), el
 * estudio de hilos deja «Siguiente» en azure y a la vista, y el logotipo se
 * acerca con rueda y botones y se arrastra acercado. */
for (const [w, h] of [
  [1536, 730],
  [1920, 950],
] as const) {
  test(`a ${w}×${h}: hilos manipulables y «Tamaño y ajustes» completo`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: w, height: h });
    await clienteNuevo(page, "CLIENTE DE PRUEBA");
    await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
    await page.locator("img[src*='/prendas/']").first().click();
    await (await abrirTalla(page)).fill("1");
    await page.locator("button[data-bordar]").click();
    const png = await pngDeLogo(page, {
      ancho: 600,
      alto: 600,
      x: 150,
      y: 200,
      w: 300,
      h: 200,
      color: "#1438c8",
    });
    await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
      name: "logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(png.split(",")[1]!, "base64"),
    });
    await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
    /* v46 (DEFINIDO 2026-12-01): [Usar] va directo al estudio; los hilos
     * se abren desde [Corregir] → «Hilos y fondo». */
    await page.getByTestId("tarjeta-corregir").click();
    await page.getByTestId("arreglo-hilos-y-fondo").click();
    await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1200);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v66-${w}-hilos.png` });

    /* «Siguiente» azure (`--color-unitam-azure` = #1979c3) y entero a la vista. */
    const seguir = page.getByTestId("hilos-continuar");
    expect(await seguir.evaluate((b) => getComputedStyle(b).backgroundColor)).toBe(
      "rgb(25, 121, 195)",
    );
    const c = (await seguir.boundingBox())!;
    /* Un solo regreso en hilos (2026-11-14): sin barra de «Atrás» en el pie. */
    expect(c.y + c.height).toBeLessThanOrEqual(page.viewportSize()!.height);

    /* Zoom: botones y rueda; acercado, arrastrar mueve la vista. */
    const escenario = page.getByTestId("hilos-escenario");
    await expect(escenario).toHaveAttribute("data-zoom", "no");
    await abrirZoomYFondo(page);
    await page.getByTestId("hilos-acercar").click();
    await expect(escenario).toHaveAttribute("data-zoom", "si");
    await page.getByTestId("hilos-alejar").click();
    await expect(escenario).toHaveAttribute("data-zoom", "no");
    const e = (await escenario.boundingBox())!;
    await page.mouse.move(e.x + e.width / 2, e.y + e.height / 2);
    await page.mouse.wheel(0, -600);
    await expect(escenario).toHaveAttribute("data-zoom", "si");
    const antes = await escenario.evaluate((n) => n.scrollLeft + n.scrollTop);
    await page.mouse.down();
    await page.mouse.move(e.x + e.width / 2 - 60, e.y + e.height / 2 - 40, { steps: 8 });
    await page.mouse.up();
    expect(await escenario.evaluate((n) => n.scrollLeft + n.scrollTop)).not.toBe(antes);

    await page.getByTestId("hilos-continuar").click();
    await alTamanoEnLaPrenda(page, "Pecho izquierdo");
    await page.locator(".estudio-pestana", { hasText: "Tamaño y ajustes" }).click();
    await page.waitForTimeout(900);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/v66-${w}-tamano.png` });
    const hoja = await page
      .locator('.estudio-entrevista > [data-testid="paso-4"]')
      .evaluate((n) => ({
        sh: n.scrollHeight,
        ch: n.clientHeight,
        oy: getComputedStyle(n).overflowY,
      }));
    /* DEFINIDO 2026-12-01: «Tamaño y ajustes» con scroll propio. Si no cabe,
     * la hoja se desplaza por dentro y la página no se mueve. */
    if (hoja.sh > hoja.ch + 1)
      expect(["auto", "scroll"], "la hoja se desplaza sola").toContain(hoja.oy);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(h);
  });
}
