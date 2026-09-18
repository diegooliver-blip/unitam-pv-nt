import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* R26 y R9 · Lo que se cobra hoy y la fecha acordada, en la pantalla real.
 *
 * Se arma un pedido de verdad --cliente nuevo, prendas, cierre-- porque estas
 * dos reglas solo existen cuando hay un total sobre el que aplicarlas.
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

  // Primera prenda del catalogo, con piezas suficientes para pasar el umbral.
  await page.locator("img[src*='/prendas/']").first().click();
  /* Veinticinco piezas en un solo gesto: la cantidad por talla ya no son
   * burbujas que suman, es un campo donde se escribe el número. */
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("25");
  await page.getByRole("button", { name: "Al carrito" }).click();
  /* Al carrito y ya está en el estudio: en v35 el lienzo se transforma solo
   * —el bloque abierto lo decide el primer hueco del pedido, y con prendas
   * dentro ese hueco es el bordado—, así que el botón intermedio que antes
   * había que oprimir aquí ya no existe. */

  // Paso 3: se apaga el bordado y se pasa directo al cierre.
  await page.getByText(/este pedido lleva bordado/i).click();
  await page.getByRole("button", { name: "Revisar y cerrar" }).click();
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toBeVisible();
}

test("el cobro de hoy se calcula con el umbral real de $3,000", async ({ page }) => {
  await pedidoHastaElCierre(page);

  const seccion = page.getByText(/qué se cobra hoy/i);
  await expect(seccion).toBeVisible();
  // El umbral real tiene que estar dicho en pantalla, no escondido en el codigo.
  await expect(page.getByText(/\$\s?3,000/).first()).toBeVisible();
});

test("una fecha de entrega sin conformidad del cliente se avisa", async ({ page }) => {
  await pedidoHastaElCierre(page);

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

  await page.locator('input[type="date"]').fill("2026-12-24");
  await page.getByText(/el cliente aceptó esta fecha/i).click();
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

  // Sin anticipo capturado, el pedido no se levanta pero la cotizacion si.
  await expect(page.getByText(/todavía no es pedido, pero sí es cotización/i)).toBeVisible();
  await expect(page.getByText(/no pide anticipo ni fecha/i)).toBeVisible();

  await page.getByRole("button", { name: /guardar como cotización/i }).click();
  await expect(page.getByText(/Cotización CT\d+ generada/i)).toBeVisible();
  await expect(page.getByText(/de aquí sale el pedido sin volver a capturar/i)).toBeVisible();
});

test("un envío a domicilio sin dirección completa no se puede levantar", async ({ page }) => {
  await pedidoHastaElCierre(page);

  await page.getByRole("button", { name: /envío a domicilio/i }).click();
  // Con la direccion en blanco, el pedido se frena y se dice que falta.
  // Sale en el bloque de la direccion y tambien en el checklist de cierre.
  await expect(page.getByText(/para mandarlo a domicilio falta/i).first()).toBeVisible();
  await expect(page.getByText(/se va y regresa/i).first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Levantar el pedido", exact: true }),
  ).toBeDisabled();
});
