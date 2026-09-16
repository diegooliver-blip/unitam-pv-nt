import { expect, test, type Page } from "@playwright/test";

/* Lo que pasa cuando el cliente sube su logotipo.
 *
 * El sistema tiene que llegar con el trabajo hecho: recibir el arte, leer sus
 * colores solo, y pedir lo único que es de la persona — que confirme. El
 * estudio de hilos existe para corregir, no para empezar.
 */

async function hastaElPaso3(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /cliente nuevo/i }).click();
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /solo el pedido/i }).click();
  await page.getByRole("button", { name: "Elegir prendas" }).click();
  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByRole("button", { name: /agregar pieza/i })
    .first()
    .click();
  await page.getByRole("button", { name: "Al carrito" }).click();
  await page.getByRole("button", { name: "Personalizar el bordado" }).click();
  await expect(page.getByText(/paso 3 de 4/i)).toBeVisible();
}

async function subirArte(page: Page) {
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 100;
    const x = c.getContext("2d")!;
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(0, 0, 100, 100);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(100, 0, 100, 100);
    x.fillStyle = "rgb(246,200,42)";
    x.fillRect(200, 0, 100, 100);
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
}

test("al subir el arte, el sistema saluda y ya trae los colores leídos", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);

  const panel = page.getByTestId("recibimos-tu-logo");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("¡Recibimos tu logo!");
  /* Se ve cómo lo subió, sin haberle pedido nada a nadie. */
  await expect(page.getByTestId("previa-recibida")).toBeVisible();

  /* Y los colores salen SOLOS: nadie tocó "leer los colores". */
  await expect(page.getByTestId("cuantos-hilos")).toContainText(/encontró/i);
  const detectados = page.getByTestId("hilos-detectados").locator("li");
  expect(await detectados.count()).toBeGreaterThanOrEqual(3);
  await expect(detectados.first()).toContainText(/confianza (alta|media|baja)/);

  /* Ocupa la pantalla, no una tarjeta. */
  const vp = page.viewportSize()!;
  const caja = (await panel.boundingBox())!;
  expect(caja.width).toBe(vp.width);
  expect(caja.height).toBe(vp.height);
});

test("confirmar cierra; ajustar abre el estudio con el mapa ya puesto", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();

  await page.getByTestId("ir-a-ajustar-hilos").click();
  await expect(page.getByTestId("hilos-pantalla-completa")).toBeVisible();

  /* Abre en la pestaña 1, con la respuesta de mostrador y el bastidor a escala. */
  await expect(page.getByTestId("respuesta")).toBeVisible();
  await expect(page.getByTestId("previa-del-aro")).toBeVisible();
  await expect(page.getByTestId("aro-elegido")).toContainText(/Bastidor de|Sin bastidor/);

  /* Y la pestaña de hilos NO arranca vacía: llega con lo que ya se leyó. Nadie
   * vuelve a tocar "leer los colores" para ver lo mismo. */
  await page.getByTestId("pestana-hilos").click();
  await expect(page.getByTestId("areas").locator("li").first()).toBeVisible();
});

test("la técnica que viene puesta es bordado dry action", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await page
    .getByTestId("recibimos-tu-logo")
    .getByRole("button", { name: /Cerrar/ })
    .click();
  /* 7 de cada 10 pedidos la usan; traer otra obliga a cambiarla siempre. La
   * técnica elegida es el botón que va en navy. */
  const elegida = page.getByRole("button", { name: "Bordado dry action", exact: true });
  await expect(elegida).toHaveClass(/bg-navy/);
});

test("el hilo se cambia ahí mismo, sin ir a otra pantalla", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  const renglon = page.getByTestId("detectado-area-1");
  await expect(renglon).toBeVisible();
  await expect(renglon).toHaveAttribute("data-origen", "sugerido");

  /* Corregir el hilo es la acción más común y era la más cara: había que
   * cerrar, abrir el estudio y buscar. Ahora son dos toques y un término. */
  await page.getByTestId("cambiar-area-1").click();
  await page.getByTestId("buscar-area-1").fill("1147");
  await page.getByTestId("elegir-1147").click();

  await expect(renglon).toHaveAttribute("data-origen", "manual");
  await expect(renglon).toContainText("1147");
  await expect(renglon).toContainText(/elegido a mano/i);
});

test("el paso 3 dice en qué va el logotipo sin abrir nada", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();
  await page
    .getByTestId("recibimos-tu-logo")
    .getByRole("button", { name: /Cerrar/ })
    .click();
  /* Cuántos hilos y cuánto cuesta la digitalización, en el renglón del
   * logotipo: antes había que entrar al estudio solo para enterarse. */
  await expect(page.getByTestId("estado-logo")).toContainText(/hilos/);
  await expect(page.getByTestId("estado-logo")).toContainText(/digitalización \$/);
});

test("el bastidor enseña el arte real adentro, no un rectángulo", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();
  await page.getByTestId("ir-a-ajustar-hilos").click();
  /* Un aro de 13 cm y un logotipo de 8 × 4 son dos números que no dicen nada
   * hasta que se ve uno dentro del otro. */
  await expect(page.getByTestId("logo-en-el-aro")).toBeVisible();
});

test("elegir el lugar pasa solo a los colores", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();
  await page.getByTestId("ir-a-ajustar-hilos").click();
  await expect(page.getByTestId("pestana-donde")).toHaveAttribute("aria-current", "step");

  /* Elegir el lugar ES terminar ese paso: pedir además un toque en la pestaña
   * de al lado sería cobrar dos veces la misma decisión. */
  await page.getByTestId("lugar-Pecho-derecho").click();
  await expect(page.getByTestId("pestana-hilos")).toHaveAttribute("aria-current", "step");
});

test("el detalle de los bordados vive al lado de RENO, con el pedido completo", async ({
  page,
}) => {
  await hastaElPaso3(page);
  const detalle = page.getByTestId("detalle-bordados");
  await expect(detalle).toBeVisible();
  await expect(detalle).toContainText(/Todavía no hay ningún bordado/i);

  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();
  await page
    .getByTestId("recibimos-tu-logo")
    .getByRole("button", { name: /Cerrar/ })
    .click();

  await expect(detalle).toContainText(/Bordados del pedido/i);
  await expect(detalle).toContainText(/talla/i);
  /* El centinela interno no se enseña: es el nombre de una variable. */
  await expect(detalle).not.toContainText("ARTE-CLIENTE");
  await expect(detalle).toContainText(/Arte del cliente/i);
});
