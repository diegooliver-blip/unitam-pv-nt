import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, cruzarElMarcado, irAlCierre } from "./entrar";

/* v43 · EL CÓDIGO DEL PEDIDO SIEMPRE A LA VISTA EN EL RESUMEN (Diego,
 * 2026-10-15). Antes de levantar no hay folio del ERP: se enseña el código
 * provisional del pedido (el mismo que sella la evidencia), marcado
 * «provisional», en cada sub-paso del cierre y dentro de la pantalla. */

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function hastaElCierre(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("2");
  /* Sin bordado se cierra desde el carrito: la casilla «Este pedido lleva
   * bordado» del estudio ya no existe (la prenda lleva bordado cuando el
   * estudio le define uno). */
  await page.getByTestId("agregar-al-pedido").click();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
}

/* Diego, 2026-10-23: la pastilla «Pedido PB · folio al levantar EV…
 * PROVISIONAL» y las pestañas «Pedido · Firma · Cobro y levantar» salieron
 * del cierre. El folio provisional sigue sellando la evidencia; ya no se ve.
 * Los sub-pasos se recorren con «Sí, así va» / «Continuar» y la firma sigue
 * siendo su propio sub-paso. */
test("el cierre ya no enseña el folio provisional ni las pestañas", async ({ page }) => {
  test.setTimeout(120_000);
  await hastaElCierre(page);
  await irAlCierre(page, "pedido");
  await expect(page.getByTestId("codigo-del-pedido")).toHaveCount(0);
  await expect(page.getByText(/folio al levantar/i)).toHaveCount(0);
  await expect(page.locator("[data-testid^='cierre-ir-']")).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Partes del cierre" })).toHaveCount(0);
  /* Al cobro se llega con «Sí, así va». */
  expect(await irAlCierre(page, "levantar")).toBe(true);
  await expect(page.getByTestId("codigo-del-pedido")).toHaveCount(0);
});
