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
  /* 2026-10-18: ya no la lista de todas; UNA partida flotando al centro
   * (número + descripción + tallas×piezas) entre dos flechas. */
  const visible = page.getByTestId("partida-visible");
  await expect(page.getByTestId("mini-pedido-partida")).toHaveCount(0);
  await expect(visible).toHaveAttribute("aria-label", /^Partida 1 de 3: .+, 1 pieza$/);
  await expect(visible).toContainText(/1.*×1 · 1 pza/);
  await expect(page.getByTestId("carrusel-anterior")).toBeDisabled();
  await page.waitForTimeout(500);
  await page.getByTestId("carrusel-siguiente").click();
  await expect(visible).toHaveAttribute("aria-label", /^Partida 2 de 3: .+, 3 piezas$/);
  await page.waitForTimeout(500);
  await page.getByTestId("carrusel-siguiente").click();
  await expect(visible).toHaveAttribute("aria-label", /^Partida 3 de 3: /);
  await expect(page.getByTestId("carrusel-siguiente")).toBeDisabled();
  await page.getByTestId("carrusel-anterior").click();
  await expect(visible).toHaveAttribute("aria-label", /^Partida 2 de 3: /);
  /* Algo de la partida 1, visto desde la 2: el navegador la trae sola y el
   * selector la sigue. */
  await page
    .getByTestId("cierre-prenda")
    .nth(0)
    .getByTestId("cierre-prenda-editar")
    .scrollIntoViewIfNeeded();
  await expect(visible).toHaveAttribute("aria-label", /^Partida 1 de 3: /);
});
