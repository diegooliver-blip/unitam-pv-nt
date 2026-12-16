import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  asignarPosicion,
  clienteNuevo,
  cruzarElMarcado,
  elegirAlSoltar,
  aceptarLogotipo,
  logotipoListo,
  personalizarDelCarrito,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v63 · EL BOTÓN AZUL EN CADA FICHA DE LA HOJA (Diego, 2026-10-23). «Personalizar
 * esta prenda» abre el estudio de ESA prenda en una ventana; al cerrar se queda
 * en la hoja, la ficha muestra el logotipo y las demás no cambian. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const CAPTURAS = process.env.CAPTURAS ?? "test-results";

async function subirLogo(page: Page) {
  const arte = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color: "#c0392b",
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(arte.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await aceptarLogotipo(page);
}

test("la ventana abre la prenda 2, le pone un logotipo y la prenda 1 no cambia", async ({
  page,
}) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE VENTANA ESTUDIO");
  await alCarrito(page, "CACSML0A2203C");
  await alCarrito(page, "CACSMC0A2979C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await subirLogo(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Revisar y firmar/i }).click();

  const fichas = page.locator(".hoja-variante");
  await expect(fichas).toHaveCount(2);
  const botones = page.getByTestId("hoja-personalizar-prenda");
  await expect(botones).toHaveCount(2);
  const primera = await fichas.nth(0).locator(".hoja-tabla--personalizacion").innerText();
  await expect(fichas.nth(1).locator(".hoja-tabla--personalizacion")).toHaveCount(0);
  const id2 = await fichas.nth(1).getAttribute("data-partida");

  await botones.nth(1).click();
  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();
  await expect(ventana).toHaveAttribute("data-partida", id2!);

  /* Atrás del navegador sin cambios: cierra la ventana, un paso. */
  await page.goBack();
  await expect(ventana).toHaveCount(0);
  await expect(page.getByTestId("hoja-del-pedido")).toBeVisible();

  await botones.nth(1).click();
  await expect(ventana).toHaveAttribute("data-partida", id2!);
  /* Con la bandeja compartida (banco de logotipos, 23-oct) el logo de la
   * prenda 1 ya está a la mano: se toma de la bandeja y se pone en el pecho. */
  const bandeja = ventana.getByTestId("logotipo-para-asignar");
  if ((await bandeja.count()) > 0) {
    await bandeja.first().click();
    const pecho = ventana.locator('[data-punto-parte="Pecho izquierdo"]').first();
    await pecho.click();
    /* Tocar pregunta la posición exacta (2026-12-04): se elige la más usada. */
    await elegirAlSoltar(page, "Pecho izquierdo");
    await expect(pecho).toHaveAttribute("data-puesta", /.+/);
  } else {
    await subirLogo(page);
    await asignarPosicion(page, "Pecho izquierdo");
  }
  await page.screenshot({ path: `${CAPTURAS}/v63-ventana-estudio-prenda.png` });

  /* La X con cambios pregunta; «Seguir editando» no cierra. */
  await page.getByTestId("estudio-de-la-prenda-cerrar").click();
  await expect(page.getByTestId("estudio-de-la-prenda-alarma")).toBeVisible();
  await page.getByRole("button", { name: "Seguir editando" }).click();
  await expect(ventana).toBeVisible();

  await page.getByTestId("estudio-de-la-prenda-listo").click();
  await expect(ventana).toHaveCount(0);
  await expect(fichas.nth(1).locator(".hoja-tabla--personalizacion")).toBeVisible();
  expect(await fichas.nth(0).locator(".hoja-tabla--personalizacion").innerText()).toBe(primera);
});
