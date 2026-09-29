import { expect, test, type Page } from "@playwright/test";
import { entrar, abrirTalla } from "./entrar";

/* «QUITAR ESTE ARTE» QUITA EL ARTE DE TODO EL PEDIDO.
 *
 * EL DEFECTO, reportado desde mostrador: «el botón de quitar este arte NO
 * elimina el arte». Con dos prendas, el arte subido en una se copiaba a la
 * otra al pasar al cierre («Ver desglose y firmar» llena las marcadas vacías).
 * «Quitar este arte» lo quitaba solo de la posición abierta: la otra prenda lo
 * seguía llevando y al volver a pagar se repartía otra vez. Ahora se quita de
 * todas las prendas y posiciones que llevan ESE arte
 * (`quitarArteDelPedido` en `pedido-erp.tsx`). */

const PEDIDO = ["CACSML0A2203C", "CACSML0A2245C"] as const;
const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

async function alCarrito(page: Page, sku: string) {
  await buscador(page).fill(sku);
  const talla = page.getByLabel(/Cantidad exacta talla/i).first();
  await page.waitForTimeout(900);
  if ((await talla.count()) === 0 && (await page.getByTestId("chip-talla").count()) === 0) {
    const tarjeta = page.locator("ul.grid > li button").first();
    await expect(tarjeta).toBeVisible();
    await page.waitForTimeout(700);
    await tarjeta.click();
  }
  await abrirTalla(page);
  await expect(talla).toBeVisible();
  await talla.fill("2");
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByRole("button", { name: "Al carrito" })).toHaveCount(0);
}

async function png(page: Page) {
  return page.evaluate(() => {
    const k = document.createElement("canvas");
    k.width = 600;
    k.height = 600;
    const x = k.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 600);
    x.fillStyle = "#c0392b";
    x.fillRect(180, 200, 240, 180);
    return k.toDataURL("image/png");
  });
}

test("quitar el arte lo quita de las dos prendas y no vuelve al pagar", async ({ page }) => {
  test.slow();
  page.on("dialog", (d) => void d.accept());
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE QUITAR ARTE");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  await expect(async () => {
    if ((await mostrador.count()) > 0) await mostrador.click({ timeout: 2000 });
    await expect(buscador(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 25_000 });
  for (const sku of PEDIDO) await alCarrito(page, sku);

  /* Las dos marcadas; arte del cliente en la primera. */
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  const paso1 = page.getByTestId("paso-1");
  await expect(paso1).toHaveAttribute("data-estado", "abierto");
  const tarjetas = page.getByTestId("prenda-a-bordar").locator("button[aria-pressed]");
  await tarjetas.nth(1).click();
  await paso1.getByRole("button", { name: "Seguir", exact: true }).click();
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("continuar-posiciones").click();
  const arte = await png(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(arte.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 30_000,
  });

  /* Al cierre: el arte pasa también a la segunda camisa. */
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();
  await expect(page.getByTestId("muestras-en-tela")).toHaveCount(2);

  /* Se vuelve a la primera y se quita el arte. */
  await page.getByRole("button", { name: "Editar bordado" }).first().click();
  if ((await paso1.getAttribute("data-estado")) === "abierto")
    await paso1.getByRole("button", { name: "Seguir", exact: true }).click();
  const paso3 = page.getByTestId("paso-3");
  if ((await paso3.getAttribute("data-estado")) !== "abierto") await paso3.click();
  await page
    .getByRole("button", { name: /Quitar este arte/ })
    .first()
    .click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  /* Y NO VUELVE: en el carrito ya no queda ninguna prenda con ese bordado. */
  await page
    .getByRole("button", { name: /carrito/i })
    .first()
    .click();
  await expect(carrito(page)).toBeVisible();
  await expect(carrito(page).getByText("Bordado definido")).toHaveCount(0);
});
