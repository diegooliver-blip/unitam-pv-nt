import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  abrirTalla,
  alTamanoEnLaPrenda,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v41 · ÓRDENES DE DIEGO (2026-10-07).
 *
 * 1. En «Tamaño en la prenda», la previsualización de la prenda y el panel del
 *    tamaño empiezan a la misma altura (mismo borde superior, ±4 px), en la
 *    tablet horizontal (1180×820) y vertical (820×1180).
 * 2. En el sub-paso «Logotipo» nunca hay dos botones de avanzar a la vista. */

test.beforeEach(() => {
  test.slow();
});

async function alEstudioConLogoDelIndice(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  /* Desde el 2026-12-14 el buscador nace en «sólo esta sucursal»: sin ERP (compilación de
   * pruebas) el índice guardado se ve al encender «Todas las sucursales». */
  await page.getByTestId("todas-las-sucursales").click();
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
}

for (const v of [
  { nombre: "horizontal", width: 1180, height: 820 },
  { nombre: "vertical", width: 820, height: 1180 },
]) {
  test(`tamaño en la prenda: prenda y panel alineados arriba (${v.nombre})`, async ({ page }) => {
    await page.setViewportSize({ width: v.width, height: v.height });
    await alEstudioConLogoDelIndice(page);
    await alTamanoEnLaPrenda(page);
    /* ESTUDIO DE BORDADO (2026-10-20): la prenda vive en su escenario y el
     * menú empieza en sus pestañas; la regla (07-oct) es la misma: arrancan
     * al mismo borde superior. */
    const prenda = page.locator(".estudio-prenda-grande");
    /* 2.ª VUELTA DE DISEÑO (ola 24-nov, f6a781ca): los logotipos para asignar y
     * «Subir nuevo bordado» ENCABEZAN el panel derecho (`.estudio-arte-fila`),
     * arriba del inspector; el panel arranca ahí, no en sus pestañas. */
    const fila = page.locator(".estudio-arte-fila");
    const panel = (await fila.isVisible()) ? fila : page.getByTestId("pestanas-del-estudio");
    await expect(prenda).toBeVisible();
    await expect(panel).toBeVisible();
    const a = (await prenda.boundingBox())!;
    const b = (await panel.boundingBox())!;
    test.info().annotations.push({
      type: "medida",
      description: `${v.nombre}: prenda y=${a.y.toFixed(1)} · panel y=${b.y.toFixed(1)} · Δ=${Math.abs(a.y - b.y).toFixed(1)} px`,
    });
    console.log(`[v41] ${v.nombre}: prenda y=${a.y} panel y=${b.y} Δ=${Math.abs(a.y - b.y)}`);
    await page.screenshot({ path: `test-results/tamano/tamano-${v.nombre}.png` });
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(4);
  });
}

test("sub-paso Logotipo: nunca dos botones de avanzar a la vista", async ({ page }) => {
  await alEstudioConLogoDelIndice(page);
  const avanzar = page.locator(
    '[data-testid="siguiente-al-tamano"]:visible, [data-testid="resultado-seguir"]:visible, [data-testid="tarjeta-usar"]:visible, [data-testid="hilos-continuar"]:visible',
  );
  await expect(page.getByTestId("siguiente-al-tamano")).toBeVisible();
  await expect(avanzar).toHaveCount(1);
});
