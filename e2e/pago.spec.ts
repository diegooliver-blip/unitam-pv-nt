import { expect, test, type Page } from "@playwright/test";
import { TITULO_DEL_COMPROBANTE, clienteNuevo, abrirTalla, irAlCierre } from "./entrar";

/* El cobro del cierre, en la pantalla real.
 *
 * Desde 2026-09-30 la tablet no elige el medio: lo que se cobra hoy se asienta
 * solo con tarjeta y el método definitivo lo decide caja en el NT. La regla del
 * ERP sigue en pie —sin apartado no se levanta (`UscPedidosEdit.cs:1474-1479`)—,
 * solo que ya no hace falta tocar «Cobrar» para cumplirla.
 */

async function pedidoHastaElCierre(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");

  await page.locator("img[src*='/prendas/']").first().click();
  /* VEINTICINCO PIEZAS, EN UN SOLO CAMPO.
   *
   * La cantidad por talla pasó por tres controles: un sumador, luego burbujas
   * del 1 al 10 con un "Mas de 10" que abria un campo aparte, y hoy un solo
   * campo por talla donde se escribe el numero. Es el camino que recorre una
   * vendedora y es el que la prueba tiene que recorrer.
   *
   * El numero importa: estas pruebas cobran 500 y 100 sobre el total, y con una
   * sola pieza el primer pago ya lo cubriria -entonces el segundo se rechaza
   * por cobrar de mas, que es otra regla y se prueba aparte-. */
  await (await abrirTalla(page)).fill("25");
  /* Pedido SIN bordado (lo que aquí se prueba es el cobro). El interruptor
   * «este pedido lleva bordado» del estudio ya no existe: la prenda va al
   * carrito lisa y de ahí «Pagar ahora» abre el cierre. */
  await page.getByTestId("agregar-al-pedido").click();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
  await irAlCierre(page, "levantar");
}

/* FUNCIÓN RETIRADA: la sección de cobro («Con tarjeta», «se elige en caja») salió
 * completa el 2026-10-28 (8999339a; DEFINIDO «Sin pantalla de cobro»: «Quitémosla
 * por completo… con tarjeta… etc.»). El apartado con tarjeta se sigue asentando
 * solo (`useCobro`), sin pantalla: lo prueba «se levanta sin… registrar el pago». */
test.skip("el cobro ya viene asentado con tarjeta, sin tocar nada", async ({ page }) => {
  await pedidoHastaElCierre(page);

  const cobro = page.getByTestId("cobro");
  await expect(cobro.getByText("Con tarjeta")).toBeVisible();
  await expect(cobro.getByText(/se elige en caja, en el NT/i)).toBeVisible();
  // Ni formas de pago, ni importe, ni «Registrar pago»: lo que confundía.
  await expect(page.getByLabel("Importe del pago")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Registrar pago" })).toHaveCount(0);
  await expect(page.getByText(/todavía no se registra ningún pago/i)).toHaveCount(0);
});

test("anticipo o total: el pago asentado sigue a la elección", async ({ page }) => {
  await pedidoHastaElCierre(page);

  const anticipo = page.getByTestId("cobrar-anticipo");
  if ((await anticipo.count()) === 0) test.skip(true, "el pedido no admite anticipo");
  const total = page.getByTestId("cobrar-total");
  await total.click();
  await expect(total).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/queda a deber \$0\.00/i)).toBeVisible();
  await anticipo.click();
  await expect(anticipo).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/queda a deber \$0\.00/i)).toHaveCount(0);
});

test("se levanta sin pasar por la entrega ni registrar el pago a mano", async ({ page }) => {
  await pedidoHastaElCierre(page);

  // «¿Cuándo lo entregamos?» ya no es un paso del cierre.
  await expect(page.locator("[data-testid='cierre-subpaso'][data-pasos*='entrega']")).toHaveCount(
    0,
  );
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible({
    timeout: 20_000,
  });

  const hoja = page.locator(".hoja-impresa");
  const texto =
    (await hoja.innerText({ timeout: 5000 }).catch(() => "")) || (await hoja.textContent()) || "";
  expect(texto).toContain("Tarjeta");
});
