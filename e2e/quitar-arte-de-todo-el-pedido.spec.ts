import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado, clienteNuevo, alCarrito, alTamanoEnLaPrenda } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* «QUITAR ESTE ARTE» QUITA EL ARTE DE TODO EL PEDIDO.
 *
 * EL DEFECTO, reportado desde mostrador: «el botón de quitar este arte NO
 * elimina el arte». Con dos prendas, el arte subido en una se copiaba a la
 * otra al pasar al cierre («Ver desglose y firmar» llena las marcadas vacías).
 * «Quitar este arte» lo quitaba solo de la posición abierta: la otra prenda lo
 * seguía llevando y al volver a pagar se repartía otra vez. Ahora se quita de
 * todas las prendas y posiciones que llevan ESE arte
 * (`quitarArteDelPedido` en `pedido-erp.tsx`). */

const PEDIDO = ["CACSML0A2203C", "CACSML0A2245C"] as const;
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

/* La placa de 240×180 de siempre, con figura adentro (`logo-de-prueba.ts`):
 * un rectángulo liso lo rechaza la compuerta «¿hay logo?». */
async function png(page: Page) {
  return pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color: "#c0392b",
  });
}

test("quitar el arte lo quita de las dos prendas y no vuelve al pagar", async ({ page }) => {
  test.slow();
  page.on("dialog", (d) => void d.accept());
  await clienteNuevo(page, "CLIENTE QUITAR ARTE");
  for (const sku of PEDIDO) await alCarrito(page, sku);

  /* Arte del cliente en la primera. El estudio ya no pregunta qué prendas
   * (v39): abre directo en la que se marcó. */
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByTestId("personalizar-bordado-partida").nth(0).click();
  const arte = await png(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(arte.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();
  // «Continuar» abre la sección de hilos (Diego, 2026-10-07); su «Continuar» sigue.
  await page.getByTestId("hilos-continuar").click();
  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 30_000,
  });

  /* La segunda va lisa (sin «Lleva / Sin bordado» desde el 2026-11-23) y
   * recibe el mismo arte con el de todas las familias: el arte pasa también a
   * la segunda camisa. */
  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await expect(carrito(page)).toBeVisible();
  await expect(carrito(page).locator('[data-estado="falta"]')).toHaveCount(0);
  await carrito(page).getByTestId("aplicar-a-todas-las-familias").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();
  await expect(page.getByTestId("muestras-en-tela")).toHaveCount(2);

  /* Se vuelve a la primera y se quita el arte. El «Pedido» del cierre es de
   * sólo lectura: «Editar» abre el carrito y ahí está «Editar bordado». */
  await page.getByTestId("cierre-editar-pedido").click();
  await carrito(page).getByRole("button", { name: "Personalizar logotipo" }).first().click();
  const paso3 = page.getByTestId("paso-3");
  if ((await paso3.getAttribute("data-estado")) !== "abierto") await paso3.click();
  /* «Editar bordado» abre el ARREGLO DEL LOGOTIPO (DEFINIDO, estudio de logotipos
   * reestructurado: «Guardar cambios», «Usar la imagen del cliente», «Cambiar
   * logotipo»…); ahí quitar el arte se llama «Cambiar logotipo» y es la misma
   * acción (`onSubirOtro={pedirQuitarArte}` en `paso3/Logo.tsx`). */
  await page
    .getByTestId("arreglo-subir-otro")
    .or(page.getByRole("button", { name: /Quitar este arte/ }))
    .first()
    .click();
  /* Quitar un arte subido pregunta antes (Diego, 2026-10-16). */
  await page.getByTestId("si-perder-logotipo").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();

  /* Y NO VUELVE: en el carrito ya no queda ninguna prenda con ese bordado. */
  await page
    .getByRole("button", { name: /carrito/i })
    .first()
    .click();
  await expect(carrito(page)).toBeVisible();
  await expect(carrito(page).locator('[data-estado="definido"]')).toHaveCount(0);
});
