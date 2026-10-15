import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import { cruzarElMarcado, abrirTalla, clienteNuevo } from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* OTRO LOGOTIPO EN LA MISMA PRENDA (Diego, 2026-10-07).
 *
 * Por el camino de Diego (carrito → bordado): logo 1 en el pecho izquierdo,
 * «Agregar otro logotipo» → «¿En qué posición va?» → espalda → logo 2. Los dos
 * aparecen en «Logotipos de este pedido» con su posición; editar el 1 no toca
 * el 2; el 3.º va en una manga y el 4.º ya no se ofrece. Cada posición guarda
 * su propio arte (`Eleccion`): no hay biblioteca aparte. */

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const CAPTURAS = "test-results/otro-logotipo";

async function png(page: Page, color: string) {
  return pngDeLogo(page, { ancho: 600, alto: 600, x: 180, y: 200, w: 240, h: 180, color });
}
const archivo = (dataUrl: string, name: string) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
});
async function subir(page: Page, color: string, nombre: string) {
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, archivo(await png(page, color), nombre));
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

test("paso 3: hasta 3 logotipos distintos, cada uno en su posición y editable", async ({
  page,
}) => {
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 1180, height: 820 });

  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, "CH")).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();

  /* Logo 1 en el pecho izquierdo. */
  await subir(page, "#c0392b", "logo-1.png");
  /* Sin el apartado «Logotipos de este pedido» (Diego, 2026-10-15 tarde): la
   * cuenta la lleva «N de 3 logotipos»: los que hay, no el siguiente (v43). */
  const lista = page.getByTestId("otro-logotipo");
  const agregar = page.getByTestId("agregar-otro-logotipo");
  await expect(lista.getByTestId("cuenta-de-logotipos")).toHaveText("1 de 3 logotipos");
  await expect(page.getByTestId("logotipos-del-pedido")).toHaveCount(0);
  await expect(page.getByText("Descripción del logotipo")).toHaveCount(0);
  await page.screenshot({ path: `${CAPTURAS}/1-un-logotipo.png` });

  /* «Agregar otro logotipo» → espalda (libre) → logo 2. */
  await agregar.click();
  const selector = page.getByTestId("selector-de-posicion");
  await expect(selector).toBeVisible();
  await expect(
    selector.locator('[data-testid="posicion-para-logotipo"][data-nombre="Pecho izquierdo"]'),
  ).toHaveAttribute("data-ocupada", "si");
  await page.screenshot({ path: `${CAPTURAS}/2-selector.png` });
  await selector.locator('[data-testid="posicion-para-logotipo"][data-nombre="Espalda"]').click();
  await expect(selector).toHaveCount(0);
  await subir(page, "#1f4fbf", "logo-2.png");
  await expect(lista.getByTestId("cuenta-de-logotipos")).toHaveText("2 de 3 logotipos");
  await page.screenshot({ path: `${CAPTURAS}/3-dos-logotipos.png` });

  /* El 3.º en una manga; el 4.º ya no se ofrece. */
  await agregar.click();
  await selector
    .locator('[data-testid="posicion-para-logotipo"][data-nombre^="Manga"][data-ocupada="no"]')
    .first()
    .click();
  await subir(page, "#1e8449", "logo-3.png");
  await expect(agregar).toHaveCount(0);
  await expect(lista.getByTestId("tope-de-logotipos")).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/4-tres-logotipos.png`, fullPage: true });
});
