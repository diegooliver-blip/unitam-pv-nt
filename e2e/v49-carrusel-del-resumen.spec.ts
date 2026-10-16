import { expect, test } from "@playwright/test";
import { clienteNuevo, alCarrito } from "./entrar";
test("carrito: «Editar un logotipo nuevo» al pie; resumen: carrusel con mini pedido y sin editar bordado", async ({
  page,
}) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE CAPTURA");
  await alCarrito(page, "CACSMC0A2979C", 1);
  await alCarrito(page, "BAISTCBA6830U", 3);
  await alCarrito(page, "PLCSCR0A3715U", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = page.getByRole("dialog", { name: "Carrito del pedido" });
  await expect(hoja).toBeVisible();
  const nuevo = hoja.getByTestId("editar-logotipo-nuevo");
  await expect(nuevo).toBeVisible();
  await expect(nuevo).toBeInViewport();
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: /revisa y cierra/i })).toBeVisible();
  await expect(page.getByTestId("mini-pedido")).toBeVisible();
  await expect(page.getByTestId("personalizar-bordado-partida")).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.getByTestId("carrusel-siguiente").click();
  await expect(page.getByTestId("mini-pedido-partida").nth(1)).toHaveAttribute(
    "aria-current",
    "true",
  );
  await page.waitForTimeout(500);
  await page.getByTestId("mini-pedido-partida").nth(2).click();
  await expect(page.getByTestId("mini-pedido-partida").nth(2)).toHaveAttribute(
    "aria-current",
    "true",
  );
  /* Algo de la partida 1, visto desde la 3: el navegador la trae sola. */
  await page
    .getByTestId("cierre-prenda")
    .nth(0)
    .getByTestId("cierre-prenda-editar")
    .scrollIntoViewIfNeeded();
  await expect(page.getByTestId("mini-pedido-partida").nth(0)).toHaveAttribute(
    "aria-current",
    "true",
  );
});
