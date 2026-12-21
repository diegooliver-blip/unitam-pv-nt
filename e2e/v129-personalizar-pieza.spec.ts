import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo } from "./entrar";

/* v129 · PERSONALIZAR PIEZA (comentario 17 de la retroalimentación de
 * sucursal, 2026-12-21): 10 piezas de una camisa de manga larga, corte de
 * manga en 3 → dos líneas, «sin costo», franja «Deshacer» que lo regresa.
 *   SOLO=v129-personalizar REPRO_URL=http://localhost:8094 npx playwright test -c e2e/v100.config.ts
 * ESCRITA SIN CORRER el 2026-12-21: la primera corrida puede pedir ajustar el
 * camino hasta la hoja del pedido (cliente y paso 3) y el SKU de la camisa. */
/* `alCarrito` busca por MODELO (sin talla) y pone las piezas en la primera
 * talla. Camisa de manga larga para que se ofrezca el corte. */
const SKU = process.env["V129_SKU"] ?? "CACSML0A2203C";

test("corte de manga en 3 de 10 piezas, con Deshacer", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE V129");
  await alCarrito(page, SKU, 10);
  /* Carrito → «Pagar ahora» → la hoja del pedido (el camino de v58). */
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByTestId("hoja-del-pedido")).toBeVisible({ timeout: 30_000 });
  const boton = page.getByTestId("hoja-personalizar-pieza").first();
  await expect(boton).toBeVisible({ timeout: 30_000 });
  const caja = await boton.boundingBox();
  expect(caja!.height).toBeGreaterThanOrEqual(44);

  await boton.click();
  const ventana = page.getByTestId("personalizar-pieza");
  await expect(ventana).toBeVisible();
  await expect(ventana.getByTestId("pieza-menu")).toBeHidden();
  const mas = ventana.getByTestId("pieza-mas").first();
  for (let i = 0; i < 3; i += 1) await mas.click();
  await expect(ventana.getByTestId("pieza-cuenta").first()).toHaveText("3");
  await expect(ventana.getByTestId("pieza-menu")).toContainText("sin costo");

  const t0 = Date.now();
  await ventana.getByTestId("pieza-cortar").click();
  await expect(ventana.getByTestId("pieza-hecho")).toContainText("3 piezas");
  expect(Date.now() - t0).toBeLessThan(300);
  await expect(ventana.getByTestId("pieza-linea")).toHaveCount(2);
  await expect(ventana).toContainText("7 ×");
  await expect(ventana).toContainText("corte de manga");

  await ventana.getByTestId("pieza-deshacer").click();
  await expect(ventana.getByTestId("pieza-linea")).toHaveCount(1);
  await expect(ventana).toContainText("10 ×");
});
