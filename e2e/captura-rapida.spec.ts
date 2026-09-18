import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* Los dos atajos del ERP en el buscador del catalogo. */

async function enElCatalogo(page: Page) {
  await entrar(page);
  /* EL TOQUE SE REINTENTA. El clic entra mientras React todavia hidrata: el
   * boton ya existe en el HTML que sirve el servidor, asi que Playwright lo
   * encuentra y lo oprime, pero aun no tiene manejador y el clic se pierde EN
   * SILENCIO -y solo bajo carga, que es como se ve un flake y no un error-.
   * Esperar el titulo de la bienvenida no sirve: ese titulo lo pinta el
   * servidor y esta ahi desde el primer byte. Lo que si funciona es comprobar
   * el EFECTO y reintentar; un clic de mas es inofensivo, uno de menos cuesta
   * 45 segundos y una prueba roja que no lo esta. */
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();
  await expect(page.getByRole("heading", { name: /qué lleva/i })).toBeVisible();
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
