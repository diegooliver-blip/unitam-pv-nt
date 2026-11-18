import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, encabezadoDelCierre, irAlCierre } from "./entrar";

/* v44 · H01 · EL ERROR AL LEVANTAR DICE LA CAUSA VERDADERA.
 *
 * Un 500 del servidor salía como «No hay conexión… cuando regrese la red»: la
 * red sí funcionaba y la colaboradora se quedaba esperando. Ahora el 500 sin
 * código es INTERNO y «No hay conexión» queda solo para el fetch que no llegó
 * al servidor. El ERP va simulado (build sin bridge): no se levanta nada real. */

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });
const levantar = (page: Page) =>
  page.getByRole("button", { name: "Levantar el pedido", exact: true });

async function alLevantar(page: Page, cliente: string) {
  await clienteNuevo(page, cliente);
  await alCarrito(page, "CAVSML0F4301C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await expect(carrito(page)).toBeVisible();
  await carrito(page)
    .getByRole("button", { name: /Pagar ahora/i })
    .click();
  await expect(encabezadoDelCierre(page)).toBeVisible({ timeout: 20_000 });
  await irAlCierre(page, "levantar");
}

test.beforeEach(() => test.slow());

test("500 sin código al levantar: dice que falló el servidor, no «No hay conexión»", async ({
  page,
}) => {
  await alLevantar(page, "CLIENTE QUINIENTOS");
  await page.route(/_serverFn/, (r) =>
    r.request().method() === "POST" ? r.fulfill({ status: 500, body: "" }) : r.continue(),
  );
  await levantar(page).click();
  const aviso = page.getByTestId("error-al-levantar");
  await expect(aviso).toBeVisible({ timeout: 20_000 });
  await expect(aviso).not.toContainText(/No hay conexión|regrese la red/i);
  await expect(aviso).toContainText(/El servidor no pudo guardar el pedido/);
  await page.unroute(/_serverFn/);
});

test("sin red al levantar: ahí sí dice «No hay conexión»", async ({ page }) => {
  await alLevantar(page, "CLIENTE SIN RED V44");
  await page.route(/_serverFn/, (r) =>
    r.request().method() === "POST" ? r.abort("internetdisconnected") : r.continue(),
  );
  await levantar(page).click();
  const aviso = page.getByTestId("error-al-levantar");
  await expect(aviso).toBeVisible({ timeout: 20_000 });
  await expect(aviso).toContainText(/No hay conexión con el servidor/);
  await page.unroute(/_serverFn/);
});
