/* v134 · C45/C46 (sucursal, 2026-12-21): Ancho × Largo siempre, y la medida
 * escrita se respeta. ESCRITO SIN CORRER (regresión en curso): falta enganchar
 * el arranque del estudio de las specs vecinas (`abrirEstudio`). */
import { expect, test } from "@playwright/test";

test.describe("v134 · ancho por largo", () => {
  test.skip(!process.env.V134, "pendiente de enganchar el arranque del estudio");

  test("Ancho primero, Largo después, candado visible", async ({ page }) => {
    const libre = page.getByTestId("medida-libre");
    const etiquetas = await libre.locator(".menu-tam__libre-campo .menu-tam__num").allTextContents();
    expect(etiquetas).toEqual(["Ancho (cm)", "Largo (cm)"]);
    await expect(page.getByTestId("candado-proporcion")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Alto (cm)")).toHaveCount(0);
  });

  test("la medida escrita que no cabe se queda y se ofrecen opciones", async ({ page }) => {
    await page.getByTestId("candado-proporcion").click();
    await page.getByTestId("medida-libre-ancho").fill("30");
    await page.getByTestId("medida-libre-alto").fill("4");
    await page.getByTestId("medida-libre-alto").blur();
    await expect(page.getByTestId("medida-no-cabe-opciones")).toBeVisible();
    await expect(page.getByTestId("medida-libre-ancho")).toHaveValue("30");
    await expect(page.getByTestId("medida-libre-alto")).toHaveValue("4");
    await page.getByTestId("medida-opcion-dejar").click();
    await expect(page.getByTestId("medida-libre-ancho")).toHaveValue("30");
  });
});
