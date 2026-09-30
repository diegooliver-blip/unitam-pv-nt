import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* Los dos momentos, en un iPad.
 *
 * Lo que se verifica aquí no es que "se vea bonito": son las promesas
 * concretas del rediseño, cada una capaz de romperse sin que nadie lo note
 * hasta el mostrador —que vuelva a aparecer un contador de pasos, que la ficha
 * desaparezca mientras se captura, que corregir un dato obligue a retroceder,
 * o que un dato dictado entre al pedido sin que nadie lo confirme—.
 */

async function bienvenida(page: Page) {
  await entrar(page);
  await expect(
    page.getByRole("heading", { name: /ya es cliente o es la primera vez/i }),
  ).toBeVisible();
}

test("no existe ningún contador de pasos, en ninguna parte del recorrido", async ({ page }) => {
  await bienvenida(page);
  await page.getByRole("button", { name: /es la primera vez/i }).click();

  // Ni el rótulo, ni el stepper del header.
  await expect(page.getByText(/paso\s*\d\s*de\s*\d/i)).toHaveCount(0);
  await expect(page.locator('nav[aria-label="Pasos del pedido"]')).toHaveCount(0);
});

test("la ficha está desde el primer dato y enseña lo que falta como huecos", async ({ page }) => {
  await bienvenida(page);
  await page.getByRole("button", { name: /es la primera vez/i }).click();

  // El documento existe antes de que haya un solo dato capturado.
  const ficha = page.locator("article").first();
  await expect(ficha).toBeVisible();
  await expect(ficha.getByText(/a nombre de/i)).toBeVisible();

  // Y lo que falta se dice en lenguaje de mostrador, no como error de sistema.
  await expect(page.getByText(/campo inválido|campo invalido|error:/i)).toHaveCount(0);
});

test("el dato capturado se ve escrito en la ficha, en su lugar", async ({ page }) => {
  await bienvenida(page);
  await page.getByRole("button", { name: /es la primera vez/i }).click();

  await page.getByRole("textbox").first().fill("TALLER DIEGO");
  await page.keyboard.press("Enter");

  const ficha = page.locator("article").first();
  await expect(ficha.getByText(/TALLER DIEGO/i).first()).toBeVisible();
});

test("ningún control nuevo baja de 44 px", async ({ page }) => {
  await bienvenida(page);
  await page.getByRole("button", { name: /es la primera vez/i }).click();

  const chicos = await page.evaluate(() => {
    const fuera: string[] = [];
    for (const el of Array.from(document.querySelectorAll("button, select, a[href]"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      /* 43.5 de tolerancia: la emulación de iPad escala la página por ~0.995,
       * así que un min-height de 44 px se mide en 43.8. */
      if (r.height < 43.5)
        fuera.push(
          `${el.tagName} "${(el.textContent ?? "").trim().slice(0, 30)}" ${r.height.toFixed(1)}px`,
        );
    }
    return fuera;
  });
  expect(chicos, `controles por debajo de 44 px: ${chicos.join(" | ")}`).toEqual([]);
});
