import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* Formas de pago · Facturas / Venta Mostrador del ERP, en la pantalla real.
 *
 * El ticket admite varios medios a la vez, el crédito los excluye a todos y el
 * método de pago (PUE/PPD) no se elige: lo pone el crédito.
 */

async function pedidoHastaElCierre(page: Page) {
  await entrar(page);
  /* EL TOQUE SE REINTENTA. El clic entra mientras React todavia hidrata: el
   * boton ya existe en el HTML que sirve el servidor, asi que Playwright lo
   * encuentra y lo oprime, pero aun no tiene manejador y el clic se pierde EN
   * SILENCIO -y solo bajo carga, que es como se ve un flake y no un error-.
   * Esperar el titulo de la bienvenida no sirve: ese titulo lo pinta el
   * servidor y esta ahi desde el primer byte. Lo que si funciona es comprobar
   * el EFECTO y reintentar; un clic de mas es inofensivo, uno de menos cuesta
   * 45 segundos y una prueba roja que no lo esta. */
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();

  await page.locator("img[src*='/prendas/']").first().click();
  /* VEINTICINCO PIEZAS, POR EL CAMINO NUEVO.
   *
   * Antes esto apretaba "agregar pieza" veinticinco veces, porque el control
   * era un sumador. Ahora la cantidad se pica en burbujas del 1 al 10 que FIJAN
   * el numero -tocar la misma dos veces la apaga-, asi que veinticinco clics no
   * dan veinticinco piezas: dan una, o ninguna, segun la paridad. Para mas de
   * diez esta "Mas de 10", que abre el campo de cantidad exacta. Es el camino
   * que usaria una vendedora, y es el que la prueba tiene que recorrer.
   *
   * El numero importa: estas pruebas cobran 500 y 100 sobre el total, y con una
   * sola pieza el primer pago ya lo cubriria -entonces el segundo se rechaza
   * por cobrar de mas, que es otra regla y se prueba aparte-. */
  await page
    .getByRole("button", { name: /Más de 10/i })
    .first()
    .click();
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("25");
  await page.getByRole("button", { name: "Al carrito" }).click();
  /* Al carrito y ya está en el estudio: en v35 el lienzo se transforma solo
   * —el bloque abierto lo decide el primer hueco del pedido, y con prendas
   * dentro ese hueco es el bordado—, así que el botón intermedio que antes
   * había que oprimir aquí ya no existe. */
  await page.getByText(/este pedido lleva bordado/i).click();
  await page.getByRole("button", { name: "Revisar y cerrar" }).click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
}

const importe = (page: Page) => page.getByLabel("Importe del pago");
const registrar = (page: Page) => page.getByRole("button", { name: "Registrar pago" });

test("el cobro dice con qué se está pagando, no solo cuánto", async ({ page }) => {
  await pedidoHastaElCierre(page);

  // Los medios del ticket del ERP estan en pantalla.
  await expect(page.getByText(/con qué está pagando/i)).toBeVisible();
  for (const medio of ["Efectivo", "T. crédito", "Transferencia", "Cheque"]) {
    await expect(page.getByRole("button", { name: medio, exact: true })).toBeVisible();
  }

  await importe(page).fill("500");
  await registrar(page).click();

  // Queda asentado, y el metodo se deduce solo.
  await expect(page.getByText(/método de pago PUE/i)).toBeVisible();
  await expect(page.getByText(/una sola exhibición/i)).toBeVisible();
});

test("dos medios conviven en el mismo cobro", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await importe(page).fill("500");
  await registrar(page).click();
  await page.getByRole("button", { name: "T. crédito", exact: true }).click();
  await importe(page).fill("100");
  await registrar(page).click();

  await expect(page.getByRole("button", { name: /quitar el pago con efectivo/i })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /quitar el pago con tarjeta de crédito/i }),
  ).toBeVisible();
});

test("en tarjeta no se puede cobrar de más; en efectivo sí y hay cambio", async ({ page }) => {
  await pedidoHastaElCierre(page);

  // Tarjeta por encima de lo que falta: el ERP lo bloquea, aqui tambien.
  await page.getByRole("button", { name: "T. débito", exact: true }).click();
  await importe(page).fill("99999");
  await registrar(page).click();
  await expect(page.getByText(/no admite cobrar de más/i)).toBeVisible();

  // En efectivo se aplica lo que se debe y el resto es cambio.
  await page.getByRole("button", { name: "Efectivo", exact: true }).click();
  await importe(page).fill("99999");
  await registrar(page).click();
  await expect(page.getByText(/cambio para el cliente/i)).toBeVisible();
});

test("un cobro a medias frena el pedido y dice cuánto falta", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await importe(page).fill("100");
  await registrar(page).click();

  await expect(
    page.getByText(/faltan .* por cubrir de lo que se cobra hoy/i).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Levantar el pedido", exact: true }),
  ).toBeDisabled();
});

test("a un cliente nuevo no se le ofrece crédito, y se dice por qué", async ({ page }) => {
  await pedidoHastaElCierre(page);

  const credito = page.getByRole("button", { name: "Crédito", exact: true });
  await expect(credito).toBeDisabled();
  await expect(page.getByText(/todavía no está registrado/i)).toBeVisible();
});

test("lo pagado sale en la hoja que se lleva el cliente", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await page.getByRole("button", { name: "Transferencia", exact: true }).click();
  await importe(page).fill("99999");
  await registrar(page).click();
  await expect(page.getByText(/no admite cobrar de más/i)).toBeVisible();

  // Con el campo vacio se cobra exactamente lo que falta, al centavo: seguir
  // un importe redondeado dejaba centavos pendientes y frenaba el pedido.
  await importe(page).fill("");
  await page.getByLabel("Referencia del pago").fill("4417");
  await page.getByRole("button", { name: /^Cobrar \$/ }).click();
  await expect(page.getByText(/falta por cubrir \$0\.00/i)).toBeVisible();

  await page.locator('input[type="date"]').fill("2026-12-24");
  await page.getByText(/el cliente aceptó esta fecha/i).click();
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();

  const hoja = page.locator(".hoja-impresa");
  const texto =
    (await hoja.innerText({ timeout: 5000 }).catch(() => "")) || (await hoja.textContent()) || "";
  expect(texto).toContain("Transferencia electrónica");
  expect(texto).toContain("4417");
  expect(texto).toContain("PUE");
});
