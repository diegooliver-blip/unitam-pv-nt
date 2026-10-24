import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import { alCarrito, clienteNuevo, cruzarElMarcado, marcarDesdeElCarrito } from "./entrar";

/* v43 · LA CUENTA DE LOGOTIPOS (Diego, 2026-10-15; quitada el 2026-10-24).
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

/* 2026-10-24 (Diego): «quita lo de abajo que dice 1 de 10 logotipos del pedido
 * y el arte del cliente». La cuenta y la tira de miniaturas se fueron; queda
 * «Agregar otro logotipo», en el navy liso de los demás botones. */
test("sin cuenta ni tira de logotipos; «Agregar otro logotipo» en navy", async ({ page }) => {
  test.setTimeout(420_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  await subir(page, "#c0392b", "logo-1.png");
  const bloque = page.getByTestId("otro-logotipo");
  await expect(bloque.getByTestId("cuenta-de-logotipos")).toHaveCount(0);
  await expect(bloque.getByTestId("tira-de-logotipos")).toHaveCount(0);
  await expect(bloque.getByTestId("miniatura-de-logotipo")).toHaveCount(0);
  const agregar = bloque.getByTestId("agregar-otro-logotipo");
  await expect(agregar).not.toHaveAttribute("data-variante", "suave");

  /* Agregar otro sigue funcionando y tampoco aparece la cuenta. */
  await agregar.click();
  await subir(page, "#1f4fbf", "logo-2.png");
  await expect(page.getByTestId("cuenta-de-logotipos")).toHaveCount(0);
});
