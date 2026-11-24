import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import { cruzarElMarcado, abrirTalla, clienteNuevo } from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* OTRO LOGOTIPO EN LA MISMA PRENDA (Diego, 2026-10-07).
 *
 * Por el camino de Diego (carrito → bordado): logo 1 en el pecho izquierdo,
 * «Agregar otro logotipo» → logo 2 (sin preguntar posición desde 2026-10-19). Los dos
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

test("paso 3: tres logotipos distintos (tope de 10 por pedido), cada uno en su posición y editable", async ({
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
  /* Sin cuenta ni tira de miniaturas (Diego, 2026-10-24). */
  await expect(lista.getByTestId("cuenta-de-logotipos")).toHaveCount(0);
  await expect(page.getByTestId("logotipos-del-pedido")).toHaveCount(0);
  await expect(page.getByText("Descripción del logotipo")).toHaveCount(0);
  await page.screenshot({ path: `${CAPTURAS}/1-un-logotipo.png` });

  /* «Agregar otro logotipo» → logo 2, SIN preguntar la posición (Diego,
   * 2026-10-19): nace «sin posición» y se coloca en 4.2. */
  await agregar.click();
  await expect(page.getByTestId("selector-de-posicion")).toHaveCount(0);
  await subir(page, "#1f4fbf", "logo-2.png");
  await page.screenshot({ path: `${CAPTURAS}/3-dos-logotipos.png` });

  /* El 3.º, también sin posición. El tope ya no es 3 por prenda sino 10 por
   * pedido (Diego, 2026-10-23; `MAX_LOGOTIPOS_POR_PEDIDO`, DEFINIDO): con 3
   * se sigue ofreciendo otro y no sale el aviso del tope. */
  await agregar.click();
  await subir(page, "#1e8449", "logo-3.png");
  await expect(agregar).toHaveCount(1);
  await expect(page.getByTestId("tope-de-logotipos")).toHaveCount(0);
  await page.screenshot({ path: `${CAPTURAS}/4-tres-logotipos.png`, fullPage: true });
});
