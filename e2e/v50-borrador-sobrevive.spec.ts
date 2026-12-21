import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  cruzarLosHilos,
  marcarDesdeElCarrito, pasarTuLogo } from "./entrar";

/* v50 · EL PEDIDO SOBREVIVE A LA RECARGA CON UN LOGOTIPO GRANDE (Diego,
 * 2026-12-02: «le doy en cargar y me regresa a la primera pantalla»).
 * Un logotipo de varios MB reventaba la cuota de localStorage y el borrador se
 * borraba: tras recargar, bienvenida. Ahora el JSON chico va a localStorage y
 * las imágenes a IndexedDB. */

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const LOGO = readFileSync("evals/logos-de-prueba/casos-reales/escudo-flama-rociador.jpeg");

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

/** El escudo real escalado a 1600 px con ruido fino: un PNG de varios MB que
 *  sigue siendo un logotipo. */
async function logoGrande(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${src}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 1600;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, 1600, 1600);
    const d = g.getImageData(0, 0, 1600, 1600);
    for (let i = 0; i < d.data.length; i += 4)
      for (let k = 0; k < 3; k++)
        d.data[i + k] = Math.max(0, Math.min(255, d.data[i + k]! + ((Math.random() * 10) | 0) - 5));
    g.putImageData(d, 0, 0);
    return c.toDataURL("image/png").split(",")[1]!;
  }, LOGO.toString("base64"));
  return Buffer.from(b64, "base64");
}

async function pedidoConLogo(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "CACSML0A2203C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /CAMISA/i);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await logoGrande(page);
  console.log(`[v50] logotipo subido: ${(png.length / 1e6).toFixed(2)} MB`);
  await page.setInputFiles(ENTRADA, { name: "escudo.png", mimeType: "image/png", buffer: png });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await cruzarLosHilos(page);
  await expect(page.getByTestId("logotipo-para-asignar")).toHaveCount(1, { timeout: 15_000 });
}

/** Tamaños del borrador en disco: localStorage y IndexedDB. */
async function medir(page: Page) {
  return page.evaluate(async () => {
    const ls = localStorage.getItem("unitam:borrador") ?? "";
    const fuera = ls ? ((JSON.parse(ls) as { fuera?: string[] }).fuera ?? []) : [];
    const idb = await new Promise<number>((res) => {
      const p = indexedDB.open("unitam-borrador", 1);
      p.onsuccess = () => {
        try {
          const r = p.result.transaction("artes").objectStore("artes").getAll();
          r.onsuccess = () => res((r.result as string[]).reduce((s, v) => s + (v?.length ?? 0), 0));
          r.onerror = () => res(-1);
        } catch {
          res(-1);
        }
      };
      p.onerror = () => res(-1);
    });
    return { ls: ls.length, fuera: fuera.length, idb };
  });
}

async function siguePedido(page: Page) {
  await expect(page.getByText(/pedido no guardado/i)).toHaveCount(0);
  const b = await medir(page);
  expect(b.ls, "hay borrador en localStorage").toBeGreaterThan(0);
  expect(b.fuera, "el borrador referencia el logotipo").toBeGreaterThan(0);
  expect(b.idb, "la imagen sigue en IndexedDB").toBeGreaterThan(100_000);
}

test("recargar con un logotipo de varios MB regresa al mismo pedido", async ({ page }) => {
  await pedidoConLogo(page);
  await page.waitForTimeout(1500);
  const antes = await medir(page);
  console.log(
    `[v50] borrador: localStorage ${(antes.ls / 1e3).toFixed(1)} KB · IndexedDB ${(antes.idb / 1e6).toFixed(2)} MB`,
  );
  expect(antes.ls).toBeLessThan(500_000);
  const url = page.url();
  await page.reload();
  await page.waitForTimeout(3000);
  expect(page.url()).toBe(url);
  await siguePedido(page);
  await expect(page.getByTestId("bienvenida")).toHaveCount(0);
});

test("la recarga por chunk viejo guarda antes de recargar", async ({ page }) => {
  await pedidoConLogo(page);
  /* Sin esperar el guardado diferido: la recarga misma lo vacía. */
  await Promise.all([
    page.waitForEvent("load", { timeout: 30_000 }),
    page.evaluate(() => window.dispatchEvent(new Event("vite:preloadError"))),
  ]);
  await page.waitForTimeout(3000);
  await siguePedido(page);
});
