import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo } from "./entrar";

/* El ranking real de 6 meses (uso-reciente-6m.json): con dato, «Más vendidos» sale; pendiente, no. */
const RANKING_PENDIENTE: boolean = JSON.parse(
  readFileSync("datos-reales/derivados/uso-reciente-6m.json", "utf8"),
)._meta.pendiente;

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

test("vitrinas con dato real; «Más vendidos» sale sólo si el ranking del ERP tiene dato", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await expect(page.getByTestId("tarjeta-prenda").first()).toBeVisible();
  const vitrinas = page.getByTestId("vitrina");
  const ids = await vitrinas.evaluateAll((els) => els.map((e) => e.getAttribute("data-vitrina")));
  console.log(`vitrinas: ${ids.join(", ")}`);
  /* Diego, 2026-10-23: sin «Tallas 2X a 4X», «Manga larga» ni «Manga corta». */
  for (const quitada of ["extendidas", "manga-larga", "manga-corta"])
    expect(ids).not.toContain(quitada);
  if (RANKING_PENDIENTE) {
    expect(ids).toEqual([]);
    return;
  }
  expect(ids).toEqual(["vendidos"]);
  /* Tocar una vitrina filtra; tocarla otra vez regresa a todo. */
  const primera = vitrinas.first();
  const todas = await page.getByTestId("tarjeta-prenda").allTextContents();
  await primera.click();
  await expect(primera).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("tarjeta-prenda").first()).toBeVisible();
  await primera.click();
  await expect(primera).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => page.getByTestId("tarjeta-prenda").allTextContents()).toEqual(todas);
});
