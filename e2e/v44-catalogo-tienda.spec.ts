import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo } from "./entrar";

/* v44 · EL CATÁLOGO COMO TIENDA (Diego, 2026-11-30: «que solo viendo la
 * primera página del catálogo para ESE cliente en específico, pueda ver unas
 * 8-12 prendas, unas 4 por fila tal vez»).
 *
 * Se cuentan las tarjetas de prenda COMPLETAS dentro de la ventana, sin
 * desplazar nada: ≥ 8 en iPad horizontal (1080×810 y 1180×820) y en
 * 1920×1080. Tocar una abre la hoja de la prenda. */

const tarjetas = (page: Page) =>
  page.locator('[data-testid="tarjeta-prenda"], [data-testid="tarjeta-habitual"]');

/** Tarjetas enteras dentro de la ventana y cuántas columnas hacen. */
const completas = (page: Page) =>
  tarjetas(page).evaluateAll((els) => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dentro = els
      .map((e) => e.getBoundingClientRect())
      .filter(
        (r) =>
          r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= H + 0.5 && r.right <= W + 0.5,
      );
    const filas = new Set(dentro.map((r) => Math.round(r.top)));
    return {
      n: dentro.length,
      porFila: Math.max(
        0,
        ...[...filas].map((t) => dentro.filter((r) => Math.round(r.top) === t).length),
      ),
    };
  });

for (const [w, h] of [
  [1180, 820],
  [1080, 810],
  [1920, 1080],
] as const) {
  test(`${w}×${h}: la primera vista enseña ≥ 8 prendas completas, 4+ por fila`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await clienteNuevo(page, "CLIENTE DE PRUEBA");
    await expect(tarjetas(page).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("catalogo-esqueleto")).toHaveCount(0);
    await page.waitForTimeout(400);
    const r = await completas(page);
    console.log(`${w}×${h}: ${r.n} prendas completas sin scroll · ${r.porFila} por fila`);
    const dir = process.env["V44_CAPTURAS"];
    if (dir) await page.screenshot({ path: `${dir}/catalogo-tienda-${w}x${h}.png` });
    expect(r.n).toBeGreaterThanOrEqual(8);
    expect(r.porFila).toBeGreaterThanOrEqual(4);
  });
}

test("820×1180 (vertical): 3 por fila, 2 filas", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await expect(tarjetas(page).first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(400);
  const r = await completas(page);
  console.log(`820×1180: ${r.n} prendas completas sin scroll · ${r.porFila} por fila`);
  const dir = process.env["V44_CAPTURAS"];
  if (dir) await page.screenshot({ path: `${dir}/catalogo-tienda-820x1180.png` });
  expect(r.porFila).toBe(3);
  expect(r.n).toBeGreaterThanOrEqual(5);
});

test("tocar una tarjeta abre la hoja de la prenda", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  const primera = page.getByTestId("tarjeta-prenda").first();
  await expect(primera).toBeVisible({ timeout: 20_000 });
  const sku = await primera.getAttribute("data-sku");
  await primera.click();
  await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();
  expect(sku).toBeTruthy();
});
