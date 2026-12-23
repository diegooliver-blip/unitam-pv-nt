import { expect, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, cruzarElMarcado, pasarTuLogo } from "./entrar";

/* AYUDANTES DEL ESTUDIO DE HILOS (comentario 23, 2026-12-21).
 * El camino real de mostrador hasta el estudio: entra, alta de cliente,
 * prenda con una pieza, «Bordar», sube un arte, [Usar] de la tarjeta, «Tu
 * logo» (nombre + Continuar) y ahí se abren los hilos. */

/** Un arte de 4 bloques planos sobre blanco, de MAYOR a menor área: naranja,
 *  marino, verde y morado. El naranja es el más grande, así que es la primera
 *  muestra (se ordenan por población). */
export const LOGO_DE_4_COLORES = [
  { color: "#E87722", x: 10, ancho: 170 },
  { color: "#1C3A7A", x: 190, ancho: 130 },
  { color: "#1E8449", x: 330, ancho: 100 },
  { color: "#6C2A8C", x: 440, ancho: 70 },
] as const;

async function pngDe4Colores(page: Page): Promise<Buffer> {
  const url = await page.evaluate((bloques) => {
    const c = document.createElement("canvas");
    c.width = 520;
    c.height = 200;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 520, 200);
    for (const b of bloques) {
      x.fillStyle = b.color;
      x.fillRect(b.x, 20, b.ancho, 160);
    }
    return c.toDataURL("image/png");
  }, LOGO_DE_4_COLORES);
  return Buffer.from(url.split(",")[1]!, "base64");
}

/** Lleva la página al estudio de hilos con un logo de 4 colores ya leído:
 *  `seccion-hilos` y `muestras-de-hilos` a la vista. */
export async function estudioConLogoDe4Colores(page: Page): Promise<void> {
  await cruzarElMarcado(page);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte-4-colores.png",
    mimeType: "image/png",
    buffer: await pngDe4Colores(page),
  });
  const tarjeta = page.getByTestId("tarjeta-del-logotipo");
  await expect(tarjeta).toBeVisible({ timeout: 90_000 });
  await expect(tarjeta).toContainText("4 hilos", { timeout: 20_000 });
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await expect(page.getByTestId("seccion-hilos")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("muestras-de-hilos")).toBeVisible();
}
