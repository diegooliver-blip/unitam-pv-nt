import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo, cruzarElMarcado } from "./entrar";

/* v72 · CON IVA / SIN IVA EN LA HOJA (Diego, 2026-11-06): «en la hoja final del
 * resumen del pedido, me des una opcion para poder aplicar IVA y, sin aplicar,
 * cuanto quedaria total». Sólo consulta: el pedido se registra con IVA. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(async ({ page }) => {
  test.slow();
  await cruzarElMarcado(page);
});

test("la hoja cambia a «Sin IVA» (total = subtotal) y regresa", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE IVA");
  await alCarrito(page, "CACSMC0A2979C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await page
    .getByRole("dialog", { name: "Carrito del pedido" })
    .getByRole("button", { name: "Pagar ahora" })
    .click();

  const resumen = page.getByTestId("hoja-resumen");
  await expect(resumen).toBeVisible();
  const texto = async (id: string) => (await page.getByTestId(id).innerText()).trim();
  const conIva = page.getByTestId("hoja-con-iva");
  const sinIva = page.getByTestId("hoja-sin-iva");

  /* Por defecto, con IVA: como siempre. */
  await expect(conIva).toHaveAttribute("aria-pressed", "true");
  await expect(resumen).toContainText("Sólo para consulta; el pedido se registra con IVA.");
  const subtotal = await texto("hoja-subtotal");
  const total = await texto("hoja-total");
  expect(total).not.toBe(subtotal);
  await expect(resumen).toContainText("IVA");

  /* Los renglones siguen al interruptor (2026-11-24): con IVA las prendas
   * llevan el 16 % y la columna lo dice. */
  const pesos = (s: string) => Number(s.replace(/[^0-9.]/g, ""));
  const prendas = resumen.locator("tbody tr").first().locator("td").last();
  await expect(page.getByTestId("hoja-columna-importe")).toHaveText("Importe con IVA");
  const prendasCon = pesos(await prendas.innerText());

  /* Sin IVA: el total es el subtotal, con su leyenda. */
  await sinIva.click();
  await expect(sinIva).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("hoja-columna-importe")).toHaveText("Importe sin IVA");
  const prendasSin = pesos(await prendas.innerText());
  expect(Math.abs(prendasSin * 1.16 - prendasCon)).toBeLessThanOrEqual(0.02);
  await expect(resumen.locator(".hoja-resumen__total th")).toHaveText("Total sin IVA");
  expect(await texto("hoja-total")).toBe(subtotal);

  /* Y regresa. */
  await conIva.click();
  await expect(resumen.locator(".hoja-resumen__total th")).toHaveText("Total");
  expect(await texto("hoja-total")).toBe(total);
});
