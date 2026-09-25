import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* «SIGUIENTE CLIENTE» TIENE QUE LLEVAR AL SIGUIENTE CLIENTE.
 *
 * EL DEFECTO, reportado desde mostrador con estas palabras: «cuando terminas
 * el pedido, se manda y te dice pedido levantado, y luego le pongo nuevo
 * pedido y me manda a seguir haciendo otro cierre del pedido que acaba de
 * mandarse».
 *
 * QUÉ PASABA. El botón llamaba directo a `reiniciar()` del pedido, que limpia
 * el documento —folio incluido— pero no sabe nada de en qué momento está la
 * pantalla. El folio se iba a `null` y el momento seguía siendo «cerrar», así
 * que la tablet volvía a pintar el cierre: el de un pedido vacío, encima del
 * que se acababa de levantar. Nadie veía un error; se veía una tablet que se
 * negaba a empezar de nuevo.
 *
 * Limpiar el pedido y reponer la navegación son dos cosas distintas, y la que
 * sabe hacer las dos es `volverAlInicio()` en la ruta. Esta prueba existe
 * porque el atajo es fácil de volver a tomar: el contexto del pedido tiene un
 * `reiniciar()` a la mano, y llamarlo desde un botón compila, pasa el lint y
 * se ve bien en el código.
 */

async function pedidoLevantado(page: Page) {
  await entrar(page);
  /* El toque se reintenta mientras React hidrata; el porqué está escrito en
   * `entrar.ts` y en los demás specs. */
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
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible();
}

test("tras levantar el pedido, «siguiente cliente» devuelve la tablet al principio", async ({
  page,
}) => {
  await pedidoLevantado(page);

  await page.getByRole("button", { name: /siguiente cliente/i }).click();

  /* LO QUE SE AFIRMA ES EL DESTINO, no el camino. La tablet queda como recién
   * encendida: en reposo, esperando el toque que abre la atención. */
  await expect(page.getByRole("button", { name: "Toca para empezar el pedido" })).toBeVisible();

  /* Y SOBRE TODO: NO se quedó en el cierre. Esta es la aserción que habría
   * atrapado el defecto —las otras pasaban igual de rotas—. */
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toHaveCount(0);
});

test("y el pedido siguiente arranca en blanco, sin nada del anterior", async ({ page }) => {
  await pedidoLevantado(page);
  await page.getByRole("button", { name: /siguiente cliente/i }).click();

  /* Se vuelve a entrar: el cliente de antes no puede seguir escrito en ningún
   * lado. Un nombre que sobrevive al cierre es el pedido del cliente anterior
   * levantado a nombre del que sigue. */
  await page.getByRole("button", { name: "Toca para empezar el pedido" }).click();
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });

  await expect(page.getByPlaceholder(/nombre, empresa/i)).toHaveValue("");
  await expect(page.getByText("CLIENTE DE PRUEBA")).toHaveCount(0);
});
