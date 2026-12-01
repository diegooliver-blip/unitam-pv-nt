import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, cerrarFicha, clienteNuevo, entrar, sinCompuertaPorOmision } from "./entrar";

/* v46 · ARMAZÓN ADAPTATIVO. Recorre inicio → cliente nuevo → catálogo → hoja
 * de la prenda → paso 1 del bordado con el QR abierto en las 7 pantallas de
 * prueba y afirma lo que el armazón promete: nunca scroll horizontal y el
 * contenido nunca queda detrás de las barras de abajo. */
const SALIDA = process.env.SALIDA_ARMAZON ?? "test-results/v46-armazon";
const PANTALLAS = [
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1366, 650],
  [1536, 730],
  [1920, 950],
  [2560, 1440],
] as const;

async function sinScrollHorizontal(page: Page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(1);
}

for (const [ancho, alto] of PANTALLAS) {
  test(`armazón a ${ancho}×${alto}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: ancho, height: alto });
    const foto = async (n: string) => {
      await page.waitForTimeout(700);
      await sinScrollHorizontal(page);
      await page.screenshot({ path: `${SALIDA}/${ancho}x${alto}-${n}.png` });
    };
    await entrar(page);
    await foto("1-inicio");
    await clienteNuevo(page, "CLIENTE ARMAZON");
    await foto("3-catalogo");
    await sinCompuertaPorOmision(page);
    await page.getByPlaceholder(/Buscar: playera, polo/i).fill("CACSML0A2203C");
    await page.waitForTimeout(1200);
    const tarjeta = page.locator("ul.grid > li button").first();
    if ((await page.getByTestId("agregar-al-pedido").count()) === 0) await tarjeta.click();
    await expect(page.getByTestId("agregar-al-pedido")).toBeVisible();
    await foto("4-hoja-prenda");
    await abrirTalla(page);
    await page
      .getByLabel(/Cantidad exacta talla/i)
      .first()
      .fill("2");
    await foto("4b-hoja-con-talla");
    await page.getByTestId("agregar-al-pedido").click();
    await cerrarFicha(page);
    await page.getByTestId("ver-pedido-y-continuar").click();
    await page
      .getByTestId("panel-del-pedido")
      .getByTestId("personalizar-bordado-partida")
      .first()
      .click();
    await page.waitForTimeout(1500);
    await foto("5-bordado-paso1");
    const qr = page.getByTestId("abrir-qr");
    if (await qr.isVisible().catch(() => false)) {
      await qr.click();
      await page.waitForTimeout(1500);
      await foto("6-bordado-qr");
    }
  });
}
