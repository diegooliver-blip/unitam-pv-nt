import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, altaRapida, alTamanoEnLaPrenda, cruzarElMarcado, entrar } from "./entrar";

/* EL HILO DE ARRIBA REGRESA Y ADELANTA (Diego, 2026-10-21): «si le pico a una
 * etapa, que nos regrese o nos ADELANTE hacia ese punto». Se llega a 4.3, se
 * regresa al cliente por el hilo, se adelanta a 4.3 por el hilo y todo sigue:
 * prendas, logotipo y posición, sin volver a escanear el arte y sin dar nada
 * por hecho (la firma sigue pendiente en el cierre). Una etapa a la que no se
 * puede llegar se ve apagada y dice qué le falta. */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));
test.beforeEach(() => test.slow());

const paso = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset["pasoDelFlujo"] ?? "");
const esperarPaso = (page: Page, p: string | RegExp) =>
  expect
    .poll(() => paso(page), { timeout: 15_000 })
    .toMatch(typeof p === "string" ? new RegExp(`^${p.replace(".", "\\.")}$`) : p);
const etiqueta = (page: Page, p: string) =>
  page.getByTestId("ticket-del-pedido").locator(`button[data-paso="${p}"]`);
const partidasGuardadas = (page: Page) =>
  page.evaluate(() => {
    const b = localStorage.getItem("unitam:borrador");
    return b ? JSON.stringify((JSON.parse(b) as { partidas: unknown[] }).partidas) : "";
  });
const estacion = (page: Page) =>
  page.locator('[data-testid="resultado-del-logotipo"], [data-testid="estacion-de-bordado"]');

async function capturar(page: Page, nombre: string) {
  const dir = process.env["CAPTURAS_DIR"];
  if (dir) await page.screenshot({ path: `${dir}/${nombre}.png` });
}

async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 240, 180);
    return c.toDataURL("image/png");
  });
}

test("a 4.3, de regreso al cliente y adelante a 4.3 por el hilo, sin perder nada", async ({
  page,
}) => {
  await entrar(page);
  await altaRapida(page, "CLIENTE HILO ADELANTE");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("2");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const firmar = page.getByRole("button", { name: /ver desglose y firmar/i });
  await expect(firmar).toBeVisible({ timeout: 30_000 });
  await esperarPaso(page, "4.3");
  await page.waitForTimeout(800);
  const antes = await partidasGuardadas(page);
  /* Prenda, logotipo (arte del cliente, generado) y posición (su clave). */
  expect(antes).toContain('"arteDelCliente":true');
  expect(antes).toContain('"generado":true');
  expect(antes).toMatch(/"elecciones":\{"[0-9A-Z]+":/);
  await capturar(page, "hilo-1-en-4.3");

  /* Atrás por el hilo: al cliente (sus datos). */
  await etiqueta(page, "cliente").click();
  await esperarPaso(page, /^[12]$/);
  await capturar(page, "hilo-2-de-regreso-al-cliente");

  /* Adelante por el hilo: el bordado abre en 4.3, el mismo de antes. */
  await expect(etiqueta(page, "bordado")).toBeEnabled();
  await etiqueta(page, "bordado").click();
  await esperarPaso(page, "4.3");
  await expect(firmar).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(estacion(page)).toHaveCount(0);
  expect(await partidasGuardadas(page)).toBe(antes);
  await capturar(page, "hilo-3-adelante-a-4.3");

  /* Y adelante a 5: el resumen, con la firma pendiente (nada se da por hecho). */
  await etiqueta(page, "total").click();
  await esperarPaso(page, /^5(\.1)?$/);
  expect(await partidasGuardadas(page)).toBe(antes);
});

test("una etapa a la que no se puede llegar se ve apagada con su motivo", async ({ page }) => {
  await entrar(page);
  await altaRapida(page, "CLIENTE HILO SIN PRENDAS");
  await esperarPaso(page, "3");
  const bordado = etiqueta(page, "bordado");
  await expect(bordado).toBeDisabled();
  await expect(bordado).toHaveAttribute("data-motivo", "elegir prendas");
  await expect(bordado).toContainText("Falta: elegir prendas");
  await expect(etiqueta(page, "total")).toBeDisabled();
  /* La de donde se está tampoco se toca; la de atrás, sí. */
  await expect(etiqueta(page, "cliente")).toBeEnabled();
  await capturar(page, "hilo-4-apagada-con-motivo");
});
