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
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();

  /* Logo 1 en el pecho izquierdo. */
  await subir(page, "#c0392b", "logo-1.png");
  const lista = page.getByTestId("logotipos-del-pedido");
  const items = page.getByTestId("logotipo-del-pedido");
  await expect(items).toHaveCount(1);
  const agregar = page.getByTestId("agregar-otro-logotipo");
  await expect(agregar).toContainText("Logo 2 de 3");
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

  await expect(items).toHaveCount(2);
  await expect(items.nth(0).getByTestId("posiciones-del-logotipo")).toContainText(
    "Pecho izquierdo",
  );
  await expect(items.nth(1).getByTestId("posiciones-del-logotipo")).toContainText("Espalda");
  await expect(items.nth(1)).toHaveAttribute("data-enfocado", "si");
  await page.screenshot({ path: `${CAPTURAS}/3-dos-logotipos.png` });

  /* Editar el 1 lo enfoca; cambiar su imagen no toca el 2. */
  await items.nth(0).getByTestId("editar-logotipo").click();
  await expect(items.nth(0)).toHaveAttribute("data-enfocado", "si");
  const bordar = page.getByTestId("elegir-imagen-bordar");
  if ((await bordar.count()) > 0 && (await bordar.getAttribute("aria-disabled")) !== "true") {
    await bordar.click();
    await expect(bordar).toHaveAttribute("aria-checked", "true");
  }
  await expect(items).toHaveCount(2);
  await expect(items.nth(1).getByTestId("posiciones-del-logotipo")).toContainText("Espalda");

  /* El 3.º en una manga; el 4.º ya no se ofrece. */
  await expect(agregar).toContainText("Logo 3 de 3");
  await agregar.click();
  await selector
    .locator('[data-testid="posicion-para-logotipo"][data-nombre^="Manga"][data-ocupada="no"]')
    .first()
    .click();
  await subir(page, "#1e8449", "logo-3.png");
  await expect(items).toHaveCount(3);
  await expect(items.nth(2).getByTestId("posiciones-del-logotipo")).toContainText("Manga");
  await expect(agregar).toHaveCount(0);
  await expect(lista.getByTestId("tope-de-logotipos")).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/4-tres-logotipos.png`, fullPage: true });
});
