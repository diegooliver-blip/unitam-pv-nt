import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  clienteNuevo,
  abrirTalla,
  aceptarRecodificacionSiAparece,
  botonUsarLogotipo,
  cruzarLosHilos,
  confirmarPosicionPocoUsada,
} from "./entrar";

/* v119 · EL ESTUDIO CON EL DEDO (Diego, 2026-12-16: «lo que hacía con clic
 * derecho en la previsualización ya no lo puedo usar»). Pantalla táctil de
 * Windows a 1920×1080:
 *  - mantener presionado un punto verde abre sus subposiciones, el anillo se ve
 *    mientras se mantiene, y el `contextmenu` que Chrome en Windows manda AL
 *    LEVANTAR el dedo (cae sobre el velo) ya no cierra el menú;
 *  - tocar un bordado ya puesto abre su menú y «Quitar» lo quita. */

test.use({ hasTouch: true, viewport: { width: 1920, height: 1080 } });

const dedo = { pointerType: "touch", pointerId: 7, isPrimary: true, button: 0, bubbles: true };

/** Un dedo que baja sobre `l` y se queda quieto `ms`. No lo levanta. */
async function mantener(page: Page, l: Locator, ms: number) {
  const b = (await l.boundingBox())!;
  const en = { clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 };
  await l.dispatchEvent("pointerdown", { ...dedo, ...en, buttons: 1 });
  await page.waitForTimeout(ms);
  return en;
}

async function alEstudioConLogotipo(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("CAMISA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();

  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) {
    await seguir.click();
    await cruzarLosHilos(page);
  } else if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(page.getByTestId("posicion-libre-en-la-prenda").first()).toBeVisible({
    timeout: 15_000,
  });
}

async function dentroDeLaPantalla(page: Page, menu: Locator) {
  const b = (await menu.boundingBox())!;
  const v = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(v.width);
  expect(b.y + b.height).toBeLessThanOrEqual(v.height);
}

test("con el dedo: mantener un punto abre sus subposiciones y tocar un bordado puesto lo deja quitar", async ({
  page,
}) => {
  test.slow();
  await alEstudioConLogotipo(page);
  const menu = page.getByTestId("menu-del-punto");
  const punto = page.getByTestId("posicion-libre-en-la-prenda").first();
  const parte = await punto.getAttribute("data-posicion");
  expect(parte).toBeTruthy();

  /* 1 · Un toque corto NO es presión larga: a los 200 ms se ve el anillo y no
   * hay menú; moverse más de 12 px la cancela. */
  const en = await mantener(page, punto, 200);
  await expect(page.locator(".presion-anillo")).toHaveCount(1);
  await expect(menu).toHaveCount(0);
  await punto.dispatchEvent("pointermove", {
    ...dedo,
    buttons: 1,
    clientX: en.clientX + 30,
    clientY: en.clientY,
  });
  await expect(page.locator(".presion-anillo")).toHaveCount(0);
  await page.waitForTimeout(500);
  await expect(menu).toHaveCount(0);
  await punto.dispatchEvent("pointerup", { ...dedo, ...en });

  /* 2 · Mantener ~450 ms abre el menú del punto, con el dedo todavía abajo. */
  const quieto = await mantener(page, punto, 650);
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute("data-parte", parte!);
  await expect(page.locator(".presion-anillo")).toHaveCount(0);
  await dentroDeLaPantalla(page, menu);

  /* 3 · Windows táctil: al levantar el dedo llega el `contextmenu` sobre el
   * velo. Era lo que cerraba el menú recién abierto. */
  await punto.dispatchEvent("pointerup", { ...dedo, ...quieto });
  await page.locator(".estudio-ctx-velo").dispatchEvent("contextmenu", {
    ...quieto,
    button: 0,
    bubbles: true,
    cancelable: true,
  });
  await page.waitForTimeout(150);
  await expect(menu).toBeVisible();
  const renglones = menu.getByTestId("menu-del-punto-renglon");
  expect(await renglones.count()).toBeGreaterThan(0);

  /* 4 · Pasado el eco, tocar fuera sí lo cierra; y Escape también. */
  await page.waitForTimeout(800);
  await page.touchscreen.tap(4, 4);
  await expect(menu).toHaveCount(0);
  const otra = await mantener(page, punto, 650);
  await punto.dispatchEvent("pointerup", { ...dedo, ...otra });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  /* 5 · Mantener otra vez y escoger la subposición más usada: queda puesta. */
  const tercera = await mantener(page, punto, 650);
  await punto.dispatchEvent("pointerup", { ...dedo, ...tercera });
  await expect(menu).toBeVisible();
  await renglones.first().click();
  await confirmarPosicionPocoUsada(page);
  await expect(menu).toHaveCount(0);
  const marca = page.locator('.prenda-marca[data-se-mueve="si"]').first();
  await expect(marca).toBeVisible({ timeout: 10_000 });
  /* El acercamiento al colocar regresa solo a la prenda completa. */
  await page.waitForTimeout(2600);

  /* 6 · TOCAR el bordado puesto abre su menú (el del clic derecho), anclado y
   * dentro de la pantalla, con «Quitar». */
  await marca.tap();
  await expect(menu).toBeVisible();
  await dentroDeLaPantalla(page, menu);
  const quitar = menu.getByTestId("quitar-en-la-prenda");
  await expect(quitar).toBeVisible();
  const alto = await quitar.evaluate((b) => b.getBoundingClientRect().height);
  expect(alto).toBeGreaterThanOrEqual(44);

  /* 7 · «Quitar» lo quita de esa posición. */
  await quitar.tap();
  await expect(menu).toHaveCount(0);
  await expect(page.locator('.prenda-marca[data-se-mueve="si"]')).toHaveCount(0);
});

test("con ratón nada cambia: el clic sobre un bordado puesto sólo lo enfoca y el clic derecho abre su menú", async ({
  page,
}) => {
  test.slow();
  await alEstudioConLogotipo(page);
  const menu = page.getByTestId("menu-del-punto");
  const punto = page.getByTestId("posicion-libre-en-la-prenda").first();
  await punto.click({ button: "right" });
  await expect(menu).toBeVisible();
  await menu.getByTestId("menu-del-punto-renglon").first().click();
  await confirmarPosicionPocoUsada(page);
  await expect(menu).toHaveCount(0);
  const marca = page.locator('.prenda-marca[data-se-mueve="si"]').first();
  await expect(marca).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(2600);

  await marca.click();
  await page.waitForTimeout(300);
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId("menu-del-bordado")).toHaveCount(0);

  await marca.click({ button: "right" });
  await expect(menu.or(page.getByTestId("menu-del-bordado")).first()).toBeVisible();
  await expect(page.getByTestId("quitar-en-la-prenda")).toBeVisible();
});
