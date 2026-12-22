import { expect, test, type Page } from "@playwright/test";
import { sinAtajoTuLogo, abrirTalla, clienteNuevo, cruzarElMarcado } from "./entrar";

/* Esta prueba ES de «Tu logo»: sin el atajo que lo cruza solo (e2e/entrar.ts). */
test.beforeEach(async ({ page }) => {
  await sinAtajoTuLogo(page);
});

/* C22 · «TU LOGO» (tanda 2 de sucursal, 2026-12-21): vista previa del logo
 * recortado con su nombre y su medida ANTES de los hilos.
 *
 * 1 · Subir → tarjeta → [Usar] abre «Tu logo» (no los hilos): el logo en
 *     grande, su tamaño Ancho × Largo y la barra en «Tu logo».
 * 2 · «Recortar» abre el recorte sobre la original y vuelve a «Tu logo».
 * 3 · Sin nombre «Continuar» no avanza y dice qué falta.
 * 4 · Nombre + 8.0 × 5.0 → «Guardar cambios» se queda; recargar vuelve a «Tu
 *     logo» con lo guardado; «Continuar» abre los hilos.
 *   (Escrito sin correr: lo corre la verificación de la integración.) */

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function hastaLaTarjeta(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 400;
    c.height = 200;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 400, 200);
    x.fillStyle = "#C41E2A";
    x.fillRect(10, 20, 180, 160);
    x.fillStyle = "#1C3A7A";
    x.fillRect(210, 20, 180, 160);
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 90_000 });
}

test("«Tu logo»: recorte, nombre y medida antes de los hilos", async ({ page }) => {
  test.slow();
  await hastaLaTarjeta(page);
  await page.getByTestId("tarjeta-usar").click();

  /* 1 · «Tu logo», no los hilos. */
  const tu = page.getByTestId("tu-logo");
  await expect(tu).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("seccion-hilos")).toHaveCount(0);
  await expect(page.getByTestId("tu-logo-imagen")).toBeVisible();
  await expect(page.getByTestId("tu-logo-tamano")).toContainText("×");
  await expect(page.getByTestId("tu-logo-clase")).toContainText(/Chico|Mediano|Grande/);
  const barra = page.getByText("Tu logo", { exact: true }).first();
  await expect(barra).toBeVisible();

  /* 2 · Afinar el recorte: abre sobre la original y vuelve. */
  await page.getByTestId("tu-logo-recortar").click();
  await expect(page.getByTestId("tu-logo-vista")).toHaveCount(0);
  const aplicar = page.getByRole("button", { name: /Aplicar recorte/i });
  await expect(aplicar).toBeVisible();
  await aplicar.click();
  await expect(page.getByTestId("tu-logo-vista")).toBeVisible({ timeout: 20_000 });

  /* 3 · Sin nombre no avanza. */
  await page.getByTestId("tu-logo-nombre").fill("");
  await page.getByTestId("tu-logo-continuar").click();
  await expect(page.getByTestId("tu-logo-falta")).toContainText("nombre del logotipo");
  await expect(tu).toBeVisible();

  /* 4 · Nombre y 8.0 × 5.0; «Guardar cambios» se queda. */
  await page.getByTestId("tu-logo-nombre").fill("Taller Ruiz");
  await expect(page.getByTestId("tu-logo-nombre")).toHaveValue("TALLER RUIZ");
  await page.getByTestId("tu-logo-candado").click(); // proporción libre para 8 × 5 exacto
  await page.getByTestId("tu-logo-ancho").fill("8.0");
  await page.getByTestId("tu-logo-alto").fill("5.0");
  await page.getByTestId("tu-logo-guardar").click();
  await expect(page.getByTestId("tu-logo-guardar")).toHaveAttribute("data-guardado", "si");
  await expect(tu).toBeVisible();

  /* Recargar vuelve a «Tu logo» con lo guardado. */
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByTestId("tu-logo")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("tu-logo-nombre")).toHaveValue("TALLER RUIZ");
  await expect(page.getByTestId("tu-logo-ancho")).toHaveValue("8");
  await expect(page.getByTestId("tu-logo-alto")).toHaveValue("5");

  /* «Continuar» abre los hilos. */
  await page.getByTestId("tu-logo-continuar").click();
  await expect(page.getByTestId("tu-logo")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId("seccion-hilos")).toBeVisible();
});
