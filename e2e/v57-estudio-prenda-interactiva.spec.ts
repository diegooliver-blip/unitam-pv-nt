import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
} from "./entrar";

/* v57 · LA PRENDA DEL ESTUDIO ES EL MAPA (Diego, 2026-10-20).
 *
 * En el Estudio de bordado, sobre la previsualización:
 *  - cada bordado puesto tiene su «×» (al pasar o en el enfocado) que lo quita
 *    con la misma regla que apagar su parte, y «Deshacer» lo devuelve;
 *  - cada posición libre, al acercarse, enseña «Agregar aquí» con el logotipo
 *    tomado, y tocarla lo pone ahí sin salir del estudio. */

test.beforeEach(() => test.slow());

async function alEstudioConLogoDelIndice(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
}

test("el punto libre agrega el logotipo ahí y la «×» lo quita con Deshacer", async ({ page }) => {
  await alEstudioConLogoDelIndice(page);
  const puestos = page.locator(
    '[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]',
  );
  await expect(puestos).toHaveCount(1);

  /* «Agregar aquí»: el punto libre trae la vista de lo que caería. */
  const libre = page.getByTestId("posicion-libre-en-la-prenda").first();
  const destino = await libre.getAttribute("data-posicion");
  await expect(libre).toContainText("Agregar aquí");
  await libre.click();
  await expect(puestos).toHaveCount(2);
  await expect(page.getByTestId("posicion-enfocada-en-la-prenda")).toHaveAttribute(
    "data-posicion",
    destino!,
  );

  /* La «×» del enfocado lo quita; «Deshacer» lo devuelve. */
  const quitar = page.locator(`[data-testid="quitar-en-la-prenda"][data-posicion="${destino}"]`);
  await expect(quitar).toBeVisible();
  await quitar.click();
  await expect(puestos).toHaveCount(1);
  await page.getByTestId("deshacer-posicion").getByRole("button", { name: "Deshacer" }).click();
  await expect(puestos).toHaveCount(2);
});
