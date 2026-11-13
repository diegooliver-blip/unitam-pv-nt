import { expect, test, type Page } from "@playwright/test";
import { alCarrito, alTamanoEnLaPrenda, clienteNuevo, cruzarElMarcado } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v72 · «PERSONALIZAR ESTA PRENDA» ELIGE EL PASO + «EDITAR LOGOTIPO» (Diego,
 * 2026-11-13: «con el logo de BURGER KING no lo recortó correctamente y cuando
 * lo vi hasta el final y quise editarlo, me di cuenta que no tengo cómo»).
 * Resumen → Personalizar esta prenda → LOGOTIPO → Editar logotipo → recortar a
 * mano → el arte cambia y el bordado ya generado queda sin generar (la firma
 * se cae y hay que volver a generar). */

test.use({ viewport: { width: 1536, height: 730 } });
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
  const antes = await ventana.getByTestId("arreglo-vista").locator("img").getAttribute("src");

  /* Editar logotipo, sobre la imagen original. */
  await ventana.getByTestId("editar-logotipo").click();
  await expect(ventana.getByTestId("editar-logotipo-original")).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await ventana.getByTestId("editar-logotipo-recortar").click();
  await expect(ventana.getByTestId("editar-logotipo-recorte")).toBeVisible();
  await ventana.getByRole("button", { name: /Procesar este logotipo/i }).click();
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();

  /* Pestañas dentro de la ventana: Revisar y confirmar enseña el arte nuevo. */
  await ventana.getByTestId("personalizar-paso-logotipo").click();
  await expect
    .poll(async () => ventana.getByTestId("arreglo-vista").locator("img").getAttribute("src"))
    .not.toBe(antes);

  await ventana.getByTestId("estudio-de-la-prenda-listo").click();
  /* Lo generado se cayó: el cierre vuelve a pedir GENERAR. */
  await expect(page.getByText(/sin generar|Generar/i).first()).toBeVisible();
});
