import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo } from "./entrar";

/* Los dos atajos del ERP en el buscador del catalogo. */

async function enElCatalogo(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await expect(page.getByRole("heading", { name: /qué (prendas )?lleva/i })).toBeVisible();
}

test("12*polo deja doce piezas listas para la talla que se toque", async ({ page }) => {
  await enElCatalogo(page);

  await page.getByPlaceholder(/buscar/i).fill("12*polo");
  await expect(page.getByText(/12 piezas listas para asignar/i)).toBeVisible();

  // Abre una prenda y toca una talla: se lleva las doce de un golpe.
  await page.locator("img[src*='/prendas/']").first().click();
  /* La hoja ya no tiene «Agregar pieza»: las tallas son la rejilla
   * `chip-talla` (commit 3a2040d). Tocar la talla es el mismo gesto. */
  await page.getByTestId("chip-talla").first().click();
  await expect(page.getByText(/12 piezas/i).first()).toBeVisible();
});

test("un multiplicador mal escrito no rompe la búsqueda", async ({ page }) => {
  await enElCatalogo(page);

  // El ERP exige numero al inicio y dos partes exactas.
  await page.getByPlaceholder(/buscar/i).fill("polo*3");
  await expect(page.getByText(/piezas listas para asignar/i)).toHaveCount(0);
});
