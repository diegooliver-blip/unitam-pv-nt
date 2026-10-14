import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo, abrirTalla, alTamanoEnLaPrenda } from "./entrar";

/* MEJORAS-2026-10-14 §2 · Editar logotipos, tamaños y listas.
 *
 * 1. El precio de la posición se recalcula en local: del toque a un tamaño al
 *    texto nuevo de `precio-de-la-posicion` pasan menos de 300 ms (medido en el
 *    navegador, sin el viaje de ida y vuelta de Playwright).
 * 2. «Eliminar» pregunta nombrando el logotipo, la posición y la prenda; «No»
 *    no quita nada y «Sí, quitar» ofrece «Deshacer». */

test.beforeEach(() => {
  test.slow();
});

async function alTamanoConLogoDelIndice(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await alTamanoEnLaPrenda(page);
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();
}

test("cambiar el tamaño recalcula el precio en < 300 ms", async ({ page }) => {
  await alTamanoConLogoDelIndice(page);
  const otro = page.locator('[data-testid="tamano-segmento"][aria-pressed="false"]').first();
  await expect(otro).toBeVisible();
  const ms = await otro.evaluate(
    (boton) =>
      new Promise<number>((resolver, fallar) => {
        const precio = document.querySelector('[data-testid="precio-de-la-posicion"]');
        if (!precio) return fallar(new Error("sin precio-de-la-posicion"));
        const antes = precio.textContent;
        const t0 = performance.now();
        const obs = new MutationObserver(() => {
          if (precio.textContent !== antes) {
            obs.disconnect();
            resolver(performance.now() - t0);
          }
        });
        obs.observe(precio, { childList: true, subtree: true, characterData: true });
        (boton as HTMLButtonElement).click();
        setTimeout(() => fallar(new Error("el precio no cambió en 2 s")), 2000);
      }),
  );
  console.log(`[mejoras-2] precio recalculado en ${ms.toFixed(1)} ms`);
  test.info().annotations.push({ type: "medida", description: `${ms.toFixed(1)} ms` });
  expect(ms).toBeLessThan(300);
});

test("Eliminar confirma qué logotipo, en qué posición y prenda; Deshacer lo devuelve", async ({
  page,
}) => {
  await alTamanoConLogoDelIndice(page);
  const acciones = page.getByTestId("acciones-del-logotipo-tamano");
  for (const id of [
    "editar-logotipo",
    "reemplazar-archivo-logotipo",
    "cambiar-posicion-logotipo",
    "eliminar-logotipo",
  ])
    await expect(acciones.getByTestId(id)).toBeVisible();

  await acciones.getByTestId("eliminar-logotipo").click();
  const dialogo = page.getByTestId("confirmar-quitar-logotipo");
  await expect(dialogo).toContainText(/¿Quitar el logo .+ de pecho izquierdo de la prenda .+\?/);
  await page.getByTestId("no-quitar-logotipo").click();
  await expect(dialogo).toHaveCount(0);
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();

  await acciones.getByTestId("eliminar-logotipo").click();
  await page.getByTestId("si-quitar-logotipo").click();
  await expect(page.getByTestId("deshacer-posicion")).toBeVisible();
  await page.getByTestId("deshacer-posicion").getByRole("button", { name: "Deshacer" }).click();
  await expect(page.getByTestId("deshacer-posicion")).toHaveCount(0);
});
