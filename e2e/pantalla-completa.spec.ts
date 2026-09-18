import { expect, test } from "@playwright/test";
import { entrar } from "./entrar";

/* El panel de hilos ocupa la PANTALLA, no la tarjeta.
 *
 * Esta prueba existe por un defecto que no se ve leyendo el código: en el paso 3
 * cada <section> lleva la animación `stagger`, y `animation-fill-mode: both`
 * deja pegado el transform del keyframe. Un ancestro con transform convierte a
 * ese ancestro en el bloque contenedor de todo `position: fixed` que cuelgue
 * debajo. El panel, declarado `fixed inset-0`, abría de 410 × 430 dentro de la
 * tarjeta en vez de los 1080 × 810 de la pantalla.
 *
 * Se arregló sacando la capa al <body> con un portal. Lo que esta prueba cuida
 * es que nadie la vuelva a meter al árbol: mide contra el viewport, que es lo
 * único que no miente.
 */

test("el panel de hilos abre del tamaño de la pantalla, no de la tarjeta", async ({ page }) => {
  await entrar(page);
  /* EL TOQUE SE REINTENTA. El clic entra mientras React todavia hidrata: el
   * boton ya existe en el HTML que sirve el servidor, asi que Playwright lo
   * encuentra y lo oprime, pero aun no tiene manejador y el clic se pierde EN
   * SILENCIO -y solo bajo carga, que es como se ve un flake y no un error-.
   * Esperar el titulo de la bienvenida no sirve: ese titulo lo pinta el
   * servidor y esta ahi desde el primer byte. Lo que si funciona es comprobar
   * el EFECTO y reintentar; un clic de mas es inofensivo, uno de menos cuesta
   * 45 segundos y una prueba roja que no lo esta. */
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  /* El alta pide más de una letra: `nombreOk = nombre.length > 1`. */
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();
  await page.locator("img[src*='/prendas/']").first().click();
  /* La cantidad por talla ya no son burbujas: es un campo por talla. */
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("1");
  await page.getByRole("button", { name: "Al carrito" }).click();
  /* Al carrito y ya está en el estudio: en v35 el lienzo se transforma solo
   * —el bloque abierto lo decide el primer hueco del pedido, y con prendas
   * dentro ese hueco es el bordado—, así que el botón intermedio que antes
   * había que oprimir aquí ya no existe. */
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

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

  /* Subir el arte abre solo el compilador. Se cierra con su propia X: el
   * nombre "Cerrar" a secas también caza el paso 4 del encabezado. */
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();

  await page.getByTestId("abrir-hilos").click();
  const panel = page.getByTestId("hilos-pantalla-completa");
  await expect(panel).toBeVisible();

  const vp = page.viewportSize()!;
  const caja = (await panel.boundingBox())!;
  /* La medida es la prueba: si un ancestro transformado lo vuelve a atrapar,
   * esto cae de inmediato. */
  expect(caja.width).toBe(vp.width);
  expect(caja.height).toBe(vp.height);
  expect(caja.x).toBe(0);
  expect(caja.y).toBe(0);

  /* Y con la pantalla entera, las columnas caben sin colapsar ni encimarse.
   * Los hilos viven en su propia pestaña desde que el estudio se reestructuró. */
  await page.getByTestId("pestana-hilos").click();
  await expect(page.getByTestId("areas").locator("li").first()).toBeVisible();
  await page.getByTestId("buscar-hilo").fill("rojo");
  const areas = (await page.getByTestId("areas").boundingBox())!;
  const res = (await page.getByTestId("resultados-hilo").boundingBox())!;
  expect(areas.width).toBeGreaterThan(200);
  expect(res.width).toBeGreaterThan(200);
  const seEnciman =
    !(res.x >= areas.x + areas.width || areas.x >= res.x + res.width) &&
    !(res.y >= areas.y + areas.height || areas.y >= res.y + res.height);
  expect(seEnciman).toBe(false);
});
