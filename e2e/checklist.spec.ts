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

test("la clave del cliente se propone sola y se valida contra los reales", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /cliente nuevo/i }).click();
  await page.getByPlaceholder(/nombre, empresa/i).fill("ABASTECEDORA ULTRA");

  // Se propone sola y se ve en el renglon del nombre, sin abrir nada.
  await expect(page.getByText(/ABASTECEDORA ULTRA · [A-Z0-9-]+/)).toBeVisible();

  // Para corregirla se reabre el bloque del nombre.
  await page.getByText(/ABASTECEDORA ULTRA · /).click();
  const clave = page.locator('input[maxlength="15"]');
  await expect(clave).toBeVisible();
  await expect(clave).not.toHaveValue("");
  await expect(page.getByText(/la propusimos nosotros/i)).toBeVisible();

  // Una clave repetida se rechaza con el nombre de la que choca.
  await clave.fill("1-SSA4");
  await expect(page.getByText(/ya existe un cliente con la clave/i)).toBeVisible();

  // Y una con espacio falla por formato.
  await clave.fill("CON ESPACIO");
  await expect(page.getByText(/solo admite letras, números/i)).toBeVisible();
});
