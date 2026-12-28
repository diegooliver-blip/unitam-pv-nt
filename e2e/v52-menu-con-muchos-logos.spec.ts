/* v52 (Diego, 2026-12-03): con 5 logotipos, Alto/Ancho siempre a la vista y la página sin desbordar a lo ancho. */
import { expect, test } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import { abrirTalla, clienteNuevo, cruzarElMarcado, usarTodosYContinuar } from "./entrar";
const S =
  "C:/Users/SISTEM~1/AppData/Local/Temp/claude/8b89d31a2f6aa6e0/72756d8b-5277-4716-9cbb-a30ea587c5d4/scratchpad";
test.beforeEach(({ page }) => cruzarElMarcado(page));
for (const [W, H] of [
  [1536, 730],
  [1080, 810],
  [1920, 950],
] as const)
  test(`cinco logos ${W}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: W, height: H });
    await clienteNuevo(page, "CLIENTE MUCHOS");
    await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
    await page.locator("img[src*='/prendas/']").first().click();
    await (await abrirTalla(page)).fill("3");
    await page.locator("button[data-bordar]").click();
    const colores = ["#c0392b", "#1f4fbf", "#1e8449", "#7d3c98", "#d35400"];
    const files = [];
    for (const [i, c] of colores.entries()) {
      const d = await pngDeLogo(page, {
        ancho: 600,
        alto: 600,
        x: 150,
        y: 200,
        w: 300,
        h: 200,
        color: c,
      });
      files.push({
        name: `logo-${i + 1}.png`,
        mimeType: "image/png",
        buffer: Buffer.from(d.split(",")[1]!, "base64"),
      });
    }
    await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', files);
    const usarTodos = page.getByRole("button", { name: /Usar todos/i }).first();
    await expect(usarTodos).toBeVisible({ timeout: 180_000 });
    /* C44: tras [Usar todos] cada tarjeta espera su «Continuar». */
    await usarTodosYContinuar(page, 5);
    const logos = page.getByTestId("logotipo-para-asignar");
    await expect(logos.first()).toBeVisible({ timeout: 30_000 });
    for (let i = 0; i < 5; i++) {
      const sin = page
        .locator('[data-testid="logotipo-para-asignar"][data-sin-posicion="si"]')
        .first();
      if (!(await sin.count())) break;
      await sin.click();
      /* Tras bordar en una manga la vista queda de lado y ahí ya no hay puntos
       * libres: se vuelve al frente, como lo haría quien atiende (2026-12-16). */
      const libres = page.locator('[data-testid="posicion-libre-en-la-prenda"]');
      if ((await libres.count()) <= i % 3) {
        const frente = page
          .getByRole("button", { name: /^Frente(:|$)/ })
          .first(); /* con bordado se llama «Frente: pecho derecho» */
        if (await frente.count()) await frente.click();
        await page.waitForTimeout(800);
      }
      const libre = libres.nth(i % 3);
      await libre.click();
      const menu = page.getByTestId("menu-del-punto");
      if (
        await menu
          .waitFor({ state: "visible", timeout: 1500 })
          .then(() => true)
          .catch(() => false)
      )
        await menu.getByTestId("menu-del-punto-renglon").first().click();
      await page.waitForTimeout(700);
    }
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${S}/muchos-${W}.png` });
    const m = await page.evaluate(() => {
      const r = (s: string) => {
        const e = document.querySelector(s);
        if (!e) return null;
        const b = e.getBoundingClientRect();
        return {
          top: Math.round(b.top),
          bot: Math.round(b.bottom),
          h: Math.round(b.height),
          sh: (e as HTMLElement).scrollHeight,
          ch: (e as HTMLElement).clientHeight,
        };
      };
      return {
        anchoPagina: document.scrollingElement!.scrollWidth,
        panel: r('[data-testid="paso-4"]'),
        lista: r(".menu-tam__lista"),
        alto: r('[data-testid="medida-libre-alto"]'),
        filas: document.querySelectorAll('[data-testid="fila-del-menu"]').length,
        vh: innerHeight,
      };
    });
    console.log(`[muchos ${W}]`, JSON.stringify(m));
    expect(m.anchoPagina, "la página no desborda a lo ancho").toBeLessThanOrEqual(W);
    expect(m.alto, "Alto a la vista").not.toBeNull();
    expect(m.alto!.bot, "Alto dentro del panel").toBeLessThanOrEqual(m.panel!.bot + 1);
  });
