import { expect, test } from "@playwright/test";
import { clienteNuevo } from "./entrar";

/* v49 (Diego 2026-12-02): la hoja de la prenda SIN SCROLL, aun con todas las
 * tallas llenas (8 piezas en cada una). Sin «lista MENUDEO», sin la frase
 * larga, sin Tela/Manga, sin recorte de manga y sin la curva. Se mide en la
 * laptop del dueño (1536×730), en iPad (1080×810) y en teléfono (390×844,
 * donde puede apilarse pero la columna de tallas no se desplaza aparte). */
const PANTALLAS = [
  { nombre: "1536x730", width: 1536, height: 730 },
  { nombre: "1080x810", width: 1080, height: 810 },
  { nombre: "390x844", width: 390, height: 844 },
] as const;

for (const p of PANTALLAS) {
  test(`hoja de la prenda sin scroll con todas las tallas llenas · ${p.nombre}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: p.width, height: p.height });
    await clienteNuevo(page);
    await page
      .getByPlaceholder(/Buscar: playera, polo/i)
      .fill(process.env.V49_BUSQUEDA ?? "camisa");
    await page.waitForTimeout(900);
    const tarjetas = page.getByTestId("tarjeta-prenda");
    await expect(tarjetas.first()).toBeVisible({ timeout: 20_000 });
    /* DEFINIDO 2026-12-02 (v49): «TODO sin desplazar aunque se pidan 9 tallas».
     * Se mide en la prenda de 9 tallas —o la que más se le acerque por arriba—
     * entre las primeras tarjetas; si ninguna llega a 9, la de más tallas. Antes
     * se tomaba la primera con 9 o más, y el catálogo de hoy pone primero una
     * camisa de 13 (5 renglones de tallas a 1536×730), que no es lo definido. */
    let mejor = { i: 0, n: 0 };
    /* El catálogo va por páginas y a 1536×730 caben menos tarjetas: si en la
     * página no hay una de 9 tallas, se pasa a la siguiente (hasta 3). */
    const siguiente = page.getByRole("button", { name: "Página siguiente" });
    for (let pagina = 0; pagina < 3 && mejor.n !== 9; pagina++) {
      if (pagina > 0) {
        if (!(await siguiente.isVisible()) || !(await siguiente.isEnabled())) break;
        await siguiente.click();
        await page.waitForTimeout(400);
        mejor = { i: 0, n: 0 };
      }
      await medirPagina();
    }
    async function medirPagina() {
      const total = Math.min(20, await tarjetas.count());
      for (let i = 0; i < total; i++) {
        await tarjetas.nth(i).click();
        const chips = page.getByTestId("chip-talla");
        await expect(chips.first().or(page.getByTestId("prenda-sin-tallas"))).toBeVisible();
        const n = await chips.count();
        if (mejor.n >= 9 ? n >= 9 && n < mejor.n : n > mejor.n) mejor = { i, n };
        await page.getByRole("button", { name: "Cerrar", exact: true }).click();
        await expect(page.getByTestId("ficha-de-la-prenda")).toHaveCount(0);
        if (n === 9) break;
      }
    }
    await tarjetas.nth(mejor.i).click();
    const campos = page.getByLabel(/Cantidad exacta talla/i);
    const n = await campos.count();
    expect(n).toBeGreaterThanOrEqual(6);
    console.log(`[v49] ${p.nombre} prenda elegida: tarjeta ${mejor.i} con ${mejor.n} tallas`);
    for (let i = 0; i < n; i++) if (await campos.nth(i).isEnabled()) await campos.nth(i).fill("8");

    const ficha = page.getByTestId("ficha-de-la-prenda");
    await expect(ficha).not.toContainText(/lista MENUDEO/i);
    await expect(ficha).not.toContainText(/Tela|Composición|Recortar a corta|Docena/);
    await expect(page.getByTestId("curva")).toHaveCount(0);
    await expect(page.getByTestId("descripcion-breve")).toHaveCount(0);
    await expect(page.getByTestId("subtotal-ficha")).toBeVisible();
    await expect(page.getByTestId("agregar-al-pedido")).toBeEnabled();

    const m = await ficha.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
    const hoja = await page
      .locator("section.prendas-hoja")
      .evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
    const pie = (await page.getByTestId("agregar-al-pedido").boundingBox())!;
    console.log(`[v49] ${p.nombre} tallas=${n} columna=${m.sh}/${m.ch} hoja=${hoja.sh}/${hoja.ch}`);
    await page.screenshot({ path: info.outputPath(`v49-ficha-${p.nombre}.png`) });
    if (p.width >= 1000) {
      expect(m.sh).toBeLessThanOrEqual(m.ch);
      expect(pie.y + pie.height).toBeLessThanOrEqual(p.height);
    }
  });
}
