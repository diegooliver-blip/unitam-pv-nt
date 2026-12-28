import { existsSync, readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  abrirTalla,
  altaRapida,
  cruzarElMarcado,
  entrar,
  logotipoListo,
  botonCorregirLogotipo,
} from "./entrar";

/* v75 · EL ARREGLO DEL LOGOTIPO NUEVO Y EL EDITOR EN VIVO (Diego, 2026-10-29).
 *
 * Cada pedido de esa tanda, con su comprobación:
 *  1. (2026-11-13) «¿Así está bien?» YA NO trae el editor en vivo ni los
 *     fondos: Diego pidió quitarlo y llevar Transparente · Claro · Oscuro al
 *     estudio de los hilos. Antes: un chip cambiaba el logotipo.
 *  2. El pop-up «Estudio de logotipos» ya no existe en ningún momento.
 *  3. «Agregar otro logotipo» funciona desde «¿Así está bien?» y desde el
 *     arreglo, y TODOS los botones de las dos pantallas reciben el toque (no
 *     los tapa nada: así fallaba el «+» en la tablet, bajo la barra fija).
 *  4. El arreglo enseña el logotipo COMPLETO y alejado, con el panel alto,
 *     «Hilos y fondo» y «Continuar con la imagen del cliente» (sin editor
 *     desde el 2026-11-13).
 * Corre en 1920×1080 y en iPad. La foto vive fuera de git: sin ella, se salta. */

test.beforeEach(({ page }) => cruzarElMarcado(page));
/** Capturas para revisar a ojo, sólo si se pide (`CAPTURAS_DIR`). */
const CAPTURAS = process.env["CAPTURAS_DIR"];

const BIMBO = [
  "C:/Users/SISTEMAS 11/Pictures/IMAGENES ESCANEO DE PRENDAS VERSION DEMO/bimbo_logo.jpg",
].find((p) => existsSync(p));

async function alResultado(page: Page) {
  await entrar(page);
  await altaRapida(page, "CLIENTE ARREGLO NUEVO");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("PLCSTPCJ6301C");
  await page.locator(`img[src*='/prendas/PLCSTPCJ6301C']`).first().click();
  await (await abrirTalla(page, "CH")).fill("2");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "bimbo.jpeg",
    mimeType: "image/jpeg",
    buffer: readFileSync(BIMBO!),
  });
  const resultado = logotipoListo(page);
  await expect(resultado).toBeVisible({ timeout: 120_000 });
  return resultado;
}

/** Los botones visibles de `zona` que NO reciben el toque. Es la prueba del
 *  toque de Playwright (`trial`): desplaza como una persona y exige que el
 *  punto le llegue AL BOTÓN y no a otra cosa encima (barra fija, cabecera,
 *  adorno). Así fallaba el «+» de «Agregar otro logotipo» en la tablet. */
async function tapados(zona: Locator): Promise<string[]> {
  const malos: string[] = [];
  for (const b of await zona.locator("button").elementHandles()) {
    if (!(await b.isVisible()) || (await b.isDisabled())) continue;
    try {
      await b.click({ trial: true, timeout: 4_000 });
    } catch (e) {
      const por = String(e).match(
        /(intercepts pointer events|not stable|outside of the viewport|not visible)/,
      );
      malos.push(
        `${(await b.getAttribute("data-testid")) ?? (await b.innerText()).trim().slice(0, 30)} (${por?.[1] ?? String(e).slice(0, 80)})`,
      );
    }
  }
  return malos;
}

test("«¿Así está bien?» sin editor en vivo ni fondos, y sin el pop-up viejo", async ({ page }) => {
  test.skip(!BIMBO, "falta la foto de prueba (fuera de git)");
  test.setTimeout(300_000);
  const resultado = await alResultado(page);
  /* Diego, 2026-11-13: «quita el EDITOR EN VIVO y las opciones de
   * transparente, claro y oscuro, ponlas en la sección del estudio de los
   * hilos». */
  await expect(resultado.getByTestId("editor-en-vivo")).toHaveCount(0);
  await expect(resultado.locator('[data-testid^="fondo-"]')).toHaveCount(0);

  /* En 1920×1080, la pantalla cabe sobre la barra de «Atrás». */
  const vista = page.viewportSize()!;
  if (vista.height >= 1000) {
    await resultado.scrollIntoViewIfNeeded();
    const R = (await resultado.boundingBox())!;
    const barra = (await page.locator(".estudio-acciones").boundingBox())!;
    expect(R.y + R.height).toBeLessThanOrEqual(barra.y + 2);
  }
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/asi-esta-bien.png` });

  expect(await tapados(resultado), "botones tapados en «¿Así está bien?»").toEqual([]);
  await expect(page.getByText("Estudio de logotipos")).toHaveCount(0);

  /* El «+» de siempre recibe el toque: la barra fija ya no lo tapa. */
  const mas = page.getByTestId("otro-logotipo").getByTestId("agregar-otro-logotipo");
  await mas.click({ trial: true, timeout: 5_000 });
  await mas.click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
});

test("el arreglo nuevo: logotipo completo, panel alto, editor y sus acciones", async ({ page }) => {
  test.skip(!BIMBO, "falta la foto de prueba (fuera de git)");
  test.setTimeout(300_000);
  const resultado = await alResultado(page);
  await botonCorregirLogotipo(resultado).click();
  const arreglo = page.getByTestId("estudio-de-arreglo");
  await expect(arreglo).toBeVisible();

  /* Completo y alejado: la imagen cabe entera dentro del lienzo, con aire. */
  const lienzo = arreglo.getByTestId("arreglo-vista");
  await expect(lienzo).toHaveAttribute("data-escala", "0.82");
  const L = (await lienzo.boundingBox())!;
  const I = (await lienzo.locator("img").boundingBox())!;
  expect(I.x).toBeGreaterThan(L.x);
  expect(I.y).toBeGreaterThan(L.y);
  expect(I.x + I.width).toBeLessThan(L.x + L.width);
  expect(I.y + I.height).toBeLessThan(L.y + L.height);
  expect(Math.max(I.width / L.width, I.height / L.height)).toBeLessThan(0.8);
  /* Cabe entero bajo la cabecera fija: nada del panel queda escondido. */
  /* En la tablet se desplaza (el panel es angosto); ahí manda que ningún
   * botón quede tapado, abajo. */
  const vista = page.viewportSize()!;
  if (vista.height >= 1000)
    expect((await arreglo.boundingBox())!.height).toBeLessThanOrEqual(vista.height - 100);
  /* El panel alto: al menos tan alto como el lienzo. */
  const P = (await arreglo.locator(".arreglo__panel").boundingBox())!;
  expect(P.height).toBeGreaterThanOrEqual(L.height - 2);

  await arreglo.getByTestId("arreglo-alejar").click();
  await expect(lienzo).toHaveAttribute("data-escala", "0.65");

  /* Sin editor en vivo ni fondos (2026-11-13): «Hilos y fondo» abre el
   * estudio de los hilos, que es donde se elige el fondo. */
  await expect(arreglo.getByTestId("editor-en-vivo")).toHaveCount(0);
  await expect(arreglo.locator('[data-testid^="arreglo-fondo-"]')).toHaveCount(0);
  await expect(arreglo.getByTestId("arreglo-hilos-y-fondo")).toBeEnabled();
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/arreglo.png` });

  await expect(arreglo.getByTestId("arreglo-imagen-del-cliente")).toBeVisible();
  expect(await tapados(arreglo), "botones tapados en el arreglo").toEqual([]);
  await expect(page.getByText("Estudio de logotipos")).toHaveCount(0);

  /* «Continuar» guarda y sale del arreglo (C44). */
  await arreglo.getByTestId("arreglo-continuar").click();
  await expect(arreglo).toHaveCount(0, { timeout: 20_000 });
});

test("«Agregar otro logotipo» y «Continuar con la imagen del cliente» desde el arreglo", async ({
  page,
}) => {
  test.skip(!BIMBO, "falta la foto de prueba (fuera de git)");
  test.setTimeout(300_000);
  const resultado = await alResultado(page);
  await botonCorregirLogotipo(resultado).click();
  const arreglo = page.getByTestId("estudio-de-arreglo");
  await arreglo.getByTestId("arreglo-agregar-otro").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  /* De regreso al primero: su pestaña abre su arreglo. */
  await page.getByText("Arte del cliente").first().click();
  await expect(arreglo).toBeVisible({ timeout: 15_000 });
  await arreglo.getByTestId("arreglo-imagen-del-cliente").click();
  /* C44 (TANDA 2, gana sobre lo de antes): usar la imagen del cliente se queda
   * en el arreglo; sólo «Continuar» avanza. */
  await page.waitForTimeout(800);
  await expect(arreglo).toBeVisible();
  await arreglo.getByTestId("arreglo-continuar").click();
  await expect(arreglo).toHaveCount(0, { timeout: 20_000 });
});
