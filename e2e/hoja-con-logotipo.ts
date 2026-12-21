import { expect, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarLogotipo,
  alTamanoEnLaPrenda,
  cerrarFicha,
  clienteNuevo,
  logotipoListo,
  personalizarDelCarrito,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

/* LA HOJA DEL PEDIDO CON UN LOGOTIPO Y SUS HILOS (V12, grupo D): el camino de
 * v58 —cliente, prenda con `tallas`, logotipo subido al pecho izquierdo,
 * «Generar», carrito y «Pagar ahora»— para las pruebas que trabajan en
 * «Editar esta prenda» (v130 combinaciones, v136 quitar un bordado).
 * `tallas`: [nombre de la talla o null para la primera, piezas]. */
export async function hojaConLogotipo(
  page: Page,
  modelo: string,
  tallas: Array<[string | null, number]>,
): Promise<void> {
  await clienteNuevo(page, "CLIENTE GRUPO D");
  await buscador(page).fill(modelo);
  await page.waitForTimeout(900);
  if ((await page.getByTestId("chip-talla").count()) === 0) {
    const tarjeta = page.locator("ul.grid > li button").first();
    await expect(tarjeta).toBeVisible();
    await page.waitForTimeout(700);
    await tarjeta.click();
  }
  for (const [talla, piezas] of tallas) {
    if (talla === null) {
      await (await abrirTalla(page)).fill(String(piezas));
    } else {
      /* La ficha enseña todas las tallas con su campo abierto; si la talla aún
       * es una ficha («chip»), se toca primero. */
      const chip = page
        .getByTestId("chip-talla")
        .and(page.getByRole("button", { name: `Talla ${talla}`, exact: true }));
      if ((await chip.count()) > 0) await chip.click();
      await page.getByLabel(new RegExp(`Cantidad exacta talla ${talla}$`, "i")).fill(String(piezas));
    }
  }
  await page.getByTestId("agregar-al-pedido").click();
  await cerrarFicha(page);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  const arte = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color: "#c0392b",
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(arte.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await aceptarLogotipo(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByTestId("abrir-pedido").click();
  await page.getByTestId("panel-del-pedido").getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByTestId("hoja-del-pedido")).toBeVisible({ timeout: 30_000 });
}
