import { expect, test, type Page } from "@playwright/test";
import { entrar, abrirTalla } from "./entrar";

/* EL TICKET DE LA DERECHA SE DESPLAZA SOLO.
 *
 * Con un pedido largo, el ticket (`rollo-ticket` en `styles-escena.css`,
 * montado en `momentos/Armar.tsx`) es más alto que la ventana. La rueda o el
 * dedo sobre él mueven el ticket y NO la página: se revisa lo que va en el
 * pedido sin perder la prenda que se está eligiendo. */

const SKUS = ["CACSML0A2203C", "CACSML0A2245C", "PLCSTPCJ6316C", "BAISMC0C4210U"] as const;

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

async function alCarrito(page: Page, sku: string) {
  await buscador(page).fill(sku);
  const talla = page.getByLabel(/Cantidad exacta talla/i).first();
  await page.waitForTimeout(900);
  if ((await talla.count()) === 0 && (await page.getByTestId("chip-talla").count()) === 0) {
    await page.waitForTimeout(700);
    await page.locator("ul.grid > li button").first().click();
  }
  await abrirTalla(page);
  await expect(talla).toBeVisible();
  await talla.fill("2");
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByRole("button", { name: "Al carrito" })).toHaveCount(0);
}

test("la rueda sobre el ticket mueve el ticket, no la página", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1180, height: 820 });
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE TICKET");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  await expect(async () => {
    if ((await mostrador.count()) > 0) await mostrador.click({ timeout: 2000 });
    await expect(buscador(page)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 25_000 });
  for (const sku of SKUS) await alCarrito(page, sku);

  const rollo = page.locator("aside.lg\\:rollo-ticket").first();
  await expect(rollo).toBeVisible();
  const { alto, visible } = await rollo.evaluate((el) => ({
    alto: el.scrollHeight,
    visible: el.clientHeight,
  }));
  expect(alto, "el ticket tiene que ser más alto que su ventana").toBeGreaterThan(visible);

  await page.evaluate(() => window.scrollTo(0, 0));
  const caja = (await rollo.boundingBox())!;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + Math.min(caja.height / 2, 300));
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(400);

  const scrollTicket = await rollo.evaluate((el) => el.scrollTop);
  const scrollPagina = await page.evaluate(() => window.scrollY);
  expect(scrollTicket, "el ticket se movió").toBeGreaterThan(0);
  expect(scrollPagina, "la página no se movió").toBe(0);
});
