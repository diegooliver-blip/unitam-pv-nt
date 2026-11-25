import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  abrirAccionesDelLogotipo,
  menuDelBordado,
  clienteNuevo,
  abrirTalla,
  alTamanoEnLaPrenda,
  aceptarRecodificacionSiAparece,
} from "./entrar";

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
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();
}

/* LOGOTIPO SUBIDO, NO DEL ÍNDICE. El primero del índice para «IMSS» es de otra
 * sucursal, y desde el 2026-10-23 (DEFINIDO «Recodificación de otra sucursal:
 * sin tamaño ni hilos») sus tamaños se ven pero deshabilitados: tocar otro no
 * cambia el precio. Para medir el recálculo hace falta un logotipo propio. */
async function alTamanoConLogoSubido(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, "CH")).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo-unitam.png",
    mimeType: "image/png",
    buffer: readFileSync("public/logo-unitam.png"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();
  const hilos = page.getByTestId("hilos-continuar");
  await expect(hilos).toBeEnabled({ timeout: 15_000 });
  await hilos.click();
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await expect(page.getByTestId("panel-del-tamano")).toBeVisible();
}

test("cambiar el tamaño recalcula el precio en < 300 ms", async ({ page }) => {
  await alTamanoConLogoSubido(page);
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

test("el clic derecho quita el bordado de la prenda y Deshacer lo devuelve", async ({ page }) => {
  /* «ELIMINAR» SALIÓ DEL INSPECTOR (Diego, 2026-10-20): vive en el clic derecho
   * sobre el bordado. Las demás acciones siguen en «Posición» (plegada). */
  await alTamanoConLogoDelIndice(page);
  const acciones = await abrirAccionesDelLogotipo(page);
  for (const id of ["editar-logotipo", "reemplazar-archivo-logotipo", "cambiar-posicion-logotipo"])
    await expect(acciones.getByTestId(id)).toBeVisible();
  await expect(acciones.getByTestId("eliminar-logotipo")).toHaveCount(0);

  const puestos = page.locator(
    '[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]',
  );
  await expect(puestos).toHaveCount(1);
  const menu = await menuDelBordado(page);
  await menu.getByTestId("quitar-en-la-prenda").click();
  await expect(puestos).toHaveCount(0);
  await expect(page.getByTestId("deshacer-posicion")).toBeVisible();
  await page.getByTestId("deshacer-posicion").getByRole("button", { name: "Deshacer" }).click();
  await expect(puestos).toHaveCount(1);
});
