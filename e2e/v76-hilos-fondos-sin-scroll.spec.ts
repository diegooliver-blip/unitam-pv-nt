import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, cruzarElMarcado } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v76 · LOS FONDOS EN EL ESTUDIO DE LOS HILOS, SIN DESPLAZAR (2026-11-13).
 *  - En 1536×730 (la pantalla de Diego), 1920×1080 e iPad horizontal, con un
 *    logotipo de pocos hilos, el estudio completo —imagen, ficha, catálogo y
 *    «Siguiente: dónde va»— cabe sin desplazar la página, y las fichas del
 *    catálogo no se cortan.
 *  - Cambiar el fondo no cambia el mapa de hilos (el fondo no es un hilo).
 *  - «Volver» desde los hilos abiertos en el arreglo regresa al arreglo. */

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function alEstudioDeHilos(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 200,
    w: 300,
    h: 200,
    color: "#1438c8",
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

for (const [w, h] of [
  [1536, 730],
  [1920, 1080],
  [1080, 810],
] as const) {
  test(`a ${w}×${h}: el estudio de hilos cabe sin desplazar y el fondo no toca el mapa`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "horizontal-1920x1080", "recorre sus propias pantallas");
    test.setTimeout(240_000);
    await page.setViewportSize({ width: w, height: h });
    await alEstudioDeHilos(page);
    await page.getByTestId("resultado-seguir").click();
    await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("hilos-continuar")).toBeEnabled({ timeout: 30_000 });
    await page.waitForTimeout(1200);

    const m = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)?.getBoundingClientRect();
      const rej = document.querySelector(".hl-rejilla") as HTMLElement | null;
      const opciones = [...document.querySelectorAll<HTMLElement>(".hl-opcion")];
      const tope = rej?.getBoundingClientRect();
      return {
        doc: document.documentElement.scrollHeight,
        vh: window.innerHeight,
        img: r('[data-testid="hilos-escenario"]')?.height ?? 0,
        rejillaDesborda: rej ? rej.scrollWidth > rej.clientWidth + 1 : false,
        opcionesCortadas: opciones
          .filter(
            (o) =>
              o.scrollWidth > o.clientWidth + 1 ||
              (tope != null && o.getBoundingClientRect().right > tope.right + 1),
          )
          .map((o) => o.textContent),
        fichaDesborda: (() => {
          const f = document.querySelector<HTMLElement>('[data-testid="ficha-de-hilos"]');
          return f ? f.scrollWidth > f.clientWidth + 1 : false;
        })(),
      };
    });
    console.log(`[v76 ${w}×${h}]`, JSON.stringify(m));
    expect(m.doc, "el estudio cabe sin desplazar la página").toBeLessThanOrEqual(m.vh);
    expect(m.rejillaDesborda).toBe(false);
    expect(m.opcionesCortadas).toEqual([]);
    expect(m.fichaDesborda).toBe(false);
    const c = (await page.getByTestId("hilos-continuar").boundingBox())!;
    const barra = (await page.getByRole("button", { name: "Atrás" }).last().boundingBox())!;
    console.log(`[v76 ${w}×${h}] holgura`, barra.y - (c.y + c.height));
    expect(c.y + c.height, "Siguiente arriba de la barra de Atrás").toBeLessThanOrEqual(barra.y);

    /* El fondo cambia el arte que continúa, no el mapa de hilos. */
    const fondos = page.getByTestId("hilos-fondos");
    await expect(fondos.getByRole("button")).toHaveCount(3);
    const resumen = await page.getByTestId("hilos-resumen").textContent();
    await page.getByTestId("hilos-fondo-marino").click();
    await expect(fondos).toHaveAttribute("data-fondo-final", "oscuro");
    await expect(page.getByTestId("hilos-escenario")).toHaveAttribute("data-fondo", "marino");
    await page.waitForTimeout(600);
    expect(await page.getByTestId("hilos-resumen").textContent()).toBe(resumen);
    await page.getByTestId("hilos-fondo-cuadros").click();
    await expect(fondos).toHaveAttribute("data-fondo-final", "transparente");
    await page.waitForTimeout(600);
    expect(await page.getByTestId("hilos-resumen").textContent()).toBe(resumen);
  });
}

test("«Volver» de los hilos abiertos desde el arreglo regresa al arreglo", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "horizontal-1920x1080", "una vez basta");
  test.setTimeout(240_000);
  await alEstudioDeHilos(page);
  await page.getByTestId("resultado-corregir").click();
  await expect(page.getByTestId("estudio-de-arreglo")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("arreglo-hilos-y-fondo").click();
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("hilos-volver").click();
  await expect(page.getByTestId("estudio-de-arreglo")).toBeVisible();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toHaveCount(0);
});
