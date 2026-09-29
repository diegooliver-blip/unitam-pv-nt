import { expect, test } from "@playwright/test";
import { entrar, cobrarLoDeHoy } from "./entrar";

/* EL PEDIDO LEVANTADO SE ARMA SOLO PARA EL NT.
 *
 * Después del folio, sin otro toque, `EnvioAlNT` pide al servidor
 * (`enviarPedidoAlNT`, modo «revisar») el pedido tal como lo guardó —montos
 * del servidor— convertido a los parámetros de `spu_Pedidos_Ins_Upd`. Sin
 * `NT_PEDIDO_*` en el entorno el puerto es el simulado: la pantalla tiene que
 * decir que NO se mandó y enseñar lo que se mandaría. Nunca un folio del NT
 * inventado. */

test("tras levantar el pedido, el envío al NT se arma solo y dice que no hay endpoint", async ({
  page,
}) => {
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

  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("25");
  await page.getByRole("button", { name: "Personalizar", exact: true }).click();
  await page.getByText(/este pedido lleva bordado/i).click();
  await page.getByRole("button", { name: "Revisar y cerrar" }).click();

  await page.locator('input[type="date"]').fill("2026-12-24");
  await page.getByText(/el cliente aceptó esta fecha/i).click();
  await cobrarLoDeHoy(page);
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();

  const envio = page.getByTestId("envio-al-nt");
  await expect(envio).toHaveAttribute("data-estado", "no-conectado", { timeout: 20000 });
  await expect(envio).toContainText(/Pedido armado para el NT, sin endpoint conectado/);
  await expect(envio).toContainText(/\d+ de 51 campos llenos solos/);
  /* Sin endpoint no hay botón de mandar: no hay a dónde. */
  await expect(envio.getByRole("button", { name: /mandar al nt/i })).toHaveCount(0);

  await envio.getByText("Ver lo que se manda al NT").click();
  await expect(envio.locator("pre")).toContainText('"folioPvNt"');
  await expect(envio.locator("pre")).toContainText('"pMontoApartado"');
});
