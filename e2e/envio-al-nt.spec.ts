import { expect, test } from "@playwright/test";
import {
  TITULO_DEL_COMPROBANTE,
  clienteNuevo,
  cobrarLoDeHoy,
  abrirTalla,
  irAlCierre,
} from "./entrar";

/* EL PEDIDO LEVANTADO VA AL PUNTO DE VENTA (PRUEBAS) · `EnvioAlPuntoDeVenta`.
 *
 * Después del folio, el comprobante arma el JSON de `Usp_InsPedidoPv` y lo
 * manda al bridge del ERP. En un navegador automatizado NUNCA sale solo (cada
 * corrida levantaría pedidos reales en PRUEBAS): la prueba comprueba que la
 * pieza está y que no presume un folio del punto de venta que no pidió. */

test("tras levantar el pedido aparece el envío al punto de venta y en pruebas no sale solo", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");

  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  /* Sin bordado se cierra desde el carrito: la casilla «Este pedido lleva
   * bordado» del estudio ya no existe (la prenda lleva bordado cuando el
   * estudio le define uno). */
  await page.getByTestId("agregar-al-pedido").click();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();

  await irAlCierre(page, "levantar");
  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible();

  const envio = page.getByTestId("envio-al-punto-de-venta");
  await expect(envio).toBeVisible({ timeout: 20000 });
  await expect(envio).toContainText(/punto de venta/i);
  /* No salió solo: ningún folio PB del punto de venta en pantalla. */
  await expect(page.getByTestId("envio-pv-listo")).toHaveCount(0);
});
