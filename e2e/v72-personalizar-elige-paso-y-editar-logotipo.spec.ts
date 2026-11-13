import { expect, test, type Page } from "@playwright/test";
import { alCarrito, alTamanoEnLaPrenda, clienteNuevo, cruzarElMarcado } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v72 · «PERSONALIZAR ESTA PRENDA» ELIGE EL PASO + «EDITAR LOGOTIPO» (Diego,
 * 2026-11-13: «con el logo de BURGER KING no lo recortó correctamente y cuando
 * lo vi hasta el final y quise editarlo, me di cuenta que no tengo cómo»).
 * Resumen → Personalizar esta prenda → LOGOTIPO → Editar logotipo → recortar a
 * mano → el arte cambia y el bordado ya generado queda sin generar (la firma
 * se cae y hay que volver a generar). */

test.beforeEach(({ page }) => cruzarElMarcado(page));

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test("resumen → LOGOTIPO → editar logotipo → recorte a mano invalida lo generado", async ({
  page,
}) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE EDITAR LOGOTIPO");
  await alCarrito(page, "CACSML0A2203C");
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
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
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();

  /* El botón azul pregunta a qué paso. */
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  await expect(page.getByTestId("hoja-elegir-paso")).toBeVisible();
  await expect(page.getByTestId("personalizar-paso-logotipo")).toBeVisible();
  await expect(page.getByTestId("personalizar-paso-estudio")).toBeVisible();
  await expect(page.getByTestId("personalizar-paso-revisar")).toBeEnabled();
  await page.getByTestId("personalizar-paso-logotipo").click();

  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();
  await expect(ventana.getByTestId("estudio-de-la-prenda-cuerpo")).toHaveAttribute(
    "data-paso",
    "logotipo",
  );
  await expect(ventana).toHaveAttribute("data-generado", "true");
  const antes = await ventana.getByTestId("arreglo-vista").locator("img").getAttribute("src");

  /* Editar logotipo, sobre la imagen original. */
  await ventana.getByTestId("editar-logotipo-foto").click();
  await expect(ventana.getByTestId("editar-logotipo-original")).toBeVisible();
  /* `cruzarElMarcado` toca solo «Usar toda la imagen»: aquí se marca a mano. */
  await page.removeLocatorHandler(page.getByTestId("recorte-toda"));
  await ventana.getByTestId("editar-logotipo-recortar").click();
  await expect(ventana.getByTestId("editar-logotipo-recorte")).toBeVisible();
  /* El recuadro SE MUEVE antes de procesar: el recorte cambia de verdad. */
  const caja = ventana.getByTestId("recorte-caja");
  await expect(caja).toBeVisible();
  const cajaAntes = await caja.boundingBox();
  await caja.focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press("Shift+ArrowLeft");
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  const cajaDespues = await caja.boundingBox();
  expect(cajaDespues!.width).toBeLessThan(cajaAntes!.width - 5);

  /* Ya generado: UN solo aviso, con la caja de la app (no window.confirm). */
  let dialogosDelNavegador = 0;
  page.on("dialog", (d) => {
    dialogosDelNavegador++;
    void d.dismiss();
  });
  await ventana.getByTestId("recorte-procesar").click();
  await expect(page.getByTestId("editar-logotipo-confirmar")).toBeVisible();
  await page.getByTestId("editar-logotipo-confirmar-si").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();
  expect(dialogosDelNavegador).toBe(0);
  await expect(page.getByTestId("editar-logotipo-confirmar")).toHaveCount(0);

  /* El arte cambió y lo generado cayó (la firma ya no vale). */
  await ventana.getByTestId("personalizar-paso-logotipo").click();
  await expect
    .poll(async () => ventana.getByTestId("arreglo-vista").locator("img").getAttribute("src"))
    .not.toBe(antes);
  await expect(ventana).toHaveAttribute("data-generado", "false");

  /* «Revisar y confirmar»: sólo esta prenda. */
  await ventana.getByTestId("personalizar-paso-revisar").click();
  await expect(ventana.getByTestId("estudio-de-la-prenda-cuerpo")).toHaveAttribute(
    "data-paso",
    "revisar",
  );

  await ventana.getByTestId("estudio-de-la-prenda-listo").click();
  await expect(page.getByText(/sin generar|Generar/i).first()).toBeVisible();
});
