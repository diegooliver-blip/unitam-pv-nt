import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* LA SECCIÓN DE HILOS, ENGANCHADA (pedido de Diego, 2026-10-07).
 *
 * En /logotipo: subir → resultado → elegir la imagen → «Continuar» abre la
 * sección de hilos (ya con los hilos que el sistema leyó) → su «Continuar»
 * lleva a la mesa. La mesa ya no trae «De qué color va»: los hilos sólo se
 * eligen en la sección. Y el alta sale de ese mapa. */

async function capturar(page: Page, nombre: string) {
  await page.screenshot({ path: test.info().outputPath(`${nombre}.png`), fullPage: false });
}

test("/logotipo: resultado → hilos → mesa, y el alta lleva los hilos", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/logotipo");
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();

  const png = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 150,
    w: 300,
    h: 300,
    color: "#1979c3",
  });
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });

  const resultado = page.getByTestId("resultado-del-logotipo");
  await expect(resultado).toBeVisible({ timeout: 90_000 });
  const dejamos = page.getByTestId("elegir-imagen-dejamos");
  if (await dejamos.isVisible()) await dejamos.click();
  await capturar(page, "1-resultado-antes");

  await page.getByTestId("resultado-seguir").click();
  const seccion = page.getByTestId("seccion-hilos");
  await expect(seccion).toBeVisible();
  await expect(resultado).toHaveCount(0);
  /* Los hilos llegan identificados: el contador no arranca en cero. */
  await expect(page.getByTestId("hilos-contador")).not.toHaveText(/^0\//, { timeout: 30_000 });
  const contador = (await page.getByTestId("hilos-contador").textContent())!.trim();
  const hilos = Number(contador.split("/")[0]);
  expect(hilos).toBeGreaterThan(0);
  await capturar(page, "2-seccion-de-hilos");

  /* «Volver» regresa al resultado; «Continuar» de nuevo abre los hilos. */
  await page.getByTestId("hilos-volver").click();
  await expect(resultado).toBeVisible();
  await page.getByTestId("resultado-seguir").click();
  await expect(seccion).toBeVisible();

  await page.getByTestId("hilos-continuar").click();
  await expect(page.getByRole("heading", { name: /¿Cómo queda bordado\?/ })).toBeVisible();
  await expect(seccion).toHaveCount(0);
  /* La mesa ya no elige hilos. */
  await expect(page.getByText("De qué color va", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("leer-colores")).toHaveCount(0);

  /* El alta sale del mapa: «Hilos» trae los mismos que la sección. */
  const alta = page.getByTestId("envio-al-sistema");
  await expect(alta).toBeVisible({ timeout: 30_000 });
  const dato = alta.locator("div", { has: page.locator("dt", { hasText: /^Hilos$/ }) });
  await expect(dato.locator("dd")).toHaveText(String(hilos));
  await alta.scrollIntoViewIfNeeded();
  await capturar(page, "3-mesa-con-el-alta");
});
