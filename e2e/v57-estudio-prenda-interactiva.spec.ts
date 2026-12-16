import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  elegirAlSoltar,
} from "./entrar";

/* v57 · LA PRENDA DEL ESTUDIO ES EL MAPA (Diego, 2026-10-20).
 *
 * En el Estudio de bordado, sobre la previsualización:
 *  - el clic derecho sobre un bordado abre su mini menú; «Quitar» lo quita
 *    con la misma regla que apagar su parte, y «Deshacer» lo devuelve;
 *  - cada posición libre, al acercarse, enseña «Agregar aquí» con el logotipo
 *    tomado, y tocarla lo pone ahí sin salir del estudio. */

test.beforeEach(() => test.slow());

async function alEstudioConLogoDelIndice(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
}

test("el punto libre agrega el logotipo ahí y la «×» lo quita con Deshacer", async ({ page }) => {
  await alEstudioConLogoDelIndice(page);
  const puestos = page.locator(
    '[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]',
  );
  await expect(puestos).toHaveCount(1);

  /* Sin «Agregar aquí» sobre la foto (Diego, 2026-10-23: nada encima de la
   * previsualización): el punto verde solo. */
  const libre = page.getByTestId("posicion-libre-en-la-prenda").first();
  const destino = await libre.getAttribute("data-posicion");
  await expect(libre).not.toContainText("Agregar aquí");
  await libre.click();
  /* Tocar pregunta igual que soltar (2026-12-04): «¿En cuál posición exacta?». */
  await elegirAlSoltar(page, null);
  await expect(puestos).toHaveCount(2);
  await expect(page.getByTestId("posicion-enfocada-en-la-prenda")).toHaveAttribute(
    "data-posicion",
    destino!,
  );

  /* La «×» del enfocado lo quita; «Deshacer» lo devuelve. */
  /* Clic derecho sobre el enfocado (2026-10-20): su mini menú lo quita. */
  await page.getByTestId("posicion-enfocada-en-la-prenda").click({ button: "right" });
  await page.getByTestId("menu-del-bordado").getByTestId("quitar-en-la-prenda").click();
  await expect(puestos).toHaveCount(1);
  await page.getByTestId("deshacer-posicion").getByRole("button", { name: "Deshacer" }).click();
  await expect(puestos).toHaveCount(2);
});
