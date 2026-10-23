import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v65 · LOS HILOS CABEN EN 1920×1080 (Diego, 2026-10-23: «todos los elementos se
 * ven muy grandes y no caben en la página»). Por el camino real de /logotipo:
 * subir → «Listo, seguir» abre el estudio de hilos. El estudio, la imagen del
 * logotipo, la ficha, el catálogo y «Continuar» quedan dentro del viewport sin
 * desplazar el documento. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const CAPTURA = process.env["HILOS_CAPTURA"];

async function abrirHilos(page: Page) {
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
  await expect(page.locator('input[type="file"]').first()).toBeAttached();
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  await expect(page.getByTestId("seccion-hilos")).toBeVisible();
  await expect(page.getByTestId("hilos-gotero").locator(".hl-lienzo")).toHaveAttribute(
    "data-listo",
    "si",
    { timeout: 15_000 },
  );
}

test("el estudio de hilos cabe en 1920×1080 sin desplazar y Continuar se ve", async ({ page }) => {
  test.setTimeout(150_000);
  await abrirHilos(page);
  /* Con un hilo agregado y activo: la ficha crece. */
  await page.getByTestId("hilos-buscar").fill("rojo");
  await page.getByTestId("hilos-buscador").getByRole("option").first().click();
  await page.getByTestId("hilos-agregar").click();
  await page.evaluate(() => window.scrollTo(0, 0));
  if (CAPTURA) await page.screenshot({ path: CAPTURA });

  const doc = await page.evaluate(() => ({
    alto: document.documentElement.scrollHeight,
    ancho: document.documentElement.scrollWidth,
  }));
  console.log(`documento ${doc.ancho}×${doc.alto}`);
  expect(doc.alto, "sin scroll vertical del documento").toBeLessThanOrEqual(1080);
  expect(doc.ancho, "sin scroll horizontal").toBeLessThanOrEqual(1920);

  for (const id of [
    "seccion-hilos",
    "hilos-gotero",
    "ficha-de-hilos",
    "hilos-buscador",
    "hilos-continuar",
    "hilos-volver",
  ]) {
    const c = (await page.getByTestId(id).boundingBox())!;
    expect(c, id).not.toBeNull();
    expect(c.y, `${id} arriba`).toBeGreaterThanOrEqual(0);
    expect(c.x, `${id} izquierda`).toBeGreaterThanOrEqual(0);
    expect(c.y + c.height, `${id} abajo`).toBeLessThanOrEqual(1080);
    expect(c.x + c.width, `${id} derecha`).toBeLessThanOrEqual(1920);
  }
  await expect(page.getByTestId("hilos-continuar")).toBeInViewport({ ratio: 1 });
  /* La imagen del logotipo se ve completa junto a sus colores. */
  await expect(page.getByTestId("hilos-gotero").locator(".hl-lienzo")).toBeInViewport({
    ratio: 1,
  });
});
