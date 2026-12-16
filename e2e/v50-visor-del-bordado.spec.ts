import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
  tocarPunto,
  botonUsarLogotipo,
} from "./entrar";

/* v50 · EL VISOR DEL BORDADO (Diego, 2026-10-16): «no puedo escoger el botón
 * de zoom ni ver los logotipos de cerca más libremente».
 *
 * Causa: el visor era una columna fija centrada en una capa sin scroll; con
 * menos alto útil que ~830 px, el «+» quedaba fuera de la pantalla. Ahora es a
 * pantalla completa y los controles flotan dentro de la escena.
 *
 * Camino de Diego: carrito → bordado → 4.1 → 4.2 → 4.3 → «Generar» → tocar la
 * prenda. Se prueba a 1920×1080 y en un alto corto (barra del navegador y
 * escala de Windows): el «+» tiene que estar dentro de la pantalla. */

test.beforeEach(() => {
  test.slow();
});

async function hastaElModelado(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6341C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await page.getByTestId("logotipo-para-asignar").first().click();
  /* Una de pecho (frente): la espalda, primera de la lista, abre el visor atrás. */
  /* La botonera de posiciones se fue (24-nov, orden 9): el punto verde. */
  await tocarPunto(page, "Pecho izquierdo");
  await page.getByTestId("continuar-posiciones").click();
  await page.getByTestId("generar-bordado").click();
  await expect(page.getByTestId("render-de-prenda").first()).toBeVisible();
}

test("visor del bordado: abre a pantalla completa, acerca, mueve y cierra", async ({
  page,
}, info) => {
  await hastaElModelado(page);
  /* El primer botón de la tarjeta hoy es «Eliminar … del pedido»: el visor lo
   * abre el botón de la prenda («Ver … en 4 vistas»). */
  await page
    .getByTestId("render-de-prenda")
    .first()
    .getByRole("button", { name: /en 4 vistas/i })
    .click();
  const visor = page.getByTestId("visor-de-vistas");
  await expect(visor).toBeVisible();
  await expect(visor).toHaveAttribute("data-escala", "1.00");
  /* Ocupa la pantalla. */
  const caja = (await visor.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(caja.width).toBeGreaterThanOrEqual(vp.width - 1);
  expect(caja.height).toBeGreaterThanOrEqual(vp.height - 1);
  await page.screenshot({ path: info.outputPath(`v50-visor-1x-${info.project.name}.png`) });

  /* El «+» se toca (tap real) y acerca al bordado. */
  const mas = visor.getByRole("button", { name: "Acercar al bordado" });
  await mas.tap();
  await mas.tap();
  await expect(visor).not.toHaveAttribute("data-escala", "1.00");
  const escala = Number(await visor.getAttribute("data-escala"));
  expect(escala).toBeGreaterThanOrEqual(2.9);
  await expect(visor.getByTestId("visor-escala")).toHaveText(/\d+ %/);
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath(`v50-visor-300-${info.project.name}.png`) });

  /* Rueda: acerca más; arrastrar con zoom mueve, no gira la prenda. */
  const escena = visor.locator(".visor-vistas__escena");
  const e = (await escena.boundingBox())!;
  await page.mouse.move(e.x + e.width / 2, e.y + e.height / 2);
  /* Ctrl+rueda acerca; la rueda sola baja la página (DEFINIDO 2026-12-01). */
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await expect
    .poll(async () => Number(await visor.getAttribute("data-escala")))
    .toBeGreaterThan(escala);
  await page.mouse.down();
  await page.mouse.move(e.x + e.width / 2 - 200, e.y + e.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(visor).toHaveAttribute("data-vista", "Frente");

  /* Restablecer regresa a la prenda completa. */
  await visor.getByRole("button", { name: /Restablecer/ }).tap();
  await expect(visor).toHaveAttribute("data-escala", "1.00");

  /* Esc cierra. */
  await page.keyboard.press("Escape");
  await expect(visor).toHaveCount(0);
});

test("visor del bordado: en un alto corto el «+» sigue dentro de la pantalla", async ({ page }) => {
  await hastaElModelado(page);
  await page.setViewportSize({ width: 1280, height: 620 });
  /* El primer botón de la tarjeta hoy es «Eliminar … del pedido»: el visor lo
   * abre el botón de la prenda («Ver … en 4 vistas»). */
  await page
    .getByTestId("render-de-prenda")
    .first()
    .getByRole("button", { name: /en 4 vistas/i })
    .click();
  const visor = page.getByTestId("visor-de-vistas");
  const mas = visor.getByRole("button", { name: "Acercar al bordado" });
  const b = (await mas.boundingBox())!;
  expect(b.y + b.height).toBeLessThanOrEqual(620);
  await mas.tap();
  await expect(visor).not.toHaveAttribute("data-escala", "1.00");
  await visor.getByRole("button", { name: "Cerrar visor" }).tap();
  await expect(visor).toHaveCount(0);
});
