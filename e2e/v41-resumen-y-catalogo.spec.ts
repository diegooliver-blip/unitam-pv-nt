import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, irAlCierre } from "./entrar";

/* v41 · 7-I, 7-G y 7-H en el iPad horizontal (1080 × 810).
 *
 * El resumen de costos del cierre vive arriba a la derecha y no se mueve
 * aunque la lista de partidas se desplace; la tarjeta del catálogo dice su
 * familia; la tira de familias se desliza y el chip tocado queda presionado. */

test.beforeEach(() => {
  test.slow();
});

async function pedidoHastaElCierre(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  /* La ficha de venta va desplegada (Diego, 2026-10-09): frase y precio a la vista. */
  await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();
  await expect(page.getByTestId("precio-unitario")).toContainText(/por pieza/);
  await expect(page.getByTestId("familia-ficha")).toContainText(/^Familia · /);
  await (await abrirTalla(page)).fill("3");
  /* «Este pedido lleva bordado» salió del estudio (Diego, 2026-12-02): que el
   * pedido vaya sin bordado se decide en el carrito, con «Pagar ahora». */
  await page.getByTestId("agregar-al-pedido").click();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByTestId("pagar-ahora").click();
  await irAlCierre(page, "pedido");
}

test("el resumen de costos va hasta abajo de la hoja con total y contadores", async ({ page }) => {
  await pedidoHastaElCierre(page);
  const panel = page.getByTestId("resumen-costos");
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("total-del-cierre")).toContainText("$");
  await expect(panel.getByTestId("contador-piezas")).toContainText("3");
  await expect(panel.getByTestId("contador-logotipos")).toBeVisible();
  await expect(panel.getByTestId("contador-digitalizaciones")).toBeVisible();
  await expect(panel.getByTestId("resumen-iva")).toBeVisible();

  /* La cinta de cobro, hasta abajo y a lo ancho de la hoja; NO sigue al
   * scroll (Diego, 2026-10-19). Las prendas no tienen scroll propio. */
  const lista = page.locator(".cierre-tela__lista");
  const caja = (await panel.boundingBox())!;
  const cajaLista = (await lista.boundingBox())!;
  expect(caja.width).toBeGreaterThan(cajaLista.width * 0.6);
  await expect(lista).toHaveCSS("overflow-y", "visible");
  expect(caja.y).toBeGreaterThan(cajaLista.y + cajaLista.height - 1);
  await expect(page.locator(".cierre-tela__columna-total")).not.toHaveCSS("position", "sticky");
  await panel.scrollIntoViewIfNeeded();
  await expect(panel.getByTestId("total-del-cierre")).toBeInViewport();
  /* «Sí, así va» salió (2026-11-24): la firma sigue bajo la cinta. */
  await expect(page.getByTestId("cierre-continuar")).toHaveCount(0);
  const firmar = (await page.getByTestId("cierre-firmar").boundingBox())!;
  expect(firmar.y).toBeGreaterThan((await panel.boundingBox())!.y);
});

test("la tarjeta dice su familia y la tira de familias se desliza", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  /* Con «Todas» la tarjeta dice «color · familia» (sin color, sólo la familia;
   * «Color sin registrar» ya no se muestra, Diego 2026-10-16), sin la palabra «Familia». */
  const familia = page.getByTestId("familia-prenda").first();
  await expect(familia).toHaveText(/\S/);
  await expect(familia).not.toContainText(/Familia|sin registrar/i);

  const tira = page.getByTestId("prendas-carretes");
  const medidas = await tira.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  expect(medidas.sw).toBeGreaterThan(medidas.cw);

  const ultimo = tira.getByRole("button").last();
  await ultimo.click();
  await expect(ultimo).toHaveAttribute("aria-pressed", "true");
  /* El chip tocado se trae a la vista. */
  await expect(ultimo).toBeInViewport();
});
