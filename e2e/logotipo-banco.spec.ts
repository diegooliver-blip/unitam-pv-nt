import { expect, test } from "@playwright/test";

/* El banco de logotipos · la métrica, medida en la app corriendo.
 *
 * Esta prueba no comprueba un texto: comprueba un NÚMERO. Si un cambio baja la
 * tasa de automatización, se entera aquí y no en mostrador.
 */

/* El piso que nos exigimos con las once condiciones dibujadas. Está por debajo
 * de lo que hoy se logra a propósito: la prueba avisa de un retroceso, no
 * congela el resultado de hoy. */
const PISO = 70;

/* LA RUTA SÓLO EXISTE EN DESARROLLO (C24). Contra el build de producción
 * contesta 404, y entonces estas pruebas no tienen qué medir: se saltan
 * diciéndolo, en vez de fallar por una pantalla que a propósito no está. */
test.beforeEach(async ({ page }) => {
  await page.goto("/logotipo/banco");
  const esDev = await page
    .getByRole("heading", { name: /banco de logotipos/i })
    .waitFor({ timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!esDev, "/logotipo/banco sólo existe con el servidor de desarrollo");
});

test("el banco mide cuántos logotipos pasan solos", async ({ page }) => {
  await page.goto("/logotipo/banco");
  await expect(page.getByRole("heading", { name: /banco de logotipos/i })).toBeVisible();

  await page.getByRole("button", { name: /correr el banco/i }).click();

  const porcentaje = page.getByText(/^\d+ %$/);
  await expect(porcentaje).toBeVisible({ timeout: 90000 });

  const leido = Number((await porcentaje.innerText()).replace(/\D/g, ""));
  console.log(`Automatización del banco: ${leido} %`);
  expect(leido).toBeGreaterThanOrEqual(PISO);

  // Las once condiciones se midieron, ninguna se saltó.
  await expect(page.getByRole("row")).toHaveCount(12); // 11 + encabezado
});

test("los casos que deben caer a mano, caen a mano", async ({ page }) => {
  await page.goto("/logotipo/banco");
  await page.getByRole("button", { name: /correr el banco/i }).click();
  await expect(page.getByText(/^\d+ %$/)).toBeVisible({ timeout: 90000 });

  /* Una fotografía sin fondo distinguible NO se debe automatizar: no hay
   * logotipo que separar. Que caiga a mano es el comportamiento correcto, y la
   * pantalla lo dice con esas palabras. */
  const fila = page.getByRole("row").filter({ hasText: "Fotografía, sin fondo claro" });
  await expect(fila).toContainText(/a mano/i);
  await expect(fila).toContainText(/como debe ser/i);
});

test("el margen vacío no se cuela en la medida", async ({ page }) => {
  await page.goto("/logotipo/banco");
  await page.getByRole("button", { name: /correr el banco/i }).click();
  await expect(page.getByText(/^\d+ %$/)).toBeVisible({ timeout: 90000 });

  /* El caso "con muchísimo margen" es un logo de 120 × 90 px perdido en un
   * lienzo de 1000 × 800. Con aro 11 (holgura 32) la medida real ronda los
   * 3.7 cm; medir el lienzo daría más de 31. Si alguna vez sale de dos
   * dígitos, es que se volvió a medir la imagen completa. */
  const fila = page.getByRole("row").filter({ hasText: /muchísimo margen/i });
  await expect(fila).toContainText(/^(?!.*\d{2,}\.\d × ).*$/);
  await expect(fila).toContainText(/\d\.\d × \d\.\d cm/);
});
