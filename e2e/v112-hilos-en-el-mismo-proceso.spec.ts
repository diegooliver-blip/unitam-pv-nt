import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, cruzarElMarcado } from "./entrar";

/* LOS HILOS, EN EL MISMO PROCESO DEL LOGOTIPO (Diego, 2026-12-14: «después de
 * subir el logotipo, hacer el recorte, en ese mismo proceso que escojan sus
 * hilos y que el estudio de hilos sea mucho más interactivo»).
 *
 * 1 · [Usar] de la tarjeta abre el estudio de hilos enseguida, con «Elegir
 *     después» que sigue al estudio sin tocar nada.
 * 2 · Tocar un color del logotipo enfoca su ficha (sin pintar) y abre «Cambiar
 *     por», con clave y nombre del catálogo; cambiarlo se ve en la previa. */

const CAPTURAS = process.env["CAPTURAS_HILOS"] ?? "";
const foto = async (page: Page, nombre: string) => {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
};

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function hastaLaTarjeta(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 400;
    c.height = 200;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 400, 200);
    x.fillStyle = "#C41E2A";
    x.fillRect(10, 20, 120, 160);
    x.fillStyle = "#1C3A7A";
    x.fillRect(140, 20, 120, 160);
    x.fillStyle = "#F6C82A";
    x.fillRect(270, 20, 120, 160);
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toContainText("3 hilos", {
    timeout: 20_000,
  });
}

test("[Usar] abre los hilos enseguida y «Elegir después» no bloquea", async ({ page }) => {
  test.slow();
  await hastaLaTarjeta(page);
  await foto(page, "1-tarjeta");
  await page.getByTestId("tarjeta-usar").click();
  const estudio = page.getByTestId("seccion-hilos");
  await expect(estudio).toBeVisible();
  await expect(estudio).toContainText("Ahora, los hilos de tu logotipo");
  await expect(page.locator(".hl-chip")).toHaveCount(3);
  await expect(page.getByTestId("hilos-estados")).toContainText("3 sugeridos");
  /* Cabe sin desplazar: los dos botones de salida a la vista. */
  await expect(page.getByTestId("hilos-continuar")).toBeInViewport();
  await expect(page.getByTestId("hilos-despues")).toBeInViewport();
  await foto(page, "2-hilos-encadenados");
  await page.getByTestId("hilos-despues").click();
  await expect(estudio).toHaveCount(0);
  await expect(page.getByTestId("tarjeta-del-logotipo")).toHaveCount(0);
  await foto(page, "5-despues-al-estudio");
});

test("tocar un color enfoca su ficha y cambiarlo se ve en la previa", async ({ page }) => {
  test.slow();
  await hastaLaTarjeta(page);
  await page.getByTestId("tarjeta-usar").click();
  await expect(page.locator(".hl-chip")).toHaveCount(3);
  const lienzo = page.locator(".hl-lienzo");
  await expect(lienzo).toHaveAttribute("data-listo", "si");
  const antes = await page.locator(".hl-img").getAttribute("src");
  const caja = (await lienzo.boundingBox())!;
  /* El tercio izquierdo es el bloque rojo. */
  await page.mouse.click(caja.x + caja.width * 0.17, caja.y + caja.height * 0.5);
  const enfocada = page.locator('.hl-chip[data-enfocado="si"]');
  await expect(enfocada).toHaveCount(1);
  /* Enfocar no pinta: ningún hilo queda «cargado». */
  await expect(page.getByTestId("hilos-soltar")).toHaveCount(0);
  await expect(page.getByTestId("hilos-estados")).toContainText("3 sugeridos");
  await foto(page, "3-color-tocado");
  const otro = enfocada.locator(".hl-alternativa").first();
  await expect(otro.locator(".hl-alternativa__nombre")).not.toBeEmpty();
  const clave = (await otro.locator(".hl-mono").textContent())!.trim();
  await otro.click();
  await expect(page.getByTestId(`hilo-${clave}`)).toHaveAttribute("data-estado", "elegido");
  await expect(page.getByTestId("hilos-estados")).toContainText("1 elegido");
  await expect(page.getByTestId("hilos-estados")).toContainText("2 sugeridos");
  /* La previa es el arte recoloreado: la imagen cambia. */
  await expect
    .poll(async () => page.locator(".hl-img").getAttribute("src"), { timeout: 15_000 })
    .not.toBe(antes);
  await foto(page, "4-hilo-cambiado");
  await expect(page.getByTestId("hilos-continuar")).toBeEnabled();
});
