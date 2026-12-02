import { expect, test } from "@playwright/test";
import { abrirTalla, clienteNuevo, cruzarElMarcado } from "./entrar";

/* v53 (Diego, 2026-12-03: «me vuelve a decir lo de "¿deseas volver a cargar el
 * sitio?"» al subir un logotipo). Dentro del bordado, la recarga de la
 * plataforma por versión nueva (chunk viejo tras un deploy) NO enseña la caja
 * del navegador: el borrador ya está guardado. Cerrar a mano sí la enseña. */
test.beforeEach(({ page }) => cruzarElMarcado(page));

test("la recarga por versión nueva en el bordado no enseña la caja del navegador", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await clienteNuevo(page, "CLIENTE RECARGA BORDADO");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const cajas: string[] = [];
  page.on("dialog", (d) => {
    cajas.push(d.type());
    void d.accept();
  });
  await Promise.all([
    page.waitForEvent("load", { timeout: 30_000 }),
    page.evaluate(() => window.dispatchEvent(new Event("vite:preloadError"))),
  ]);
  await page.waitForTimeout(1500);
  expect(cajas, "sin caja «¿volver a cargar el sitio?»").toEqual([]);
});
