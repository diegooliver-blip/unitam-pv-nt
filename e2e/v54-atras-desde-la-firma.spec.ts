import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  altaRapida,
  alTamanoEnLaPrenda,
  cruzarElMarcado,
  entrar,
  firmarElBordado,
  irAlCierre,
  subPasoDelCierre,
} from "./entrar";

/* ATRÁS DESDE LA FIRMA (Diego, 2026-10-18): «estaba en lo de la firma y quería
 * regresar a ver el resumen del pedido y no se podía, me regresó hasta la
 * parte donde se hace la animación del bordado». Desde 5.2 Firma, cualquiera
 * de los tres atrás debe llevar a 5.1 Pedido, y de ahí al estudio (4.x) — nunca
 * a la estación que escanea el arte. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));
test.beforeEach(() => test.slow());

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const esperarPaso = (page: Page, p: string | RegExp) =>
  expect
    .poll(() => paso(page), { timeout: 15_000 })
    .toMatch(typeof p === "string" ? new RegExp(`^${p.replace(".", "\\.")}$`) : p);

async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 240, 180);
    return c.toDataURL("image/png");
  });
}

async function hastaLaFirma(page: Page) {
  await entrar(page);
  await altaRapida(page, "CLIENTE ATRAS FIRMA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("2");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await irAlCierre(page, "firma");
  /* Resumen y firma son una sola pantalla (2026-11-24). */
  await esperarPaso(page, "5.1");
}

const estacion = (page: Page) =>
  page.locator('[data-testid="resultado-del-logotipo"], [data-testid="estacion-de-bordado"]');

for (const [nombre, atras] of [
  ["la flecha", (p: Page) => p.getByTitle("Regresar un paso").click()],
  [
    "el Atrás de la pantalla",
    (p: Page) => p.getByRole("button", { name: "Atrás", exact: true }).click(),
  ],
  ["el navegador", (p: Page) => p.evaluate(() => window.history.back())],
] as const) {
  test(`desde la firma, ${nombre} sale del cierre al estudio`, async ({ page }) => {
    await hastaLaFirma(page);
    await expect(subPasoDelCierre(page, "firma")).toBeVisible();
    /* El resumen y la firma son UNA pantalla (2026-11-24): atrás sale del
     * cierre a «Revisar y confirmar», no a la estación que escanea. */
    await atras(page);
    await esperarPaso(page, "4.3"); /* Revisar y confirmar (antes 4.4, 2026-10-20) */
    await page.waitForTimeout(1500);
    await expect(estacion(page)).toHaveCount(0);
    /* Y de 4.4 al tamaño (4.3): el arte ya recibido no se vuelve a escanear. */
    await page.getByTitle("Regresar un paso").click();
    await esperarPaso(page, "4.2"); /* Estudio de bordado */
    await page.waitForTimeout(1500);
    await expect(estacion(page)).toHaveCount(0);
  });

  test(`ya firmado, ${nombre} regresa al resumen del pedido`, async ({ page }) => {
    await hastaLaFirma(page);
    await firmarElBordado(page);
    await atras(page);
    /* Resumen y firma son UNA pantalla (5.1, 24-nov): firmado, «Atrás» sale
     * del cierre al estudio (4.3) sin volver a escanear el arte. */
    await esperarPaso(page, "4.3");
    await page.waitForTimeout(1500);
    await expect(estacion(page)).toHaveCount(0);
  });
}
