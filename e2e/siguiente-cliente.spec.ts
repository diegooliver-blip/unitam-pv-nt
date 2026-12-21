import { expect, test, type Page } from "@playwright/test";
import {
  abrirAltaClasica,
  TITULO_DEL_COMPROBANTE,
  clienteNuevo,
  cobrarLoDeHoy,
  abrirTalla,
  irAlCierre,
  elegirCamino,
} from "./entrar";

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
  await clienteNuevo(page, "CLIENTE DE PRUEBA");

  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  /* «Este pedido lleva bordado» salió del estudio (Diego, 2026-12-02): que el
   * pedido vaya sin bordado se decide en el carrito, con «Pagar ahora». */
  await page.getByTestId("agregar-al-pedido").click();
  await page.getByTestId("ver-pedido-y-continuar").click();
  await page.getByTestId("panel-del-pedido").getByTestId("pagar-ahora").click();

  await irAlCierre(page, "levantar");
  await cobrarLoDeHoy(page);
  await irAlCierre(page, "levantar");
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toBeVisible();
}

test("tras levantar el pedido, «siguiente cliente» devuelve la tablet al principio", async ({
  page,
}) => {
  await pedidoLevantado(page);

  await page.getByRole("button", { name: /siguiente cliente/i }).click();
  /* Sin folio PB (en pruebas no sale solo al punto de venta) pregunta antes. */
  await page.getByTestId("siguiente-cliente-salir").click();

  /* LO QUE SE AFIRMA ES EL DESTINO, no el camino. La tablet queda como recién
   * encendida: en reposo, esperando el toque que abre la atención. */
  await expect(page.getByRole("button", { name: /es la primera vez/i })).toBeVisible();

  /* Y SOBRE TODO: NO se quedó en el cierre. Esta es la aserción que habría
   * atrapado el defecto —las otras pasaban igual de rotas—. */
  await expect(
    page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i }),
  ).toHaveCount(0);
  await expect(page.getByRole("heading", { name: TITULO_DEL_COMPROBANTE })).toHaveCount(0);
});

test("y el pedido siguiente arranca en blanco, sin nada del anterior", async ({ page }) => {
  await pedidoLevantado(page);
  await page.getByRole("button", { name: /siguiente cliente/i }).click();
  /* Sin folio PB (en pruebas no sale solo al punto de venta) pregunta antes. */
  await page.getByTestId("siguiente-cliente-salir").click();

  /* Se vuelve a entrar: el cliente de antes no puede seguir escrito en ningún
   * lado. Un nombre que sobrevive al cierre es el pedido del cliente anterior
   * levantado a nombre del que sigue. */
  /* Se espera la bienvenida: `elegirCamino` da por hecho que la burbuja ya
   * está, y tocarla antes de que la pantalla regrese no elegía nada. */
  await expect(page.getByRole("button", { name: /es la primera vez/i })).toBeVisible();
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo

  await expect(page.getByPlaceholder(/nombre, empresa/i)).toHaveValue("");
  await expect(page.getByText("CLIENTE DE PRUEBA")).toHaveCount(0);
});
