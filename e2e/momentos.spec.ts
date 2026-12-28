import { expect, test, type Page } from "@playwright/test";
import { abrirAltaClasica, entrar } from "./entrar";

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

/* LA FICHA ES EL HILO DEL PEDIDO («El pedido se cose», 4a657c1f, 2026-09-30):
 * la ficha viva de v35 (un <article> con «A nombre de») se volvió el hilo del
 * encabezado, «Lo que lleva el pedido». Vacío no se pinta (DEFINIDO 2026-10-28,
 * «Sin el recuadro "Aquí se irá cosiendo el pedido" en la portada»); con el
 * primer dato aparece y lo que falta se dice como hueco («Falta: …»). */
const hilo = (page: Page) => page.getByRole("navigation", { name: "Lo que lleva el pedido" });

async function primerDato(page: Page) {
  await bienvenida(page);
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo
  await page.getByPlaceholder(/nombre, empresa/i).fill("TALLER DIEGO");
  await page.keyboard.press("Enter");
}

test("la ficha está desde el primer dato y enseña lo que falta como huecos", async ({ page }) => {
  await primerDato(page);
  await expect(hilo(page)).toBeVisible();
  await expect(
    hilo(page)
      .getByText(/Falta: elegir prendas/i)
      .first(),
  ).toBeVisible();

  // Y lo que falta se dice en lenguaje de mostrador, no como error de sistema.
  await expect(page.getByText(/campo inválido|campo invalido|error:/i)).toHaveCount(0);
});

test("el dato capturado se ve escrito en la ficha, en su lugar", async ({ page }) => {
  await primerDato(page);
  await expect(hilo(page).getByRole("button", { name: /^Cliente: TALLER DIEGO/i })).toBeVisible();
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
      /* La ZONA DE TOQUE cuenta, no sólo el dibujo (2026-12-28): el interruptor
       * Touch/PC del pie se dibuja de 24 px y crece a 48 con un «::after»
       * absoluto (interruptor-de-uso.css), para no engordar el pie. */
      const tras = getComputedStyle(el, "::after");
      const extra =
        tras.content !== "none" && tras.position === "absolute"
          ? Math.max(0, -parseFloat(tras.top) || 0) + Math.max(0, -parseFloat(tras.bottom) || 0)
          : 0;
      if (r.height + extra < 43.5)
        fuera.push(
          `${el.tagName} "${(el.textContent ?? "").trim().slice(0, 30)}" ${r.height.toFixed(1)}px`,
        );
    }
    return fuera;
  });
  expect(chicos, `controles por debajo de 44 px: ${chicos.join(" | ")}`).toEqual([]);
});
