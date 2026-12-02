import { expect, test, type Page } from "@playwright/test";
import { alCarrito, elegirCamino, entrar, escribirCorreo } from "./entrar";

/* v46 · GUÍA Y TRAMPAS DEL FLUJO (hallazgos 8, 9, 17 y «Qué sigue»).
 * CAPTURAS=<dir> guarda las fotos. */
const CAPTURAS = process.env["CAPTURAS"];
async function foto(page: Page, nombre: string) {
  if (!CAPTURAS) return;
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
}

for (const [ancho, alto] of [
  [1536, 730],
  [390, 844],
] as const) {
  test(`guía del pedido a ${ancho}×${alto}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: ancho, height: alto });
    await entrar(page);
    await elegirCamino(page, "nuevo");

    /* 17 · La campana no arranca con alertas al elegir «cliente nuevo». */
    const campana = page.getByTestId("campana-de-alertas");
    if ((await campana.count()) > 0)
      await expect(campana.first()).toHaveAttribute("data-cuantas", "0");
    /* v48 (Diego 2026-12-02): sin el renglón «Siguiente: …» arriba. */
    await expect(page.getByTestId("que-sigue")).toHaveCount(0);
    await foto(page, `${ancho}-0-cliente-nuevo`);

    const nombre = page.getByPlaceholder(/nombre, empresa/i);
    await nombre.fill("RESTAURANTE PRUEBA");
    await nombre.press("Enter");

    /* 9 · El teclado físico escribe en el WhatsApp sin tocar el campo. */
    const tel = page.getByPlaceholder("833 123 4567");
    await expect(tel).toBeVisible();
    await tel.evaluate((el) => (el as HTMLInputElement).blur());
    await page.keyboard.type("83312", { delay: 30 });
    await expect(tel).toHaveValue(/833\s?12/);
    await foto(page, `${ancho}-1-whatsapp-teclado`);
    await tel.evaluate((el) => (el as HTMLInputElement).blur());
    await page.keyboard.type("34567", { delay: 30 });

    await escribirCorreo(page);
    const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
    const buscador = page.getByPlaceholder(/Buscar: playera, polo/i);
    await expect(async () => {
      if ((await mostrador.count()) > 0) await mostrador.click({ timeout: 2000 });
      await expect(buscador).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 25_000 });

    await alCarrito(page, "CACSMC0A2979C", 2);
    /* v48 (Diego 2026-12-02): sin el renglón «Siguiente: …» arriba. */
    await expect(page.getByTestId("que-sigue")).toHaveCount(0);
    await page.getByTestId("ver-pedido-y-continuar").click();

    /* 8 · Con prendas y 0 logotipos: «Personalizar logotipo» al pie, visible sin
     * desplazar; «Pagar ahora» secundario con «Sin bordado». */
    const hoja = page.getByTestId("panel-del-pedido");
    const personalizar = hoja.getByTestId("editar-logotipo-nuevo");
    await expect(personalizar).toHaveCount(1);
    await expect(personalizar).toBeInViewport();
    const pagar = hoja.getByTestId("pagar-ahora");
    await expect(pagar).toContainText("Sin bordado");
    await expect(pagar).not.toHaveAttribute("data-avanza", "si");
    await foto(page, `${ancho}-2-hoja-del-pedido`);
  });
}
