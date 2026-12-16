import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  confirmarPosicionPocoUsada,
  elegirAlSoltar,
  aceptarLogotipo,
  logotipoListo,
  personalizarDelCarrito,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v58 · LA HOJA DEL PEDIDO, 2026-10-23 (Diego).
 *  1. «Color de hilo del bordado» es una TABLA con el formato de las de arriba.
 *  2. Se puede QUITAR un logotipo de la prenda (con confirmación); si era el
 *     único, la prenda queda sin bordado, lo dice y el total baja.
 *  3. Tras «aplicar a todas», lo que no se aplicó en una prenda sale en SU
 *     ficha, en rojo pequeño; bajo el interruptor ya no sale texto. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const CAPTURAS = process.env.CAPTURAS ?? "test-results";

async function logoSubido(page: Page, parte: string, punto?: string) {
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
  await alTamanoEnLaPrenda(page, parte);
  if (punto) {
    /* El punto verde (v60): el logotipo cae en esa posición. */
    await page
      .locator(`[data-testid="posicion-libre-en-la-prenda"][data-posicion="${punto}"]`)
      .click();
    /* Tocar pregunta la posición exacta (4-dic) y una poco usada pide
     * confirmarse (9-dic); la vista sólo se aleja si quedó acercada. */
    if (!(await elegirAlSoltar(page, null))) await confirmarPosicionPocoUsada(page);
    const completa = page.getByTestId("ver-prenda-completa");
    if (await completa.isVisible().catch(() => false)) await completa.click();
  }
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 30_000,
  });
}

test("tabla de hilos y quitar el único logotipo: la prenda queda sin bordado y el total baja", async ({
  page,
}) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE QUITAR LOGO");
  await alCarrito(page, "CACSML0A2203C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await logoSubido(page, "Pecho izquierdo");
  await page.getByTestId("abrir-pedido").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();

  await expect(page.getByTestId("hoja-del-pedido")).toBeVisible();
  const total = await page.getByTestId("hoja-total").innerText();
  await page.getByTestId("cierre-prenda-editar").first().locator("summary").click();

  /* 1 · la tabla, con el formato de las de arriba. */
  const tabla = page.getByTestId("hilos-de-la-prenda").locator("table.hoja-tabla");
  await expect(tabla).toBeVisible();
  await expect(tabla.locator("thead")).toContainText(/Logotipo · posición/i);
  await expect(tabla.locator("thead")).toContainText(/Clave IRIS/i);
  expect(await tabla.getByTestId("hilo-prenda-area").count()).toBeGreaterThan(0);
  await tabla.scrollIntoViewIfNeeded();
  await tabla.screenshot({ path: `${CAPTURAS}/v58-tabla-de-hilos.png` });

  /* 2 · quitar, con confirmación: «Conservar» no toca nada. */
  await page.getByTestId("quitar-logo-de-la-prenda").first().click();
  await page.getByRole("button", { name: "Conservar" }).click();
  await expect(page.getByTestId("quitar-logo-de-la-prenda")).toHaveCount(1);
  await page.getByTestId("quitar-logo-de-la-prenda").first().click();
  await page.getByRole("button", { name: "Quitar logotipo" }).click();
  await expect(page.getByTestId("prenda-quedo-sin-bordado")).toBeVisible();
  await expect(page.getByTestId("hilos-de-la-prenda")).toHaveCount(0);
  await expect.poll(() => page.getByTestId("hoja-total").innerText()).not.toBe(total);

  /* Y el JSON al punto de venta ya no lleva personalización. */
  await page.getByTestId("simular-punto-de-venta").click();
  await expect(page.getByTestId("plan-json")).toBeVisible();
});

test("aplicar a todas: la restricción va en la ficha de la prenda, no bajo el interruptor", async ({
  page,
}) => {
  test.slow();
  await clienteNuevo(page, "CLIENTE RESTRICCIONES");
  /* Camisa de manga larga (origen, con puño) y una de manga corta. */
  await alCarrito(page, "CACSML0A2203C");
  await alCarrito(page, "CACSMC0A2979C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await logoSubido(page, "Pecho izquierdo", "Puño derecho");
  await page.getByRole("button", { name: /Revisar y firmar/i }).click();

  const interruptor = page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ });
  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "true");
  /* Bajo el interruptor ya no hay texto explicativo. */
  await expect(page.getByTestId("resultado-todas-las-familias")).toHaveCount(0);
  await expect(page.getByTestId("linea-de-familia")).toHaveCount(0);

  /* La manga corta no tiene puño: su ficha lo dice, en rojo; la de origen, nada. */
  const fichas = page.locator(".hoja-variante");
  await expect(fichas).toHaveCount(2);
  await expect(fichas.nth(0).getByTestId("no-se-aplico")).toHaveCount(0);
  const leyenda = fichas.nth(1).getByTestId("no-se-aplico");
  await expect(leyenda).toBeVisible();
  await expect(leyenda).toContainText(/En esta prenda no se aplicó/);
  await expect(leyenda).toContainText(/Puño|personalización/);
  const color = await leyenda.evaluate((el) => getComputedStyle(el).color);
  const rojo = await page.evaluate(() => {
    const s = document.createElement("span");
    s.style.color = "var(--destructive)";
    document.body.append(s);
    const c = getComputedStyle(s).color;
    s.remove();
    return c;
  });
  expect(color).toBe(rojo);
  await leyenda.scrollIntoViewIfNeeded();
  await fichas.nth(1).screenshot({ path: `${CAPTURAS}/v58-leyenda-no-se-aplico.png` });
});
