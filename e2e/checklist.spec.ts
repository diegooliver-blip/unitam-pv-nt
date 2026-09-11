import { expect, test } from "@playwright/test";

/* El checklist tiene que verse DESDE EL PASO 1, no al final.
 *
 * Es la prueba de que la plataforma dejo de repetir el defecto del ERP:
 * enterarte de lo que falta cuando ya capturaste todo.
 */

test("el pedido dice qué le falta desde el primer paso", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /cliente nuevo/i }).click();

  // Visible de inmediato, sin haber capturado nada.
  const checklist = page.getByText(/para cerrar/i).first();
  await expect(checklist).toBeVisible();
  await expect(page.getByText(/el pedido está vacío/i)).toBeVisible();

  // Y se abre para ver todo lo que falta.
  await checklist.click();
  const lista = page.locator("section", { has: page.getByText(/para cerrar/i) });
  await expect(lista.getByText("Prendas", { exact: true })).toBeVisible();
  await expect(lista.getByText("Fecha de entrega", { exact: true })).toBeVisible();
  // La existencia NO aparece con el pedido vacio: no hay nada que verificar.
  await expect(lista.getByText("Existencia", { exact: true })).toHaveCount(0);
});

test("el checklist se actualiza conforme se captura", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /cliente nuevo/i }).click();
  const barra = page.locator("section", { has: page.getByText(/para cerrar/i) });
  await expect(barra.getByText(/0 de \d/)).toBeVisible();

  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /solo el pedido/i }).click();

  // Con el cliente capturado, el conteo sube solo.
  await expect(barra.getByText(/1 de \d/)).toBeVisible();
});
