import { expect, test, type Page } from "@playwright/test";
import {
  abrirLetraDelRenglon,
  alCarrito,
  claveDelTextoSiFalta,
  clienteNuevo,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
} from "./entrar";

/* C37 · UN NOMBRE DISTINTO POR PIEZA (Diego, 2026-11-17: «en ese modelo vienen
 * 4 tallas diferentes, y necesito que cada uniforme tenga el nombre bordado de
 * una persona diferente»). El interruptor vive dentro de «1 · Nombre», la lista
 * se agrupa por talla, y la prenda dibuja el nombre de la pieza enfocada. Un
 * solo texto para todas sigue siendo lo de siempre (interruptor apagado). */

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

test("un nombre por pieza: lista por talla, la prenda enseña la pieza enfocada", async ({
  page,
}, info) => {
  test.slow();
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await clienteNuevo(page, "CLIENTE TEXTO C37");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C", 3);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();

  await ventana.getByTestId("que-va-texto").click();
  /* La clave del texto va antes del editor (helper de la ola 24-nov). */
  await claveDelTextoSiFalta(page);
  await ventana.getByLabel("Texto que va bordado").fill("JUAN PÉREZ");
  await letraYColorDelTexto(page);

  /* El interruptor vive en «Más opciones» del renglón 1 (v44 · P6, estudio
   * limpio: lo ocasional a un toque). */
  await abrirLetraDelRenglon(page, 1);
  /* Apagado por omisión, dentro del renglón 1, sin lista. */
  const interruptor = ventana.getByTestId("renglon-1").getByTestId("nombre-por-pieza");
  await expect(interruptor).not.toBeChecked();
  await expect(ventana.getByTestId("lista-por-pieza")).toHaveCount(0);

  await interruptor.check();
  const filas = ventana.locator('[data-testid^="nombre-pieza-"]');
  await expect(filas).toHaveCount(3);
  await expect(ventana.locator('[data-testid^="talla-por-pieza-"]').first()).toContainText(
    "3 piezas",
  );
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText("0 de 3 piezas con nombre");

  /* Enter pasa a la pieza siguiente. */
  await filas.nth(0).fill("ANA");
  await filas.nth(0).press("Enter");
  await expect(filas.nth(1)).toBeFocused();
  await filas.nth(1).fill("LUIS");
  await expect(ventana.getByTestId("pieza-en-vista")).toContainText("pieza 2 de 3");
  await expect(ventana.getByTestId("pieza-en-vista")).toContainText("LUIS");

  /* La vacía no viaja con el nombre de otra persona: se llena a propósito. */
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText("2 de 3 piezas con nombre");
  await filas.nth(2).fill("MARÍA");
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText("3 de 3 piezas con nombre");
  await page.screenshot({ path: info.outputPath("c37-lista-por-pieza.png") });

  /* Apagar regresa a un solo texto para todas. */
  await interruptor.uncheck();
  await expect(ventana.getByTestId("lista-por-pieza")).toHaveCount(0);
  await expect(ventana.getByLabel("Texto que va bordado")).toBeVisible();
  expect(errores).toEqual([]);
});
