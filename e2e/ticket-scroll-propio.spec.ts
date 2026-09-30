import { expect, test } from "@playwright/test";
import { clienteNuevo, alCarrito } from "./entrar";

/* EL RESUMEN DEL PEDIDO NUNCA SE PIERDE DE VISTA.
 *
 * Antes era un ticket de cajas en una columna derecha (`aside.lg:rollo-ticket`)
 * con scroll propio, y esta prueba cuidaba que la rueda moviera el ticket y no
 * la página. En el rediseño «El pedido se cose» (2026-09-30) esa columna ya no
 * existe: el resumen es el hilo del pedido (`ticket-del-pedido`) que cuelga
 * arriba, fuera del área que se desplaza, y la página no tiene scroll. La
 * promesa es la misma —se revisa lo que va en el pedido sin perder la prenda
 * que se está eligiendo—; lo que cambia es cómo se cumple. */

const SKUS = ["CACSML0A2203C", "CACSML0A2245C", "PLCSTPCJ6316C", "BAISMC0C4210U"] as const;

test("el hilo del pedido sigue a la vista con un pedido largo", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1180, height: 820 });
  await clienteNuevo(page, "CLIENTE TICKET");
  for (const sku of SKUS) await alCarrito(page, sku);

  const hilo = page.getByTestId("ticket-del-pedido");
  await expect(hilo).toBeVisible();
  await expect(hilo.getByText(/4 modelos/)).toBeVisible();

  // La rueda sobre el catálogo no mueve la página ni se lleva el hilo.
  const antes = (await hilo.boundingBox())!;
  await page.mouse.move(590, 500);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY), "la página no se movió").toBe(0);
  const despues = (await hilo.boundingBox())!;
  expect(despues.y, "el hilo sigue en su lugar").toBe(antes.y);
  await expect(hilo).toBeInViewport();
});
