import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import { alCarrito, clienteNuevo, cruzarElMarcado, marcarDesdeElCarrito } from "./entrar";

/* v43 · «N DE 3 LOGOTIPOS» DICE LOS QUE HAY (Diego, 2026-10-15).
 *
 * «Apenas lo subo y me dice "2 de 3 logotipos", cuando acabo de subir sólo el
 * primero». El botón decía «Agregar otro logotipo · Logo 2 de 3»: el número del
 * SIGUIENTE. Por el camino de Diego (catálogo → carrito → «Personalizar el
 * bordado» → 4.1 → subir desde esta tablet): subir 1 → «1 de 3 logotipos» y una
 * miniatura real; agregar otro → «2 de 3» y dos. Tocar una la selecciona. */

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

async function subir(page: Page, color: string, nombre: string) {
  const dataUrl = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color,
  });
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: nombre,
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

test("la cuenta de logotipos dice los que hay y enseña sus miniaturas", async ({ page }) => {
  test.setTimeout(420_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  const tira = page.getByTestId("subpasos-del-estudio");
  await expect(tira.locator('[aria-current="step"]')).toContainText("Logotipo");

  /* Uno subido: dice 1, se ve 1 miniatura real con su nombre. */
  await subir(page, "#c0392b", "logo-1.png");
  const bloque = page.getByTestId("otro-logotipo");
  const cuenta = bloque.getByTestId("cuenta-de-logotipos");
  const miniaturas = bloque.getByTestId("miniatura-de-logotipo");
  await expect(cuenta).toHaveText("1 de 3 logotipos");
  await expect(miniaturas).toHaveCount(1);
  await expect(miniaturas.first().locator("img")).toHaveAttribute("src", /^data:image\//);
  await expect(miniaturas.first()).toContainText("Arte del cliente");
  await expect(bloque.getByTestId("agregar-otro-logotipo")).not.toContainText(/de 3/);

  /* Agregar otro: dice 2, se ven 2. */
  await bloque.getByTestId("agregar-otro-logotipo").click();
  const selector = page.getByTestId("selector-de-posicion");
  await selector
    .locator('[data-testid="posicion-para-logotipo"][data-ocupada="no"]')
    .first()
    .click();
  await expect(selector).toHaveCount(0);
  await subir(page, "#1f4fbf", "logo-2.png");
  await expect(cuenta).toHaveText("2 de 3 logotipos");
  await expect(miniaturas).toHaveCount(2);
  for (const m of await miniaturas.all())
    await expect(m.locator("img")).toHaveAttribute("src", /^data:image\//);

  /* Tocar el primero lo selecciona. */
  await miniaturas.first().click();
  await expect(miniaturas.first()).toHaveAttribute("aria-checked", "true");
  await expect(miniaturas.nth(1)).toHaveAttribute("aria-checked", "false");
});
