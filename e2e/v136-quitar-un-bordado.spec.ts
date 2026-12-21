import { expect, test } from "@playwright/test";
import { hojaConLogotipo } from "./hoja-con-logotipo";

/* v136 · QUITAR UN BORDADO DESDE EL RESUMEN (comentario 20, 2026-12-21).
 * Escrita SIN correr. Parte de un pedido con una prenda de varias piezas y
 * dos bordados (la misma preparación que v58: llegar a la hoja con bordado).
 * Pendiente en dispositivo: ajustar la preparación al arnés vigente. */

test("quitar un bordado: confirmación de una línea, solo de algunas y Deshacer", async ({ page }) => {
  test.slow();
  /* Una prenda de 3 piezas con su logotipo (helper del grupo D). */
  await hojaConLogotipo(page, "CACSML0A2203C", [[null, 3]]);
  const total = await page.getByTestId("hoja-total").innerText();
  await page.getByTestId("cierre-prenda-editar").first().locator("summary").click();

  const lista = page.getByTestId("bordados-de-la-prenda");
  await expect(lista.getByTestId("bordado-de-la-prenda").first()).toBeVisible();
  const cuantos = await lista.getByTestId("bordado-de-la-prenda").count();

  /* R1 · cada bordado con «Quitar» de ≥44 px. */
  const quitar = lista.getByRole("button", { name: /^Quitar (el logotipo|el texto) de/ }).first();
  const caja = await quitar.boundingBox();
  expect(caja?.height ?? 0).toBeGreaterThanOrEqual(44);

  /* R2 · «Solo de algunas»: contador por talla, una pieza. */
  await quitar.click();
  await expect(page.getByTestId("quitar-bordado-confirmar")).toBeVisible();
  await page.getByTestId("quitar-bordado-de-algunas").click();
  await page.getByTestId("quitar-bordado-talla").first().getByRole("button", { name: /más/ }).click();
  await page.getByTestId("quitar-bordado-aplicar").click();

  /* R3/R4 · franja con lo que cambió y el total; R6 · la sección sigue abierta. */
  await expect(page.getByTestId("quitar-bordado-franja-texto")).toContainText(/Se quitó .* de 1 pieza · el total/);
  await expect(page.getByTestId("cierre-prenda-editar").first()).toHaveAttribute("open", "");

  /* Deshacer → el total de antes y la misma lista. */
  await page.getByTestId("quitar-bordado-deshacer").click();
  await expect.poll(() => page.getByTestId("hoja-total").innerText()).toBe(total);
  await expect(lista.getByTestId("bordado-de-la-prenda")).toHaveCount(cuantos);

  /* «De todas»: sale de la lista. */
  await lista.getByRole("button", { name: /^Quitar (el logotipo|el texto) de/ }).first().click();
  await page.getByTestId("quitar-bordado-de-todas").click();
  await expect(lista.getByTestId("bordado-de-la-prenda")).toHaveCount(cuantos - 1);
  await expect(page.getByTestId("cierre-prenda-editar").first()).toHaveAttribute("open", "");
});
