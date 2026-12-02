import { expect, test } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  marcarDesdeElCarrito,
  sinCompuertaPorOmision,
} from "./entrar";

const DIR = process.env["V48_DIR"] ?? "e2e-v48-tmp";
for (const [w, h] of [
  [1536, 730],
  [1080, 810],
  [390, 844],
] as const) {
  test(`v48 capturas ${w}x${h}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: w, height: h });
    await cruzarElMarcado(page);
    await clienteNuevo(page, "CLIENTE DE PRUEBA");
    await alCarrito(page, "CACSML0A2203C", 2);
    await page.getByTestId("ver-pedido-y-continuar").click();
    await marcarDesdeElCarrito(page, /CAMISA/i);
    const que = page.getByTestId("que-va-en-la-posicion");
    await expect(page.getByTestId("abrir-qr")).toBeVisible({ timeout: 30_000 });
    await sinCompuertaPorOmision(page);
    await expect(que).toHaveAttribute("data-plegada", "si");
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${DIR}/${w}x${h}-2-tres-maneras.png` });
    await page.getByTestId("ver-indice").click();
    await expect(page.getByTestId("abrir-qr")).toBeHidden();
    await page.waitForTimeout(700);
    const t0 = Date.now();
    await page.keyboard.type("IMSS");
    /* Miniaturas: se cargan sólo las que entran en pantalla; se recorren las
     * primeras 10 trayéndolas a la vista una por una. */
    const minis = page.getByTestId("miniatura-de-logo");
    let n = 0;
    let primera = -1;
    try {
      await expect(minis.first()).toBeVisible({ timeout: 20_000 });
      for (let i = 0; i < 10 && i < (await minis.count()); i++) {
        await minis.nth(i).scrollIntoViewIfNeeded();
        await expect(minis.nth(i)).toHaveAttribute("data-cargada", "si", { timeout: 20_000 });
        if (primera < 0) primera = Date.now() - t0;
        n = i + 1;
      }
    } catch {
      /* sin bridge o sin imagen */
    }
    console.log(`PERF primera ${w}x${h}: ${primera} ms`);
    console.log(`PERF ${w}x${h}: ${n} miniaturas en ${Date.now() - t0} ms`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${DIR}/${w}x${h}-3-buscador.png` });
    /* Atrás: un nivel a la vez. */
    await page.goBack();
    await expect(page.getByTestId("abrir-qr")).toBeVisible();
    await page.goBack();
    await expect(que).toHaveAttribute("data-plegada", "no");
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${DIR}/${w}x${h}-1-que-va-tras-atras.png` });
  });
}
