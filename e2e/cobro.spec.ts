import { expect, test, type Page } from "@playwright/test";
import {
  TITULO_DEL_COMPROBANTE,
  clienteNuevo,
  cobrarLoDeHoy,
  abrirTalla,
  irAlCierre,
} from "./entrar";

/* R26 y R9 · Lo que se cobra hoy y la fecha acordada, en la pantalla real.
 *
 * Se arma un pedido de verdad --cliente nuevo, prendas, cierre-- porque estas
 * dos reglas solo existen cuando hay un total sobre el que aplicarlas.
 */

async function pedidoHastaElCierre(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");

  // Primera prenda del catalogo, con piezas suficientes para pasar el umbral.
  await page.locator("img[src*='/prendas/']").first().click();
  /* Veinticinco piezas en un solo gesto: la cantidad por talla ya no son
   * burbujas que suman, es un campo donde se escribe el número. */
  await (await abrirTalla(page)).fill("25");
  await page.getByTestId("agregar-al-pedido").click();
  /* «Al carrito» agrega la prenda sin abrir el estudio (2026-12-15):
   * ya no lo abre: se queda en el catálogo para seguir agregando prendas. */

  // Paso 3: se apaga el bordado y se pasa directo al cierre.
  /* Sin interruptor «este pedido lleva bordado» desde el 2026-11-23: la prenda
   * va lisa mientras el estudio no le defina un bordado; se pasa a pagar desde
   * el carrito. */
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
}

/* RETIRADA POR ORDEN DE DIEGO. DEFINIDO 2026-10-28 «"¿Cuánto deja hoy?" salió
 * completa»: «Quitémosla por completo, todo lo de: qué se cobra hoy, anticipo,
 * pago total…» (commit 8999339a, sin `SeccionCobro`). El umbral de $3,000 ya no
 * se dice en pantalla; el apartado se sigue asentando solo (`src/lib/anticipo.ts`,
 * `useCobro`) y caja lo ajusta en el NT. La regla la sigue cubriendo la eval
 * `evals/datos/reglas-v31.ts` (umbral 3000, anticipo 50 %). */
test.skip("el cobro de hoy se calcula con el umbral real de $3,000", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await irAlCierre(page, "levantar");
  const seccion = page.getByText(/qué se cobra hoy/i);
  await expect(seccion).toBeVisible();
  // El umbral real tiene que estar dicho en pantalla, no escondido en el codigo.
  await expect(page.getByText(/\$\s?3,000/).first()).toBeVisible();
});

test("el documento que el cliente se lleva sale completo al imprimir", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await irAlCierre(page, "levantar");
  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible();

  // En pantalla la hoja esta oculta; existe para el papel.
  const hoja = page.locator(".hoja-impresa");
  await expect(hoja).toHaveCount(1);
  await expect(hoja).not.toBeVisible();

  // Y lleva lo que se acordo, no un resumen.
  const texto =
    (await hoja.innerText({ timeout: 5000 }).catch(() => "")) || (await hoja.textContent()) || "";
  expect(texto).toContain("CLIENTE DE PRUEBA");
  expect(texto).toMatch(/Total/);

  // Con la hoja en modo impresion, el resto de la pantalla no se imprime.
  await page.emulateMedia({ media: "print" });
  await expect(hoja).toBeVisible();
  await expect(page.getByRole("button", { name: /siguiente cliente/i })).not.toBeVisible();
});

/* «Si el pedido todavía no se puede levantar, se ofrece cotización» se fue con
 * el cobro a mano (2026-09-30): el apartado ya viene asentado con tarjeta, así
 * que un pedido normal nunca llega al cierre frenado por falta de pago. */
