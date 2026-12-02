import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { alCarrito, clienteNuevo, cruzarElMarcado, marcarDesdeElCarrito } from "./entrar";

/* v46 · UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche).
 *
 * Llega el logotipo (aquí, «Desde esta tablet») → UNA tarjeta «Así quedó · N
 * hilos» con [Usar] y [Corregir] → [Usar] lleva directo al estudio. Meta: ≤ 2
 * toques desde que llega hasta el estudio. Sin la cadena vieja «¿Así está
 * bien?» → arreglo → «Estudio de hilos».
 *   REPRO_URL=http://localhost:8110 npx playwright test -c e2e/v46-una-tarjeta.config.ts */

const CAPS = process.env["CAPS"];
const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';
const LOGO = readFileSync("evals/logos-de-prueba/casos-reales/escudo-flama-rociador.jpeg");

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

async function hastaLaTarjeta(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: "escudo.jpeg",
    mimeType: "image/jpeg",
    buffer: LOGO,
  });
  const tarjeta = page.getByTestId("tarjeta-del-logotipo");
  await expect(tarjeta).toBeVisible({ timeout: 120_000 });
  return tarjeta;
}

test("llega el logotipo: una tarjeta y [Usar] lleva al estudio en 1 toque", async ({
  page,
}, info) => {
  const tarjeta = await hastaLaTarjeta(page);
  /* UNA sola tarjeta, sin las pantallas de la cadena vieja. */
  await expect(page.getByTestId("tarjeta-del-logotipo")).toHaveCount(1);
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  await expect(page.getByTestId("seccion-de-hilos-paso3")).toHaveCount(0);
  await expect(
    tarjeta.getByRole("heading", { name: /Así quedó · (\d+ hilos?|leyendo)/ }),
  ).toBeVisible();
  await expect(tarjeta.getByTestId("tarjeta-del-logotipo-imagen")).toBeVisible();
  await expect(tarjeta.getByTestId("tarjeta-cargo")).toContainText("Digitalización");
  await expect(tarjeta.getByTestId("tarjeta-corregir")).toBeVisible();
  if (CAPS) await page.screenshot({ path: `${CAPS}/tarjeta-${info.project.name}.png` });

  let toques = 0;
  await tarjeta.getByTestId("tarjeta-usar").click();
  toques++;
  await expect(
    page.getByTestId("subpasos-del-estudio").locator('[aria-current="step"]'),
  ).toContainText("Estudio de bordado", { timeout: 15_000 });
  /* El logotipo llega listo para arrastrar. */
  await expect(page.getByTestId("logotipo-para-asignar")).toHaveCount(1);
  expect(toques).toBeLessThanOrEqual(2);
  console.log(`[v46-tarjeta] toques desde que llega hasta el estudio: ${toques}`);
  if (CAPS) await page.screenshot({ path: `${CAPS}/estudio-${info.project.name}.png` });
});

test("[Corregir] abre el arreglo sin perder el logotipo", async ({ page }, info) => {
  const tarjeta = await hastaLaTarjeta(page);
  await tarjeta.getByTestId("tarjeta-corregir").click();
  await expect(page.getByTestId("tarjeta-del-logotipo")).toHaveCount(0);
  await expect(page.getByTestId("estudio-de-arreglo")).toBeVisible({ timeout: 15_000 });
  if (CAPS) await page.screenshot({ path: `${CAPS}/corregir-${info.project.name}.png` });
});
