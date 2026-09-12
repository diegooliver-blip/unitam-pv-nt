import { expect, test, type Page } from "@playwright/test";

/* Los dos atajos del ERP en el buscador del catalogo. */

async function enElCatalogo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /cliente nuevo/i }).click();
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /solo el pedido/i }).click();
  await page.getByRole("button", { name: "Elegir prendas" }).click();
  await expect(page.getByText(/paso 2 de 4/i)).toBeVisible();
}

test("12*polo deja doce piezas listas para la talla que se toque", async ({ page }) => {
  await enElCatalogo(page);

  await page.getByPlaceholder(/buscar/i).fill("12*polo");
  await expect(page.getByText(/12 piezas listas para asignar/i)).toBeVisible();

  // Abre una prenda y toca una talla: se lleva las doce de un golpe.
  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByRole("button", { name: /agregar pieza/i })
    .first()
    .click();
  await expect(page.getByText(/12 piezas/i).first()).toBeVisible();
});

test("un multiplicador mal escrito no rompe la búsqueda", async ({ page }) => {
  await enElCatalogo(page);

  // El ERP exige numero al inicio y dos partes exactas.
  await page.getByPlaceholder(/buscar/i).fill("polo*3");
  await expect(page.getByText(/piezas listas para asignar/i)).toHaveCount(0);
});
