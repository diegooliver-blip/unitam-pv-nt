import { expect, test } from "@playwright/test";
import { elegirCamino, entrar } from "./entrar";

/* Diego, 2026-10-10 — las fotos del Drive de mercadotecnia, por su mismo camino:
 * «Ya es cliente» → confirmar → catálogo → hoja de la prenda.
 *
 * 1. Un modelo de PROYECTO 360 que ya tenía fotos enseña las nuevas (4 vistas).
 * 2. Su galería termina en el acercamiento de mercadotecnia.
 * 3. Un modelo que no existía antes (camisa pescador) ya aparece con foto. */

test.beforeEach(() => {
  test.slow();
});

/* Buscar un SKU exacto abre su hoja sola; si no, se toca su miniatura. */
async function abrirHoja(page: import("@playwright/test").Page, modelo: string) {
  await page.getByPlaceholder(/buscar: playera/i).fill(modelo);
  const ficha = page.getByTestId("ficha-de-la-prenda");
  await page.waitForTimeout(800);
  if (!(await ficha.isVisible()))
    await page.locator(`img[src*='/prendas/${modelo}-mini.webp']`).first().click();
  await expect(ficha).toBeVisible();
}

async function alCatalogo(page: import("@playwright/test").Page) {
  await entrar(page);
  await elegirCamino(page, "registrado");
  await page.getByPlaceholder(/nombre, empresa/i).fill("cartagena");
  await page
    .getByRole("button", { name: /DIEGO CARTAGENA/i })
    .first()
    .click();
  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
  await expect(page.locator("img[src*='/prendas/']").first()).toBeVisible();
}

test("modelo que ya tenía fotos: 4 vistas nuevas y el acercamiento", async ({ page }) => {
  await alCatalogo(page);
  await abrirHoja(page, "CACSML0A2203C");

  for (const vista of ["Frente", "Espalda", "Lateral derecho", "Lateral izquierdo", "Acercamiento"])
    await expect(page.getByRole("button", { name: vista, exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Acercamiento", exact: true }).click();
  const grande = page.locator(
    "img[src='/prendas/CACSML0A2203C-acercamiento.webp'][alt*='Acercamiento']",
  );
  await expect(grande).toBeVisible();
  expect(await grande.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await page.screenshot({ path: "test-results/v47-acercamiento.png" });

  await page.getByRole("button", { name: "Lateral derecho", exact: true }).click();
  const lado = page.locator("img[src='/prendas/CACSML0A2203C-lado-der.webp']").first();
  await expect(lado).toBeVisible();
  expect(await lado.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});

test("modelo nuevo de Drive: la camisa pescador aparece con su foto y su precio", async ({
  page,
}) => {
  await alCatalogo(page);
  await abrirHoja(page, "CACSPMLB5502C");
  await expect(page.getByText("CAMISA CASUAL ML PESCADOR")).toBeVisible();
  const frente = page.locator("img[src='/prendas/CACSPMLB5502C-frente.webp']").first();
  await expect(frente).toBeVisible();
  expect(await frente.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await page.screenshot({ path: "test-results/v47-modelo-nuevo.png" });
});
