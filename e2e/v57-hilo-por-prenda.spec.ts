import { expect, test, type Page } from "@playwright/test";
import { alCarrito, alTamanoEnLaPrenda, clienteNuevo, cruzarElMarcado } from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v57 · COLOR DE HILO DEL BORDADO POR PRENDA (Diego, 2026-10-21). En la hoja
 * 5.1, «Editar esta prenda» enseña los hilos del logotipo; se cambia uno por
 * otro del catálogo real y la ficha dice el hilo nuevo con su clave, la
 * imagen se recolorea (píxel del centro) y el total no se mueve. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

/** El color promedio de la tinta de una imagen ya cargada. */
const pixelCentral = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate(async (img: HTMLImageElement) => {
    await img.decode().catch(() => undefined);
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    /* El promedio de los píxeles con color (saturados): la tinta, no el papel. */
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let r = 0,
      g = 0,
      b = 0,
      n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3]! < 128) continue;
      const mx = Math.max(d[i]!, d[i + 1]!, d[i + 2]!);
      const mn = Math.min(d[i]!, d[i + 1]!, d[i + 2]!);
      if (mx - mn < 40) continue;
      r += d[i]!;
      g += d[i + 1]!;
      b += d[i + 2]!;
      n++;
    }
    return n ? `${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)}` : "sin-tinta";
  });

test("cambiar el hilo de un color en la hoja: ficha con clave nueva e imagen recoloreada", async ({
  page,
}) => {
  test.slow();
  page.on("dialog", (d) => void d.accept());
  await clienteNuevo(page, "CLIENTE HILO POR PRENDA");
  await alCarrito(page, "CACSML0A2203C");

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  /* Placa roja con figura al centro (`logo-de-prueba.ts`). */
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
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();

  const hoja = page.getByTestId("hoja-del-pedido");
  await expect(hoja).toBeVisible();
  const total = await page.getByTestId("hoja-total").innerText();

  await page.getByTestId("cierre-prenda-editar").first().locator("summary").click();
  const seccion = page.getByTestId("hilos-de-la-prenda").first();
  await expect(seccion).toContainText("Color de hilo del bordado");
  const area = seccion.getByTestId("hilo-prenda-area").first();
  const claveAntes = (await area.getAttribute("data-hilo-clave")) ?? "";
  expect(claveAntes).not.toBe("");
  const antes = await pixelCentral(page, "hilos-prenda-arte");

  /* Un verde del catálogo con RGB del ERP (no el que ya trae). */
  await area.getByTestId("hilo-prenda-cambiar").click();
  await area.getByTestId("hilo-prenda-buscar").fill("verde");
  const opcion = area
    .locator('[data-testid^="hilo-prenda-opcion-"]:not([disabled])')
    .filter({ hasNotText: "por confirmar" })
    .first();
  const id = (await opcion.getAttribute("data-testid"))!;
  const claveNueva = id.replace("hilo-prenda-opcion-", "");
  expect(claveNueva).not.toBe(claveAntes);
  await opcion.click();

  await expect(area).toHaveAttribute("data-hilo-clave", claveNueva);
  await expect(area.getByTestId("hilo-prenda-nombre")).toContainText(claveNueva);
  await expect(area.getByTestId("hilo-prenda-antes")).toContainText(claveAntes);
  const img = page.getByTestId("hilos-prenda-arte");
  await expect(img).toHaveAttribute("data-recoloreado", "si");
  await expect(img).toHaveAttribute("data-cambios", new RegExp(`:${claveNueva}:`));
  const despues = await pixelCentral(page, "hilos-prenda-arte");
  expect(despues).not.toBe(antes);
  /* La tinta quedó más cerca del RGB del hilo nuevo (el del ERP) que antes. */
  const meta = /:(\d+),(\d+),(\d+)$/.exec((await img.getAttribute("data-cambios")) ?? "")!;
  const dist = (t: string) => {
    const c = t.split(",").map(Number);
    return [1, 2, 3].reduce((s, k) => s + (c[k - 1]! - Number(meta[k])) ** 2, 0);
  };
  expect(dist(despues)).toBeLessThan(dist(antes));

  /* La miniatura de la ficha también cambió, y el total no se movió. */
  await expect
    .poll(() => pixelCentral(page, "hoja-logo-mini"), { timeout: 10_000 })
    .not.toBe(antes);
  expect(await page.getByTestId("hoja-total").innerText()).toBe(total);
  await page.screenshot({
    path: process.env.CAPTURA_HILO ?? "test-results/hilo-por-prenda.png",
    fullPage: false,
  });
});
