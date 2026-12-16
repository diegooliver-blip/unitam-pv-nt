import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  aceptarLogotipo,
  logotipoListo,
  personalizarDelCarrito,
} from "./entrar";

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

/* v73 · LO QUE NO TIENE FOTO TAMBIÉN SE VENDE (Diego, 2026-11-06: «no sale nada
 * en el catálogo si busco DRY o FORTLAUDER … son de lo que MÁS se vende»).
 * Los modelos sin foto vuelven al catálogo con «Foto pendiente»
 * (`ESCONDER_SIN_FOTO = false`) y se pueden bordar y llevar a la hoja. */

test.beforeEach(async ({ page }) => {
  await cruzarElMarcado(page);
});

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

test("DRY y Fort Lauder se encuentran en el buscador", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE SIN FOTO");
  for (const q of ["DRY", "FORT LAUDER", "PLCSCCHD"]) {
    await buscador(page).fill(q);
    await page.waitForTimeout(700);
    await expect(page.locator("ul.grid > li button").first()).toBeVisible();
  }
  /* Desde la tanda de fotos del 2026-12-11 las DRY y Fort Lauder de la primera
   * página ya traen foto (con foto van primero): «Foto pendiente» se comprueba
   * con un modelo que sigue sin ella, que se ofrece igual. */
  await buscador(page).fill("MANDIL DE COCINERO");
  await page.waitForTimeout(700);
  await expect(page.locator("ul.grid > li button").first()).toBeVisible();
  await expect(page.getByText("Foto pendiente").first()).toBeVisible();
});

test("una DRY sin foto se borda y llega a la hoja", async ({ page }) => {
  test.slow();
  page.on("dialog", (d) => void d.accept());
  await clienteNuevo(page, "CLIENTE DRY");
  await alCarrito(page, "PLCSCCHD1010C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo-unitam.png",
    mimeType: "image/png",
    buffer: readFileSync("public/logo-unitam.png"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await aceptarLogotipo(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByTestId("abrir-pedido").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByTestId("hoja-del-pedido")).toBeVisible();
  await expect(page.getByTestId("hoja-del-pedido")).toContainText(/DRY ACTION/i);
});
