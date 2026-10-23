import { expect, test } from "@playwright/test";
import { abrirTalla, alTamanoEnLaPrenda, clienteNuevo } from "./entrar";

/* v61 · LAS RESTRICCIONES LAS AJUSTA EL SISTEMA, NO DETIENEN (Diego, 2026-10-23:
 * «me bloquea hasta la opción TAMAÑO Y AJUSTES … y no me explica por qué»).
 * Con un logotipo de OTRA sucursal que todavía espera posición, la pestaña
 * «Tamaño y ajustes» abre (el sistema lo coloca solo y lo dice en una línea),
 * el tamaño se ve fijo con su motivo y «Generar» avanza a 4.3. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

test("logo de otra sucursal sin posición: Tamaño y ajustes abre y Generar avanza", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE RESTRICCIONES");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  const vivo = page.locator('[data-testid="logotipo-en-vivo"][data-estado="recodificacion"]');
  const estatico = page.getByTestId("etiqueta-otra-sucursal");
  await expect(vivo.first().or(estatico.first())).toBeVisible({ timeout: 20_000 });
  const primero =
    (await vivo.count()) > 0
      ? vivo.first()
      : page.locator('[data-testid="de-donde-sale"] ul button').first();
  await primero.click();
  await page.getByTestId("recod-usar").click();

  /* Sin tocar ninguna posición: la pestaña ya no se apaga. */
  await alTamanoEnLaPrenda(page);
  const pestana = page.getByTestId("continuar-posiciones");
  await expect(pestana).toBeEnabled();
  await expect(pestana).toHaveAttribute("aria-selected", "true");

  const generar = page.getByTestId("generar-bordado");
  await expect(generar).toBeEnabled();
  await generar.click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? ""), {
      timeout: 15_000,
    })
    .toBe("4.3");
});
