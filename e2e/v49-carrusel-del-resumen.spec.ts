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
  /* 2026-10-19 (tercera vuelta): sin la pastilla flotante con flechas; el
   * resumen es la hoja del pedido con una sección por prenda. */
  await expect(page.getByTestId("mini-pedido")).toHaveCount(0);
  await expect(page.getByTestId("partida-visible")).toHaveCount(0);
  await expect(page.getByTestId("hoja-del-pedido")).toBeVisible();
  await expect(page.getByTestId("cierre-prenda")).toHaveCount(3);
  await expect(page.getByTestId("personalizar-bordado-partida")).toHaveCount(0);
});
