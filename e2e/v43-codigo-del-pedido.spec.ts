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
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByText(/este pedido lleva bordado/i).click();
  await page.getByRole("button", { name: "Revisar y cerrar" }).click();
}

test("el código del pedido se ve en todos los sub-pasos del cierre", async ({ page }) => {
  test.setTimeout(120_000);
  await hastaElCierre(page);
  await irAlCierre(page, "pedido");
  const codigo = page.getByTestId("codigo-del-pedido");
  const provisional = page.getByTestId("codigo-del-pedido-provisional");
  await expect(codigo).toBeVisible();
  await expect(codigo).toHaveAttribute("data-estado", "provisional");
  await expect(codigo).toContainText(/provisional/i);
  await expect(codigo).toContainText(/folio al levantar/i);
  const valor = (await provisional.textContent())?.trim() ?? "";
  expect(valor).toMatch(/^EV\d{15}$/);

  const etiquetas = page.locator("[data-testid^='cierre-ir-']");
  const n = await etiquetas.count();
  expect(n).toBeGreaterThan(0);
  const alto = page.viewportSize()!.height;
  for (let i = 0; i < n; i++) {
    await etiquetas.nth(i).click();
    await expect(etiquetas.nth(i)).toHaveAttribute("aria-current", "step");
    await expect(codigo).toBeVisible();
    await expect(provisional).toHaveText(valor);
    /* Sin scroll: dentro de la pantalla. */
    const caja = await codigo.boundingBox();
    expect(caja).not.toBeNull();
    expect(caja!.y).toBeGreaterThanOrEqual(0);
    expect(caja!.y + caja!.height).toBeLessThanOrEqual(alto);
  }
});
