import { expect, test } from "@playwright/test";
import {
  abrirMasOpcionesTamano,
  clienteNuevo,
  abrirTalla,
  alTamanoEnLaPrenda,
  irAlCierre,
  aceptarRecodificacionSiAparece,
} from "./entrar";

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
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

  /* Un logotipo del índice: ya tiene digitalización en su técnica. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);

  /* Cambiar la técnica es otra digitalización (D2). La técnica está a la vista
   * en el panel de «Tamaño en la prenda» (reestructura del 2026-10-14). */
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  /* Desde el 2026-10-20 la técnica va plegada (Diego): se despliega con un
   * toque en su cabeza. */
  await abrirMasOpcionesTamano(page);
  const tecnicas = page.getByTestId("plegable-tecnica");
  await tecnicas.locator("summary").click();
  const impreso = tecnicas.getByRole("button", { name: "Impreso", exact: true });
  await impreso.click();
  await expect(impreso).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: /generar mi (bordado|diseño) personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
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
