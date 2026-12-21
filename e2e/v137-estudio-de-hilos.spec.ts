import { expect, test, type Page } from "@playwright/test";

/* v137 · EL ESTUDIO DE HILOS FÁCIL, DINÁMICO Y ANIMADO (comentario 23,
 * 2026-12-21). ESCRITO SIN CORRER: lo corre la verificación en dispositivo.
 * Supone /logotipo con un logo de 4 colores ya leído (las muestras salen de
 * `muestras-de-hilos`). */

async function abrirEstudio(page: Page) {
  await page.goto("/logotipo");
  await expect(page.getByTestId("seccion-hilos")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("muestras-de-hilos")).toBeVisible();
}

test("asignar 4 hilos a un logo de 4 colores: 2 toques por color", async ({ page }) => {
  await abrirEstudio(page);
  const muestras = page.getByTestId("muestras-de-hilos").locator("button[data-testid^='muestra-']");
  await expect(muestras).toHaveCount(4);
  let toques = 0;
  for (let i = 0; i < 4; i++) {
    await muestras.nth(i).click();
    toques++;
    const sel = page.getByTestId("selector-de-hilo");
    await expect(sel).toBeVisible();
    await expect(sel.locator("[data-mas-parecido='si']")).toContainText("El más parecido");
    await sel.locator("[data-testid^='selector-opcion-']").first().click();
    toques++;
    await expect(sel).toBeHidden();
  }
  expect(toques).toBe(8);
});

test("corregir una sugerencia naranja → rojo en ≤3 toques, y Deshacer la regresa", async ({ page }) => {
  await abrirEstudio(page);
  const naranja = page.locator("[data-testid^='muestra-']").first();
  const antes = await naranja.locator(".hl-mono").innerText();
  let toques = 0;
  await naranja.click();
  toques++;
  await page.getByTestId("selector-de-hilo").getByRole("searchbox").fill("rojo");
  toques++;
  await page.getByTestId("selector-de-hilo").getByRole("option").first().click();
  toques++;
  expect(toques).toBeLessThanOrEqual(3);
  await expect(naranja.locator(".hl-mono")).not.toHaveText(antes);
  await page.getByTestId("hilos-deshacer").click();
  await expect(naranja.locator(".hl-mono")).toHaveText(antes);
});

test("reduced-motion: sin animación en muestras, selector ni fundido", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await abrirEstudio(page);
  const anim = await page
    .locator(".hl-muestra-li")
    .first()
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe("none");
  await page.locator("[data-testid^='muestra-']").first().click();
  const sube = await page
    .getByTestId("selector-de-hilo")
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(sube).toBe("none");
  await page.getByTestId("selector-de-hilo").locator("[data-testid^='selector-opcion-']").first().click();
  await expect(page.locator(".hl-img--saliente")).toBeHidden();
  await ctx.close();
});
