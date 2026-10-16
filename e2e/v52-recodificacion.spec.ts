import { expect, test } from "@playwright/test";
import { abrirTalla, clienteNuevo } from "./entrar";

/* v52 · RECODIFICACIÓN DE UN LOGOTIPO DE OTRA SUCURSAL (Diego, 2026-10-16).
 *
 * El pedido es de PRUEBAS y el índice es de NORTE: al elegir un logotipo del
 * índice sale el aviso «Este logotipo es de la sucursal NORTE · RECODIFICACIÓN
 * · digitalización LG012A $…» con Cancelar / Usar y recodificar. Sin ERP en el
 * preview, la dueña sale del origen del índice y el aviso lo dice. El cargo se
 * ve en el carrito como «Recodificación de LNxxxx (de sucursal NORTE) ·
 * digitalización LG012A». */

test.beforeEach(() => {
  test.slow();
});

test("logotipo de otra sucursal: aviso, cancelar, aceptar y cargo en el carrito", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE RECODIFICACION");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();

  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  const primero = page.locator('[data-testid="de-donde-sale"] ul button').first();
  await expect(primero.getByTestId("clave-de-logo")).toBeVisible({ timeout: 15_000 });
  await expect(primero.getByTestId("etiqueta-otra-sucursal")).toBeVisible();
  const clave = (await primero.getByTestId("clave-de-logo").innerText()).trim();

  /* Cancelar no elige nada. */
  await primero.click();
  const aviso = page.getByTestId("aviso-recodificacion");
  await expect(aviso).toBeVisible({ timeout: 15_000 });
  await expect(aviso).toContainText(/sucursal NORTE/);
  await expect(aviso).toContainText(/RECODIFICACIÓN/);
  await expect(aviso).toContainText(/LG012A \$/);
  await expect(page.getByTestId("recod-observacion")).toHaveValue(
    new RegExp(`Recodificación de ${clave} de sucursal NORTE`),
  );
  await page.getByTestId("recod-cancelar").click();
  await expect(aviso).toHaveCount(0);

  /* Usar y recodificar. */
  await primero.click();
  await page.getByTestId("recod-usar").click();
  await expect(aviso).toHaveCount(0);

  /* El cargo en el carrito. */
  await page.getByRole("button", { name: /carrito/i }).first().click();
  const cargo = page.getByTestId("carrito-recodificacion").first();
  await expect(cargo).toBeVisible({ timeout: 15_000 });
  await expect(cargo).toContainText(
    `Recodificación de ${clave} (de sucursal NORTE) · digitalización LG012A`,
  );
  await expect(cargo).toContainText("$");
});
