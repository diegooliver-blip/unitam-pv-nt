import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado, botonUsarLogotipo, logotipoListo } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* LA IMAGEN ELEGIDA ES LA QUE VIAJA AL NT (Diego, 2026-10-07).
 *
 * En /logotipo, con un logotipo real que pasa por el pipeline: «Qué hizo el
 * sistema» llega cerrado; «Así lo dejamos» viene elegida por omisión; tocar
 * «Así se va a bordar» la activa y ESA imagen es la que recibe el envío al
 * sistema (`EnvioAlSistema`, huella del PNG que se convierte al JPG del alta). */

function huellaDe(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

async function subir(page: Page, dataUrl: string) {
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
}

test("la imagen elegida es la que llega al envío del NT", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/logotipo");
  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 200,
    w: 300,
    h: 200,
    color: "#1438c8",
  });
  await subir(page, png);
  const r = logotipoListo(page);
  await expect(r).toBeVisible({ timeout: 60_000 });

  // «Qué hizo el sistema» ya no está en el resultado (Diego, 2026-10-16).
  await expect(page.getByTestId("que-hizo-el-sistema")).toHaveCount(0);

  const grupo = page.getByRole("radiogroup");
  await expect(grupo).toBeVisible();
  const dejamos = page.getByTestId("elegir-imagen-dejamos");
  const bordar = page.getByTestId("elegir-imagen-bordar");
  await expect(dejamos).toHaveAttribute("aria-checked", "true");
  await expect(bordar).toHaveAttribute("aria-checked", "false");
  const caja = await bordar.boundingBox();
  expect(caja!.width).toBeGreaterThanOrEqual(44);
  expect(caja!.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: "test-results/eleccion/1-por-omision.png", fullPage: true });

  // UN toque en la imagen la elige.
  await bordar.click();
  await expect(bordar).toHaveAttribute("aria-checked", "true");
  await expect(dejamos).toHaveAttribute("aria-checked", "false");
  // La leyenda «Se manda al sistema…» se quitó (Diego, 2026-10-16).
  await expect(page.getByTestId("imagen-que-se-envia")).toHaveCount(0);
  await expect(page.getByTestId("eleccion-de-imagen")).toHaveAttribute("data-elegida", "bordar");
  await page.waitForTimeout(700);
  await page.screenshot({ path: "test-results/eleccion/2-bordar-elegida.png", fullPage: true });
  const srcBordar = await bordar.locator("img").getAttribute("src");
  const srcDejamos = await dejamos.locator("img").getAttribute("src");

  // Teclado: flecha regresa a «Así lo dejamos» y vuelve.
  await bordar.press("ArrowLeft");
  await expect(dejamos).toHaveAttribute("aria-checked", "true");
  await expect(dejamos).toBeFocused();
  await dejamos.press("ArrowRight");
  await expect(bordar).toHaveAttribute("aria-checked", "true");

  // Al envío llega ESA imagen.
  await botonUsarLogotipo(page).click();
  /* Defecto de Diego: después de «Listo, seguir» se ve LA ELEGIDA. Desde el
   * comentario 23 (P23-R3) la previa del estudio es esa imagen YA recoloreada
   * con los hilos sugeridos, así que su `src` no es el de la elegida tal cual:
   * lo que prueba que viaja la elegida es el aro y el envío, abajo. */
  await expect(page.locator(".hl-img:not(.hl-img--saliente)")).toBeVisible();
  // «Continuar» abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  const aro = page.locator("[data-testid='lt-mesa'], .lt-mesa").getByTestId("logo-en-el-aro");
  await expect(aro).toHaveAttribute("src", srcBordar!);
  await expect(aro).toHaveAttribute("data-bordado", "no");
  const envio = page.getByTestId("envio-al-sistema");
  await expect(envio).toBeVisible({ timeout: 30_000 });
  await expect(envio).toHaveAttribute("data-huella-del-arte", huellaDe(srcBordar!));
  await envio.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/eleccion/3-envio.png", fullPage: true });

  // Y si se vuelve y se elige la otra, el envío cambia con ella.
  await page.getByRole("button", { name: "Volver al logotipo" }).click();
  await dejamos.click();
  await expect(dejamos).toHaveAttribute("aria-checked", "true");
  await botonUsarLogotipo(page).click();
  /* EL REPORTE DE DIEGO: «Así lo dejamos» elegida y «Listo, seguir» enseñaba
   * la vista con puntada. Hilos y aro enseñan la elegida, sin puntada. */
  const hilos = page.locator(".hl-img:not(.hl-img--saliente)");
  await expect(hilos).toBeVisible();
  const srcHilos = await hilos.getAttribute("src");
  expect(srcHilos).not.toBe(srcBordar);
  await page.getByTestId("hilos-continuar").click();
  await expect(aro).toHaveAttribute("data-bordado", "no");
  expect(await aro.getAttribute("src")).not.toBe(srcBordar);
  /* La previa de los hilos va recoloreada (P23-R3); al aro llega la elegida
   * con el recorte de «Tu logo» (comentario 22: la caja del logotipo, no el
   * lienzo entero), así que ya no es el `src` de la miniatura: lo que se exige
   * es que el aro enseñe EXACTAMENTE lo que viaja al NT. */
  const srcAro = await aro.getAttribute("src");
  expect(srcAro).not.toBe(srcBordar);
  expect(srcDejamos).toBeTruthy();
  await expect(envio).not.toHaveAttribute("data-huella-del-arte", huellaDe(srcBordar!));
  await expect(envio).toHaveAttribute("data-huella-del-arte", huellaDe(srcAro!));
});

/* «Marca tu logotipo» se cruza con «Usar toda la imagen» (imagen intacta). */
test.beforeEach(({ page }) => cruzarElMarcado(page));
