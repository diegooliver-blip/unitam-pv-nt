import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo, abrirTalla, alTamanoEnLaPrenda } from "./entrar";

/* v41 · ÓRDENES DE DIEGO (2026-10-07).
 *
 * 1. En «Tamaño en la prenda», la previsualización de la prenda y el panel del
 *    tamaño empiezan a la misma altura (mismo borde superior, ±4 px), en la
 *    tablet horizontal (1180×820) y vertical (820×1180).
 * 2. En el sub-paso «Logotipo» nunca hay dos botones de avanzar a la vista. */

test.beforeEach(() => {
  test.slow();
});

async function alEstudioConLogoDelIndice(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
}

for (const v of [
  { nombre: "horizontal", width: 1180, height: 820 },
  { nombre: "vertical", width: 820, height: 1180 },
]) {
  test(`tamaño en la prenda: prenda y panel alineados arriba (${v.nombre})`, async ({ page }) => {
    await page.setViewportSize({ width: v.width, height: v.height });
    await alEstudioConLogoDelIndice(page);
    await alTamanoEnLaPrenda(page);
    const prenda = page.getByTestId("prenda-activa");
    const panel = page.getByTestId("paso-4");
    await expect(prenda).toBeVisible();
    await expect(panel).toBeVisible();
    const a = (await prenda.boundingBox())!;
    const b = (await panel.boundingBox())!;
    test.info().annotations.push({
      type: "medida",
      description: `${v.nombre}: prenda y=${a.y.toFixed(1)} · panel y=${b.y.toFixed(1)} · Δ=${Math.abs(a.y - b.y).toFixed(1)} px`,
    });
    console.log(`[v41] ${v.nombre}: prenda y=${a.y} panel y=${b.y} Δ=${Math.abs(a.y - b.y)}`);
    await page.screenshot({ path: `test-results/tamano/tamano-${v.nombre}.png` });
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(4);
  });
}

test("sub-paso Logotipo: nunca dos botones de avanzar a la vista", async ({ page }) => {
  await alEstudioConLogoDelIndice(page);
  const avanzar = page.locator(
    '[data-testid="siguiente-al-tamano"]:visible, [data-testid="resultado-seguir"]:visible, [data-testid="hilos-continuar"]:visible',
  );
  await expect(page.getByTestId("siguiente-al-tamano")).toBeVisible();
  await expect(avanzar).toHaveCount(1);
});
