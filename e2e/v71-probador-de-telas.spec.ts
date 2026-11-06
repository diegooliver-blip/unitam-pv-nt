import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { alCarrito, alTamanoEnLaPrenda, clienteNuevo, cruzarElMarcado } from "./entrar";

/* v71 · PROBADOR DE TELAS (Diego, 2026-11-06). En «¿Así va tu pedido?», la
 * ventana del logotipo abre «Verlo en otras telas»: el logotipo bordado sobre
 * telas reales. El camino de Diego: catálogo → carrito → bordado → hoja. */

test.beforeEach(async ({ page }) => {
  /* El probador está apagado para el mostrador hasta que el acercamiento pase. */
  await page.addInitScript(() => localStorage.setItem("unitam:probador", "1"));
  await cruzarElMarcado(page);
});

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });
const CAPTURAS = process.env.CAPTURAS_PROBADOR ?? "";

for (const vp of [
  { width: 1536, height: 730 },
  { width: 1920, height: 1080 },
]) {
  test(`el probador abre con el logotipo y cambia de tela (${vp.width}×${vp.height})`, async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize(vp);
    page.on("dialog", (d) => void d.accept());
    await clienteNuevo(page, "CLIENTE PROBADOR");
    await alCarrito(page, "CACSML0A2203C");
    await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
    await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
    await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
      name: "logo-unitam.png",
      mimeType: "image/png",
      buffer: readFileSync("public/logo-unitam.png"),
    });
    await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
    await page.getByTestId("resultado-seguir").click();
    await page.getByTestId("hilos-continuar").click();
    await alTamanoEnLaPrenda(page, "Pecho izquierdo");
    await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
    await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByTitle("Ver lo que llevas en el carrito").click();
    await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
    await expect(page.getByTestId("hoja-del-pedido")).toBeVisible();

    await page.getByTestId("hoja-logo-mini").first().click();
    await page.getByTestId("ver-en-otras-telas").click();
    const probador = page.getByTestId("probador-de-telas");
    await expect(probador).toBeVisible();
    await expect(probador.getByLabel("Preparando la vista")).toHaveCount(0, { timeout: 30_000 });

    if (CAPTURAS) {
      const d = await probador.evaluate((el: HTMLElement) => ({ ...el.dataset }));
      const src = await page
        .getByAltText(/^Logotipo /)
        .first()
        .getAttribute("src");
      console.log("[probador]", JSON.stringify(d), "arte:", (src ?? "").slice(0, 40));
      const lienzo = await probador.locator("canvas").evaluate((c: HTMLCanvasElement) => ({
        w: c.width,
        h: c.height,
        cw: c.clientWidth,
        ch: c.clientHeight,
        dpr: devicePixelRatio,
      }));
      console.log("[lienzo]", JSON.stringify(lienzo));
      if (src?.startsWith("data:")) {
        const { writeFileSync } = await import("node:fs");
        writeFileSync(
          `${CAPTURAS}/arte-${vp.width}.png`,
          Buffer.from(src.split(",")[1]!, "base64"),
        );
      }
    }

    const tejidos = probador.getByRole("radiogroup", { name: "Tejido" }).getByRole("radio");
    expect(await tejidos.count()).toBeGreaterThan(3);
    const colores = probador
      .getByRole("radiogroup", { name: "Color de la tela" })
      .getByRole("radio");
    expect(await colores.count()).toBeGreaterThan(0);

    /* Sin scroll a la medida de Diego. */
    const desborda = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight + 1,
    );
    const caja = await probador.boundingBox();
    expect(caja!.height).toBeLessThanOrEqual(vp.height);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/probador-${vp.width}-a.png` });

    await tejidos.nth(1).click();
    await expect(tejidos.nth(1)).toHaveAttribute("aria-checked", "true");
    await page.waitForTimeout(800);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/probador-${vp.width}-b.png` });
    void desborda;

    /* De cerca, sobre la tela de la prenda (gabardina clara): ahí se juzga la puntada. */
    await tejidos.first().click();
    await probador.getByRole("button", { name: /Ver de cerca/i }).click();
    await page.waitForTimeout(800);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/probador-${vp.width}-cerca.png` });

    await page.keyboard.press("Escape");
    await expect(probador).toHaveCount(0);
  });
}
