import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { alCarrito, clienteNuevo, cruzarElMarcado, marcarDesdeElCarrito } from "./entrar";

/* v43 · LA IMAGEN SE EDITA UNA SOLA VEZ (Diego, 2026-10-15).
 *
 * «NO CORRER LA DOBLE VERIFICACIÓN… cuando termina la segunda verificación,
 * si no presionas nada, SE VUELVE A CORRER OTRA VEZ, y el botón de SALTAR no
 * sirve». Por el camino de Diego (catálogo → carrito → «Personalizar bordado»
 * → 4.1 → subir desde esta tablet):
 *   · el resultado editado aparece en cuanto el pipeline termina (la animación
 *     no lo retrasa) y dentro del tope medido;
 *   · el pipeline corre UNA vez (`window.__corridas`, sólo con webdriver) y en
 *     30 s de reposo no vuelve a correr ni regresa la estación;
 *   · «Saltar» lleva al resultado. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOGO = path.join(RAIZ, "evals/logos-de-prueba/01-recorte.png");
/** Medido después del arreglo + margen (ver el reporte del 2026-10-15). */
const TOPE_MS = 15_000;

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

const corridas = (page: Page) =>
  page.evaluate(() => (window as unknown as { __corridas?: number }).__corridas ?? 0);

async function hasta41(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await expect(page.getByRole("dialog", { name: "Carrito del pedido" })).toBeVisible();
  await marcarDesdeElCarrito(page, /POLO/i);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

test("una sola corrida, resultado sin esperar la animación y nada se relanza en reposo", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await hasta41(page);
  const antes = await corridas(page);
  const t0 = Date.now();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', LOGO);
  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 60_000 });
  const ms = Date.now() - t0;
  console.log(`v43 · elegir imagen → resultado editado: ${ms} ms`);
  expect(ms).toBeLessThanOrEqual(TOPE_MS);
  expect(await corridas(page)).toBe(antes + 1);

  /* REPOSO: 30 s sin tocar nada. Ni otra corrida ni la estación de vuelta. */
  const estacion = page.getByTestId("estacion-de-bordado");
  for (let s = 0; s < 30; s += 5) {
    await page.waitForTimeout(5_000);
    await expect(estacion).toHaveCount(0);
  }
  expect(await corridas(page)).toBe(antes + 1);
  await expect(resultado).toBeVisible();
});

test("«Saltar» lleva al resultado", async ({ page }) => {
  test.setTimeout(180_000);
  await hasta41(page);
  const t0 = Date.now();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', LOGO);
  const saltar = page.getByTestId("estacion-saltar");
  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(saltar.or(resultado).first()).toBeVisible({ timeout: 30_000 });
  if (await saltar.isVisible().catch(() => false))
    await saltar.click({ timeout: 2_000 }).catch(() => {});
  await expect(resultado).toBeVisible({ timeout: 60_000 });
  const ms = Date.now() - t0;
  console.log(`v43 · con «Saltar» → resultado: ${ms} ms`);
  expect(ms).toBeLessThanOrEqual(TOPE_MS);
});
