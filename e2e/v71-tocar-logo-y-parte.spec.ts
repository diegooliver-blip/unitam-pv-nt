import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  elegirAlSoltar,
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  marcarDesdeElCarrito,
  botonUsarLogotipo,
  logotipoListo,
} from "./entrar";

/* v71 · TOCAR UN LOGOTIPO DE LA TIRA LO TOMA, Y LA PARTE QUE SE TOQUE DESPUÉS
 * ES PARA ESE LOGOTIPO (producción, 2026-10-27, dos veces).
 *
 * Con dos logotipos «sin posición», tocar el 1 y luego Pecho izquierdo dejaba
 * al 1 sin posición y ponía al 2 en Pecho izquierdo, tomado: el logotipo
 * «saltaba» al lugar equivocado. Variante: con el 2 ya en Pecho izquierdo y
 * tomado, tocar el 1 y Pecho derecho mudaba al 2 a Pecho derecho. */

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

async function subir(page: Page, color: string, nombre: string) {
  const dataUrl = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color,
  });
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: nombre,
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
}

async function dosLogotiposSinPosicion(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "polo", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await subir(page, "#c0392b", "logo-1.png");
  await page.getByTestId("otro-logotipo").getByTestId("agregar-otro-logotipo").click();
  await subir(page, "#1f4fbf", "logo-2.png");
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] lleva directo al estudio; los hilos
   * sólo salen si la pantalla aún los ofrece. */
  if (await seguir.isVisible()) {
    await seguir.click();
    const hayHilos = await hilos
      .waitFor({ state: "visible", timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (hayHilos) {
      await expect(hilos).toBeEnabled({ timeout: 15_000 });
      await hilos.click();
    }
  } else if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  const logos = page.getByTestId("logotipo-para-asignar");
  await expect(logos).toHaveCount(2);
  for (const k of [0, 1]) {
    await expect(logos.nth(k)).not.toHaveAttribute("data-seleccionado", "si");
    await expect(logos.nth(k)).toContainText(/Sin posici/);
  }
  return logos;
}

test("tocar el logotipo 1 y Pecho izquierdo pone al 1, no al 2", async ({ page }) => {
  test.setTimeout(420_000);
  const logos = await dosLogotiposSinPosicion(page);
  await logos.nth(0).click();
  await expect(logos.nth(0)).toHaveAttribute("data-seleccionado", "si");
  await page.locator('[data-punto-parte="Pecho izquierdo"]').first().click();
  /* Tocar pregunta la posición exacta, igual que soltar (Diego, 2026-12-04). */
  await elegirAlSoltar(page, "Pecho izquierdo");
  await expect(logos).toHaveCount(2);
  await expect(logos.nth(0)).toContainText(/En Pecho izquierdo/);
  await expect(logos.nth(0)).toHaveAttribute("data-seleccionado", "si");
  await expect(logos.nth(1)).toContainText(/Sin posici/);
  await expect(logos.nth(1)).not.toHaveAttribute("data-seleccionado", "si");
});

test("con el 2 en Pecho izquierdo, tocar el 1 lo toma y Pecho derecho es para el 1", async ({
  page,
}) => {
  test.setTimeout(420_000);
  const logos = await dosLogotiposSinPosicion(page);
  await logos.nth(1).click();
  await expect(logos.nth(1)).toHaveAttribute("data-seleccionado", "si");
  await page.locator('[data-punto-parte="Pecho izquierdo"]').first().click();
  /* Tocar pregunta la posición exacta, igual que soltar (Diego, 2026-12-04). */
  await elegirAlSoltar(page, "Pecho izquierdo");
  await expect(logos.nth(1)).toContainText(/En Pecho izquierdo/);
  await expect(logos.nth(0)).toContainText(/Sin posici/);

  await logos.nth(0).click();
  await expect(logos.nth(0)).toHaveAttribute("data-seleccionado", "si");
  await expect(logos.nth(1)).not.toHaveAttribute("data-seleccionado", "si");
  await expect(logos.nth(0)).toContainText(/Sin posici/);
  await page.locator('[data-punto-parte="Pecho derecho"]').first().click();
  await elegirAlSoltar(page, "Pecho derecho");
  await expect(logos).toHaveCount(2);
  await expect(logos.nth(0)).toContainText(/En Pecho derecho/);
  await expect(logos.nth(1)).toContainText(/En Pecho izquierdo/);
  await expect(logos.nth(1)).not.toContainText(/Pecho derecho/);
});
