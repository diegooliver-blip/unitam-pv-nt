import { existsSync, readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { abrirTalla, altaRapida, cruzarElMarcado, entrar } from "./entrar";

/* v75 · EL ARREGLO DEL LOGOTIPO NUEVO Y EL EDITOR EN VIVO (Diego, 2026-10-29).
 *
 * Cada pedido de esa tanda, con su comprobación:
 *  1. «¿Así está bien?» trae el editor en vivo: un chip cambia el logotipo,
 *     «Deshacer» lo regresa idéntico y una frase escrita también lo cambia.
 *  2. El pop-up «Estudio de logotipos» ya no existe en ningún momento.
 *  3. «Agregar otro logotipo» funciona desde «¿Así está bien?» y desde el
 *     arreglo, y TODOS los botones de las dos pantallas reciben el toque (no
 *     los tapa nada: así fallaba el «+» en la tablet, bajo la barra fija).
 *  4. El arreglo enseña el logotipo COMPLETO y alejado, con el panel alto, el
 *     editor, «Antes / Ahora» y «Continuar con la imagen del cliente».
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
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "bimbo.jpeg",
    mimeType: "image/jpeg",
    buffer: readFileSync(BIMBO!),
  });
  const resultado = page.getByTestId("resultado-del-logotipo");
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

const srcDe = (img: Locator) => img.evaluate((i) => (i as HTMLImageElement).src);

test("«¿Así está bien?» con editor en vivo y sin el pop-up viejo", async ({ page }) => {
  test.skip(!BIMBO, "falta la foto de prueba (fuera de git)");
  test.setTimeout(300_000);
  const resultado = await alResultado(page);
  const editor = resultado.getByTestId("editor-en-vivo");
  await expect(editor).toBeVisible();

  /* En 1920×1080, la pantalla con su editor cabe sobre la barra de «Atrás». */
  const vista = page.viewportSize()!;
  if (vista.height >= 1000) {
    await resultado.scrollIntoViewIfNeeded();
    const R = (await resultado.boundingBox())!;
    const barra = (await page.locator(".estudio-acciones").boundingBox())!;
    expect(R.y + R.height).toBeLessThanOrEqual(barra.y + 2);
  }
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/asi-esta-bien.png` });
  const img = resultado.locator(".br-una__marco img");
  const s0 = await srcDe(img);
  /* Un ajuste que siempre cambia algo; «Mejorar luz» deja igual un logotipo
   * que ya está bien de luz (y lo dice). */
  await editor.getByTestId("editor-girar-derecha").click();
  await expect.poll(() => srcDe(img), { timeout: 15_000 }).not.toBe(s0);
  await editor.getByTestId("editor-deshacer").click();
  await expect.poll(() => srcDe(img), { timeout: 15_000 }).toBe(s0);
  await editor.getByTestId("editor-texto").fill("gíralo");
  await editor.getByTestId("editor-texto").press("Enter");
  await expect.poll(() => srcDe(img), { timeout: 15_000 }).not.toBe(s0);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/asi-esta-bien-editado.png` });
  await editor.getByTestId("editor-original").click();
  await expect.poll(() => srcDe(img), { timeout: 15_000 }).toBe(s0);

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
  await resultado.getByTestId("resultado-corregir").click();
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

  /* El editor cambia el arte en la vista y aparece «Antes / Ahora». */
  const s0 = await srcDe(lienzo.locator("img"));
  await arreglo.getByTestId("editor-girar-derecha").click();
  await expect.poll(() => srcDe(lienzo.locator("img")), { timeout: 15_000 }).not.toBe(s0);
  await expect(arreglo.getByTestId("arreglo-antes")).toBeVisible();
  await expect(arreglo.getByTestId("arreglo-guardar")).toHaveText(/Guardar cambios/);
  await arreglo.getByTestId("arreglo-antes").click();
  await expect.poll(() => srcDe(lienzo.locator("img"))).toBe(s0);
  await arreglo.getByTestId("arreglo-ahora").click();
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/arreglo.png` });

  await expect(arreglo.getByTestId("arreglo-imagen-del-cliente")).toBeVisible();
  expect(await tapados(arreglo), "botones tapados en el arreglo").toEqual([]);
  await expect(page.getByText("Estudio de logotipos")).toHaveCount(0);

  /* Guardar escribe y sale del arreglo. */
  await arreglo.getByTestId("arreglo-guardar").click();
  await expect(arreglo).toHaveCount(0, { timeout: 20_000 });
});

test("«Agregar otro logotipo» y «Continuar con la imagen del cliente» desde el arreglo", async ({
  page,
}) => {
  test.skip(!BIMBO, "falta la foto de prueba (fuera de git)");
  test.setTimeout(300_000);
  const resultado = await alResultado(page);
  await resultado.getByTestId("resultado-corregir").click();
  const arreglo = page.getByTestId("estudio-de-arreglo");
  await arreglo.getByTestId("arreglo-agregar-otro").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  /* De regreso al primero: su pestaña abre su arreglo. */
  await page.getByText("Arte del cliente").first().click();
  await expect(arreglo).toBeVisible({ timeout: 15_000 });
  await arreglo.getByTestId("arreglo-imagen-del-cliente").click();
  await expect(arreglo).toHaveCount(0, { timeout: 20_000 });
});
