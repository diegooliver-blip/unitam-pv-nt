import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  compuertaPendiente,
  cruzarElMarcado,
  elegirLogotipo,
  sinCompuertaPorOmision,
} from "./entrar";

/* v72 · LA COMPUERTA «LOGOTIPO · TEXTO» NO TAPA LOS CAMINOS DEL LOGOTIPO
 * (revisión 2026-11-14). Sin el manejador `compuertaPorOmision`: lo que se ve
 * es lo que vería quien atiende.
 *  - «Agregar otro logotipo» entra como Logotipo: sale «el QR sigue
 *    escuchando» (DEFINIDO 2026-10-26), no la pregunta otra vez.
 *  - «Personalizar esta prenda» abre el estudio con el logotipo ya elegido,
 *    sin la compuerta encima. */

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

async function arteDePrueba(page: Page) {
  const d = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color: "#c0392b",
  });
  return {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(d.split(",")[1]!, "base64"),
  };
}

async function conUnLogotipo(page: Page, nombre: string) {
  await clienteNuevo(page, nombre);
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await expect(page.getByTestId("que-va-en-la-posicion")).toBeVisible({ timeout: 15_000 });
  await elegirLogotipo(page);
  await page.setInputFiles(
    '[data-testid="de-donde-sale"] input[type="file"]',
    await arteDePrueba(page),
  );
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
}

test("«Agregar otro logotipo» no vuelve a preguntar Logotipo · Texto", async ({ page }) => {
  await conUnLogotipo(page, "CLIENTE OTRO SIN COMPUERTA");
  const otro = page.getByTestId("agregar-otro-logotipo").first();
  await expect(otro).toBeVisible({ timeout: 15_000 });
  await otro.click();
  await expect(compuertaPendiente(page)).toHaveCount(0);
  await expect(page.getByTestId("que-va-logotipo")).toHaveAttribute("aria-pressed", "true");
});

test("«Personalizar esta prenda» abre el estudio sin la compuerta encima", async ({ page }) => {
  await conUnLogotipo(page, "CLIENTE PERSONALIZAR SIN COMPUERTA");
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();
  await ventana.getByTestId("subpaso-ir-logotipo").click();
  await expect(compuertaPendiente(page)).toHaveCount(0);
});
