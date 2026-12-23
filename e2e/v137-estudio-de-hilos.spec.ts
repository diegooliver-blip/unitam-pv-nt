import { expect, test, type Page } from "@playwright/test";
import { estudioConLogoDe4Colores } from "./ayudantes-hilos";

/* v137 · EL ESTUDIO DE HILOS FÁCIL, DINÁMICO Y ANIMADO (comentario 23,
 * 2026-12-21). Por el camino real de mostrador (sesión, cliente, prenda,
 * subir, [Usar], «Tu logo»), con un logo de 4 colores ya leído: las muestras
 * salen de `muestras-de-hilos` y la primera (la de más área) es la naranja. */

async function abrirEstudio(page: Page) {
  test.slow();
  await estudioConLogoDe4Colores(page);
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

test("corregir una sugerencia naranja → rojo en ≤3 toques, y Deshacer la regresa", async ({
  page,
}) => {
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

test("reduced-motion: sin animación en muestras, selector ni fundido", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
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
  await page
    .getByTestId("selector-de-hilo")
    .locator("[data-testid^='selector-opcion-']")
    .first()
    .click();
  await expect(page.locator(".hl-img--saliente")).toBeHidden();
});
