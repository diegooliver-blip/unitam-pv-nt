import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, sinTodasLasSucursalesPorOmision } from "./entrar";

/* v53 · DE QUÉ SUCURSAL ES CADA LOGOTIPO (Diego, 2026-10-18).
 *
 * En «De los que ya existen» la colaboradora ve cuántas digitalizaciones tiene
 * su sucursal y las de las otras 108 (vivo o copia del ERP). Con el bridge, el
 * buscador trae logotipos de TODAS las sucursales con su dueña; uno de otra
 * sucursal se marca «De X · recodificación» y al usarlo sale el aviso con el
 * cobro y la regla «sólo color, no medidas». Sin bridge, la parte viva se salta. */

test.beforeEach(() => {
  test.slow();
});

async function abrirIndice(page: Page) {
  await clienteNuevo(page, "CLIENTE POR SUCURSAL");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
}

test("digitalizaciones por sucursal: la propia, la tabla y elegir otra sucursal", async ({
  page,
}) => {
  await abrirIndice(page);
  await expect(page.getByTestId("digitalizaciones-propias")).toContainText(/tiene .* logotipos/);
  await page.getByTestId("ver-por-sucursal").click();
  const filas = page.getByTestId("fila-sucursal");
  await expect(filas.first()).toBeVisible();
  expect(await filas.count()).toBeGreaterThan(100);
  await expect(page.getByTestId("digitalizaciones-por-sucursal")).toContainText("EJERCITO");

  /* Tocar EJERCITO enseña sus digitalizaciones (sólo con bridge). */
  await filas.filter({ hasText: "EJERCITO" }).first().getByRole("button").click();
  await expect(page.getByTestId("viendo-sucursal")).toContainText("EJERCITO");
  const vivos = page.getByTestId("logotipo-en-vivo");
  const hay = await vivos
    .first()
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!hay, "Sin bridge del ERP: la lista viva no aplica");
  const estados = await page.getByTestId("estado-en-sucursal").allInnerTexts();
  expect(estados.every((t) => /EJERCITO|Cancelado|En Diseño|No recodificable/.test(t))).toBe(true);
});

test("buscador vivo: dueña por renglón, filtro y aviso con sólo color", async ({ page }) => {
  /* Esta prueba mira el alcance por omisión y toca ella el interruptor: sin el
   * «todas las sucursales» automático de `entrar.ts`. */
  await sinTodasLasSucursalesPorOmision(page);
  await abrirIndice(page);
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  const lista = page.getByTestId("logotipos-en-vivo");
  const hay = await lista
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!hay, "Sin bridge del ERP: el buscador vivo no aplica");

  await expect(page.getByTestId("alcance-de-busqueda")).toBeVisible();
  /* Sin chips desde el 2026-12-14: por omisión sólo los de la sucursal y los
   * de otras salen con el interruptor «Todas las sucursales». */
  await expect(page.getByTestId("alcance-actual")).toContainText(/Sólo los logotipos de/);
  const todas = page.getByTestId("todas-las-sucursales");
  await expect(todas).toHaveAttribute("aria-checked", "false");
  await expect(
    page.locator('[data-testid="logotipo-en-vivo"][data-estado="recodificacion"]'),
  ).toHaveCount(0);
  await todas.click();
  await expect(todas).toHaveAttribute("aria-checked", "true");
  const recod = page.locator('[data-testid="logotipo-en-vivo"][data-estado="recodificacion"]');
  await expect(recod.first()).toBeVisible();
  const etiqueta = (await recod.first().getByTestId("estado-en-sucursal").innerText()).trim();
  const dueña = /^De (\S+)/.exec(etiqueta)?.[1] ?? "";
  expect(dueña).not.toBe("");

  await recod.first().click();
  await page.getByTestId("utilizar-este-logotipo").click(); /* vista previa (2026-12-21) */
  const aviso = page.getByTestId("aviso-recodificacion");
  await expect(aviso).toBeVisible({ timeout: 15_000 });
  await expect(aviso).toContainText(dueña);
  /* Si esta sucursal ya tenía la copia, no hay cobro ni regla de color que enseñar. */
  if (await page.getByTestId("recod-observacion").count()) {
    await expect(aviso).toContainText(/RECODIFICACIÓN/);
    await expect(page.getByTestId("recod-solo-color")).toContainText(
      "No es posible hacer modificación de medidas",
    );
  }
  await page.getByTestId("recod-cancelar").click();
  await expect(aviso).toHaveCount(0);
});
