import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo } from "./entrar";

/* Diego, 2026-10-21 · el catálogo llega completo (sin jalón) y ofrece
 * vitrinas que salen de datos reales (`vitrinas-del-catalogo.ts`). */

const cajas = (page: Page) =>
  page.getByTestId("tarjeta-prenda").evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    }),
  );

test("al entrar al catálogo las tarjetas no se mueven ni cambian (CLS ~0)", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[])
        if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await expect(page.getByTestId("tarjeta-prenda").first()).toBeVisible();
  const cls0 = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  const antes = await cajas(page);
  const skusAntes = await page.getByTestId("tarjeta-prenda").allTextContents();
  await page.waitForTimeout(2000);
  const despues = await cajas(page);
  const skusDespues = await page.getByTestId("tarjeta-prenda").allTextContents();
  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  console.log(
    `CLS al entrar: ${cls0.toFixed(4)} · en los 2 s siguientes: ${(cls - cls0).toFixed(4)} · tarjetas: ${antes.length}`,
  );
  expect(despues).toEqual(antes);
  expect(skusDespues).toEqual(skusAntes);
  expect(cls - cls0).toBeLessThan(0.01);
  await expect(page.getByTestId("catalogo-esqueleto")).toHaveCount(0);
});

/* v48 (Diego 2026-12-02): sin filtros de género ni vitrinas («Todos», «Dama»,
 * «Caballero», «Unisex», «Más vendidos»): el catálogo enseña todo. */
test("el catálogo ya no pinta género ni vitrinas", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await expect(page.getByTestId("tarjeta-prenda").first()).toBeVisible();
  await expect(page.getByRole("group", { name: "Género" })).toHaveCount(0);
  await expect(page.getByTestId("vitrina")).toHaveCount(0);
  await expect(page.getByTestId("filtro-genero")).toHaveCount(0);
});
