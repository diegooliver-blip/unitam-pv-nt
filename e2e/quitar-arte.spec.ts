import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* «NO ME DEJA ELIMINAR EL ARTE DEL CLIENTE PARA SUBIR OTRO».
 *
 * En los dos lugares donde entra un arte —/logotipo y la pregunta 3 del
 * pedido— se sube A, se quita con «Quitar este arte», se sube B y el
 * resultado tiene que ser el de B, con el pipeline corrido otra vez. */

test.beforeEach(() => {
  test.slow();
});

async function png(page: Page, color: string) {
  return page.evaluate((c) => {
    const k = document.createElement("canvas");
    k.width = 600;
    k.height = 600;
    const x = k.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 600);
    x.fillStyle = c;
    x.fillRect(180, 200, 240, 180);
    return k.toDataURL("image/png");
  }, color);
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
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 90_000 });

  await page.getByTestId("empezar-de-nuevo").click();
  await expect(page.getByAltText("Logotipo recibido")).toHaveCount(0);
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();

  await page.setInputFiles('input[type="file"]', archivo(b, "arte-b.png"));
  await expect(page.getByText("arte-b.png")).toBeVisible();
  await expect(page.getByText("arte-a.png")).toHaveCount(0);
  await expect(page.getByAltText("Logotipo recibido")).toHaveAttribute("src", /^data:/);
  const srcB = await page.getByAltText("Logotipo recibido").getAttribute("src");
  expect(srcB).not.toBe(a);
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 90_000 });
});

async function hastaElPaso3(page: Page) {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("1");
  await page.getByRole("button", { name: "Personalizar", exact: true }).click();
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

async function resultadoListo(page: Page) {
  const r = page.getByTestId("resultado-del-logotipo");
  await expect(r).toBeVisible({ timeout: 120_000 });
  return r;
}

test("pedido, paso 3: subir A, quitarlo, subir B y ver B", async ({ page }) => {
  await hastaElPaso3(page);
  const a = await png(page, "#c0392b");
  const b = await png(page, "#1f4fbf");

  await page.setInputFiles(ENTRADA, archivo(a, "arte-a.png"));
  const r1 = await resultadoListo(page);
  const llegoA = await r1.getByAltText("La foto que subiste").getAttribute("src");

  /* El control está a la vista, con texto, en el resultado y en la tarjeta. */
  await expect(page.getByTestId("resultado-quitar-arte")).toBeVisible();
  await page.getByTestId("resultado-quitar-arte").click();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  await page.setInputFiles(ENTRADA, archivo(b, "arte-b.png"));
  const r2 = await resultadoListo(page);
  const llegoB = await r2.getByAltText("La foto que subiste").getAttribute("src");
  expect(llegoB).toBeTruthy();
  expect(llegoB).not.toBe(llegoA);

  /* Y desde la tarjeta del logotipo, el mismo archivo B otra vez también entra. */
  await page.getByTestId("quitar-arte").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, archivo(b, "arte-b.png"));
  await resultadoListo(page);
});
