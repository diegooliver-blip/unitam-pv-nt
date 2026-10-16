import { expect, test } from "@playwright/test";
import { clienteNuevo, alCarrito } from "./entrar";
test("carrito: «Editar logotipo nuevo» bajo la lista; resumen: carrusel con mini pedido y sin editar bordado", async ({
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
  /* Desde la segunda vuelta del 16-oct vive debajo de la lista (donde
   * estaba «Ninguna prenda lleva bordado»): con tres prendas, se baja. */
  await nuevo.scrollIntoViewIfNeeded();
  await expect(nuevo).toBeInViewport();
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: /revisa y cierra/i })).toBeVisible();
  await expect(page.getByTestId("mini-pedido")).toBeVisible();
  await expect(page.getByTestId("personalizar-bordado-partida")).toHaveCount(0);
  /* Segunda vuelta del 16-oct: el mini pedido sólo lleva número y
   * tallas×piezas; el nombre de la prenda queda en aria-label/title. */
  const primera = page.getByTestId("mini-pedido-partida").nth(0);
  await expect(primera).toHaveAttribute("aria-label", /^Partida 1: .+, 1 pieza$/);
  await expect(primera).toHaveAttribute("title", /.+/);
  const visible = (await primera.innerText()).replace(/\s+/g, " ").trim();
  expect(visible).toMatch(/^1 .*×1 · 1 pza$/);
  expect(visible).not.toContain(await primera.getAttribute("title"));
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
