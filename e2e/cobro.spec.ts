import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo, cobrarLoDeHoy, abrirTalla, irAlCierre } from "./entrar";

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
  await page.getByRole("button", { name: "Personalizar", exact: true }).click();
  /* «Personalizar» agrega la prenda y abre el estudio con ella. «Al carrito»
   * ya no lo abre: se queda en el catálogo para seguir agregando prendas. */

  // Paso 3: se apaga el bordado y se pasa directo al cierre.
  await page.getByText(/este pedido lleva bordado/i).click();
  await page.getByRole("button", { name: "Revisar y cerrar" }).click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
}

test("el cobro de hoy se calcula con el umbral real de $3,000", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await irAlCierre(page, "cobro");
  const seccion = page.getByText(/qué se cobra hoy/i);
  await expect(seccion).toBeVisible();
  // El umbral real tiene que estar dicho en pantalla, no escondido en el codigo.
  await expect(page.getByText(/\$\s?3,000/).first()).toBeVisible();
});

test("una fecha de entrega sin conformidad del cliente se avisa", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await irAlCierre(page, "entrega");
  await page.locator('input[type="date"]').fill("2026-12-24");
  // Sin marcar la conformidad, la plataforma lo dice y explica por que importa.
  // El aviso sale en el paso 4 y tambien en el checklist de cierre: basta uno.
  await expect(page.getByText(/todavía no la acepta/i).first()).toBeVisible();

  await page.getByRole("checkbox").filter({ hasText: "" }).first();
  await page.getByText(/el cliente aceptó esta fecha/i).click();
  await expect(page.getByText(/queda registrado en el pedido/i)).toBeVisible();
});

test("el documento que el cliente se lleva sale completo al imprimir", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await irAlCierre(page, "entrega");
  await page.locator('input[type="date"]').fill("2026-12-24");
  await page.getByText(/el cliente aceptó esta fecha/i).click();
  await irAlCierre(page, "cobro");
  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();

  // En pantalla la hoja esta oculta; existe para el papel.
  const hoja = page.locator(".hoja-impresa");
  await expect(hoja).toHaveCount(1);
  await expect(hoja).not.toBeVisible();

  // Y lleva lo que se acordo, no un resumen.
  const texto =
    (await hoja.innerText({ timeout: 5000 }).catch(() => "")) || (await hoja.textContent()) || "";
  expect(texto).toContain("CLIENTE DE PRUEBA");
  expect(texto).toContain("Fecha aceptada por el cliente");
  expect(texto).toMatch(/Total/);

  // Con la hoja en modo impresion, el resto de la pantalla no se imprime.
  await page.emulateMedia({ media: "print" });
  await expect(hoja).toBeVisible();
  await expect(page.getByRole("button", { name: /siguiente cliente/i })).not.toBeVisible();
});

test("si el pedido todavía no se puede levantar, se ofrece cotización", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await irAlCierre(page, "levantar");
  // Sin anticipo capturado, el pedido no se levanta pero la cotizacion si.
  await expect(page.getByText(/todavía no es pedido, pero sí es cotización/i)).toBeVisible();
  await expect(page.getByText(/no pide anticipo ni fecha/i)).toBeVisible();

  await page.getByRole("button", { name: /guardar como cotización/i }).click();
  await expect(page.getByText(/Cotización CT\d+ generada/i)).toBeVisible();
  await expect(page.getByText(/si regresa, el pedido se vuelve a capturar/i)).toBeVisible();
});

test("un envío a domicilio sin dirección completa no se puede levantar", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await irAlCierre(page, "entrega");
  await page.getByRole("button", { name: /envío a domicilio/i }).click();
  // Con la direccion en blanco, el pedido se frena y se dice que falta.
  // Sale en el bloque de la direccion y tambien en el checklist de cierre.
  await expect(page.getByText(/para mandarlo a domicilio falta/i).first()).toBeVisible();
  await expect(page.getByText(/se va y regresa/i).first()).toBeVisible();
  await irAlCierre(page, "levantar");
  await expect(
    page.getByRole("button", { name: "Levantar el pedido", exact: true }),
  ).toBeDisabled();
});
