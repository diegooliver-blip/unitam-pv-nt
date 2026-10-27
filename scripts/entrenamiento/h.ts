import { expect, type Page } from "@playwright/test";

/* Ayudantes del entrenamiento de pedidos: lo que se repite de un pedido a otro. */

/** Pone piezas por talla en la ficha abierta: `{ CH: 2, "2L": 1 }`. */
export async function tallas(page: Page, porTalla: Record<string, number>) {
  const hoja = page.locator("section.prendas-hoja");
  for (const [t, n] of Object.entries(porTalla)) {
    const campo = hoja.locator(`input[aria-label="Cantidad exacta talla ${t}"]`);
    if (!(await campo.count()))
      await page
        .getByTestId("chip-talla")
        .and(page.getByRole("button", { name: new RegExp(`^Talla ${t}(,|$)`) }))
        .click();
    await campo.fill(String(n));
    await page.waitForTimeout(250);
  }
}

/** Busca en el catálogo y abre la tarjeta `i` (0 = primera) cuyo texto case con `filtro`. */
export async function abrirPrenda(page: Page, busqueda: string, filtro?: RegExp) {
  const buscador = page.getByPlaceholder(/Buscar: playera, polo/i);
  await buscador.fill(busqueda);
  await page.waitForTimeout(1500);
  /* Con un solo resultado la ficha se abre sola. */
  if (await page.locator("section.prendas-hoja").isVisible())
    return void (await page.waitForTimeout(2000));
  const tarjetas = page.locator("ul.grid > li");
  const t = filtro ? tarjetas.filter({ hasText: filtro }).first() : tarjetas.first();
  await t.locator("button").first().click();
  await expect(page.locator("section.prendas-hoja")).toBeVisible();
  await page.waitForTimeout(2500);
}

/** «Al carrito» y espera el aviso. */
export async function alCarrito(page: Page) {
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByTestId("catalogo-agregado")).toContainText("Agregado al carrito");
}
