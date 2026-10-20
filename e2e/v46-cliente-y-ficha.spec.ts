import { expect, test } from "@playwright/test";
import { elegirCamino, entrar } from "./entrar";

/* Diego, 2026-10-09 — su mismo camino: «Ya es cliente» → buscar → tocarlo.
 *
 * 1. «¿A nombre de quién?» ya no dice cuántos clientes hay en la base.
 * 2. Tocar al cliente abre su resumen y SE QUEDA ahí hasta «Sí, son sus
 *    datos»; antes la pantalla brincaba sola al catálogo.
 * 3. La hoja de la prenda: ficha desplegada, precio por pieza, sin
 *    «Incluir descontinuados», sin «Precio de la lista del 10-sep» ni
 *    «Corrida sin confirmar», y la talla centrada en su botón. */

test.beforeEach(() => {
  test.slow();
});

test("cliente registrado: se confirma su resumen antes del catálogo", async ({ page }) => {
  await entrar(page);
  await elegirCamino(page, "registrado");
  await expect(page.getByText(/tres letras ya aparecen sus coincidencias/i)).toBeVisible();
  await expect(page.getByText(/clientes en la base/i)).toHaveCount(0);

  await page.getByPlaceholder(/nombre, empresa/i).fill("cartagena");
  await page
    .getByRole("button", { name: /DIEGO CARTAGENA/i })
    .first()
    .click();

  /* El resumen aparece y NO se va solo. */
  await expect(page.getByRole("heading", { name: "¿Son sus datos?" })).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.getByRole("heading", { name: "¿Son sus datos?" })).toBeVisible();
  await expect(page.getByText("RFC", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
  await expect(page.locator("img[src*='/prendas/']").first()).toBeVisible();
  await expect(page.getByTestId("incluir-descontinuados")).toHaveCount(0);

  /* La hoja de la prenda. */
  await page.locator("img[src*='/prendas/']").first().click();
  await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();
  await expect(page.getByTestId("precio-unitario")).toContainText(/\$[\d,]+\.\d{2}/);
  await expect(page.getByTestId("precio-unitario")).toContainText(/por pieza/);
  await expect(page.getByText(/precio de la lista del 10-sep/i)).toHaveCount(0);
  await expect(page.getByText(/corrida sin confirmar/i)).toHaveCount(0);

  /* La talla al centro de su botón: el centro del número coincide con el del botón. */
  const chip = page.getByTestId("chip-talla").first();
  await expect(chip).toBeVisible();
  const caja = (await chip.boundingBox())!;
  const num = (await chip.locator("span").first().boundingBox())!;
  expect(Math.abs(num.x + num.width / 2 - (caja.x + caja.width / 2))).toBeLessThan(3);
  expect(Math.abs(num.y + num.height / 2 - (caja.y + caja.height / 2))).toBeLessThan(3);
  await page.screenshot({ path: "test-results/v46-hoja-de-prenda.png" });
});
