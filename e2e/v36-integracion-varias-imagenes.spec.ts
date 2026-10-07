import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";

/* VARIAS IMÁGENES EN /logotipo (pedido de Diego, 2026-10-07): se suben 3, se
 * ven 3 estaciones (una en vivo, dos en fila), terminan las 3, cada una con
 * su resultado y SU elección al NT, hilos por logo, y la 4.ª se avisa. */
test.setTimeout(300_000);
test.use({ viewport: { width: 1180, height: 820 } });

const FIX = "e2e/fixtures/formatos";

test("subir 3 imágenes: tres estaciones, tres resultados independientes", async ({ page }) => {
  await page.goto("/logotipo");
  await page.setInputFiles('input[type="file"]', [
    `${FIX}/logo.png`,
    `${FIX}/logo.jpg`,
    `${FIX}/logo.webp`,
  ]);

  const estaciones = page.getByTestId("estacion-mini");
  await expect(estaciones).toHaveCount(3);
  await expect(page.locator('[data-testid="estacion-mini"][data-estado="en-fila"]')).toHaveCount(
    2,
    { timeout: 20_000 },
  );
  await expect(page.locator('[data-testid="estacion-mini"][data-estado="en-vivo"]')).toHaveCount(1);
  mkdirSync("test-results/varias", { recursive: true });
  await page.screenshot({ path: "test-results/varias/tres-estaciones.png" });

  /* Terminan las 3 y aparecen las pestañas con el resultado. */
  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 240_000 });
  const pestanas = page.getByTestId("pestana-logo");
  await expect(pestanas).toHaveCount(3);
  await page.screenshot({ path: "test-results/varias/resultado-con-pestanas.png" });

  /* La elección de la 2 no cambia la 1. */
  await pestanas.nth(1).click();
  await expect(pestanas.nth(1)).toHaveAttribute("aria-selected", "true");
  const bordar = page.getByTestId("elegir-imagen-bordar");
  if (await bordar.isEnabled().catch(() => false)) {
    await bordar.click();
    await pestanas.nth(0).click();
    await expect(page.getByTestId("elegir-imagen-dejamos")).toHaveAttribute("aria-checked", "true");
    await pestanas.nth(1).click();
    await expect(page.getByTestId("elegir-imagen-bordar")).toHaveAttribute("aria-checked", "true");
  }

  /* Hilos por logo: la sección abre para el logo a la vista. */
  await pestanas.nth(0).click();
  await page.getByTestId("resultado-seguir").click();
  await expect(page.getByTestId("seccion-hilos")).toBeVisible();
  await pestanas.nth(2).click();
  await expect(page.getByTestId("seccion-hilos")).toHaveCount(0);
  await expect(resultado).toBeVisible();
});

test("una 4.ª imagen se avisa: sólo se toman 3", async ({ page }) => {
  await page.goto("/logotipo");
  await page.setInputFiles('input[type="file"]', [
    `${FIX}/logo.png`,
    `${FIX}/logo.jpg`,
    `${FIX}/logo.webp`,
    `${FIX}/logo.gif`,
  ]);
  await expect(page.getByTestId("aviso-tope")).toHaveText(/Sólo se toman 3 imágenes/);
  await expect(page.getByTestId("estacion-mini")).toHaveCount(3);
});

/* «Marca tu logotipo» se cruza con «Usar toda la imagen» (imagen intacta). */
test.beforeEach(({ page }) => cruzarElMarcado(page));
