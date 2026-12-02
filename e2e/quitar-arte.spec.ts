import { expect, test, type Locator, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  cruzarElMarcado,
  clienteNuevo,
  abrirTalla,
  confirmarBorrado,
  logotipoListo,
} from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* «NO ME DEJA ELIMINAR EL ARTE DEL CLIENTE PARA SUBIR OTRO».
 *
 * En los dos lugares donde entra un arte —/logotipo y la pregunta 3 del
 * pedido— se sube A, se quita con «Quitar este arte», se sube B y el
 * resultado tiene que ser el de B, con el pipeline corrido otra vez. */

test.beforeEach(() => {
  test.slow();
});

/* La placa de 240×180 de siempre, con figura adentro (`logo-de-prueba.ts`):
 * un rectángulo liso lo rechaza la compuerta «¿hay logo?». A y B se siguen
 * distinguiendo por el color de la placa. */
async function png(page: Page, color: string) {
  return pngDeLogo(page, { ancho: 600, alto: 600, x: 180, y: 200, w: 240, h: 180, color });
}

const archivo = (dataUrl: string, name: string) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
});

test("/logotipo: subir A, quitarlo, subir B y ver B", async ({ page }) => {
  await page.goto("/logotipo");
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
  const a = await png(page, "#c0392b");
  const b = await png(page, "#1f4fbf");

  await page.setInputFiles('input[type="file"]', archivo(a, "arte-a.png"));
  await expect(page.getByText("arte-a.png")).toBeVisible();
  await expect(logotipoListo(page)).toBeVisible({ timeout: 90_000 });

  await page.getByTestId("empezar-de-nuevo").click();
  /* Quitar el arte de /logotipo también pregunta (2026-10-16). */
  await confirmarBorrado(page);
  await expect(page.getByAltText("Logotipo recibido")).toHaveCount(0);
  await expect(logotipoListo(page)).toHaveCount(0);
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();

  await page.setInputFiles('input[type="file"]', archivo(b, "arte-b.png"));
  await expect(page.getByText("arte-b.png")).toBeVisible();
  await expect(page.getByText("arte-a.png")).toHaveCount(0);
  await expect(page.getByAltText("Logotipo recibido")).toHaveAttribute("src", /^data:/);
  const srcB = await page.getByAltText("Logotipo recibido").getAttribute("src");
  expect(srcB).not.toBe(a);
  await expect(logotipoListo(page)).toBeVisible({ timeout: 90_000 });
});

async function hastaElPaso3(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

const imagenDe = (r: Locator) =>
  r
    .getByTestId("tarjeta-del-logotipo-imagen")
    .or(r.getByAltText("Tu logotipo", { exact: true }))
    .first();
const quitarArte = (page: Page) =>
  page
    .getByTestId("resultado-quitar-arte")
    .or(page.getByTestId("tarjeta-del-logotipo").getByTestId("quitar-arte"))
    .first();

async function resultadoListo(page: Page) {
  const r = logotipoListo(page);
  await expect(r).toBeVisible({ timeout: 120_000 });
  return r;
}

test("pedido, paso 3: subir A, quitarlo, subir B y ver B", async ({ page }) => {
  await hastaElPaso3(page);
  const a = await png(page, "#c0392b");
  const b = await png(page, "#1f4fbf");

  await page.setInputFiles(ENTRADA, archivo(a, "arte-a.png"));
  const r1 = await resultadoListo(page);
  /* En el pedido, «¿Así está bien?» enseña UNA sola imagen, «Tu logotipo»
   * (DEFINIDO 2026-10-20 «4.1: una sola imagen y su fondo»): ya no hay panel
   * «La foto que subiste». Se compara esa imagen entre A y B. */
  /* UNA TARJETA POR LOGOTIPO (DEFINIDO 2026-12-01 noche): la imagen es la de
   * la tarjeta «Así quedó» y «Quitar este arte» vive pequeño dentro de ella. */
  const llegoA = await imagenDe(r1).getAttribute("src");

  /* El control está a la vista, con texto, en la tarjeta (o en el resultado). */
  await expect(quitarArte(page)).toBeVisible();
  await quitarArte(page).click();
  /* Un arte subido no se quita sin preguntar (2026-10-16). */
  await page.getByTestId("si-perder-logotipo").click();
  await expect(logotipoListo(page)).toHaveCount(0);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  await page.setInputFiles(ENTRADA, archivo(b, "arte-b.png"));
  const r2 = await resultadoListo(page);
  const llegoB = await imagenDe(r2).getAttribute("src");
  expect(llegoB).toBeTruthy();
  expect(llegoB).not.toBe(llegoA);

  /* Y desde la tarjeta del logotipo, el mismo archivo B otra vez también entra. */
  await quitarArte(page).click();
  await page.getByTestId("si-perder-logotipo").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, archivo(b, "arte-b.png"));
  await resultadoListo(page);
});
