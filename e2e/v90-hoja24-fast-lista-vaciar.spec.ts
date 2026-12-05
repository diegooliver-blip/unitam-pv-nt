import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo } from "./entrar";

/* Ola 24-nov (Diego): «Vaciar carrito» con Deshacer, y en la hoja final el
 * PEDIDO FAST (+$40 logotipo, +$50 digitalización) y la lista para todo. */
const CAP = process.env["HOJA24_CAPTURAS"];

test("vaciar carrito con deshacer; Fast y lista para todo en la hoja final", async ({ page }) => {
  test.slow();
  await clienteNuevo(page, "GRUPO GUSI");
  await alCarrito(page, "CACSML0A2203C", 2);
  await alCarrito(page, "PLCSTPCJ6301C", 3);
  await page.getByTestId("ver-pedido-y-continuar").click();
  const carrito = page.getByTestId("panel-del-pedido");
  await expect(carrito.getByTestId("vaciar-carrito")).toBeVisible();
  /* Diego 25-nov: «no debería de verse el fondo». El carrito es opaco por sí
   * mismo: su color de fondo no lleva transparencia. */
  const alfa = await carrito.evaluate((el) => {
    const c = getComputedStyle(el).backgroundColor;
    const m = c.match(/\/\s*([\d.]+%?)\s*\)$/) ?? c.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/);
    return m ? (m[1]!.endsWith("%") ? parseFloat(m[1]!) / 100 : parseFloat(m[1]!)) : 1;
  });
  expect(alfa).toBe(1);
  if (CAP) await page.screenshot({ path: `${CAP}/hoja24-1-carrito.png` });
  await carrito.getByTestId("vaciar-carrito").click();
  /* Bitácora NV-8 (4-dic): vaciar pide confirmación antes. */
  await page.getByTestId("vaciar-pedido-confirmar").click();
  await expect(carrito.getByTestId("carrito-vaciado")).toBeVisible();
  if (CAP) await page.screenshot({ path: `${CAP}/hoja24-2-vaciado.png` });
  await carrito.getByTestId("deshacer-vaciar").click();
  await expect(carrito.getByTestId("vaciar-carrito")).toBeVisible();
  await carrito.getByRole("button", { name: "Pagar ahora" }).click();

  const resumen = page.getByTestId("hoja-resumen");
  await resumen.scrollIntoViewIfNeeded();
  await expect(page.getByTestId("hoja-pedido-fast")).toBeVisible();
  const total = async () => (await page.getByTestId("hoja-total").innerText()).trim();
  const antes = await total();
  await page.getByTestId("hoja-pedido-fast").check();
  /* Sin bordados no hay recargo: el Fast sólo cobra logotipos y digitalizaciones. */
  await expect.poll(total).toBe(antes);
  const lista = page.getByTestId("hoja-lista-para-todo");
  const opciones = await lista.locator("option:not([disabled])").allInnerTexts();
  const actual = await lista.inputValue();
  const otra = opciones.find((o) => o !== actual);
  if (otra) {
    await lista.selectOption(otra);
    await expect(lista).toHaveValue(otra);
  }
  await resumen.scrollIntoViewIfNeeded();
  if (CAP) await page.screenshot({ path: `${CAP}/hoja24-3-hoja-final.png` });
});
