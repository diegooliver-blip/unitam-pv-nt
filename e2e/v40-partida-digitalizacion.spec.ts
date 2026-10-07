import { expect, test } from "@playwright/test";
import { clienteNuevo, abrirTalla, alTamanoEnLaPrenda, irAlCierre } from "./entrar";

/* v40 · LA PARTIDA «DIGITALIZACIONES» DEL CIERRE.
 *
 * Un logotipo del índice (IMSS) elegido en bordado y pasado a «Impreso» en
 * «Más opciones»: el motor lo cobra como cambio de técnica (D2). El cierre lo
 * enseña en su propia partida, con una fila de estado «cobro», el motivo del
 * motor y el subtotal con IVA 16 % ($137.93 + IVA = $160.00). */

test.beforeEach(() => {
  test.slow();
});

test("un cambio de técnica sale como digitalización propia en el cierre", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();

  /* Un logotipo del índice: ya tiene digitalización en su técnica. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });

  /* Cambiar la técnica es otra digitalización (D2). «Más opciones» vive en el
   * sub-paso «Tamaño en la prenda» (af102ae). */
  await alTamanoEnLaPrenda(page);
  await page
    .getByText(/^Más opciones · tamaño, técnica y nota/)
    .first()
    .click();
  await page
    .getByRole("button", { name: /^Impreso/ })
    .first()
    .click();

  // Sub-pasos del estudio: del logotipo se pasa al tamaño con «Siguiente».

  if (await page.getByTestId("siguiente-al-tamano").isVisible())
    await page.getByTestId("siguiente-al-tamano").click();

  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await irAlCierre(page, "pedido");

  const partida = page.getByTestId("partida-digitalizaciones");
  await expect(partida).toBeVisible();
  const filas = partida.getByTestId("fila-digitalizacion");
  await expect(filas).toHaveCount(1);
  await expect(filas.first()).toHaveAttribute("data-estado", "cobro");
  await expect(filas.first()).toContainText("Cambio de técnica");
  await expect(filas.first()).toContainText("$160.00");
  await expect(page.getByTestId("subtotal-digitalizaciones")).toContainText("$160.00");
});
