import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo } from "./entrar";

/* v56 · LA HOJA DEL PEDIDO (Diego, 2026-10-19): el 5.1 con el formato de la
 * hoja digital de Antonio. Producto con sus 4 cifras, tabla por talla con la
 * cantidad editable en su renglón, prenda con «Ampliar» (abre las 4 vistas) y
 * la tabla final «Resumen del pedido». Lo que se cambia en la hoja cambia el
 * total y el JSON que va al punto de venta, solo. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

test("hoja del pedido: cifras, cantidad editable, resumen y JSON al día", async ({ page }) => {
  await clienteNuevo(page, "GRUPO GUSI");
  await alCarrito(page, "CACSMC0A2979C", 2);
  await alCarrito(page, "BAISTCBA6830U", 3);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
    .getByRole("button", { name: "Pagar ahora" })
    .click();

  const hoja = page.getByTestId("hoja-del-pedido");
  await expect(hoja).toBeVisible();
  await expect(hoja).toContainText("GRUPO GUSI");
  await expect(hoja.locator(".hoja-producto")).toHaveCount(2);
  await expect(hoja.locator(".hoja-producto__cifras").first()).toContainText("Total del producto");
  await expect(page.getByTestId("hoja-resumen")).toContainText("Resumen del pedido");

  /* El total de la hoja es el mismo del cierre. */
  const totalHoja = async () => (await page.getByTestId("hoja-total").innerText()).trim();
  const totalCierre = async () =>
    (await page.getByTestId("total-del-cierre").innerText()).replace(/\s+/g, "");
  const antes = await totalHoja();
  expect((await totalCierre()).includes(antes.replace(/\s+/g, ""))).toBe(true);

  /* + una pieza en el renglón: cambia la hoja, el cierre y el JSON. */
  await page
    .getByRole("button", { name: /Una pieza más de talla/ })
    .first()
    .click();
  await expect.poll(totalHoja).not.toBe(antes);
  const despues = await totalHoja();
  await expect.poll(totalCierre).toContain(despues.replace(/\s+/g, ""));
  await expect(page.getByTestId("hoja-cantidad").first()).toHaveText("3");

  /* «Ampliar» abre las 4 vistas. */
  await page.getByTestId("abrir-cuatro-vistas").first().click();
  await expect(page.getByTestId("cuatro-vistas-vista").first()).toBeVisible();
  await page.getByRole("button", { name: "Cerrar las 4 vistas" }).click();
  await expect(page.getByTestId("cuatro-vistas-vista")).toHaveCount(0);

  await page.getByTestId("simular-punto-de-venta").click();
  const json = page.getByTestId("plan-json");
  await expect(json).toBeVisible();
  const texto = await json.innerText();
  expect(texto).toMatch(/"cantidad":\s*3\b/);
});
